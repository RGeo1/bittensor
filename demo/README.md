# Prototype deployment

This directory builds a static MVP for Vercel / Netlify:

- the real React UI from `web/`
- a browser-side mock API in `demo/mock-api.js`

It does **not** run Localnet, Bittensor, SQLite or real signatures. The banner on
the page says so, and the receipt is a `DEMO-` id. Use the Localnet Docker setup
in the main README for the real chain demo.

## Build

```bash
node scripts/build_demo.mjs
# output: demo/dist
```

## Local check

```bash
.venv/Scripts/python scripts/serve_demo.py 5180
# open http://127.0.0.1:5180/owner and http://127.0.0.1:5180/
```

Owner and player must be two tabs in the **same browser profile** so the mock
state in `localStorage` is shared. Owner code: `demo-owner-code`.

## Deploy

Vercel (login once, then deploy):

```bash
npx vercel login
npx vercel deploy demo/dist --prod --yes
```

Or drag `demo/dist` / `demo/tao-world-demo.zip` into https://app.netlify.com/drop.
Netlify Drop may ask you to sign in to claim the site.

## Limitations

- No real chain, wallet, UID query, signature or XP settlement.
- State is per-browser; refresh keeps it, reset button clears it.
- Owner and player tabs must share the same browser profile.
- This is a UI/UX prototype, not the PRD acceptance build.
