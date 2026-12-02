# Orchestrator run img-off

Run branch: `orch/img-off` (from `origin/main` at a5f0e52) · started 2026-12-02T17:47:20.079Z · finished 2026-12-02T19:10:25.677Z
Result: 1 merged, 0 parked, skipped or left out, 1 in the run (counted from git and status.json).
`main` untouched: yes — origin/main is a5f0e52.

Final gate: ok (attempt 1)

## Decided without you

none — every question in this run went to the Human, or none came up.

## Plans

| Plan | State | Rounds | Builder tier | Merge | Why |
| --- | --- | --- | --- | --- | --- |
| 808 AI pictures are off for everyone unless the platform admin turns them on for a user | merged | 0 | build | 2234657 |  |

## Scorecard

- Wall: 80.2 min · gate passes: 1 · asks raised mid-run: 0
- Minutes per state (summed over plans): building 44 · gate 25.7 · merging 7.8 · checking 0.5
- Checks left out (cached, skipped, not run, same tree): 0, about 0 min saved

## App errors since the run started

Command (from the main folder): `node scripts/log-query.mjs --since=2026-12-02T17:47:20.079Z --level=error`
Exit code: 0

```text
2026-12-02T18:20:49.444Z error client productImport.file_failed dev-guest - Invoice file read failed {"status":429}
2026-12-02T18:20:49.438Z error client http.error dev-guest 1d429c1a-cb3d-46b4-a150-6dcfdd76412b HTTP 429 {"method":"POST","url":"http://localhost:3003/api/v1/ai/invoices/read","status":429}
2026-12-02T18:19:53.886Z error client http.error dev-guest 034ea1bc-2870-4b37-ae3d-0d2e8c25ad6a HTTP 429 {"method":"POST","url":"http://localhost:3003/api/v1/ai/generate","status":429}
```

## Decisions

triage: shadow · agreement (last 50): 56% · collapsed: 0 · ask: 0 · follow-ups: 0

### Not triaged

- D1 · 808 · none · behaviour: callGemini returns { kind: 'image_off', code: 'IMAGE_AI_OFF' } because no 'error' kind exists; respondFromGeminiFailure is untouched, so users see only the route's 403 — reverse: add an image_off case in respondFromGeminiFailure
- D2 · 808 · none · behaviour: AdminUser.imageAiEnabled is optional like the other allowance fields, so existing fixtures stay valid — reverse: make it required and update fixtures
- D3 · 808 · none · behaviour: the chip's tooltip sits on a wrapping span, because appTooltip and appDisabledWhy cannot share one element (NG0309) — reverse: drop the span and the hint

## Run notes

- 808: the folder foodVibe1.0-orch-img-off-808 was installed (root, scripts, server)
- 808: builder left undone (round 0): [human] Done-when items (toast in designer; admin chip in users list): left for the Human
- 808: the folder foodVibe1.0-orch-merge-img-off was installed (root, scripts, server)
- FINAL: same tree as plan 808's gate — node scripts/orch-state.mjs prepare --missing server/generated/schemas --script build:schemas --pm pnpm, pnpm run build, pnpm run lint, pnpm run test:ci, node scripts/override-check.mjs, pnpm run lint:icons, pnpm run lint:no-native-select, node scripts/plan-ledger-check.mjs, node scripts/breadcrumbs-check.mjs, node scripts/ci-scope-check.mjs --checkout-branch

## Models per agent

- 808 builder: sonnet
- 808 reviewer: sonnet

## What only the Human can do

### The plans' [human] items (no UI check ran)

1. 808 AI pictures are off for everyone unless the platform admin turns them on for a user: On a business with the menu design module on, signed in as a user whose pictures are off: Menu designer → "עיצוב בעזרת AI" → "תיארו במילים" → type words → "הצעת עיצובים". The toast "יצירת תמונות ב-AI כבויה כרגע בכוונה. לפרטים פנו למנהל המערכת." shows and no picture appears. The same happens for "מהתפריט שלי" with a photo. "שינוי במילים" still works.
2. 808 AI pictures are off for everyone unless the platform admin turns them on for a user: As platform admin: Dashboard → מטא-דאטה → "ניהול משתמשים". Each user row shows the chip "תמונות AI: כבוי". Pressing it shows "תמונות AI: פעיל" and the existing settings-saved toast. That user's "תיארו במילים" now returns pictures. Pressing the chip again turns it off. After a refresh the state is kept.

- Review and merge the run branch (PowerShell, one line each):

```powershell
git fetch origin
gh pr create --base main --head orch/img-off --title "Orchestrator run img-off" --body-file .claude\orchestrator-runs\img-off.md
```

Context added by learning: 3.8k chars across 6 roles

Trend (last 3 runs): ✗ per plan 0 → 0 → - · fix rounds per plan 0.13 → 0 → 0 · parked 1 → 0 → 0
