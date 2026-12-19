# Expense Tracker

Phone-first pocket money tracker. No server, no login: data stays in your browser (IndexedDB).

## Run
    npm install
    npm run dev        # local development
    npm test           # money and CSV tests
    npm run build && npm run e2e   # browser tests (uses installed Edge; set PW_CHANNEL=chrome for Chrome)

## Deploy to Vercel
1. Create an empty repository on github.com (private is fine).
2. In this folder:

       git init
       git add .
       git commit -m "Expense Tracker"
       git branch -M main
       git remote add origin https://github.com/<you>/<repo>.git
       git push -u origin main

3. On vercel.com: Add New → Project → Import the repository → keep the defaults (Vite) → Deploy.

## Add to your phone
- iPhone: open the site in Safari → Share → Add to Home Screen.
- Android: open in Chrome → ⋮ → Install app (or Add to Home screen).

Install first, then add or import data: on iPhone the Home Screen app has storage separate from Safari.

## Backup
Settings → Download CSV (or JSON) every few days. Import it on any device to restore.
Data is tied to the site address, so keep using the same Vercel URL.
