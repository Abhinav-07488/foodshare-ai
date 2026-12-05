# FoodShare AI

FoodShare AI is a React dashboard backed by a Flask REST API and MongoDB. Donors
can publish food donations; NGOs and recipients can find eligible listings,
submit requests, and track their status. The API ranks possible matches using
Haversine distance, recipient capacity, and food-category preference. Pickups
whose stated ETA is later than the food expiry are excluded.

The app opens directly in an anonymous donor guest session; no email,
password, login, or account creation is required. A browser keeps its guest
session for up to 30 days, after which MongoDB removes the guest record.

The Random Forest module is a clearly identified **synthetic-data demo**. It
classifies inventory `Waste_Level` (Low / Medium / High) using the fields in
`backend/data/food_waste_dataset.csv`. It does not predict donated meals and is
not validated on real donation records. The dataset source and license are
recorded in `backend/data/README.md`.

## Run locally on Windows

1. Install frontend dependencies:

   ```powershell
   npm ci
   ```

2. Create and configure the backend environment:

   ```powershell
   Copy-Item .env.example .env
   ```

   Set `MONGO_URI` to a MongoDB database URI that includes a database name.
   Replace `JWT_SECRET` with a long random secret. `.env` is ignored by Git.

3. Install Python dependencies and start the API:

   ```powershell
   py -3.11 -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   .\.venv\Scripts\python.exe -m backend.app
   ```

4. In a second terminal, start the React app:

   ```powershell
   npm run dev
   ```

The UI expects the API at `http://localhost:5000` in development. Its API health
endpoint is `http://localhost:5000/api/health`.

## Data and matching notes

- Matching weights are 50% distance, 30% capacity fit, and 20% category match.
- Proximity is scored as `100 / (1 + distance in km)` before applying the
  50% distance weight.
- Distance is calculated from donor and recipient coordinates with the
  Haversine formula. Recipient pickup ETA is checked against the expiry time.
- Matching uses recipient profiles stored in MongoDB; the UI starts in donor
  guest mode and does not ask visitors to create an account.
- Dashboard statistics, listings, requests, and in-app notifications are read
  from MongoDB; the UI does not seed fake donation records.
- ML validation metrics are computed on a held-out split of the cited synthetic
  dataset. They are not real-world performance claims.

## Deploy

The GitHub Actions workflow publishes the frontend to GitHub Pages. GitHub
repository variable `VITE_API_URL` must be set to the deployed Flask API URL.
`backend/render.yaml` defines the Flask service for Render; configure its
`MONGO_URI` and `CLIENT_URL` environment variables in Render. For `CLIENT_URL`,
use the exact Pages origin, for example `https://<owner>.github.io`.

The frontend cannot provide API functionality on GitHub Pages by itself; the
Flask service and MongoDB Atlas must also be configured and reachable.
