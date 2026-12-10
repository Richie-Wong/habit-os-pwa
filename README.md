# Habit OS PWA

A lightweight, offline-first Progressive Web App shell for personal Habit OS & Gym Analytics.

## Architecture
- **100% Static Public Shell**: Contains zero personal data, zero API URLs, and zero credentials.
- **Private Backend**: Connects to your own token-protected Google Apps Script JSON endpoint configured locally in browser `localStorage`.
- **Offline-First Sync Queue**: Caches dashboard state locally and queues offline entries (daily logs, InBody, system config), automatically syncing and clearing the queue once back online.

## iPhone Setup
1. Open the GitHub Pages URL in Safari on iPhone.
2. Tap **Share** → **Add to Home Screen**.
3. Open **Habit OS** from your Home Screen and enter your personal API URL and API Key once.
