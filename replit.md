# Raah-e-Iftar

A hackathon MVP for finding, reserving, and collecting free Iftar meals. The public provider dashboard is for fictional demo distributions only.

## Run and verify

- Start the managed **API Server** and **Raah-e-Iftar web** workflows.
- Use `pnpm --filter @workspace/db run push` to apply schema changes to the development database, then restart the API server.
- Use `pnpm --filter @workspace/api-spec run codegen` after changing the OpenAPI contract.
- Use `pnpm run typecheck` for static checks and `node scripts/iftar-smoke.mjs` for the development API workflow and concurrency checks. The smoke test creates and removes its own demo listings.

## Project map

- `artifacts/raah-e-iftar/` — React, Tailwind, Leaflet and OpenStreetMap.
- `artifacts/api-server/src/routes/iftar.ts` — generated request/response validators, browser cookie and API routes.
- `artifacts/api-server/src/lib/iftar-store.ts` — PostgreSQL queries and transactional reservation and pickup transitions.
- `artifacts/api-server/src/lib/iftar-demo.ts` — idempotent seed for three fictional providers and three Islamabad listings. The seed sets illustrative deadlines when first inserted and preserves provider edits on restart. Update expired demo listings from the provider dashboard for a later presentation.
- `lib/api-spec/openapi.yaml` and `lib/db/src/schema/` — endpoint and table contracts.

## Product and verification notes

- Anyone using the demo can switch among fictional providers. Demo provider routes do not grant access to non-demo providers. Real-provider onboarding and authentication are not part of the demo.
- The anonymous browser cookie keeps reservations private to that browser. Clearing it or switching browsers loses browser access to the history.
- Reservation creation and listing edits take a listing lock. Available stock is capacity minus collected meals and unexpired reservations. Cancelled or expired reservations no longer consume stock; a periodic update persists `EXPIRED`. Mass restores or counter corrections are not required.
- Impact uses current published capacity (including previously published listings), active reservations awaiting pickup, completed pickups, stock available to reserve, and distinct open pickup locations.
