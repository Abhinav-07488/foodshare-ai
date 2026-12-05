import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";
import {
  demoRequest,
  getGuestProfile,
  switchGuestRole,
  updateGuestProfile,
} from "../src/demoStore.js";
import { predictFromForest } from "../src/model.js";

const model = JSON.parse(
  readFileSync(new URL("../public/surplus-model.json", import.meta.url), "utf8"),
);

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
  };
}

globalThis.localStorage = createStorage();

beforeEach(() => localStorage.clear());

test("browser model matches the trained Random Forest output", () => {
  const result = predictFromForest(
    {
      Business_Type: "Restaurant",
      Food_Category: "Prepared Food",
      Purchase_Quantity: 120,
      Units_Sold: 75,
      Remaining_Stock: 45,
      Shelf_Life_Days: 2,
      Storage_Temperature: 20,
      Daily_Demand: 85,
      Promotion: "No",
      Weather: "Cloudy",
    },
    model,
  );

  assert.equal(result.waste_level, "High");
  assert.deepEqual(result.probabilities, {
    High: 0.7855,
    Low: 0.0429,
    Medium: 0.1716,
  });
  assert.equal(result.metrics.accuracy, 0.8781);
});

test("a local guest can publish, match, request, and approve food", async () => {
  const donor = switchGuestRole("donor");
  const recipient = updateGuestProfile(switchGuestRole("recipient"), {
    city: "Demo City",
    location: { lat: 27.8974, lon: 78.088 },
    capacity: 20,
    pickup_eta_minutes: 30,
    food_preferences: ["Cooked Food"],
  });
  const food = await demoRequest("/api/foods", {
    method: "POST",
    user: donor,
    body: {
      title: "Cooked meal",
      category: "Cooked Food",
      quantity: 10,
      unit: "servings",
      expiry_date: new Date(Date.now() + 3600000).toISOString(),
      city: "Demo City",
      pickup_address: "Demo address",
      latitude: 27.8974,
      longitude: 78.088,
    },
  });

  const recipientNotifications = await demoRequest("/api/notifications", {
    user: recipient,
  });
  assert.equal(recipientNotifications.notifications[0].title, "New food donation");
  assert.equal(recipientNotifications.notifications[0].food_id, food.food._id);

  const donorNotifications = await demoRequest("/api/notifications", { user: donor });
  assert.equal(donorNotifications.notifications[0].title, "Donation published");

  const matches = await demoRequest("/api/matches", { user: recipient });
  assert.equal(matches.matches[0].food._id, food.food._id);

  await demoRequest("/api/requests", {
    method: "POST",
    user: recipient,
    body: { food_id: food.food._id, quantity: 5 },
  });
  const received = await demoRequest("/api/requests/received", { user: donor });
  assert.equal(received.requests[0].status, "Pending");
  await assert.rejects(
    demoRequest(`/api/requests/${received.requests[0]._id}/status`, {
      method: "PATCH",
      user: donor,
      body: { status: "Collected" },
    }),
    /Only approved requests/,
  );

  await demoRequest(`/api/requests/${received.requests[0]._id}/status`, {
    method: "PATCH",
    user: donor,
    body: { status: "Approved" },
  });
  const tracking = await demoRequest("/api/requests/mine", { user: recipient });
  assert.equal(tracking.requests[0].status, "Approved");
  assert.equal(tracking.requests[0].food.quantity, 5);
  assert.equal(getGuestProfile("donor").id, donor.id);
});

test("recipients created after a donation get one notification when they open the panel", async () => {
  const donor = switchGuestRole("donor");
  const food = await demoRequest("/api/foods", {
    method: "POST",
    user: donor,
    body: {
      title: "Fresh bread",
      category: "Bakery",
      quantity: 8,
      unit: "loaves",
      expiry_date: new Date(Date.now() + 3600000).toISOString(),
      city: "Demo City",
      pickup_address: "Demo address",
      latitude: 27.8974,
      longitude: 78.088,
    },
  });
  const recipient = switchGuestRole("recipient");

  const firstLoad = await demoRequest("/api/notifications", { user: recipient });
  const secondLoad = await demoRequest("/api/notifications", { user: recipient });
  assert.equal(firstLoad.notifications.length, 1);
  assert.equal(firstLoad.notifications[0].food_id, food.food._id);
  assert.equal(secondLoad.notifications.length, 1);
});
