import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import "./App.css";

const foodCategories = [
  "Cooked Food",
  "Fruits",
  "Vegetables",
  "Bakery",
  "Dairy",
  "Packaged Food",
  "Other",
];

const predictionDefaults = {
  Business_Type: "Restaurant",
  Food_Category: "Prepared Food",
  Purchase_Quantity: "120",
  Units_Sold: "75",
  Remaining_Stock: "45",
  Shelf_Life_Days: "2",
  Storage_Temperature: "20",
  Daily_Demand: "85",
  Promotion: "No",
  Weather: "Cloudy",
};

function getStoredAuth() {
  try {
    return JSON.parse(localStorage.getItem("foodshare-auth") || "null");
  } catch {
    localStorage.removeItem("foodshare-auth");
    return null;
  }
}

function AuthForm({ onSuccess, onError }) {
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "donor",
    city: "",
    latitude: "",
    longitude: "",
    capacity: "100",
    pickup_eta_minutes: "30",
    food_preferences: [],
  });

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    onError("");
    try {
      const payload =
        mode === "register"
          ? {
              ...form,
              latitude: Number(form.latitude),
              longitude: Number(form.longitude),
              capacity: Number(form.capacity),
              pickup_eta_minutes: Number(form.pickup_eta_minutes),
            }
          : { email: form.email, password: form.password };
      const result = await apiRequest(
        mode === "register" ? "/api/auth/register" : "/api/auth/login",
        { method: "POST", body: payload },
      );
      onSuccess({ token: result.token, user: result.user });
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark">♻</div>
        <p className="eyebrow">FOOD WASTE REDUCTION</p>
        <h1>FoodShare AI</h1>
        <p className="muted">
          Connect food donors with NGOs and recipients.
        </p>
        <div className="auth-tabs" role="tablist" aria-label="Account action">
          <button
            className={mode === "login" ? "selected" : ""}
            onClick={() => setMode("login")}
            type="button"
          >
            Log in
          </button>
          <button
            className={mode === "register" ? "selected" : ""}
            onClick={() => setMode("register")}
            type="button"
          >
            Create account
          </button>
        </div>
        <form className="stack-form" onSubmit={submit}>
          {mode === "register" && (
            <>
              <label>
                Name
                <input
                  autoComplete="name"
                  required
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                />
              </label>
              <label>
                Account type
                <select
                  value={form.role}
                  onChange={(event) => update("role", event.target.value)}
                >
                  <option value="donor">Food donor</option>
                  <option value="recipient">Recipient</option>
                  <option value="ngo">NGO</option>
                </select>
              </label>
              <label>
                City
                <input
                  required
                  value={form.city}
                  onChange={(event) => update("city", event.target.value)}
                />
              </label>
              <div className="form-grid">
                <label>
                  Latitude
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.latitude}
                    onChange={(event) => update("latitude", event.target.value)}
                  />
                </label>
                <label>
                  Longitude
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.longitude}
                    onChange={(event) => update("longitude", event.target.value)}
                  />
                </label>
              </div>
              {form.role !== "donor" && (
                <>
                  <div className="form-grid">
                    <label>
                      Capacity (same unit as donation)
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={form.capacity}
                        onChange={(event) => update("capacity", event.target.value)}
                      />
                    </label>
                    <label>
                      Pickup time (minutes)
                      <input
                        type="number"
                        min="0"
                        value={form.pickup_eta_minutes}
                        onChange={(event) =>
                          update("pickup_eta_minutes", event.target.value)
                        }
                      />
                    </label>
                  </div>
                  <label>
                    Food preferences
                    <select
                      multiple
                      value={form.food_preferences}
                      onChange={(event) =>
                        update(
                          "food_preferences",
                          Array.from(event.target.selectedOptions, (option) => option.value),
                        )
                      }
                    >
                      {foodCategories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                    <small className="field-note">
                      Leave all unselected to consider every food category.
                    </small>
                  </label>
                </>
              )}
            </>
          )}
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength="8"
              required
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
            />
          </label>
          <button className="button primary full-width" disabled={busy}>
            {busy ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>
        <p className="data-notice">
          Risk estimates use a public synthetic inventory dataset and are not
          validated meal-surplus forecasts.
        </p>
      </section>
    </main>
  );
}

