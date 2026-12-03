# Plan 797 — The owner sees what is left of the AI month and the scans, the platform admin sets both per business

Status: draft
Depends-on: 796, 803
Snapshot: 10f1788c

## Problem Statement
Plans 796 and 803 give every business 300 regular AI calls a month and a separate invoice-scan allowance (unlimited or a number), both changeable by the platform admin through the platform route and counted apart. Nobody can see or change them outside the AI windows. This plan adds the owner's lines in Settings, the two controls in the platform business dialog, the business wording of the calls-left line, and a dashboard button that exports scans and their tokens per month for pricing.

Verified in the code (main, 2026-12-02):
- Settings tabs: `src/app/pages/settings/settings-tabs.ts` (`team`, `access`, `business`, `baseline`; all owner only); the business tab is `src/app/pages/settings/components/business-settings-tab/`.
- `GeminiService.fetchUsage()` (`src/app/core/services/gemini.service.ts`) reads `GET /api/v1/ai/usage`; after plan 796 its `mine` carries `{ allowance, used, remaining, unlimited, scope: 'business', renewsOn }`, and after plan 803 `scans: { used, allowance (number or null), remaining (number or null), renewsOn }`. `GeminiUserAllowance` and `readMine` are in `src/app/core/utils/gemini-usage.util.ts`.
- Platform dialog: `src/app/pages/platform-dashboard/components/platform-business-dialog/` (component, `platform-business-dialog.service.ts` with the row type, spec). It already has the token-cap field (`cap_` signal, `platform_ai_cap`, `platform_ai_cap_hint`), a private-mode toggle, and sends only changed fields. `PlatformAdminService` (`src/app/core/services/platform-admin.service.ts`) types the businesses rows, the platform write body and `AiUsageParams` for `getAiUsage` / `downloadAiUsageCsv`.
- Platform dashboard card: `platform-dashboard.page.ts/html` already has the AI usage table and an export button (`exportAiCsv`, `platform_ai_export_csv`) that downloads `groupBy: 'business'`.
- After plans 796 and 803 the rows of `GET /admin/businesses` carry `aiMonthlyCalls`, `aiCallsThisMonth`, `aiMonthlyScans` (number or null = unlimited), `aiScansThisMonth`, `aiScanTokensThisMonth`; `PUT /businesses/:id/platform` accepts `aiMonthlyCalls` (integer or null) and `aiMonthlyScans` (integer or null = unlimited); `GET /admin/ai-usage` accepts `groupBy=month` and `kind=scan|regular`.

