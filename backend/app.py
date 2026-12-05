import logging
import os
from datetime import datetime, timedelta, timezone
from functools import wraps

import bcrypt
import jwt
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from flask import Flask, current_app, g, jsonify, request
from flask_cors import CORS
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError

from backend.matching import rank_food_for_recipient, rank_recipients
from backend.surplus_model import predict_waste_level


load_dotenv()
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

FOOD_CATEGORIES = {
    "Cooked Food",
    "Fruits",
    "Vegetables",
    "Bakery",
    "Dairy",
    "Packaged Food",
    "Other",
}
UNITS = {"kg", "grams", "litres", "packets", "servings"}
ROLES = {"donor", "recipient", "ngo"}


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_mapping(
        MONGO_URI=os.getenv("MONGO_URI"),
        JWT_SECRET=os.getenv("JWT_SECRET"),
        CLIENT_URL=os.getenv("CLIENT_URL", "http://localhost:5173"),
    )
    if test_config:
        app.config.update(test_config)

    origins = [
        origin.strip()
        for origin in str(app.config["CLIENT_URL"]).split(",")
        if origin.strip()
    ]
    CORS(app, resources={r"/api/*": {"origins": origins}})

    mongo_client = None
    if app.config["MONGO_URI"]:
        mongo_client = MongoClient(
            app.config["MONGO_URI"], serverSelectionTimeoutMS=5000
        )
    app.extensions["mongo_client"] = mongo_client

    @app.get("/api/health")
    def health():
        client = current_app.extensions["mongo_client"]
        if client is None:
            return jsonify({"status": "degraded", "database": "not_configured"}), 503
        try:
            client.admin.command("ping")
        except PyMongoError:
            logger.exception("MongoDB health check failed")
            return jsonify({"status": "degraded", "database": "unavailable"}), 503
        return jsonify({"status": "ok", "database": "connected"})

    @app.post("/api/auth/register")
    def register():
        if not current_app.config.get("JWT_SECRET"):
            return error_response("JWT_SECRET is not configured", 503)
        payload = json_body()
        try:
            name = required_string(payload, "name", max_length=100)
            email = required_string(payload, "email", max_length=254).lower()
            password = required_string(payload, "password", max_length=72)
        except ValueError as error:
            return error_response(str(error), 400)
        if len(password.encode()) > 72:
            return error_response("Password must be 72 bytes or fewer", 400)
        role = payload.get("role", "recipient")
        if len(password) < 8:
            return error_response("Password must contain at least 8 characters", 400)
        if not isinstance(role, str) or role not in ROLES:
            return error_response("Invalid account role", 400)

        try:
            location = parse_location(payload)
            capacity = parse_nonnegative(payload.get("capacity", 0), "capacity")
            pickup_eta = parse_nonnegative(
                payload.get("pickup_eta_minutes", 0), "pickup_eta_minutes"
            )
            preferences = parse_preferences(payload.get("food_preferences", []))
        except ValueError as error:
            return error_response(str(error), 400)
        if role in {"recipient", "ngo"} and capacity <= 0:
            return error_response("Recipient capacity must be greater than zero", 400)
        user = {
            "name": name,
            "email": email,
            "password": bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode(),
            "role": role,
            "city": str(payload.get("city", "")).strip(),
            "location": location,
            "capacity": capacity,
            "pickup_eta_minutes": pickup_eta,
            "food_preferences": preferences,
            "created_at": utc_now(),
        }
        try:
            database().users.create_index("email", unique=True)
            result = database().users.insert_one(user)
        except DuplicateKeyError:
            return error_response("Email already registered", 409)

        user["_id"] = result.inserted_id
        return jsonify(
            {
                "message": "Registration successful",
                "token": create_token(user["_id"]),
                "user": public_user(user),
            }
        ), 201

    @app.post("/api/auth/login")
    def login():
        if not current_app.config.get("JWT_SECRET"):
            return error_response("JWT_SECRET is not configured", 503)
        payload = json_body()
        email = str(payload.get("email", "")).strip().lower()
        password = payload.get("password", "")
        if not email or not isinstance(password, str) or len(password.encode()) > 72:
            return error_response("Email and password are required", 400)
        user = database().users.find_one({"email": email})
        if not user or not bcrypt.checkpw(
            password.encode(), user["password"].encode()
        ):
            return error_response("Invalid email or password", 401)
        return jsonify(
            {
                "message": "Login successful",
                "token": create_token(user["_id"]),
                "user": public_user(user),
            }
        )

    @app.get("/api/auth/me")
    @token_required
    def current_user():
        return jsonify({"user": public_user(g.user)})

    @app.get("/api/foods")
    @token_required
    def list_foods():
        now = utc_now()
        filters = {
            "status": {"$in": ["Available", "Partially Reserved"]},
            "expiry_date": {"$gt": now},
        }
        city = request.args.get("city")
        category = request.args.get("category")
        if city:
            filters["city"] = {"$regex": f"^{escape_regex(city)}$", "$options": "i"}
        if category:
            filters["category"] = category
        foods = list(database().foods.find(filters).sort("created_at", -1))
        return jsonify({"foods": [serialize(food) for food in foods]})

    @app.get("/api/foods/mine")
    @token_required
    def my_foods():
        foods = list(
            database().foods.find({"donor_id": g.user["_id"]}).sort("created_at", -1)
        )
        return jsonify({"foods": [serialize(food) for food in foods]})

    @app.post("/api/foods")
    @token_required
    def create_food():
        if g.user["role"] != "donor":
            return error_response("Only donors can list food", 403)
        payload = json_body()
        try:
            title = required_string(payload, "title", max_length=120)
            category = required_string(payload, "category", max_length=40)
            if category not in FOOD_CATEGORIES:
                return error_response("Invalid food category", 400)
            quantity = parse_positive(payload.get("quantity"), "quantity")
            unit = payload.get("unit", "servings")
            if not isinstance(unit, str) or unit not in UNITS:
                return error_response("Invalid food quantity unit", 400)
            expiry_date = parse_datetime(payload.get("expiry_date"), "expiry_date")
            if expiry_date <= utc_now():
                return error_response("Expiry date must be in the future", 400)
            location = parse_location(payload)
            pickup_address = required_string(
                payload, "pickup_address", max_length=300
            )
            city = required_string(payload, "city", max_length=100)
        except ValueError as error:
            return error_response(str(error), 400)

        food = {
            "donor_id": g.user["_id"],
            "title": title,
            "description": str(payload.get("description", "")).strip()[:1000],
            "category": category,
            "quantity": quantity,
            "unit": unit,
            "expiry_date": expiry_date,
            "pickup_address": pickup_address,
            "city": city,
            "location": location,
            "status": "Available",
            "created_at": utc_now(),
        }
        result = database().foods.insert_one(food)
        food["_id"] = result.inserted_id
        notify_recipients(food)
        return jsonify(
            {"message": "Food donation published", "food": serialize(food)}
        ), 201

    @app.patch("/api/foods/<food_id>")
    @token_required
    def update_food(food_id):
        food = find_document("foods", food_id)
        if not food:
            return error_response("Food listing not found", 404)
        if food["donor_id"] != g.user["_id"] and g.user["role"] != "admin":
            return error_response("You cannot update this listing", 403)

        payload = json_body()
        updates = {}
        try:
            if "title" in payload:
                updates["title"] = required_string(payload, "title", max_length=120)
        except ValueError as error:
            return error_response(str(error), 400)
        if "category" in payload:
            if not isinstance(payload["category"], str) or payload["category"] not in FOOD_CATEGORIES:
                return error_response("Invalid food category", 400)
            updates["category"] = payload["category"]
        try:
            if "quantity" in payload:
                updates["quantity"] = parse_positive(payload["quantity"], "quantity")
            if "expiry_date" in payload:
                expiry_date = parse_datetime(payload["expiry_date"], "expiry_date")
                if expiry_date <= utc_now():
                    return error_response("Expiry date must be in the future", 400)
                updates["expiry_date"] = expiry_date
        except ValueError as error:
            return error_response(str(error), 400)
        if "description" in payload:
            updates["description"] = str(payload["description"]).strip()[:1000]
        if updates:
            database().foods.update_one({"_id": food["_id"]}, {"$set": updates})
        food.update(updates)
        return jsonify({"message": "Food listing updated", "food": serialize(food)})

    @app.delete("/api/foods/<food_id>")
    @token_required
    def delete_food(food_id):
        food = find_document("foods", food_id)
        if not food:
            return error_response("Food listing not found", 404)
        if food["donor_id"] != g.user["_id"] and g.user["role"] != "admin":
            return error_response("You cannot delete this listing", 403)
        database().foods.delete_one({"_id": food["_id"]})
        return jsonify({"message": "Food listing deleted"})

    @app.get("/api/matches")
    @token_required
    def matches():
        if g.user["role"] == "donor":
            food_id = request.args.get("food_id")
            if not food_id:
                return error_response("food_id is required for donor matching", 400)
            food = find_document("foods", food_id)
            if not food:
                return error_response("Food listing not found", 404)
            if food["donor_id"] != g.user["_id"]:
                return error_response("You cannot match another donor's listing", 403)
            recipients = list(
                database().users.find(
                    {"role": {"$in": ["recipient", "ngo"]}},
                    {
                        "name": 1,
                        "city": 1,
                        "location": 1,
                        "capacity": 1,
                        "pickup_eta_minutes": 1,
                        "food_preferences": 1,
                    },
                )
            )
            ranked = rank_recipients(food, recipients)
            return jsonify(
                {
                    "matches": [
                        {
                            "recipient": public_match_user(item["recipient"]),
                            "distance_km": round(item["distance_km"], 2),
                            "score": item["score"],
                            "capacity_fit": round(item["capacity_fit"] * 100, 1),
                            "food_match": item["food_match"],
                        }
                        for item in ranked
                    ]
                }
            )

        if g.user["role"] not in {"recipient", "ngo"}:
            return error_response("Role is not eligible for matching", 403)
        foods = list(
            database()
            .foods.find(
                {
                    "status": {"$in": ["Available", "Partially Reserved"]},
                    "expiry_date": {"$gt": utc_now()},
                }
            )
            .sort("created_at", -1)
        )
        ranked = rank_food_for_recipient(foods, g.user)
        return jsonify(
            {
                "matches": [
                    {
                        "food": serialize(item["food"]),
                        "distance_km": round(item["distance_km"], 2),
                        "score": item["score"],
                        "capacity_fit": round(item["capacity_fit"] * 100, 1),
                        "food_match": item["food_match"],
                        "hours_left": round(item["hours_left"], 1),
                    }
                    for item in ranked
                ]
            }
        )

    @app.post("/api/requests")
    @token_required
    def create_request():
        if g.user["role"] not in {"recipient", "ngo"}:
            return error_response("Only recipients and NGOs can request food", 403)
        payload = json_body()
        food_id = payload.get("food_id")
        try:
            food_object_id = ObjectId(food_id)
        except (InvalidId, TypeError):
            return error_response("A valid food_id is required", 400)
        food = database().foods.find_one({"_id": food_object_id})
        if not food:
            return error_response("Food listing not found", 404)
        if food["expiry_date"] <= utc_now() or food["status"] not in {
            "Available",
            "Partially Reserved",
        }:
            return error_response("This food is no longer available", 400)
        if food["donor_id"] == g.user["_id"]:
            return error_response("You cannot request your own donation", 400)
        try:
            quantity = parse_positive(payload.get("quantity"), "quantity")
        except ValueError as error:
            return error_response(str(error), 400)
        if quantity > food["quantity"]:
            return error_response("Requested quantity exceeds available food", 400)
        requests_collection = database().requests
        existing = requests_collection.find_one(
            {
                "food_id": food["_id"],
                "requester_id": g.user["_id"],
                "status": {"$in": ["Pending", "Approved"]},
            }
        )
        if existing:
            return error_response("You already have an active request", 409)
        document = {
            "food_id": food["_id"],
            "requester_id": g.user["_id"],
            "quantity": quantity,
            "message": str(payload.get("message", "")).strip()[:500],
            "status": "Pending",
            "created_at": utc_now(),
        }
        result = requests_collection.insert_one(document)
        document["_id"] = result.inserted_id
        create_notification(
            food["donor_id"],
            "New donation request",
            f"{g.user['name']} requested {quantity} {food['unit']} of {food['title']}.",
        )
        return jsonify(
            {"message": "Food request submitted", "request": serialize(document)}
        ), 201

    @app.get("/api/requests/mine")
    @token_required
    def my_requests():
        requests_list = list(
            database()
            .requests.find({"requester_id": g.user["_id"]})
            .sort("created_at", -1)
        )
        return jsonify({"requests": hydrate_requests(requests_list)})

    @app.get("/api/requests/received")
    @token_required
    def received_requests():
        food_ids = [
            food["_id"]
            for food in database().foods.find(
                {"donor_id": g.user["_id"]}, {"_id": 1}
            )
        ]
        requests_list = list(
            database()
            .requests.find({"food_id": {"$in": food_ids}})
            .sort("created_at", -1)
        )
        return jsonify({"requests": hydrate_requests(requests_list)})

    @app.patch("/api/requests/<request_id>/status")
    @token_required
    def update_request_status(request_id):
        request_doc = find_document("requests", request_id)
        if not request_doc:
            return error_response("Request not found", 404)
        food = database().foods.find_one({"_id": request_doc["food_id"]})
        if not food:
            return error_response("Food listing not found", 404)
        if food["donor_id"] != g.user["_id"] and g.user["role"] != "admin":
            return error_response("Not authorized to update this request", 403)
        status = json_body().get("status")
        if not isinstance(status, str) or status not in {
            "Approved",
            "Rejected",
            "Collected",
        }:
            return error_response("Invalid request status", 400)
        if request_doc["status"] != "Pending" and status != "Collected":
            return error_response("This request has already been processed", 400)
        if status == "Collected" and request_doc["status"] != "Approved":
            return error_response("Only approved requests can be collected", 400)

        if status == "Approved":
            result = database().foods.update_one(
                {
                    "_id": food["_id"],
                    "status": {"$in": ["Available", "Partially Reserved"]},
                    "quantity": {"$gte": request_doc["quantity"]},
                    "expiry_date": {"$gt": utc_now()},
                },
                {
                    "$inc": {"quantity": -request_doc["quantity"]},
                },
            )
            if result.modified_count != 1:
                return error_response("Not enough food quantity remains", 409)
            remaining = food["quantity"] - request_doc["quantity"]
            new_food_status = "Reserved" if remaining == 0 else "Partially Reserved"
            database().foods.update_one(
                {"_id": food["_id"]}, {"$set": {"status": new_food_status}}
            )
        database().requests.update_one(
            {"_id": request_doc["_id"]}, {"$set": {"status": status}}
        )
        if status == "Collected" and food["quantity"] == 0:
            active_requests = database().requests.count_documents(
                {
                    "food_id": food["_id"],
                    "status": {"$in": ["Pending", "Approved"]},
                }
            )
            if active_requests == 0:
                database().foods.update_one(
                    {"_id": food["_id"]}, {"$set": {"status": "Completed"}}
                )
        create_notification(
            request_doc["requester_id"],
            f"Food request {status.lower()}",
            f"Your request for {food['title']} was {status.lower()}.",
        )
        return jsonify({"message": f"Request {status.lower()} successfully"})

    @app.get("/api/notifications")
    @token_required
    def notifications():
        entries = list(
            database()
            .notifications.find({"user_id": g.user["_id"]})
            .sort("created_at", -1)
            .limit(50)
        )
        return jsonify({"notifications": [serialize(item) for item in entries]})

    @app.get("/api/analytics/dashboard")
    @token_required
    def dashboard_stats():
        foods = database().foods
        requests_collection = database().requests
        if g.user["role"] == "donor":
            food_filter = {"donor_id": g.user["_id"]}
            food_ids = [
                food["_id"]
                for food in foods.find(food_filter, {"_id": 1})
            ]
            request_filter = {"food_id": {"$in": food_ids}}
        else:
            food_filter = {}
            request_filter = {"requester_id": g.user["_id"]}
        total_listings = foods.count_documents(food_filter)
        available_listings = foods.count_documents(
            {
                **food_filter,
                "status": {"$in": ["Available", "Partially Reserved"]},
                "expiry_date": {"$gt": utc_now()},
            }
        )
        completed_requests = requests_collection.count_documents(
            {**request_filter, "status": "Collected"}
        )
        successful_requests = requests_collection.count_documents(
            {**request_filter, "status": {"$in": ["Approved", "Collected"]}}
        )
        pipeline = [
            {
                "$match": {
                    **request_filter,
                    "status": {"$in": ["Approved", "Collected"]},
                }
            },
            {"$group": {"_id": None, "quantity": {"$sum": "$quantity"}}},
        ]
        totals = list(requests_collection.aggregate(pipeline))
        return jsonify(
            {
                "total_listings": total_listings,
                "available_listings": available_listings,
                "completed_requests": completed_requests,
                "successful_requests": successful_requests,
                "approved_quantity": totals[0]["quantity"] if totals else 0,
            }
        )

    @app.post("/api/predictions/surplus-risk")
    @token_required
    def surplus_risk():
        payload = json_body()
        required_features = (
            "Business_Type",
            "Food_Category",
            "Purchase_Quantity",
            "Units_Sold",
            "Remaining_Stock",
            "Shelf_Life_Days",
            "Storage_Temperature",
            "Daily_Demand",
            "Promotion",
            "Weather",
        )
        missing = [field for field in required_features if field not in payload]
        if missing:
            return error_response(
                f"Missing prediction fields: {', '.join(missing)}", 400
            )
        try:
            values = validate_prediction(payload)
        except (ValueError, TypeError) as error:
            return error_response(str(error), 400)
        try:
            result = predict_waste_level(values)
        except FileNotFoundError:
            logger.exception("Surplus-risk training data is missing")
            return error_response("Prediction model dataset is unavailable", 503)
        except Exception:
            logger.exception("Surplus-risk model failed")
            return error_response("Prediction model is unavailable", 503)
        return jsonify(result)

    @app.errorhandler(PyMongoError)
    def handle_database_error(error):
        logger.exception("Database request failed: %s", error)
        return error_response("Database service is unavailable", 503)

    @app.errorhandler(RuntimeError)
    def handle_configuration_error(error):
        logger.error("Service configuration error: %s", error)
        return error_response("Required backend configuration is missing", 503)

    @app.errorhandler(404)
    def handle_not_found(_error):
        return error_response("API endpoint not found", 404)

    @app.errorhandler(500)
    def handle_internal_error(error):
        logger.exception("Unhandled server error: %s", error)
        return error_response("Internal server error", 500)

    return app


