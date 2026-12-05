function distanceKm(origin, destination) {
  const radians = (value) => (value * Math.PI) / 180;
  const latitudeDelta = radians(destination.lat - origin.lat);
  const longitudeDelta = radians(destination.lon - origin.lon);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(origin.lat)) *
      Math.cos(radians(destination.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function rankingScore(distance, capacity, foodMatch) {
  return Number(
    (
      (100 / (1 + distance)) * 0.5 +
      capacity * 100 * 0.3 +
      (foodMatch ? 100 : 0) * 0.2
    ).toFixed(2),
  );
}

export function rankRecipients(food, recipients, now = Date.now()) {
  const hoursLeft = (Date.parse(food.expiry_date) - now) / 3600000;
  return recipients
    .filter((recipient) =>
      recipient.location &&
      recipient.capacity > 0 &&
      recipient.pickup_eta_minutes >= 0 &&
      recipient.pickup_eta_minutes <= hoursLeft * 60,
    )
    .map((recipient) => {
      const distance = distanceKm(food.location, recipient.location);
      const foodMatch =
        recipient.food_preferences.length === 0 ||
        recipient.food_preferences.includes(food.category);
      const capacity = Math.min(recipient.capacity / food.quantity, 1);
      return {
        recipient,
        distance_km: distance,
        capacity_fit: capacity,
        food_match: foodMatch,
        score: rankingScore(distance, capacity, foodMatch),
      };
    })
    .sort((left, right) => right.score - left.score);
}

export function rankFoodForRecipient(foodItems, recipient, now = Date.now()) {
  if (!recipient.location) return [];
  return foodItems
    .filter((food) => {
      const hoursLeft = (Date.parse(food.expiry_date) - now) / 3600000;
      return (
        hoursLeft > 0 &&
        recipient.pickup_eta_minutes <= hoursLeft * 60 &&
        food.status !== "Reserved" &&
        food.status !== "Completed"
      );
    })
    .map((food) => {
      const distance = distanceKm(recipient.location, food.location);
      const capacity =
        recipient.capacity > 0
          ? Math.min(recipient.capacity / food.quantity, 1)
          : 0;
      const foodMatch =
        recipient.food_preferences.length === 0 ||
        recipient.food_preferences.includes(food.category);
      return {
        food,
        distance_km: distance,
        capacity_fit: capacity,
        food_match: foodMatch,
        hours_left: (Date.parse(food.expiry_date) - now) / 3600000,
        score: rankingScore(distance, capacity, foodMatch),
      };
    })
    .sort((left, right) => right.score - left.score);
}
