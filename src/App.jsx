// import { useState } from 'react'
// import heroImg from './assets/hero.png'
// import reactLogo from './assets/react.svg'
// import viteLogo from './assets/vite.svg'
// import './App.css'

// function App() {
//   const [count, setCount] = useState(0)

//   return (
//     <>
//       <section id="center">
//         <div className="hero">
//           <img src={heroImg} className="base" width="170" height="179" alt="" />
//           <img src={reactLogo} className="framework" alt="React logo" />
//           <img src={viteLogo} className="vite" alt="Vite logo" />
//         </div>
//         <div>
//           <h1>Get started</h1>
//           <p>
//             Edit <code>src/App.jsx</code> and save to test <code>HMR</code>
//           </p>
//         </div>
//         <button
//           type="button"
//           className="counter"
//           onClick={() => setCount((count) => count + 1)}
//         >
//           Count is {count}
//         </button>
//       </section>

//       <div className="ticks"></div>

//       <section id="next-steps">
//         <div id="docs">
//           <svg className="icon" role="presentation" aria-hidden="true">
//             <use href="/icons.svg#documentation-icon"></use>
//           </svg>
//           <h2>Documentation</h2>
//           <p>Your questions, answered</p>
//           <ul>
//             <li>
//               <a href="https://vite.dev/" target="_blank">
//                 <img className="logo" src={viteLogo} alt="" />
//                 Explore Vite
//               </a>
//             </li>
//             <li>
//               <a href="https://react.dev/" target="_blank">
//                 <img className="button-icon" src={reactLogo} alt="" />
//                 Learn more
//               </a>
//             </li>
//           </ul>
//         </div>
//         <div id="social">
//           <svg className="icon" role="presentation" aria-hidden="true">
//             <use href="/icons.svg#social-icon"></use>
//           </svg>
//           <h2>Connect with us</h2>
//           <p>Join the Vite community</p>
//           <ul>
//             <li>
//               <a href="https://github.com/vitejs/vite" target="_blank">
//                 <svg
//                   className="button-icon"
//                   role="presentation"
//                   aria-hidden="true"
//                 >
//                   <use href="/icons.svg#github-icon"></use>
//                 </svg>
//                 GitHub
//               </a>
//             </li>
//             <li>
//               <a href="https://chat.vite.dev/" target="_blank">
//                 <svg
//                   className="button-icon"
//                   role="presentation"
//                   aria-hidden="true"
//                 >
//                   <use href="/icons.svg#discord-icon"></use>
//                 </svg>
//                 Discord
//               </a>
//             </li>
//             <li>
//               <a href="https://x.com/vite_js" target="_blank">
//                 <svg
//                   className="button-icon"
//                   role="presentation"
//                   aria-hidden="true"
//                 >
//                   <use href="/icons.svg#x-icon"></use>
//                 </svg>
//                 X.com
//               </a>
//             </li>
//             <li>
//               <a href="https://bsky.app/profile/vite.dev" target="_blank">
//                 <svg
//                   className="button-icon"
//                   role="presentation"
//                   aria-hidden="true"
//                 >
//                   <use href="/icons.svg#bluesky-icon"></use>
//                 </svg>
//                 Bluesky
//               </a>
//             </li>
//           </ul>
//         </div>
//       </section>

//       <div className="ticks"></div>
//       <section id="spacer"></section>
//     </>
//   )
// }

// export default App



import { useState } from "react";
import "./App.css";

const initialDonations = [
  {
    id: 1,
    food: "Cooked Rice & Dal",
    quantity: "25 meals",
    location: "Sikandra Rao",
    expiry: "Today, 8:00 PM",
    status: "Available",
  },
  {
    id: 2,
    food: "Vegetable Biryani",
    quantity: "15 meals",
    location: "Aligarh",
    expiry: "Today, 7:00 PM",
    status: "Matched",
  },
];