def database():
    client = current_app.extensions["mongo_client"]
    if client is None:
        raise RuntimeError("MONGO_URI is not configured")
    return client.get_default_database()


def token_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        authorization = request.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            return error_response("Authentication required", 401)
        secret = current_app.config.get("JWT_SECRET")
        if not secret:
            return error_response("JWT_SECRET is not configured", 503)
        token = authorization[7:].strip()
        try:
            payload = jwt.decode(token, secret, algorithms=["HS256"])
            user_id = ObjectId(payload["sub"])
        except (jwt.InvalidTokenError, InvalidId, KeyError, TypeError):
            return error_response("Invalid or expired token", 401)
        user = database().users.find_one({"_id": user_id})
        if not user:
            return error_response("User no longer exists", 401)
        g.user = user
        return view(*args, **kwargs)

    return wrapped


def create_token(user_id):
    secret = current_app.config.get("JWT_SECRET")
    if not secret:
        raise RuntimeError("JWT_SECRET is not configured")
    return jwt.encode(
        {
            "sub": str(user_id),
            "exp": datetime.now(timezone.utc) + timedelta(days=7),
        },
        secret,
        algorithm="HS256",
    )


def json_body():
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else {}


def required_string(payload, key, max_length):
    value = payload.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{key} is required")
    value = value.strip()
    if len(value) > max_length:
        raise ValueError(f"{key} must be {max_length} characters or fewer")
    return value