## Goals & Success Criteria
**Primary:** the owner sees regular calls used and left and invoice scans used (and left when limited) in Settings; the platform admin sets both numbers per business in its dialog, can tick "unlimited" for scans, and can download scans and their tokens per business per month.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` exits 0, including `src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts`, `src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts`, `src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts` (the new export button asks for `groupBy: 'month'` and `kind: 'scan'`) and `src/app/core/utils/gemini-usage.util.spec.ts` (scope business gives «נשארו לעסק …», no scope keeps the old line).
- [ui] Signed in as the owner (`signInQa`), open `/settings`, choose the business tab: the text «שימוש ב-AI החודש», a line containing «קריאות AI» and a line containing «סריקות חשבוניות» show (`e2e/ui/797-1.spec.ts`, saves a screenshot).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/797-show-the-ai-allowance-to-owner-and-admin.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/797-show-the-ai-allowance-to-owner-and-admin.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: as the owner, open Settings, business tab with the server stopped after the page loaded, or the network off: «לא ניתן לטעון את שימוש ה-AI» shows and the rest of the tab stays usable.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: platform business dialog, the «קריאות AI בחודש» and «סריקות חשבוניות בחודש» fields.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: the platform business dialog.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the two hints.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: the dialog's save button while a number is invalid.
- [human] As the owner, open Settings, business tab: «שימוש ב-AI החודש» shows «נוצלו 0 מתוך 300 קריאות AI» with a renewal date, and «סריקות חשבוניות החודש: 0 (ללא הגבלה)». Make one AI recipe and read one invoice, reload: «נוצלו 1 מתוך 300» and «סריקות חשבוניות החודש: 1».
- [human] As the platform admin, open a business's dialog: type 2 in «קריאות AI בחודש», untick «ללא הגבלה» for scans and type 1, save. As staff: two AI recipes work and the third toasts «נגמרו קריאות ה-AI של החודש…»; one invoice scan works and the second toasts «נגמרו סריקות החשבוניות של החודש…» (a different text). The owner's lines now say «מתוך 1» for scans. Tick «ללא הגבלה» again, save: scans work again at once.
- [human] As the platform admin, press «ייצוא סריקות לפי חודש» on the AI usage card: a CSV downloads with one row per business per month, with scan calls and tokens, and no regular calls in it.

## Execution Mode
- Parallel: no with plans 768, 783, 786, 799 (they edit the platform business dialog files) and 707, 743 (settings page files; this plan edits only the business tab folder). Sibling 799 also edits the dialog: this plan adds two field rows, their signals and two body keys, nothing else.
- Concurrent plans: any that touch none of those files.
- Isolated DB: no.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/settings/components/business-settings-tab/**
src/app/pages/platform-dashboard/components/platform-business-dialog/**
src/app/pages/platform-dashboard/platform-dashboard.page.ts
src/app/pages/platform-dashboard/platform-dashboard.page.html
src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts
src/app/core/services/platform-admin.service.ts
src/app/core/utils/gemini-usage.util.ts
src/app/core/utils/gemini-usage.util.spec.ts
public/assets/data/dictionary.json
e2e/ui/**
src/app/pages/settings/settings.page.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-1: preserves — the owner's lines are read-only and sit in the owner-only tab; the admin fields write through the existing `requirePlatformAdmin` route; no money or per-employee data.
- INV-6: preserves — the lines read `GET /ai/usage` through `GeminiService`; the browser holds no key and calls no model.

## Reuse Check
- the owner's lines in the settings business tab — family: feedback — rung: 1 — why: plain text lines in an existing card; no new component and no new `.c-*` class.
- the two number fields and the "unlimited" tick in the platform dialog — family: form-field — rung: 1 — why: the same `.c-input` / `appNumberBox` field the dialog uses for the token cap and the same toggle control it uses for private mode.
- the export button for scans — family: feedback — rung: 1 — why: a second use of the card's existing export button style and `downloadAiUsageCsv`.

## Adopt Check
- none — why: no npm package.

## Defaults
- loading-and-error-states — applies — how: the owner's lines show nothing while loading and «לא ניתן לטעון את שימוש ה-AI» when the read fails; the dialog's save keeps its busy state; a failed export shows the card's existing `save_failed` toast.
- hints-in-tooltips — applies — how: each field's explanation is a hint on the field like `platform_ai_cap_hint`, not a printed paragraph.
- one-breakpoint-set — applies — how: no new `@media`.
- app-list-container — exception — why: no list is added; the lines are a block in a tab.
- anchored-popup — exception — why: no popup is added; the dialog is the existing one.
- house-keyboard-focus — applies — how: the fields and the tick are plain controls inside the existing modal shell, which owns Escape, the Tab trap and the return of focus.
- house-tooltip — applies — how: the hints use the same `hint` input as `platform_ai_cap_hint` (shared tooltip), never a browser title.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary over draft values is added.
- tooltip-tap-dismiss — applies — how: the hints use the shared tooltip, which already dismisses on tap.
- confirm-destructive-action — exception — why: nothing is deleted; clearing a number or ticking unlimited can be undone by setting it again.
- empty-state-on-list — exception — why: no new list.
- unsaved-changes-on-leave — exception — why: the dialog already owns its leave rule (plan 783); this plan adds fields to it.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef who owns a kitchen, I want to see in settings how many AI calls my business has left this month, when they renew, and how many invoices I scanned, so that I can plan the heavy AI work.
- As the platform admin, I want two controls in the business dialog (AI calls, and invoice scans with an "unlimited" tick), so that I can change either any time without touching the database.
- As the platform admin, I want to download scans and their tokens per business per month, so that I can price scanning after the pilot.

## Functional Requirements

### Must Have (P0)
- [ ] **The owner's lines:** in the business tab (owner only, existing), a short block «שימוש ב-AI החודש» reads `GeminiService.fetchUsage()` once when the tab opens and shows two lines: «נוצלו {{used}} מתוך {{total}} קריאות AI · מתחדש ב-{{date}}» from `mine` (date short, day and month, with the app's existing date formatter) and, from `scans`, «סריקות חשבוניות החודש: {{used}} (ללא הגבלה)» when the allowance is unlimited, or «סריקות חשבוניות החודש: {{used}} מתוך {{total}}» when it is a number. While loading nothing shows; if the answer has no `mine`, nothing shows; if the read fails, «לא ניתן לטעון את שימוש ה-AI» shows and the rest of the tab is unaffected. Staff and consultants cannot open the tab (existing rule); they see their toasts (plans 796, 803) and the AI windows' line.
- [ ] **The calls-left line of the AI windows:** `aiCallsLeftLine` (`gemini-usage.util.ts`) shows «נשארו לעסק {{left}} מתוך {{total}} קריאות AI החודש» (key `ai_calls_left_business`) when `mine.scope` is `business`, and the existing line otherwise; `GeminiUserAllowance` and `readMine` carry `scope` and `renewsOn`; `GeminiUsage` carries the optional `scans` block.
- [ ] **The admin fields:** in the platform business dialog, next to the token-cap field: (1) «קריאות AI בחודש», a number field prefilled with the stored `aiMonthlyCalls` (empty = default 300) with the line «נוצלו {{used}} החודש» from `aiCallsThisMonth`; (2) «סריקות חשבוניות בחודש»: a tick «ללא הגבלה» (on when the stored `aiMonthlyScans` is null, which is the default) and a number field that is enabled only when the tick is off, with the line «נסרקו {{used}} החודש · {{tokens}} טוקנים» from `aiScansThisMonth` and `aiScanTokensThisMonth`. A whole number from 0 to 100000 (calls) or 0 to 1000000 (scans) is valid; anything else shows «מספר שלם בין 0 ל-{{max}}» and nothing is sent; unticking with an empty number is invalid. Save sends only changed fields: `aiMonthlyCalls` (empty sends `null`) and `aiMonthlyScans` (tick on sends `null`, else the number). The table reloads as today. A failed save keeps the old values and shows the existing server-error toast. Switching unlimited to a number and back needs no other step.
- [ ] **The export for pricing:** on the AI usage card, a second button «ייצוא סריקות לפי חודש» next to the existing export calls `downloadAiUsageCsv({ groupBy: 'month', kind: 'scan' })`; `AiUsageParams` gains optional `kind`. A failed download shows the existing `save_failed` toast.
- [ ] `PlatformAdminService` types: the business row gains `aiMonthlyCalls: number | null`, `aiCallsThisMonth: number`, `aiMonthlyScans: number | null`, `aiScansThisMonth: number`, `aiScanTokensThisMonth: number`; the platform write body gains optional `aiMonthlyCalls?: number | null` and `aiMonthlyScans?: number | null`; the row mapper fills the defaults (`null`, `0`, and `null` = unlimited for scans) when the server omits them.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: none — the lines are a block inside the existing Settings business tab, the fields are rows in the existing platform dialog and the button sits in the existing AI usage card; no new page or frame.
- RTL; logical properties only; no new CSS class (the block reuses the tab's existing card styling, the fields the dialog's existing field styling).
- Dictionary keys to append in `public/assets/data/dictionary.json` (section `general`): `settings_ai_title` («שימוש ב-AI החודש»), `settings_ai_line` («נוצלו {{used}} מתוך {{total}} קריאות AI · מתחדש ב-{{date}}»), `settings_ai_scans_unlimited` («סריקות חשבוניות החודש: {{used}} (ללא הגבלה)»), `settings_ai_scans_limited` («סריקות חשבוניות החודש: {{used}} מתוך {{total}}»), `settings_ai_load_failed` («לא ניתן לטעון את שימוש ה-AI»), `ai_calls_left_business` («נשארו לעסק {{left}} מתוך {{total}} קריאות AI החודש»), `platform_ai_calls` («קריאות AI בחודש»), `platform_ai_calls_hint` («ריק = ברירת המחדל (300). נספרת קריאה על כל בקשה שהצליחה. מתחדש ב-1 בכל חודש. סריקות חשבוניות לא נספרות כאן.»), `platform_ai_calls_used` («נוצלו {{used}} החודש»), `platform_ai_scans` («סריקות חשבוניות בחודש»), `platform_ai_scans_unlimited` («ללא הגבלה»), `platform_ai_scans_hint` («ללא הגבלה = בלי תקרה. מספר = מכסה חודשית נפרדת מקריאות ה-AI. אפשר לשנות בכל עת.»), `platform_ai_scans_used` («נסרקו {{used}} החודש · {{tokens}} טוקנים»), `platform_ai_range_invalid` («מספר שלם בין 0 ל-{{max}}»), `platform_ai_export_scans` («ייצוא סריקות לפי חודש»).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Show the owner this month's AI calls and invoice scans in Settings — a block in the business tab with two lines, nothing while loading, a short error line when the read fails; spec for used, none used, unlimited scans, limited scans, no `mine` and failed read — src/app/pages/settings/components/business-settings-tab/**
- [x] A2: Word the calls-left line of the AI windows for the whole business — the business wording when the answer's scope is business, keeping the old line otherwise; carry the scans block; spec for both — src/app/core/utils/gemini-usage.util.ts, src/app/core/utils/gemini-usage.util.spec.ts
- [x] A3: Add the monthly AI calls number and the invoice-scan allowance (tick for unlimited, or a number) to the platform business dialog — validation, sent only when changed, shows this month's use; row and body types; spec for valid, invalid, cleared, unlimited to number to unlimited, unchanged and failed save — src/app/pages/platform-dashboard/components/platform-business-dialog/**, src/app/core/services/platform-admin.service.ts
- [x] A4: Let the platform admin download scans and their tokens per month — a second export button on the AI usage card; spec — src/app/pages/platform-dashboard/platform-dashboard.page.ts, src/app/pages/platform-dashboard/platform-dashboard.page.html, src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts, src/app/core/services/platform-admin.service.ts
- [x] A5: Add the Hebrew words — the keys of UI/UX Notes — public/assets/data/dictionary.json
- [x] A6: Write the short browser check and run every check — `e2e/ui/797-1.spec.ts` (the lines show) with `signInQa` and a screenshot; paste outputs under Execution Notes — e2e/ui/797-1.spec.ts

## What happens when
- The owner opens the tab with no AI use yet: «נוצלו 0 מתוך 300» and «סריקות חשבוניות החודש: 0 (ללא הגבלה)».
- The platform admin set regular calls to 0: the line reads «נוצלו 0 מתוך 0»; scans are unaffected.
- The platform admin acting in the business opens the tab: sees the business's numbers.
- The read fails (network): the error line shows, the rest of the tab works.
- The admin types a negative number or text, or unticks unlimited with an empty number: the field shows the error and save is not sent.

## Technical Considerations
- Dependencies: plans 796 and 803 (`mine.scope`, `renewsOn`, `scans`, the row fields, the platform body, the report options); plan 783 (dialog leave rule) and plan 799 (also edits the dialog).
- New files needed: `e2e/ui/797-1.spec.ts`.
- Model changes: row and body types in `platform-admin.service.ts`; the dialog row type in `platform-business-dialog.service.ts`; `GeminiUsage.scans`.
- Backend / API: none (uses plans 796 and 803).
- Auth and validation: the fields are validated in the browser and again by the server's `platformUpdateSchema`; the lines are read-only.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query item; dictionary keys named above; no new Lucide icon, collection or `.c-*` class; no new file in a folder with a `breadcrumbs.md`.

## Out of Scope
- Plans 796 and 803: the allowance rules, counters, refusals, toasts and the report options.
- The invoice import page works only through AI (a real dead end when the allowance is spent) — follow-up: manual invoice entry, pilot-readiness wave 2 (C-03).
- an owner's usage report (actions, AI calls, scans, tokens over a period) — a separate later plan in the pilot-readiness program (A14).
- A per-month table or chart of scans on the dashboard (the CSV is the pilot's pricing view), a warning before the allowance is spent, an e-mail to the owner.

## Critical Questions
- none — the default number (300), the separate unlimited-by-default scan allowance and the three messages were decided by the Human on 2026-12-02.

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-10. Decisions: Human 2026-12-02.
- Round 2 (fresh builder, from base 624b2a7): re-applied the first attempt (1709c38) and fixed the review finding rev-1 — `GeminiService.fetchUsage()` answers a failed read with the local cache instead of throwing, so the owner's error line never showed. `gemini-usage.util.ts` now marks the answers built from a server reply (`isServerGeminiUsage`, a WeakSet filled by `cacheServerGeminiUsage`); the business tab treats any other answer as a failed read and shows «לא ניתן לטעון את שימוש ה-AI». Specs: the tab's "falls back to the local cache" case and the util's server-vs-cache case.
- `AiUsageParams` lives in `src/app/core/models/ai-usage.model.ts` (outside scope): the new optional `kind` and `groupBy: 'month'` are typed as `AiUsageCsvParams` in `platform-admin.service.ts` instead (in scope).
- Evidence: orch-state prepare → exit 0; `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors, 74 warnings); `pnpm run test:ci` → exit 0, TOTAL: 4088 SUCCESS (first run: 1 unrelated failure in settings-table.component.spec.ts:337, second run: browser disconnected at 76 — both environment, third run clean); kit-manifest-check → KIT_MANIFEST: ok; override-check → ok; lint:icons → ok; lint:no-native-select → exit 0; breadcrumbs-check → clean; scope-check --arch → ARCH: ok INV-1, INV-6; --reuse → REUSE: ok; log-query → SKIP: no database configured.
- `[ui]` item 797-1: written, not run (`e2e/ui/797-1.spec.ts`).
