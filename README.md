# Laser Juke Explorer

Application designed for my own personal use for collection [Laser Juke](https://forum.lddb.com/viewtopic.php?f=22&t=225) LaserDiscs. I intend on adding all disc/title information to [LDDB](https://www.lddb.com/) eventually.

- Laser Juke titles sourced from [Tino Rochler's Alle Laser Juke Disc Google Doc](https://docs.google.com/document/d/1_k4GNC842r9RLUN2l3n50vRKuRUhfxBdSu0rVdYQmVw).
- ETV titles sourced from [Remix Services](https://www.remixservices.com/services/service/etvideolink-etv-network)
- The Box, France-Disques, and Promo Lights Clip! titles sourced from [LDDB](https://www.lddb.com/)

## Stack

A Vite + React + TypeScript single-page app, served as static files by Cloudflare Workers (`wrangler.jsonc`, assets only). There is no server: all filtering, search and statistics run in the browser over the full data set (~320 KB gzipped).

- `data/discs.csv`, `data/titles.csv` and `custom_lists/*.csv` are the source of truth. `scripts/build-data.mjs` turns them into `src/generated/data.json` (ignored by git) on every `dev`, `build` and `typecheck`. Each file in `custom_lists/` becomes a list named after it (`original_collection.csv` → "Original Collection").
- `src/lib/` holds the filter, sort, normalize and statistics logic, with unit tests in `src/lib/lib.test.ts`.
- `src/components/` holds the UI: filter sheet or sidebar, disc cards (phones and tablets), the sortable table (1280 px and up) and statistics.
- Filters live in the URL query string, so a view can be bookmarked or shared. The pasted custom list is kept in the browser's `localStorage`.
- `normalize.py` is the standalone Python tool for normalizing references in a list (`orig.csv` → `normalized.csv`).

## Commands

Use Node.js 24.21.0 (`.nvmrc`).

```sh
npm ci
npm run dev        # http://127.0.0.1:5173
npm run check      # format:check, lint, typecheck, unit tests, build
npm run test:e2e   # Playwright at phone and desktop sizes; run npm run build first
npx wrangler dev   # serve dist/ the way Cloudflare does
```

## Deploying

Cloudflare's Git integration (Workers Builds) builds with `npm run build` and deploys with `npx wrangler deploy` on pushes to `main`. Static asset requests are free and unlimited on the Workers free plan.