def parse_positive(value, name):
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a positive number") from None
    if not math_is_finite(number) or number <= 0:
        raise ValueError(f"{name} must be a positive number")
    return number


def parse_nonnegative(value, name):
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a non-negative number") from None
    if not math_is_finite(number) or number < 0:
        raise ValueError(f"{name} must be a non-negative number")
    return number


def parse_location(payload):
    try:
        lat = float(payload["latitude"])
        lon = float(payload["longitude"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("latitude and longitude are required") from None
    if not math_is_finite(lat) or not math_is_finite(lon):
        raise ValueError("latitude and longitude must be valid coordinates")
    if not -90 <= lat <= 90 or not -180 <= lon <= 180:
        raise ValueError("latitude or longitude is out of range")
    return {"lat": lat, "lon": lon}


def parse_preferences(value):
    if not isinstance(value, list):
        raise ValueError("food_preferences must be a list")
    if any(not isinstance(item, str) or item not in FOOD_CATEGORIES for item in value):
        raise ValueError("food_preferences contains an invalid category")
    return list(dict.fromkeys(value))


def parse_datetime(value, name):
    if not isinstance(value, str):
        raise ValueError(f"{name} must be an ISO-8601 datetime")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise ValueError(f"{name} must be an ISO-8601 datetime") from None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def validate_prediction(payload):
    values = {}
    for field in ("Purchase_Quantity", "Units_Sold", "Remaining_Stock"):
        values[field] = parse_nonnegative(payload[field], field)
    for field in ("Shelf_Life_Days", "Daily_Demand"):
        values[field] = parse_nonnegative(payload[field], field)
    try:
        values["Storage_Temperature"] = float(payload["Storage_Temperature"])
    except (TypeError, ValueError):
        raise ValueError("Storage_Temperature must be a number") from None
    if not math_is_finite(values["Storage_Temperature"]):
        raise ValueError("Storage_Temperature must be a number")
    if values["Units_Sold"] > values["Purchase_Quantity"]:
        raise ValueError("Units_Sold cannot exceed Purchase_Quantity")
    if values["Remaining_Stock"] > values["Purchase_Quantity"]:
        raise ValueError("Remaining_Stock cannot exceed Purchase_Quantity")
    if not math_is_close(
        values["Remaining_Stock"],
        values["Purchase_Quantity"] - values["Units_Sold"],
    ):
        raise ValueError(
            "Remaining_Stock must equal Purchase_Quantity minus Units_Sold"
        )
    for field, allowed in (
        (
            "Business_Type",
            {"Restaurant", "Supermarket", "Cafeteria", "Cloud Kitchen"},
        ),
        (
            "Food_Category",
            {"Fruits", "Vegetables", "Dairy", "Bakery", "Meat", "Prepared Food"},
        ),
        ("Promotion", {"Yes", "No"}),
        ("Weather", {"Sunny", "Rainy", "Cloudy", "Hot"}),
    ):
        if payload[field] not in allowed:
            raise ValueError(f"{field} has an unsupported value")
        values[field] = payload[field]
    return values


def find_document(collection, document_id):
    try:
        object_id = ObjectId(document_id)
    except (InvalidId, TypeError):
        return None
    return database()[collection].find_one({"_id": object_id})


def public_user(user):
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "city": user.get("city", ""),
        "location": user.get("location"),
        "capacity": user.get("capacity", 0),
        "pickup_eta_minutes": user.get("pickup_eta_minutes", 0),
        "food_preferences": user.get("food_preferences", []),
    }


def public_match_user(user):
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "role": user.get("role", ""),
        "city": user.get("city", ""),
    }


