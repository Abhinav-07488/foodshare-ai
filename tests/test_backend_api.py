import unittest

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

    def test_registration_rejects_missing_matching_coordinates(self):
        response = self.client.post(
            "/api/auth/register",
            json={
                "name": "Demo",
                "email": "demo@example.test",
                "password": "valid-password",
                "role": "recipient",
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("latitude and longitude", response.get_json()["message"])

    def test_registration_requires_positive_recipient_capacity(self):
        response = self.client.post(
            "/api/auth/register",
            json={
                "name": "Demo",
                "email": "demo@example.test",
                "password": "valid-password",
                "role": "recipient",
                "latitude": 27.89,
                "longitude": 78.08,
                "capacity": 0,
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("capacity", response.get_json()["message"])


if __name__ == "__main__":
    unittest.main()
