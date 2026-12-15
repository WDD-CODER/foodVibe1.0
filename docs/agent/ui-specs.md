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

## Pilot demo items (plan 876)

`seed:qa` also writes the pilot demo set under the QA account (ids `qa_pilot_*`), and turns on `monthly_plan` and
`dish_analysis` and sets VAT 18 % / «עוסק מורשה» when unset. `pnpm run seed:pilot-demo` writes the same set (ids `pd_pilot_*`)
into the Human's own business «מטבח דמו — פיילוט» with the users `demo-owner` and `demo-staff` (passwords from
`DEMO_PILOT_OWNER_PASSWORD` / `DEMO_PILOT_STAFF_PASSWORD` in `server/.env`). Re-run on a new day to keep the events dated today.
`settings.deliveryCommission` stays unset (card ④ of plan 866 needs 0 first; card ① sets it).

| Item | Use it for |
| --- | --- |
| 6 invoices (4 last month, 2 this month; one with VAT included, one with no tax id, one `unit_mismatch` line) | invoices list, plan 868 purchases from invoices |
| 2 month plans: last month open with typed actuals; two months ago closed | close, reopen, the frozen banner (868) |
| 6 menu dishes, one per cost source (recipe ×3, product, typed, units) | restaurant menu, dish cost (724, 866) |
| Dish sales of last month, one row each; «חזה עוף במרינדה» has 2 returned | dish sales, returns |
| Price history: «עגבנייה» has 3 rows (manual, invoice, import); «כמון טחון» has none | price history (856) |
| 3 supplier orders on the wedding «חתונה בגן האירועים»: sent (3 lines), draft, partially received with a receipt (damaged line, open credit) | supplier orders, goods receiving (845, 846) |
| 4 equipment items; «צלעות בקר ברוטב» asks for 10 chafing dishes (owned 2) | loading list, «להשכרה או להשלמה» (853) |
| 2 events dated today: «דמו — אירוע היום עם הכנות» (preparations, «סלמון צלוי וקוסקוס» has prep items) and «דמו — אירוע היום בלי הכנות» | prep sheets (848) |
| Par on 3 preparations (base + Friday, shelf life) and 3 products; one final count of 2 products; «חזה עוף» never counted | par levels, stock counts (858) |

Import files for the import page: `docs/demo-files/README.md`.
