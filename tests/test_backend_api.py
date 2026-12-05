import unittest
from unittest.mock import Mock, patch

from bson import ObjectId
from backend.app import create_app


class BackendApiTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app(
            {
                "TESTING": True,
                "MONGO_URI": None,
                "JWT_SECRET": "test-secret",
                "CLIENT_URL": "http://localhost:5173",
            }
        )
        self.client = self.app.test_client()

    def test_health_reports_missing_database_configuration(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.get_json()["database"], "not_configured")

    def test_login_and_registration_routes_are_removed(self):
        for path in ("/api/auth/login", "/api/auth/register"):
            with self.subTest(path=path):
                response = self.client.post(path, json={})
                self.assertEqual(response.status_code, 404)

    def test_guest_session_has_no_credentials_and_can_be_reused(self):
        guest_id = ObjectId()
        guest = {
            "_id": guest_id,
            "name": "Guest Donor",
            "role": "donor",
            "city": "Not set",
            "location": {"lat": 0.0, "lon": 0.0},
            "capacity": 100,
            "pickup_eta_minutes": 30,
            "food_preferences": [],
            "is_guest": True,
        }
        mock_database = Mock()
        mock_database.users.insert_one.return_value.inserted_id = guest_id
        mock_database.users.find_one.return_value = guest

        with patch("backend.app.database", return_value=mock_database):
            response = self.client.post("/api/guest", json={})
            self.assertEqual(response.status_code, 201)
            session = response.get_json()
            self.assertEqual(session["user"]["role"], "donor")
            self.assertIsNone(session["user"]["email"])
            self.assertTrue(session["token"])

            current = self.client.get(
                "/api/guest/me",
                headers={"Authorization": f"Bearer {session['token']}"},
            )
            self.assertEqual(current.status_code, 200)
            self.assertEqual(current.get_json()["user"]["id"], str(guest_id))
        mock_database.users.create_index.assert_called_once_with(
            "guest_expires_at", expireAfterSeconds=0
        )


if __name__ == "__main__":
    unittest.main()
