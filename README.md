# Life Hub

Money, notes, tasks and trips in one phone-first app. It works offline, installs to your Home Screen, and keeps every byte on your own device. All amounts are in Indian rupees (₹).

No server of its own and no tracking. Sync between your devices is optional.

<p>
  <img src="docs/screenshots/home.png" width="240" alt="Home: money left today, tasks due and the next trip booking">
  <img src="docs/screenshots/money.png" width="240" alt="Money: daily limit and spending by week and day">
  <img src="docs/screenshots/analytics.png" width="240" alt="Spending analytics with trend line and category chart">
</p>

## Features

### Sync across laptop and phone
- Optional, through a private Gist in your own GitHub account
- Encrypted on your device before upload

### Money
- An optional daily spending limit: pick your own dates and it recalculates from what is left
- Week → day → spend breakdown, search and category filters
- Trend and category charts
- Copy a spending report or send it on WhatsApp
- Flexible CSV import with column matching, preview and duplicate detection

### Quick capture, notes and inbox
- One button to jot anything down; `250 lunch` is recognised as an expense
- Inbox to sort captures into notes, tasks or expenses later
- Notes with simple Markdown, checklists, tags, pinning, archive and templates
- Daily journal and reusable snippets (copy or open in mail)
- Voice input where the browser supports it

### Tasks
- Today, Upcoming, Waiting and Someday views
- Type naturally: dates, priority, `#tags` and `@people`
- Weekly review on Sundays

### Trips
- Day-by-day places: paste a Google Maps link, tap **Go**, tick it off when visited
- Today's places shown on the home screen while you travel
- Packing lists and bookings
- Each trip has its own money: add to it, spend from it, and see what you can spend per day
- Foreign currency entries with a rupee value

<p>
  <img src="docs/screenshots/notes.png" width="240" alt="Notes list with pinned notes, tags and snippets">
  <img src="docs/screenshots/tasks.png" width="240" alt="Today's tasks with overdue and scheduled items">
  <img src="docs/screenshots/capture.png" width="240" alt="Quick capture suggesting an expense">
</p>
<p>
  <img src="docs/screenshots/trips.png" width="240" alt="Trips list">
  <img src="docs/screenshots/itinerary.png" width="240" alt="Trip itinerary by day">
  <img src="docs/screenshots/trip-money.png" width="240" alt="Trip money with per-day amount">
  <img src="docs/screenshots/dark.png" width="240" alt="Home in dark theme">
</p>

It also works on a laptop screen:

<img src="docs/screenshots/desktop.png" width="720" alt="Life Hub in a desktop browser">

Screenshots use made-up sample data. The app itself starts empty.

## Light by design

- Static files only, so hosting it on Vercel is just file serving
- Screens load on demand; the first load is about 135 KB of compressed JavaScript
- Charts, Markdown and CSV handling are small in-house modules, not large libraries
- After the first visit it opens with no network

## Run it

Needs a current [Node.js](https://nodejs.org) LTS.

```bash
npm install
npm run dev       # local development
npm run build     # type check and production build
npm run preview   # serve the production build
```

## Test it

```bash
npm test          # money, CSV and app logic
npm run lint
npm run build && npm run e2e   # browser, offline and accessibility tests
npm run build && npm run shots # regenerate the screenshots
```

The browser tests use the installed Microsoft Edge. Set `PW_CHANNEL=chrome` to use Chrome.

## Deploy to Vercel

1. Push this repository to GitHub.
2. On [vercel.com](https://vercel.com): **Add New → Project → Import** the repository.
3. Keep the detected settings (framework: Vite) and press **Deploy**.

No environment variables are needed.

## Add it to your phone

- **iPhone:** open the site in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → ⋮ → **Install app**.

Install first, then add your data. On iPhone the Home Screen app has its own storage, separate from Safari.

## Your data and backups

Everything is stored in your browser (IndexedDB) on that one device. Clearing site data or losing the device loses it unless you have turned on sync or saved a backup.

- **Settings → Export everything (JSON)** saves a full backup.
- **Settings → Import backup or CSV** restores it on any device.
- CSV export is available for each module.
- Data is tied to the site address, so keep using the same URL.

The optional PIN lock keeps casual snoopers out. It does not encrypt the data.

## Sync your laptop and phone

Do this once on each device:

1. Open the app → **Settings → Sync between devices → Create the token on GitHub**.
2. On GitHub, keep only the **gist** permission ticked, create the token and copy it.
3. Paste the token, choose a passphrase (8 or more characters) and press **Turn on sync**.

Use the same passphrase on both devices. The app then syncs when you open it, after each change and every minute while open.

- The newest change to an item wins. Deletions carry over.
- Money entries, notes, tasks, trips, your name and the daily limit sync. Theme and PIN stay on each device.
- The token and passphrase are saved on the device. A gist token can read and change all your gists, so revoke it on GitHub if a device is lost.
- If you forget the passphrase, turn sync off, delete the "Life Hub sync" gist on GitHub and turn sync on again.
- **Reset app** clears only that device and turns its sync off.

## Project layout

```
src/lib       pure logic: money, dates, CSV, parsing
src/db        the only code that touches storage, plus backup and restore
src/app       shell, routing, quick capture, search
src/modules   home, money, notes, tasks, trips, settings
tests, e2e    unit and browser tests
```

Design choices are recorded in [DECISIONS.md](DECISIONS.md).

Built with React, TypeScript, Vite, Tailwind CSS and Dexie.

---

Made by Krrish.
