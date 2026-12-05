import math
from datetime import datetime, timezone


def haversine_km(origin, destination):
    earth_radius_km = 6371.0
    lat1, lon1 = math.radians(origin["lat"]), math.radians(origin["lon"])
    lat2, lon2 = math.radians(destination["lat"]), math.radians(destination["lon"])
    lat_delta = lat2 - lat1
    lon_delta = lon2 - lon1
    value = (
        math.sin(lat_delta / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(lon_delta / 2) ** 2
    )
    return earth_radius_km * 2 * math.atan2(math.sqrt(value), math.sqrt(1 - value))


def distance_score(distance_km):
    return 100 / (1 + distance_km)


def rank_recipients(food, recipients, now=None):
    now = now or datetime.now(timezone.utc)
    expiry = food["expiry_date"]
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    hours_left = (expiry - now).total_seconds() / 3600
    ranked = []

    for recipient in recipients:
        location = recipient.get("location")
        capacity = float(recipient.get("capacity", 0))
        pickup_eta = float(recipient.get("pickup_eta_minutes", 0))
        if not location or capacity <= 0 or pickup_eta < 0:
            continue
        if pickup_eta > hours_left * 60:
            continue

        distance = haversine_km(food["location"], location)
        preferences = recipient.get("food_preferences", [])
        food_match = not preferences or food["category"] in preferences
        ranked.append(
            {
                "recipient": recipient,
                "distance_km": distance,
                "capacity_fit": min(capacity / float(food["quantity"]), 1.0),
                "food_match": food_match,
            }
        )

    for item in ranked:
        capacity_score = item["capacity_fit"] * 100
        type_score = 100.0 if item["food_match"] else 0.0
        item["score"] = round(
            distance_score(item["distance_km"]) * 0.5
            + capacity_score * 0.3
            + type_score * 0.2,
            2,
        )

    return sorted(ranked, key=lambda item: item["score"], reverse=True)


def rank_food_for_recipient(food_items, recipient, now=None):
    now = now or datetime.now(timezone.utc)
    ranked = []
    location = recipient.get("location")
    if not location:
        return ranked

    for food in food_items:
        expiry = food["expiry_date"]
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
        hours_left = (expiry - now).total_seconds() / 3600
        pickup_eta = float(recipient.get("pickup_eta_minutes", 0))
        if hours_left <= 0 or pickup_eta > hours_left * 60:
            continue

        distance = haversine_km(location, food["location"])
        capacity = float(recipient.get("capacity", 0))
        capacity_fit = min(capacity / float(food["quantity"]), 1.0) if capacity > 0 else 0
        preferences = recipient.get("food_preferences", [])
        food_match = not preferences or food["category"] in preferences

        ranked.append(
            {
                "food": food,
                "distance_km": distance,
                "capacity_fit": capacity_fit,
                "food_match": food_match,
                "hours_left": hours_left,
            }
        )

    for item in ranked:
        capacity_score = item["capacity_fit"] * 100
        type_score = 100.0 if item["food_match"] else 0.0
        item["score"] = round(
            distance_score(item["distance_km"]) * 0.5
            + capacity_score * 0.3
            + type_score * 0.2,
            2,
        )

    return sorted(ranked, key=lambda item: item["score"], reverse=True)
