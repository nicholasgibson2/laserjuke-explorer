# Laser Juke Explorer

A static Vite + React + TypeScript app that browses the Laser Juke and related LaserDisc data in `data/` and the collection lists in `custom_lists/`, deployed to Cloudflare Workers static assets. See README.md.

## Commands

Node 24.21.0 (`.nvmrc`).

- Install: `npm ci`
- Dev server: `npm run dev` (http://127.0.0.1:5173)
- Everything except browser tests: `npm run check`
- Browser tests: `npm run build && npm run test:e2e`

## Notes

- The CSVs are the source of truth and are edited by hand and by Python scripts; `src/generated/` is built from them and never committed.
- Filter behavior mirrors the original Streamlit app: cascading selects in the order Series → Country → Artist → Title → Name, the Artist list rotated to continue after the last pick, default sort Year desc, Month desc, Name, Position with nulls last. Keep `src/lib/lib.test.ts` passing when changing it.
- Keep URL parameter names and the `laserjuke-custom-list` localStorage key stable: bookmarks and saved lists depend on them.
- Keep dependencies minimal; no component libraries or CSS frameworks.

## Boundaries

- Never deploy, push, or merge to `main` without the owner: pushes to `main` deploy to production through Cloudflare's Git integration. Do not run `wrangler deploy` or change Cloudflare settings.
