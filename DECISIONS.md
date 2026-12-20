# Decisions

Short record of choices made while building Life Hub, and why.

## Architecture

- **Frontend only.** Static site, no backend, login, API routes or environment variables.
- **Sync without a server.** An optional private Gist in the user's GitHub account holds one encrypted copy (gzip, then AES-GCM with a PBKDF2 key from a passphrase). Rows merge by id, newest change wins; permanent deletions are remembered by id. It needs no service beyond GitHub, at the cost of creating a token on each device. The sync code is downloaded only when sync is on.
- **Storage.** Dexie over IndexedDB, accessed only through `src/db`. Rows are cached in memory and read with `useSyncExternalStore`; `BroadcastChannel` keeps open tabs in step. If IndexedDB is unavailable the app runs from memory.
- **Deletes are soft.** Items stay in Trash for 30 days.
- **Own service worker.** Generated at build time by a small plugin in `vite.config.ts`.

## Libraries left out to keep the app light

| Not used | Instead |
| --- | --- |
| State library | Small store with `useSyncExternalStore` |
| Search index | Plain scan, enough for personal data sizes |
| Schema validator | Hand-written validators for imports |
| Date library | A few helpers with a fixed IST offset |
| CSV parser | `src/lib/csv.ts` |
| Markdown and HTML sanitiser | Renderer that builds React elements; no `innerHTML` |
| List virtualisation | "Show more" paging |
| Drag and drop | Move up and down buttons |
| Chart library | Small SVG components |
| PWA plugin, ID library | A few lines each |

## Money

- Amounts are integer paise; all math is in `src/lib/money.ts` and unit tested.
- Money is stored in one table with a `type` field (`paise`, `custom` for extra columns). Backup files split it into `expenses` and `funds`.
- Entries marked as outside the plan are listed but do not count against the daily limit.
- Dates and day boundaries follow India time (IST).

- No preset dates. The daily limit is off until the user picks dates, and can be removed.
- Each trip has its own money (starting amount plus later additions). Trip spending stays out of the main money unless switched on.

## Data and privacy

- Data from the earlier expense tracker (`expenses-v1`, `funds-v1` in localStorage) is imported once, and a copy is kept.
- Backups leave out the PIN.
- The PIN is stored as a PBKDF2 hash. It is a screen lock, not encryption.
- Voice input uses the browser's speech recognition, which may send audio to the browser vendor. Typing stays on the device.

## Left for later

- Photo notes and zip export (notes export as CSV, everything as JSON)
- Habits
- Drag-to-reorder
- Push notifications, which would need a server

## Verification limits

Automated browser tests run in Microsoft Edge at 390 px and 320 px. The app has not been tested on a physical iPhone or Android phone.