function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [donations, setDonations] = useState(initialDonations);
  const [notification, setNotification] = useState("");

  const [form, setForm] = useState({
    food: "",
    quantity: "",
    location: "",
    expiry: "",
  });

  const addDonation = (e) => {
    e.preventDefault();

    if (!form.food || !form.quantity || !form.location || !form.expiry) {
      setNotification("Please fill all donation details.");
      return;
    }

    const newDonation = {
      id: donations.length + 1,
      food: form.food,
      quantity: `${form.quantity} meals`,
      location: form.location,
      expiry: form.expiry,
      status: "Available",
    };

    setDonations([...donations, newDonation]);
    setForm({
      food: "",
      quantity: "",
      location: "",
      expiry: "",
    });

    setNotification(
      "Food donation added successfully. Smart matching is in progress."
    );

    setActivePage("tracking");
  };

  const matchDonation = (id) => {
    setDonations(
      donations.map((item) =>
        item.id === id ? { ...item, status: "Matched" } : item
      )
    );

    setNotification("Donation successfully matched with a recipient.");
  };

  const renderPage = () => {
    if (activePage === "dashboard") {
      return (
        <>
          <div className="welcome">
            <div>
              <p className="small-title">AI-DRIVEN FOOD WASTE REDUCTION</p>
              <h1>Smart Donation Dashboard</h1>
              <p>
                Reduce food waste by connecting surplus food with people and
                organizations in need.
              </p>
            </div>

            <button
              className="primary-btn"
              onClick={() => setActivePage("donate")}
            >
              + Donate Food
            </button>
          </div>

          <div className="stats">
            <div className="stat-card">
              <span>🍱</span>
              <h2>{donations.length}</h2>
              <p>Total Donations</p>
            </div>

            <div className="stat-card">
              <span>♻️</span>
              <h2>40</h2>
              <p>Meals Saved</p>
            </div>

            <div className="stat-card">
              <span>🤝</span>
              <h2>12</h2>
              <p>Successful Matches</p>
            </div>

            <div className="stat-card">
              <span>🌱</span>
              <h2>18 kg</h2>
              <p>Waste Reduced</p>
            </div>
          </div>

          <div className="grid">
            <div className="panel">
              <div className="panel-header">
                <h2>AI Surplus Prediction</h2>
                <span className="ai-badge">AI Powered</span>
              </div>

              <div className="prediction">
                <div className="circle">87%</div>
                <div>
                  <h3>High Surplus Probability</h3>
                  <p>
                    Based on current food availability and consumption
                    patterns.
                  </p>
                </div>
              </div>

              <div className="progress">
                <div style={{ width: "87%" }}></div>
              </div>

              <p className="hint">
                Recommended action: Donate surplus food within the next 3
                hours.
              </p>
            </div>

            <div className="panel">
              <div className="panel-header">
                <h2>Recent Notifications</h2>
              </div>

              <div className="notification">
                <span>🔔</span>
                <div>
                  <strong>New donation request</strong>
                  <p>5 km away from your current location.</p>
                </div>
              </div>

              <div className="notification">
                <span>🤝</span>
                <div>
                  <strong>Donation matched</strong>
                  <p>Vegetable Biryani matched with an NGO.</p>
                </div>
              </div>

              <div className="notification">
                <span>⏰</span>
                <div>
                  <strong>Expiry reminder</strong>
                  <p>Cooked food should be donated soon.</p>
                </div>
              </div>
            </div>
          </div>
        </>
      );
    }

    if (activePage === "donate") {
      return (
        <div className="form-panel">
          <div className="page-heading">
            <p className="small-title">FOOD DONATION</p>
            <h1>Donate Surplus Food</h1>
            <p>
              Enter the details of the available food so our system can find
              the most suitable recipient.
            </p>
          </div>

          <form onSubmit={addDonation}>
            <label>Food Type</label>
            <input
              type="text"
              placeholder="e.g. Rice, Dal, Biryani"
              value={form.food}
              onChange={(e) =>
                setForm({ ...form, food: e.target.value })
              }
            />

            <label>Quantity</label>
            <input
              type="number"
              placeholder="Number of meals"
              value={form.quantity}
              onChange={(e) =>
                setForm({ ...form, quantity: e.target.value })
              }
            />

            <label>Location</label>
            <input
              type="text"
              placeholder="Enter pickup location"
              value={form.location}
              onChange={(e) =>
                setForm({ ...form, location: e.target.value })
              }
            />

            <label>Expiry / Pickup Time</label>
            <input
              type="text"
              placeholder="e.g. Today, 8:00 PM"
              value={form.expiry}
              onChange={(e) =>
                setForm({ ...form, expiry: e.target.value })
              }
            />

            <button className="primary-btn full" type="submit">
              Submit Donation
            </button>
          </form>
        </div>
      );
    }

    if (activePage === "matching") {
      return (
        <>
          <div className="page-heading">
            <p className="small-title">AI MATCHING</p>
            <h1>Smart Donation Matching</h1>
            <p>
              The system identifies suitable recipients based on location,
              food type, quantity, and urgency.
            </p>
          </div>

          <div className="matching-list">
            {donations.map((item) => (
              <div className="match-card" key={item.id}>
                <div className="food-icon">🍲</div>

                <div className="match-info">
                  <h3>{item.food}</h3>
                  <p>{item.quantity}</p>
                  <p>📍 {item.location}</p>
                  <p>⏰ {item.expiry}</p>
                </div>

                <div className="match-right">
                  <span
                    className={
                      item.status === "Matched"
                        ? "status matched"
                        : "status available"
                    }
                  >
                    {item.status}
                  </span>

                  {item.status !== "Matched" && (
                    <button
                      className="secondary-btn"
                      onClick={() => matchDonation(item.id)}
                    >
                      Find Match
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      );
    }

    if (activePage === "tracking") {
      return (
        <>
          <div className="page-heading">
            <p className="small-title">DONATION MANAGEMENT</p>
            <h1>Donation Tracking</h1>
            <p>Track the status of your food donations.</p>
          </div>

          <div className="tracking-table">
            <div className="table-header">
              <span>Food</span>
              <span>Quantity</span>
              <span>Location</span>
              <span>Expiry</span>
              <span>Status</span>
            </div>

            {donations.map((item) => (
              <div className="table-row" key={item.id}>
                <strong>{item.food}</strong>
                <span>{item.quantity}</span>
                <span>{item.location}</span>
                <span>{item.expiry}</span>
                <span
                  className={
                    item.status === "Matched"
                      ? "status matched"
                      : "status available"
                  }
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </>
      );
    }

    if (activePage === "notifications") {
      return (
        <>
          <div className="page-heading">
            <p className="small-title">REAL-TIME UPDATES</p>
            <h1>Notifications</h1>
            <p>Important updates related to food donations.</p>
          </div>

          <div className="notification-list">
            <div className="big-notification">
              <span>🤝</span>
              <div>
                <h3>Donation Matching Alert</h3>
                <p>
                  Your surplus food can be matched with a nearby recipient.
                </p>
              </div>
            </div>

            <div className="big-notification">
              <span>⏰</span>
              <div>
                <h3>Food Expiry Reminder</h3>
                <p>
                  Some donated food is approaching its expiry time.
                </p>
              </div>
            </div>

            <div className="big-notification">
              <span>🌱</span>
              <div>
                <h3>Sustainability Update</h3>
                <p>
                  Your donations are helping reduce food waste and support
                  sustainable consumption.
                </p>
              </div>
            </div>
          </div>
        </>
      );
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon">♻</div>
          <div>
            <strong>FoodShare AI</strong>
            <small>Smart Donation Platform</small>
          </div>
        </div>

        <nav>
          <button
            className={activePage === "dashboard" ? "active" : ""}
            onClick={() => setActivePage("dashboard")}
          >
            🏠 Dashboard
          </button>

          <button
            className={activePage === "donate" ? "active" : ""}
            onClick={() => setActivePage("donate")}
          >
            🍱 Donate Food
          </button>

          <button
            className={activePage === "matching" ? "active" : ""}
            onClick={() => setActivePage("matching")}
          >
            🤝 Smart Matching
          </button>

          <button
            className={activePage === "tracking" ? "active" : ""}
            onClick={() => setActivePage("tracking")}
          >
            📊 Track Donations
          </button>

          <button
            className={activePage === "notifications" ? "active" : ""}
            onClick={() => setActivePage("notifications")}
          >
            🔔 Notifications
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="profile">
            <div className="avatar">U</div>
            <div>
              <strong>Demo User</strong>
              <small>Food Donor</small>
            </div>
          </div>
        </div>
      </aside>

      <main>
        <header>
          <div>
            <h2>Food Waste Reduction Platform</h2>
            <p>AI-powered food donation management</p>
          </div>

          <div className="header-right">
            <span className="online">● System Online</span>
            <div className="header-avatar">U</div>
          </div>
        </header>

        <section className="content">
          {notification && (
            <div className="toast" onClick={() => setNotification("")}>
              ✓ {notification}
            </div>
          )}

          {renderPage()}
        </section>
      </main>
    </div>
  );
}

export default App;