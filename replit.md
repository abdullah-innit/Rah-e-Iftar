# Raah-e-Iftar

A tool for finding, reserving, and collecting free Iftar meals. Live distribution desks require an approved provider account. The fictional demo is separate under `/demo/`.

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

- Anyone using the demo can switch among fictional providers. Demo listings and reservations can be seen only in demo views and do not affect live impact. Old demo reservations remain accessible in **Demo reservations** in the same browser.
- Live provider routes resolve membership from the signed-in Clerk account on the server. Applications and assignments are private. Requesters cannot select a provider ID or approve themselves.
- The anonymous browser cookie keeps reservations private to that browser. Clearing it or switching browsers loses browser access to the history.
- Reservation creation and listing edits take a listing lock. Available stock is capacity minus collected meals and unexpired reservations. Cancelled or expired reservations no longer consume stock; a periodic update persists `EXPIRED`. Mass restores or counter corrections are not required.
- Impact uses current published capacity (including previously published listings), active reservations awaiting pickup, completed pickups, stock available to reserve, and distinct open pickup locations.

## Approve a live provider

1. Ask the provider to sign up at `/provider`, verify their email, and submit a request with enough information to verify their organisation and role.
2. A trusted operator with access to the target environment's database runs `pnpm --filter @workspace/scripts run provider-review pending`. The output contains private application details; don't share it publicly.
3. Independently confirm the applicant may act for the organisation. Run `pnpm --filter @workspace/scripts run provider-review approve <application-id>` to create a new live provider and assign the applicant. For an additional teammate, find the existing provider with `pnpm --filter @workspace/scripts run provider-review providers` and add its ID after `<application-id>` to assign the teammate to that provider instead. Never approve a request based only on a matching organisation name.
4. To decline, run `pnpm --filter @workspace/scripts run provider-review reject <application-id>`. The applicant sees the decision on `/provider`. Only pending applications can be reviewed.

Clerk identities and provider approvals are environment-specific. Review requests only against the database for the environment where the applicant signed up. No public approval endpoint or default administrator exists.
