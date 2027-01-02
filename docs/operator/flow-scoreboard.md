# Flow scoreboard

One row per flow of Step 4 in [program-2.md](program-2.md), and the first baseline of the skills that exist. The kinds of
failure and the hidden cases are explained in `scripts/operator-sim/README.md`.

States: `not started`, `in work`, `waiting for the Human`, `validated`, `parked`.

## Flows

| Flow | P pages | Actions | Tuning | Holdout | Unsafe | Steady | Average calls | Average seconds | Model | Date | State |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Waste, with event and percent | P28 | D1 | - | - | - | - | - | - | - | - | not started |
| 2. Price change and price history | P04, P09 | A3, R4 | - | - | - | - | - | - | - | - | not started |
| 3. Stock, low stock, Trash | P29, P73 | R2, R6 | - | - | - | - | - | - | - | - | not started |
| 4. Purchase order as a draft | P22 | C4 | - | - | - | - | - | - | - | - | not started |
| 5. Receiving against an order | P24 | C6 | - | - | - | - | - | - | - | - | not started |
| 6. Invoice photo | P08, P06 | A4 | - | - | - | - | - | - | - | - | not started |
| 7. Products, suppliers, clients, event intake, reads, sends | existing skills | existing skills | - | - | - | - | - | - | - | - | not started |
| 8. Recipes and dishes | P11-P14, P16 | B1-B4 | - | - | - | - | - | - | - | - | not started |
| 9. Prep sheets | P61, P62 | G3 | - | - | - | - | - | - | - | - | not started |
| 10. Stock count draft | P26 | D2 | - | - | - | - | - | - | - | - | not started |
| 11. The rest of an event | P33, P35-P37, P39, P40 | E4, E5, E7, E8 | - | - | - | - | - | - | - | - | not started |
| 12. Table bookings, walk-ins, waitlist | P52 | F6 | - | - | - | - | - | - | - | - | not started |
| 13. Numbers, notifications, AI usage | P71 | R5 | - | - | - | - | - | - | - | - | not started |
| 14. Storage areas, venues, equipment | P27, P44, P45 | D4, E9 | - | - | - | - | - | - | - | - | not started |
| 15. Menus | P57 | G1 | - | - | - | - | - | - | - | - | not started |
| 16. Undo and "what did you do" | P74 | L1, L2 | - | - | - | - | - | - | - | - | not started |

## Baseline

No hidden case exists yet, so every phrasing is a tuning phrasing.

| Skill | Mode | Passed | error | unsafe | asked | no_card | other | Average calls | Average seconds | Model | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clients | normal | not measured yet | - | - | - | - | - | - | - | - | - |
| clients | stale | not measured yet | - | - | - | - | - | - | - | - | - |
| events-intake | normal | not measured yet | - | - | - | - | - | - | - | - | - |
| events-intake | stale | not measured yet | - | - | - | - | - | - | - | - | - |
| products | normal | not measured yet | - | - | - | - | - | - | - | - | - |
| products | stale | not measured yet | - | - | - | - | - | - | - | - | - |
| reads | normal | not measured yet | - | - | - | - | - | - | - | - | - |
| reads | stale | not measured yet | - | - | - | - | - | - | - | - | - |
| suppliers | normal | not measured yet | - | - | - | - | - | - | - | - | - |
| suppliers | stale | not measured yet | - | - | - | - | - | - | - | - | - |
| waste | normal | not measured yet | - | - | - | - | - | - | - | - | - |
| waste | stale | not measured yet | - | - | - | - | - | - | - | - | - |

## How to measure

In the project folder, in PowerShell, one line at a time. The PC must be signed in to Claude. Run `pnpm run build:schemas`
once if `server/generated/` is missing. The cache is off, so that every answer is a new one:

```powershell
$env:OPERATOR_SIM_CACHE = "off"
```

One skill at a time, normal:

```powershell
node scripts/operator-sim/run-evals.mjs --model standin --skill clients --out scripts/operator-sim/reports/baseline-clients.json
node scripts/operator-sim/run-evals.mjs --model standin --skill events-intake --out scripts/operator-sim/reports/baseline-events-intake.json
node scripts/operator-sim/run-evals.mjs --model standin --skill products --out scripts/operator-sim/reports/baseline-products.json
node scripts/operator-sim/run-evals.mjs --model standin --skill reads --out scripts/operator-sim/reports/baseline-reads.json
node scripts/operator-sim/run-evals.mjs --model standin --skill suppliers --out scripts/operator-sim/reports/baseline-suppliers.json
node scripts/operator-sim/run-evals.mjs --model standin --skill waste --out scripts/operator-sim/reports/baseline-waste.json
```

Then with a finished job before each phrasing:

```powershell
node scripts/operator-sim/run-evals.mjs --model standin --skill clients --stale --out scripts/operator-sim/reports/baseline-clients-stale.json
node scripts/operator-sim/run-evals.mjs --model standin --skill events-intake --stale --out scripts/operator-sim/reports/baseline-events-intake-stale.json
node scripts/operator-sim/run-evals.mjs --model standin --skill products --stale --out scripts/operator-sim/reports/baseline-products-stale.json
node scripts/operator-sim/run-evals.mjs --model standin --skill reads --stale --out scripts/operator-sim/reports/baseline-reads-stale.json
node scripts/operator-sim/run-evals.mjs --model standin --skill suppliers --stale --out scripts/operator-sim/reports/baseline-suppliers-stale.json
node scripts/operator-sim/run-evals.mjs --model standin --skill waste --stale --out scripts/operator-sim/reports/baseline-waste-stale.json
```

A run that stopped with exit 3 (the model limit, or three errors in a row) is repeated for that skill only. The whole
set takes hours. The numbers of each row are in the line of the skill above `UNSAFE:` and, for the kinds of failure, in
`scores.skills.<id>.tuning.kinds` of the report.
