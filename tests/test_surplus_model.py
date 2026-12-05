import unittest

from backend.surplus_model import predict_waste_level, train_model


class SurplusModelTests(unittest.TestCase):
    def test_trained_classifier_returns_disclosed_synthetic_metrics(self):
        model, metrics = train_model()
        self.assertEqual(metrics["target"], "Waste_Level")
        self.assertEqual(metrics["dataset_type"], "synthetic")
        self.assertEqual(metrics["total_records"], 8000)
        self.assertIn("accuracy", metrics)
        self.assertIn("macro_f1", metrics)
        self.assertTrue(hasattr(model, "predict"))

    def test_prediction_returns_one_of_the_trained_waste_levels(self):
        result = predict_waste_level(
            {
                "Business_Type": "Restaurant",
                "Food_Category": "Prepared Food",
                "Purchase_Quantity": 120,
                "Units_Sold": 75,
                "Remaining_Stock": 45,
                "Shelf_Life_Days": 2,
                "Storage_Temperature": 20,
                "Daily_Demand": 85,
                "Promotion": "No",
                "Weather": "Cloudy",
            }
        )
        self.assertIn(result["waste_level"], {"Low", "Medium", "High"})
        self.assertEqual(result["metrics"]["dataset_type"], "synthetic")
        self.assertIn("not a validated estimate", result["notice"])


if __name__ == "__main__":
    unittest.main()
