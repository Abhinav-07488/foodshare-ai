import unittest
from datetime import datetime, timedelta, timezone

from backend.matching import haversine_km, rank_recipients


class MatchingTests(unittest.TestCase):
    def test_haversine_returns_zero_for_same_coordinates(self):
        location = {"lat": 27.8974, "lon": 78.0880}
        self.assertAlmostEqual(haversine_km(location, location), 0)

    def test_matching_excludes_pickup_after_expiry_and_ranks_fit(self):
        now = datetime.now(timezone.utc)
        food = {
            "location": {"lat": 27.8974, "lon": 78.0880},
            "expiry_date": now + timedelta(hours=1),
            "quantity": 20,
            "category": "Cooked Food",
        }
        recipients = [
            {
                "_id": "near",
                "name": "Near NGO",
                "location": {"lat": 27.90, "lon": 78.09},
                "capacity": 20,
                "pickup_eta_minutes": 30,
                "food_preferences": ["Cooked Food"],
            },
            {
                "_id": "late",
                "name": "Late NGO",
                "location": {"lat": 27.91, "lon": 78.10},
                "capacity": 50,
                "pickup_eta_minutes": 61,
                "food_preferences": ["Cooked Food"],
            },
        ]

        result = rank_recipients(food, recipients, now=now)

        self.assertEqual([item["recipient"]["_id"] for item in result], ["near"])
        self.assertGreater(result[0]["score"], 80)


if __name__ == "__main__":
    unittest.main()
