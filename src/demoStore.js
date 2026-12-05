import { rankFoodForRecipient, rankRecipients } from "./matching.js";
import { predictWasteLevel } from "./model.js";

const DATA_KEY = "foodshare-browser-data";
const PROFILES_KEY = "foodshare-browser-profiles";
const ROLE_KEY = "foodshare-browser-role";
const ROLES = new Set(["donor", "recipient", "ngo"]);

function createId() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readJson(key, fallback) {
  const saved = localStorage.getItem(key);
  if (!saved) return fallback;
  try {
    return JSON.parse(saved);
  } catch {
    throw new Error("FoodShare browser data is invalid. Clear this site's saved data to reset the demo.");
  }
}

function readData() {
  const data = readJson(DATA_KEY, { foods: [], requests: [], notifications: [] });
  if (
    !Array.isArray(data.foods) ||
    !Array.isArray(data.requests) ||
    !Array.isArray(data.notifications)
  ) {
    throw new Error("FoodShare browser data is invalid. Clear this site's saved data to reset the demo.");
  }
  return data;
}

function saveData(data) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

function readProfiles() {
  return readJson(PROFILES_KEY, {});
}

function saveProfiles(profiles) {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
}

function createProfile(role) {
  const labels = {
    donor: "Guest Donor",
    recipient: "Guest Recipient",
    ngo: "Guest NGO",
  };
  return {
    id: createId(),
    name: labels[role],
    role,
    city: "",
    location: null,
    capacity: 100,
    pickup_eta_minutes: 30,
    food_preferences: [],
  };
}

export function getGuestProfile(role = "donor") {
  if (!ROLES.has(role)) throw new Error("Invalid guest role.");
  const profiles = readProfiles();
  if (!profiles[role]) {
    profiles[role] = createProfile(role);
    saveProfiles(profiles);
  }
  return profiles[role];
}

export function getCurrentGuest() {
  const role = localStorage.getItem(ROLE_KEY) || "donor";
  return getGuestProfile(ROLES.has(role) ? role : "donor");
}

export function switchGuestRole(role) {
  const profile = getGuestProfile(role);
  localStorage.setItem(ROLE_KEY, role);
  return profile;
}

export function updateGuestProfile(profile, changes) {
  const updated = { ...profile, ...changes };
  const profiles = readProfiles();
  profiles[profile.role] = updated;
  saveProfiles(profiles);
  return updated;
}

function activeFoods(foods, now = Date.now()) {
  return foods.filter(
    (food) =>
      ["Available", "Partially Reserved"].includes(food.status) &&
      Date.parse(food.expiry_date) > now,
  );
}

function addNotification(data, userId, title, message, foodId = null) {
  data.notifications.unshift({
    _id: createId(),
    user_id: userId,
    title,
    message,
    ...(foodId ? { food_id: foodId } : {}),
    read: false,
    created_at: new Date().toISOString(),
  });
}

function syncDonationNotifications(data, user) {
  if (!["recipient", "ngo"].includes(user.role)) return;

  let changed = false;
  for (const food of activeFoods(data.foods)) {
    const message = `${food.title} is available in ${food.city}.`;
    const alreadyNotified = data.notifications.some(
      (item) =>
        item.user_id === user.id &&
        item.title === "New food donation" &&
        (item.food_id === food._id || (!item.food_id && item.message === message)),
    );
    if (alreadyNotified) continue;

    addNotification(data, user.id, "New food donation", message, food._id);
    changed = true;
  }
  if (changed) saveData(data);
}

function hydrateRequests(requests, data) {
  const profiles = Object.values(readProfiles());
  return requests.map((item) => ({
    ...item,
    food: data.foods.find((food) => food._id === item.food_id) || null,
    requester: profiles.find((profile) => profile.id === item.requester_id) || null,
  }));
}

function dashboard(data, user) {
  const ownFoods = data.foods.filter((food) => food.donor_id === user.id);
  const ownFoodIds = new Set(ownFoods.map((food) => food._id));
  const relevantRequests =
    user.role === "donor" || user.role === "ngo"
      ? data.requests.filter((item) => ownFoodIds.has(item.food_id))
      : data.requests.filter((item) => item.requester_id === user.id);
  const successful = relevantRequests.filter((item) =>
    ["Approved", "Collected"].includes(item.status),
  );
  return {
    total_listings: ownFoods.length,
    available_listings: activeFoods(ownFoods).length,
    completed_requests: relevantRequests.filter((item) => item.status === "Collected").length,
    successful_requests: successful.length,
    approved_quantity: successful.reduce((total, item) => total + item.quantity, 0),
  };
}

