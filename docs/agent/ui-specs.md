# Writing `[ui]` specs — use the seeded QA data

The QA account (`ORCH_QA_USER`, shown as «qa-bot») has its own business. Plan 823 fills it with the demo data, on a
**local** database only (never Atlas): 4 suppliers, 30 products, 6 preparations, 10 dishes, 7 events, 6 clients,
4 requests (new / qualified / approved / declined), 3 inbox conversations, 5 price alerts (the bell) and 2 team members.
All ids start with `qa_`.

## Seed

- By hand: `pnpm run seed:qa` (reads the slot's `server/.env`; idempotent, changes nothing that exists).
- With the spec run: `E2E_SEED_QA=1 npx playwright test ui/NNN` (Playwright `globalSetup`, `e2e/helpers/qa-seed.ts`, runs it once).

## Rules

1. Sign in with `signInQa` (`e2e/helpers/qa-session.ts`) and read the seeded lists as they are. No `page.route` for reads.
2. Use `page.route` only for a failure (500, offline), a slow response, or a state the seed cannot make.
3. Mock an exact URL (a string or an anchored regex such as `/\/menuEvents$/`), never a wildcard that also catches
   `/:id` (plan 819-3 broke this way).
4. A spec that writes creates its own throwaway data (`createQaEvent` / `deleteQaEvent`) and removes it; it never edits
   a `qa_` document.
