import json
from pathlib import Path

from backend.surplus_model import (
    CATEGORICAL_FEATURES,
    NUMERIC_FEATURES,
    get_trained_model,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "surplus-model.json"


def export_tree(estimator):
    tree = estimator.tree_
    left = tree.children_left.tolist()
    right = tree.children_right.tolist()
    features = [int(feature) if feature >= 0 else -1 for feature in tree.feature]
    thresholds = [
        float(threshold) if features[index] >= 0 else 0
        for index, threshold in enumerate(tree.threshold)
    ]
    leaf_indices = [-1] * tree.node_count
    leaf_values = []

    for node in range(tree.node_count):
        if left[node] != -1:
            continue
        counts = tree.value[node][0]
        total = float(counts.sum())
        leaf_indices[node] = len(leaf_values)
        leaf_values.append([float(value / total) for value in counts])

    return {
        "left": left,
        "right": right,
        "feature": features,
        "threshold": thresholds,
        "leaf_index": leaf_indices,
        "leaf_values": leaf_values,
    }


def main():
    pipeline, metrics = get_trained_model()
    classifier = pipeline.named_steps["classifier"]
    encoder = (
        pipeline.named_steps["preprocessor"]
        .named_transformers_["categorical"]
        .named_steps["encode"]
    )
    model = {
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "categories": [values.tolist() for values in encoder.categories_],
        "classes": [str(label) for label in classifier.classes_],
        "metrics": metrics,
        "trees": [export_tree(tree) for tree in classifier.estimators_],
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        json.dumps(model, separators=(",", ":"), allow_nan=False),
        encoding="utf-8",
    )
    print(f"Exported {len(model['trees'])} trees to {OUTPUT}")


if __name__ == "__main__":
    main()