def serialize(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
    if isinstance(value, dict):
        return {key: serialize(item) for key, item in value.items()}
    if isinstance(value, list):
        return [serialize(item) for item in value]
    return value


def hydrate_requests(requests_list):
    foods = database().foods
    users = database().users
    hydrated = []
    for item in requests_list:
        item["food"] = foods.find_one({"_id": item["food_id"]})
        item["requester"] = users.find_one(
            {"_id": item["requester_id"]},
            {"name": 1, "email": 1, "city": 1, "role": 1},
        )
        hydrated.append(serialize(item))
    return hydrated


def create_notification(user_id, title, message):
    database().notifications.insert_one(
        {
            "user_id": user_id,
            "title": title,
            "message": message,
            "read": False,
            "created_at": utc_now(),
        }
    )


def notify_recipients(food):
    recipients = database().users.find(
        {"role": {"$in": ["recipient", "ngo"]}}, {"_id": 1}
    )
    for recipient in recipients:
        create_notification(
            recipient["_id"],
            "New food donation",
            f"{food['title']} is available in {food['city']}.",
        )


def utc_now():
    return datetime.now(timezone.utc)


def error_response(message, status):
    return jsonify({"message": message}), status


def escape_regex(value):
    import re

    return re.escape(value)


def math_is_finite(value):
    import math

    return math.isfinite(value)


def math_is_close(left, right):
    import math

    return math.isclose(left, right, rel_tol=0, abs_tol=1e-9)


app = create_app()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")))
