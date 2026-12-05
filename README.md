# FoodShare AI

FoodShare AI is a browser-only React demo. It opens directly in donor mode and
also offers recipient and NGO guest modes. Visitors can publish food, match
nearby donations and recipients, track requests, and view notifications without
creating an account or configuring a backend.

The demo stores profiles, listings, requests, and notifications in that
browser's local storage. Data is **not shared between different devices or
visitors** and clearing browser storage resets the demo.
Publishing a donation adds a confirmation for the donor and alerts recipient
and NGO profiles in this browser; opening the notification panel refreshes it.

The Random Forest runs in the browser using the exported model at
`public/surplus-model.json`. It classifies inventory `Waste_Level` (Low /
Medium / High) from the cited synthetic dataset. It does not predict donated
meals and is not validated on real donation records. Dataset source and license
are recorded in `backend/data/README.md`.

## Run locally on Windows

```powershell
npm ci
npm run dev
```

No database, API service, `.env`, or account setup is required.

## Validation and model export

```powershell
npm test
npm run lint
npm run build
```

To retrain the browser model from the cited dataset:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m scripts.export_browser_model
```

The model's reported metrics use a held-out split of the synthetic dataset;
they are not real-world performance claims.

## Deploy and share

Pushing to `main` builds and publishes the static app to GitHub Pages. Share the
Pages URL with group members; each visitor can explore the app at any time, but
their saved demo data remains only in their own browser.

The revised presentation is included at
[`docs/FoodShare_AI_Final_Presentation.pptx`](docs/FoodShare_AI_Final_Presentation.pptx).
