from functools import lru_cache
from pathlib import Path

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder


DATASET_PATH = Path(__file__).parent / "data" / "food_waste_dataset.csv"
NUMERIC_FEATURES = [
    "Purchase_Quantity",
    "Units_Sold",
    "Remaining_Stock",
    "Shelf_Life_Days",
    "Storage_Temperature",
    "Daily_Demand",
]
CATEGORICAL_FEATURES = [
    "Business_Type",
    "Food_Category",
    "Promotion",
    "Weather",
]
FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES
TARGET = "Waste_Level"


def train_model(dataset_path=DATASET_PATH):
    dataset_path = Path(dataset_path)
    if not dataset_path.is_file():
        raise FileNotFoundError(f"Training dataset not found: {dataset_path}")

    data = pd.read_csv(dataset_path)
    required = set(FEATURES + [TARGET])
    missing = required.difference(data.columns)
    if missing:
        raise ValueError(f"Dataset is missing required columns: {', '.join(sorted(missing))}")

    data = data.dropna(subset=[TARGET])
    if data[TARGET].nunique() < 2:
        raise ValueError("Training data must contain at least two waste-level classes")

    preprocessor = ColumnTransformer(
        transformers=[
            ("numeric", SimpleImputer(strategy="median"), NUMERIC_FEATURES),
            (
                "categorical",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("encode", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                CATEGORICAL_FEATURES,
            ),
        ]
    )
    pipeline = Pipeline(
        [
            ("preprocessor", preprocessor),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=200,
                    min_samples_leaf=2,
                    class_weight="balanced",
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )

    train_x, test_x, train_y, test_y = train_test_split(
        data[FEATURES],
        data[TARGET],
        test_size=0.2,
        random_state=42,
        stratify=data[TARGET],
    )
    pipeline.fit(train_x, train_y)
    predictions = pipeline.predict(test_x)
    metrics = {
        "accuracy": round(float(accuracy_score(test_y, predictions)), 4),
        "macro_f1": round(float(f1_score(test_y, predictions, average="macro")), 4),
        "test_records": int(len(test_y)),
        "total_records": int(len(data)),
        "target": TARGET,
        "dataset_type": "synthetic",
    }
    return pipeline, metrics


@lru_cache(maxsize=1)
def get_trained_model():
    return train_model()


def predict_waste_level(values):
    model, metrics = get_trained_model()
    row = {feature: values.get(feature) for feature in FEATURES}
    prediction = str(model.predict(pd.DataFrame([row]))[0])
    probabilities = model.predict_proba(pd.DataFrame([row]))[0]
    classes = model.named_steps["classifier"].classes_
    return {
        "waste_level": prediction,
        "probabilities": {
            str(label): round(float(probability), 4)
            for label, probability in zip(classes, probabilities)
        },
        "metrics": metrics,
        "notice": (
            "This estimate uses a synthetic restaurant-inventory dataset. "
            "It is not a validated estimate of donated meals or real-world waste."
        ),
    }