export async function demoRequest(path, { method = "GET", body = {}, user } = {}) {
  const actor = user || getCurrentGuest();
  const url = new URL(path, "https://foodshare.local");
  const route = url.pathname;
  const data = readData();

  if (route === "/api/guest/me" || route === "/api/guest") {
    return { user: actor, token: null };
  }
  if (route === "/api/analytics/dashboard") return dashboard(data, actor);
  if (route === "/api/foods/mine") {
    return { foods: data.foods.filter((food) => food.donor_id === actor.id) };
  }
  if (route === "/api/foods" && method === "GET") {
    return { foods: activeFoods(data.foods) };
  }
  if (route === "/api/notifications") {
    syncDonationNotifications(data, actor);
    return {
      notifications: data.notifications.filter((item) => item.user_id === actor.id),
    };
  }
  if (route === "/api/predictions/surplus-risk" && method === "POST") {
    return predictWasteLevel(body);
  }
  if (route === "/api/foods" && method === "POST") {
    if (actor.role !== "donor") throw new Error("Switch to donor mode to list food.");
    const food = {
      ...body,
      _id: createId(),
      donor_id: actor.id,
      status: "Available",
      created_at: new Date().toISOString(),
      location: { lat: Number(body.latitude), lon: Number(body.longitude) },
    };
    data.foods.unshift(food);
    addNotification(
      data,
      actor.id,
      "Donation published",
      `${food.title} has been listed successfully.`,
      food._id,
    );
    for (const profile of Object.values(readProfiles())) {
      if (["recipient", "ngo"].includes(profile.role)) {
        addNotification(
          data,
          profile.id,
          "New food donation",
          `${food.title} is available in ${food.city}.`,
          food._id,
        );
      }
    }
    saveData(data);
    return { message: "Food donation published", food };
  }
  if (route === "/api/requests/received") {
    const foodIds = new Set(
      data.foods
        .filter((food) => food.donor_id === actor.id)
        .map((food) => food._id),
    );
    return {
      requests: hydrateRequests(
        data.requests.filter((item) => foodIds.has(item.food_id)),
        data,
      ),
    };
  }
  if (route === "/api/requests/mine") {
    return {
      requests: hydrateRequests(
        data.requests.filter((item) => item.requester_id === actor.id),
        data,
      ),
    };
  }
  if (route === "/api/matches" && method === "GET") {
    if (actor.role === "donor") {
      const foodId = url.searchParams.get("food_id");
      const food = data.foods.find(
        (item) => item._id === foodId && item.donor_id === actor.id,
      );
      if (!food) throw new Error("Choose one of your food listings to rank recipients.");
      const recipients = Object.values(readProfiles()).filter(
        (profile) => ["recipient", "ngo"].includes(profile.role),
      );
      return {
        matches: rankRecipients(food, recipients).map((item) => ({
          ...item,
          distance_km: Number(item.distance_km.toFixed(2)),
          capacity_fit: Number((item.capacity_fit * 100).toFixed(1)),
        })),
      };
    }
    const matches = rankFoodForRecipient(activeFoods(data.foods), actor);
    return {
      matches: matches.map((item) => ({
        ...item,
        distance_km: Number(item.distance_km.toFixed(2)),
        capacity_fit: Number((item.capacity_fit * 100).toFixed(1)),
        hours_left: Number(item.hours_left.toFixed(1)),
      })),
    };
  }
  if (route === "/api/requests" && method === "POST") {
    if (!["recipient", "ngo"].includes(actor.role)) {
      throw new Error("Switch to recipient or NGO mode to request food.");
    }
    const food = data.foods.find((item) => item._id === body.food_id);
    if (!food || !activeFoods([food]).length) {
      throw new Error("This food is no longer available.");
    }
    if (food.donor_id === actor.id) throw new Error("You cannot request your own donation.");
    if (
      data.requests.some(
        (item) =>
          item.food_id === food._id &&
          item.requester_id === actor.id &&
          ["Pending", "Approved"].includes(item.status),
      )
    ) {
      throw new Error("You already have an active request for this food.");
    }
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > food.quantity) {
      throw new Error("Requested quantity must be available and greater than zero.");
    }
    const request = {
      _id: createId(),
      food_id: food._id,
      requester_id: actor.id,
      quantity,
      status: "Pending",
      created_at: new Date().toISOString(),
    };
    data.requests.unshift(request);
    const donor = Object.values(readProfiles()).find(
      (profile) => profile.id === food.donor_id,
    );
    if (donor) {
      addNotification(
        data,
        donor.id,
        "New donation request",
        `${actor.name} requested ${quantity} ${food.unit} of ${food.title}.`,
      );
    }
    saveData(data);
    return { message: "Food request submitted", request };
  }
  const statusRoute = route.match(/^\/api\/requests\/([^/]+)\/status$/);
  if (statusRoute && method === "PATCH") {
    const request = data.requests.find((item) => item._id === statusRoute[1]);
    const food = request && data.foods.find((item) => item._id === request.food_id);
    if (!request || !food || food.donor_id !== actor.id) {
      throw new Error("Request not found in this browser demo.");
    }
    if (!["Approved", "Rejected", "Collected"].includes(body.status)) {
      throw new Error("Invalid request status.");
    }
    if (request.status !== "Pending" && body.status !== "Collected") {
      throw new Error("This request has already been processed.");
    }
    if (body.status === "Collected" && request.status !== "Approved") {
      throw new Error("Only approved requests can be marked collected.");
    }
    if (body.status === "Approved") {
      if (request.quantity > food.quantity) throw new Error("Not enough food quantity remains.");
      food.quantity -= request.quantity;
      food.status = food.quantity === 0 ? "Reserved" : "Partially Reserved";
    }
    request.status = body.status;
    if (body.status === "Collected" && food.quantity === 0) {
      food.status = "Completed";
    }
    addNotification(
      data,
      request.requester_id,
      `Food request ${body.status.toLowerCase()}`,
      `Your request for ${food.title} was ${body.status.toLowerCase()}.`,
    );
    saveData(data);
    return { message: `Request ${body.status.toLowerCase()} successfully` };
  }
  throw new Error("Unknown browser demo action.");
}
