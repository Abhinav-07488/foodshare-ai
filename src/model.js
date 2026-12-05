const notice =
  "This estimate uses a synthetic restaurant-inventory dataset. It is not a validated estimate of donated meals or real-world waste.";

export function predictFromForest(values, model) {
  const vector = model.numeric_features.map((feature) => Number(values[feature]));
  model.categories.forEach((categories, index) => {
    const featureValue = values[model.categorical_features[index]];
    categories.forEach((category) => vector.push(Number(category === featureValue)));
  });

  const totals = Array(model.classes.length).fill(0);
  for (const tree of model.trees) {
    let node = 0;
    while (tree.feature[node] !== -1) {
      node =
        vector[tree.feature[node]] <= tree.threshold[node]
          ? tree.left[node]
          : tree.right[node];
    }
    const probabilities = tree.leaf_values[tree.leaf_index[node]];
    probabilities.forEach((probability, index) => {
      totals[index] += probability;
    });
  }

  const probabilities = totals.map((total) => total / model.trees.length);
  const best = probabilities.indexOf(Math.max(...probabilities));
  return {
    waste_level: model.classes[best],
    probabilities: Object.fromEntries(
      model.classes.map((label, index) => [label, Number(probabilities[index].toFixed(4))]),
    ),
    metrics: model.metrics,
    notice,
  };
}

let modelPromise;

export async function predictWasteLevel(values) {
  if (!modelPromise) {
    modelPromise = fetch(`${import.meta.env.BASE_URL}surplus-model.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load the ML model (${response.status}).`);
        return response.json();
      })
      .catch((error) => {
        modelPromise = null;
        throw error;
      });
  }
  return predictFromForest(values, await modelPromise);
}
