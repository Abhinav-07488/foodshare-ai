# FoodShare AI

A React and Vite food donation dashboard. The current browser app uses demo data and in-memory interactions; it does not yet connect to a live AI provider or database.

## Run locally

```sh
npm ci
npm run dev
```

## Deploy to GitHub Pages

The `Deploy to GitHub Pages` workflow builds the app and publishes it whenever changes are pushed to `main`. It expects the repository name to be `foodshare-ai`. In the repository settings, enable Pages with **GitHub Actions** as the build and deployment source.

The Pages build is a static frontend. Keep API keys and `.env` files out of the repository; `.env` files are ignored by Git.