function PredictionPanel({ token }) {
  const [form, setForm] = useState(predictionDefaults);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function predict(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...form,
        Purchase_Quantity: Number(form.Purchase_Quantity),
        Units_Sold: Number(form.Units_Sold),
        Remaining_Stock: Number(form.Remaining_Stock),
        Shelf_Life_Days: Number(form.Shelf_Life_Days),
        Storage_Temperature: Number(form.Storage_Temperature),
        Daily_Demand: Number(form.Daily_Demand),
      };
      setResult(await apiRequest("/api/predictions/surplus-risk", {
        method: "POST",
        token,
        body: payload,
      }));
    } catch (requestError) {
      setError(requestError.message);
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  const setField = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const numericFields = [
    ["Purchase_Quantity", "Purchased quantity"],
    ["Units_Sold", "Units sold"],
    ["Remaining_Stock", "Remaining stock"],
    ["Shelf_Life_Days", "Shelf life (days)"],
    ["Storage_Temperature", "Storage temperature (°C)"],
    ["Daily_Demand", "Daily demand"],
  ];

  return (
    <section className="panel prediction-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">MACHINE-LEARNING DEMO</p>
          <h2>Synthetic inventory waste-risk classification</h2>
        </div>
        <span className="tag">Random Forest</span>
      </div>
      <p className="muted">
        Estimates Low, Medium, or High waste level using inventory and weather
        fields from the cited synthetic dataset.
      </p>
      <form className="prediction-form" onSubmit={predict}>
        <label>
          Business type
          <select
            value={form.Business_Type}
            onChange={(event) => setField("Business_Type", event.target.value)}
          >
            {["Restaurant", "Supermarket", "Cafeteria", "Cloud Kitchen"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Food category
          <select
            value={form.Food_Category}
            onChange={(event) => setField("Food_Category", event.target.value)}
          >
            {["Fruits", "Vegetables", "Dairy", "Bakery", "Meat", "Prepared Food"].map(
              (item) => <option key={item}>{item}</option>,
            )}
          </select>
        </label>
        {numericFields.map(([key, title]) => (
          <label key={key}>
            {title}
            <input
              required
              type="number"
              min={key === "Storage_Temperature" ? undefined : "0"}
              step="any"
              value={form[key]}
              onChange={(event) => setField(key, event.target.value)}
            />
          </label>
        ))}
        <label>
          Promotion
          <select
            value={form.Promotion}
            onChange={(event) => setField("Promotion", event.target.value)}
          >
            <option>No</option>
            <option>Yes</option>
          </select>
        </label>
        <label>
          Weather
          <select
            value={form.Weather}
            onChange={(event) => setField("Weather", event.target.value)}
          >
            {["Sunny", "Rainy", "Cloudy", "Hot"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <button className="button primary" disabled={busy}>
          {busy ? "Calculating..." : "Estimate waste level"}
        </button>
      </form>
      {error && <p className="inline-error">{error}</p>}
      {result && (
        <div className="prediction-result" aria-live="polite">
          <span className={`risk-badge risk-${result.waste_level.toLowerCase()}`}>
            {result.waste_level} waste level
          </span>
          <p>
            Held-out accuracy: {(result.metrics.accuracy * 100).toFixed(1)}% ·
            Macro F1: {result.metrics.macro_f1.toFixed(3)} ·
            {result.metrics.test_records} synthetic test records
          </p>
          <small>{result.notice}</small>
        </div>
      )}
    </section>
  );
}

function App() {
  const [auth, setAuth] = useState(getStoredAuth);
  const [user, setUser] = useState(auth?.user || null);
  const [page, setPage] = useState("dashboard");
  const [stats, setStats] = useState(null);
  const [foods, setFoods] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [requests, setRequests] = useState([]);
  const [matches, setMatches] = useState([]);
  const [selectedFood, setSelectedFood] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [donation, setDonation] = useState({
    title: "",
    description: "",
    category: "Cooked Food",
    quantity: "",
    unit: "servings",
    expiry_date: "",
    pickup_address: "",
    city: "",
    latitude: "",
    longitude: "",
  });

  const token = auth?.token;
  function setAuthenticated(value) {
    localStorage.setItem("foodshare-auth", JSON.stringify(value));
    setAuth(value);
    setUser(value.user);
    setError("");
  }

  const logout = useCallback(() => {
    localStorage.removeItem("foodshare-auth");
    setAuth(null);
    setUser(null);
    setStats(null);
    setFoods([]);
    setNotifications([]);
    setRequests([]);
    setMatches([]);
    setError("");
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [dashboard, foodResult, notificationResult] = await Promise.all([
        apiRequest("/api/analytics/dashboard", { token }),
        apiRequest(user?.role === "donor" ? "/api/foods/mine" : "/api/foods", {
          token,
        }),
        apiRequest("/api/notifications", { token }),
      ]);
      setStats(dashboard);
      setFoods(foodResult.foods);
      setNotifications(notificationResult.notifications);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiRequest("/api/auth/me", { token })
      .then(({ user: currentUser }) => {
        if (active) {
          setUser(currentUser);
          setAuth((current) => ({ ...current, user: currentUser }));
        }
      })
      .catch(() => {
        if (active) logout();
      });
    return () => {
      active = false;
    };
  }, [token, logout]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const rolePath = user?.role === "donor" ? "/api/foods/mine" : "/api/foods";
    Promise.all([
      apiRequest("/api/analytics/dashboard", { token }),
      apiRequest(rolePath, { token }),
      apiRequest("/api/notifications", { token }),
    ])
      .then(([dashboard, foodResult, notificationResult]) => {
        if (!active) return;
        setStats(dashboard);
        setFoods(foodResult.foods);
        setNotifications(notificationResult.notifications);
        setError("");
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [token, user?.role]);

  async function loadTracking() {
    setError("");
    try {
      const endpoint =
        user.role === "donor" || user.role === "ngo"
          ? "/api/requests/received"
          : "/api/requests/mine";
      const result = await apiRequest(endpoint, { token });
      setRequests(result.requests);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function loadMatches(foodId = "") {
    setError("");
    setSelectedFood(foodId);
    try {
      const query = foodId ? `?food_id=${encodeURIComponent(foodId)}` : "";
      const result = await apiRequest(`/api/matches${query}`, { token });
      setMatches(result.matches);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function submitDonation(event) {
    event.preventDefault();
    setError("");
    try {
      await apiRequest("/api/foods", {
        method: "POST",
        token,
        body: {
          ...donation,
          quantity: Number(donation.quantity),
          latitude: Number(donation.latitude),
          longitude: Number(donation.longitude),
          expiry_date: new Date(donation.expiry_date).toISOString(),
        },
      });
      setNotice("Donation published.");
      setDonation({
        title: "",
        description: "",
        category: "Cooked Food",
        quantity: "",
        unit: "servings",
        expiry_date: "",
        pickup_address: "",
        city: "",
        latitude: "",
        longitude: "",
      });
      await refresh();
      setPage("tracking");
      await loadTracking();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function submitRequest(food, quantity = food.quantity) {
    setError("");
    try {
      await apiRequest("/api/requests", {
        method: "POST",
        token,
        body: { food_id: food._id, quantity: Math.min(quantity, user.capacity) },
      });
      setNotice(`Request sent for ${food.title}.`);
      await refresh();
      await loadTracking();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function updateRequest(requestId, status) {
    setError("");
    try {
      await apiRequest(`/api/requests/${requestId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      setNotice(`Request ${status.toLowerCase()}.`);
      await loadTracking();
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function showPage(nextPage) {
    setPage(nextPage);
    setError("");
    setMatches([]);
    if (nextPage === "tracking") await loadTracking();
    if (nextPage === "matching" && user.role !== "donor") await loadMatches();
  }

  if (!auth?.token) {
    return <AuthForm onSuccess={setAuthenticated} onError={setError} />;
  }

  const navItems = [
    ["dashboard", "Overview", "⌂"],
    ["donate", "Donate food", "+"],
    ["matching", "Smart matching", "↔"],
    ["tracking", "Track donations", "▤"],
    ["notifications", "Notifications", "♧"],
  ].filter(([id]) => id !== "donate" || user.role === "donor");

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#dashboard" onClick={() => showPage("dashboard")}>
          <span className="brand-mark">♻</span>
          <span>
            <strong>FoodShare AI</strong>
            <small>Donation platform</small>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(([id, label, icon]) => (
            <button
              key={id}
              className={page === id ? "nav-link active" : "nav-link"}
              onClick={() => showPage(id)}
            >
              <span className="nav-icon" aria-hidden="true">{icon}</span>
              {label}
              {id === "notifications" && notifications.length > 0 && (
                <span className="nav-count">{notifications.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="avatar">{user?.name?.slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>{user?.name}</strong>
              <small>{user?.role}</small>
            </span>
          </div>
          <button className="logout-button" onClick={logout}>Log out</button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">FOOD WASTE REDUCTION PLATFORM</p>
            <h1>{navItems.find(([id]) => id === page)?.[1]}</h1>
          </div>
          <div className="topbar-user">
            <span className="status-dot" />
            Account active
            <span className="avatar small">{user?.name?.slice(0, 1).toUpperCase()}</span>
          </div>
        </header>

        <div className="page-content">
          {notice && (
            <div className="notice success" role="status">
              {notice}
              <button onClick={() => setNotice("")} aria-label="Dismiss message">×</button>
            </div>
          )}
          {error && (
            <div className="notice error" role="alert">
              {error}
              <button onClick={() => setError("")} aria-label="Dismiss error">×</button>
            </div>
          )}
          {loading && <p className="loading-note">Loading saved project data...</p>}

          {page === "dashboard" && (
            <>
              <section className="welcome-card">
                <div>
                  <p className="eyebrow">COMMUNITY FOOD SHARING</p>
                  <h2>Make surplus food count.</h2>
                  <p>
                    Publish available food, find suitable recipients, and track
                    requests from one place.
                  </p>
                </div>
                <button className="button light" onClick={() => showPage("donate")}>
                  + List a donation
                </button>
              </section>
              <section className="stats-grid" aria-label="Donation statistics">
                <StatCard label="Total listings" value={stats?.total_listings ?? "—"} icon="▣" />
                <StatCard label="Available now" value={stats?.available_listings ?? "—"} icon="◷" />
                <StatCard label="Successful requests" value={stats?.successful_requests ?? "—"} icon="↗" />
                <StatCard label="Quantity approved" value={stats?.approved_quantity ?? "—"} icon="♧" />
              </section>
              <PredictionPanel token={token} />
            </>
          )}

          {page === "donate" && (
            <section className="panel form-panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">FOOD DONATION</p>
                  <h2>Publish available food</h2>
                </div>
              </div>
              <form className="form-grid donation-form" onSubmit={submitDonation}>
                <label>
                  Food name
                  <input
                    required
                    maxLength="120"
                    value={donation.title}
                    onChange={(event) =>
                      setDonation({ ...donation, title: event.target.value })
                    }
                  />
                </label>
                <label>
                  Food category
                  <select
                    value={donation.category}
                    onChange={(event) =>
                      setDonation({ ...donation, category: event.target.value })
                    }
                  >
                    {foodCategories.map((category) => <option key={category}>{category}</option>)}
                  </select>
                </label>
                <label>
                  Quantity
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="any"
                    value={donation.quantity}
                    onChange={(event) =>
                      setDonation({ ...donation, quantity: event.target.value })
                    }
                  />
                </label>
                <label>
                  Unit
                  <select
                    value={donation.unit}
                    onChange={(event) =>
                      setDonation({ ...donation, unit: event.target.value })
                    }
                  >
                    {["servings", "kg", "grams", "litres", "packets"].map((unit) => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Expiry / pickup deadline
                  <input
                    required
                    type="datetime-local"
                    value={donation.expiry_date}
                    onChange={(event) =>
                      setDonation({ ...donation, expiry_date: event.target.value })
                    }
                  />
                </label>
                <label>
                  City
                  <input
                    required
                    value={donation.city}
                    onChange={(event) =>
                      setDonation({ ...donation, city: event.target.value })
                    }
                  />
                </label>
                <label className="wide">
                  Pickup address
                  <input
                    required
                    maxLength="300"
                    value={donation.pickup_address}
                    onChange={(event) =>
                      setDonation({ ...donation, pickup_address: event.target.value })
                    }
                  />
                </label>
                <label>
                  Latitude
                  <input
                    required
                    type="number"
                    step="any"
                    value={donation.latitude}
                    onChange={(event) =>
                      setDonation({ ...donation, latitude: event.target.value })
                    }
                  />
                </label>
                <label>
                  Longitude
                  <input
                    required
                    type="number"
                    step="any"
                    value={donation.longitude}
                    onChange={(event) =>
                      setDonation({ ...donation, longitude: event.target.value })
                    }
                  />
                </label>
                <label className="wide">
                  Notes (optional)
                  <textarea
                    rows="3"
                    maxLength="1000"
                    value={donation.description}
                    onChange={(event) =>
                      setDonation({ ...donation, description: event.target.value })
                    }
                  />
                </label>
                <div className="wide form-actions">
                  <button className="button primary">Publish donation</button>
                </div>
              </form>
            </section>
          )}

          {page === "matching" && (
            <section className="panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">WEIGHTED RECIPIENT RANKING</p>
                  <h2>{user.role === "donor" ? "Find a recipient" : "Food near you"}</h2>
                </div>
                <p className="score-legend">Distance 50% · Capacity 30% · Food type 20%</p>
              </div>
              {user.role === "donor" ? (
                <div className="listing-list">
                  {foods.length === 0 && <EmptyState text="No active food listings to match." />}
                  {foods.map((food) => (
                    <article className="listing-row" key={food._id}>
                      <FoodSummary food={food} />
                      <button
                        className="button secondary"
                        onClick={() => loadMatches(food._id)}
                      >
                        Rank recipients
                      </button>
                    </article>
                  ))}
                  {matches.length > 0 && (
                    <MatchResults matches={matches} selectedFood={selectedFood} donor />
                  )}
                  {selectedFood && matches.length === 0 && (
                    <EmptyState text="No eligible recipients can pick up before expiry." />
                  )}
                </div>
              ) : (
                <div className="listing-list">
                  {matches.length === 0 && (
                    <EmptyState text="No eligible donations match your location, capacity, and pickup time." />
                  )}
                  {matches.map((match) => (
                    <article className="listing-row" key={match.food._id}>
                      <FoodSummary food={match.food} />
                      <div className="match-meta">
                        <span className="match-score">{match.score}% match</span>
                        <small>{match.distance_km} km · {match.hours_left} h left</small>
                      </div>
                      <button
                        className="button primary"
                        onClick={() => submitRequest(match.food)}
                      >
                        Request food
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {page === "tracking" && (
            <section className="panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">DONATION MANAGEMENT</p>
                  <h2>Requests and donation status</h2>
                </div>
                <button className="button secondary" onClick={loadTracking}>Refresh</button>
              </div>
              {(user.role === "donor" || user.role === "ngo") && (
                <div className="tracking-list">
                  <h3>Your food listings</h3>
                  {foods.map((food) => (
                    <article className="tracking-row" key={food._id}>
                      <FoodSummary food={food} />
                      <span className={`status-pill status-${food.status.toLowerCase().replaceAll(" ", "-")}`}>
                        {food.status}
                      </span>
                    </article>
                  ))}
                </div>
              )}
              <div className="tracking-list">
                <h3>{user.role === "donor" || user.role === "ngo" ? "Received requests" : "Your requests"}</h3>
                {requests.length === 0 && <EmptyState text="No requests to display yet." />}
                {requests.map((item) => (
                  <article className="request-card" key={item._id}>
                    <FoodSummary food={item.food || { title: "Food listing unavailable" }} />
                    <div className="request-details">
                      <span>{item.quantity} requested</span>
                      <span className={`status-pill status-${item.status.toLowerCase()}`}>
                        {item.status}
                      </span>
                      {item.requester?.name && <small>From {item.requester.name}</small>}
                    </div>
                    {(user.role === "donor" || user.role === "ngo") &&
                      item.status === "Pending" && (
                        <div className="row-actions">
                          <button
                            className="button primary"
                            onClick={() => updateRequest(item._id, "Approved")}
                          >
                            Approve
                          </button>
                          <button
                            className="button secondary"
                            onClick={() => updateRequest(item._id, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    {(user.role === "donor" || user.role === "ngo") &&
                      item.status === "Approved" && (
                        <button
                          className="button secondary"
                          onClick={() => updateRequest(item._id, "Collected")}
                        >
                          Mark collected
                        </button>
                      )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {page === "notifications" && (
            <section className="panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">IN-APP UPDATES</p>
                  <h2>Notifications</h2>
                </div>
                <button
                  className="button secondary"
                  onClick={() => apiRequest("/api/notifications", { token })
                    .then((result) => setNotifications(result.notifications))
                    .catch((requestError) => setError(requestError.message))}
                >
                  Refresh
                </button>
              </div>
              <div className="notification-list">
                {notifications.length === 0 && <EmptyState text="No notifications yet." />}
                {notifications.map((item) => (
                  <article className="notification-card" key={item._id}>
                    <span className="notification-icon">♧</span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.message}</p>
                      <small>{new Date(item.created_at).toLocaleString()}</small>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <article className="stat-card">
      <span className="stat-icon">{icon}</span>
      <p>{label}</p>
      <strong>{value}</strong>
    </article>
  );
}

function FoodSummary({ food }) {
  return (
    <div className="food-summary">
      <span className="food-symbol">♧</span>
      <div>
        <strong>{food.title}</strong>
        <p>
          {food.quantity} {food.unit} · {food.category}
        </p>
        <small>{food.city || food.pickup_address}</small>
      </div>
    </div>
  );
}

function MatchResults({ matches, donor }) {
  return (
    <div className="match-results">
      <h3>Ranked recipients</h3>
      {matches.map((match) => (
        <article className="match-result-row" key={match.recipient.id}>
          <div>
            <strong>{match.recipient.name}</strong>
            <p>{match.recipient.role} · {match.recipient.city}</p>
            <small>
              {match.distance_km} km · {match.capacity_fit}% capacity fit ·{" "}
              {match.food_match ? "food type match" : "food type not preferred"}
            </small>
          </div>
          <span className="match-score">{match.score}%</span>
        </article>
      ))}
      {donor && matches.length === 0 && <EmptyState text="No eligible recipients." />}
    </div>
  );
}

function EmptyState({ text }) {
  return <p className="empty-state">{text}</p>;
}

export default App;
