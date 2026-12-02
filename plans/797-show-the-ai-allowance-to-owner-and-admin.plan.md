# Plan 797 — The owner sees what is left of the AI month, the platform admin sets it per business

Status: draft
Depends-on: 796
Snapshot: 10f1788c

## Problem Statement
Plan 796 gives every business 300 counted AI calls a month and lets the platform route change the number, but nobody can see it outside the AI windows and the admin has no field to change it. This plan adds the owner's line in Settings and the number field in the platform business dialog.

Verified in the code (main, 2026-12-02):
- Settings tabs: `src/app/pages/settings/settings-tabs.ts` (`team`, `access`, `business`, `baseline`; all owner only); the business tab is `src/app/pages/settings/components/business-settings-tab/`.
- `GeminiService.fetchUsage()` (`src/app/core/services/gemini.service.ts`) reads `GET /api/v1/ai/usage`; after plan 796 its `mine` carries `{ allowance, used, remaining, unlimited, scope: 'business', renewsOn }` for a user with a business (`GeminiUserAllowance` in `gemini-usage.util.ts`).
- Platform dialog: `src/app/pages/platform-dashboard/components/platform-business-dialog/` (component, `platform-business-dialog.service.ts` with the row type, spec). It already has the token-cap field (`cap_` signal, `platform_ai_cap`, `platform_ai_cap_hint`) and sends only changed fields. `PlatformAdminService` (`src/app/core/services/platform-admin.service.ts`) types the businesses rows and the platform write body.
- After plan 796 the rows of `GET /admin/businesses` carry `aiMonthlyCalls` (number or null) and `aiCallsThisMonth`, and `PUT /businesses/:id/platform` accepts `aiMonthlyCalls` (integer 0 to 100000 or null).

## Goals & Success Criteria
**Primary:** the owner sees «נוצלו N מתוך 300 קריאות AI · מתחדש ב-…» in Settings; the platform admin sets or clears a business's monthly number in its dialog.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/gemini-usage.util.spec.ts` (scope business gives «נשארו לעסק …», no scope keeps the old line), `src/app/pages/settings/components/business-settings-tab/business-settings-tab.component.spec.ts` and `src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.spec.ts`.
- [ui] Signed in as the owner (`signInQa`), open `/settings`, choose the business tab: the text «שימוש ב-AI החודש», a line containing «קריאות AI» and «סריקות חשבוניות אינן נספרות במכסה» show (`e2e/ui/797-1.spec.ts`, saves a screenshot).
- [ui] Signed in as the owner, open `/settings` with the usage request failing (route blocked): the text «לא ניתן לטעון את שימוש ה-AI» shows and the rest of the business tab still shows (`e2e/ui/797-2.spec.ts`).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/797-show-the-ai-allowance-to-owner-and-admin.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/797-show-the-ai-allowance-to-owner-and-admin.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: as the owner, open Settings, business tab with the server stopped after the page loaded, or the network off: «לא ניתן לטעון את שימוש ה-AI» shows and the rest of the tab stays usable.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: platform business dialog, the «קריאות AI בחודש» field.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: the platform business dialog.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the «קריאות AI בחודש» hint.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: the dialog's save button while the number is invalid.
- [human] As the owner, open Settings, business tab: «שימוש ב-AI החודש» shows «נוצלו 0 מתוך 300 קריאות AI» and a renewal date. Make one AI recipe, reload: «נוצלו 1 מתוך 300».
- [human] As the platform admin, open a business's platform dialog from the businesses table, type 2 in «קריאות AI בחודש» and save. Two AI recipes work as staff of that business; the third is refused with «מכסת ה-AI החודשית של העסק הסתיימה». Clear the number and save: AI works again and the owner's line says «מתוך 300».

## Execution Mode
- Parallel: no with plans 768, 783, 786, 799 (they edit the platform business dialog files) and 707, 743 (settings page files; this plan edits only the business tab folder). Sibling 799 also edits the dialog: this plan adds one field row, one signal and one body key, nothing else.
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
src/app/core/services/platform-admin.service.ts
src/app/core/utils/gemini-usage.util.ts
src/app/core/utils/gemini-usage.util.spec.ts
public/assets/data/dictionary.json
e2e/ui/**
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-1: preserves — the card is read-only and sits in the owner-only tab; the admin field writes through the existing `requirePlatformAdmin` route; no money or per-employee data.
- INV-6: preserves — the card reads `GET /ai/usage` through `GeminiService`; the browser holds no key and calls no model.
- INV-none beyond these: the scope reaches no other invariant's `Touches` glob.

## Reuse Check
- the owner's line in the settings business tab — family: feedback — rung: 1 — why: a plain text line in an existing card; no new component and no new `.c-*` class.
- the number field in the platform dialog — family: form-field — rung: 1 — why: the same field pattern the dialog uses for the token cap (`.c-input`, `appNumberBox`).

## Adopt Check
- none — why: no npm package.

## Defaults
- loading-and-error-states — applies — how: the owner's line shows nothing while loading and «לא ניתן לטעון את שימוש ה-AI» when the read fails; the dialog's save keeps its busy state.
- hints-in-tooltips — applies — how: the dialog field's explanation is a hint on the field like `platform_ai_cap_hint`, not a printed paragraph.
- one-breakpoint-set — applies — how: no new `@media`.
- app-list-container — exception — why: no list is added; the card is a block in a tab.
- anchored-popup — exception — why: no popup is added; the dialog is the existing one.
- house-keyboard-focus — applies — how: the field is a plain `.c-input` inside the existing modal shell, which owns Escape, the Tab trap and the return of focus.
- house-tooltip — applies — how: the field's hint uses the same `hint` input as `platform_ai_cap_hint` (shared tooltip), never a browser title.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary over draft values is added.
- tooltip-tap-dismiss — applies — how: the hint uses the shared tooltip, which already dismisses on tap.
- confirm-destructive-action — exception — why: nothing is deleted; clearing the number returns to the default and can be set again.
- empty-state-on-list — exception — why: no new list.
- unsaved-changes-on-leave — exception — why: the dialog already owns its leave rule (plan 783); this plan adds one field to it.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef who owns a kitchen, I want to see in settings how many AI calls my business has left this month and when they renew, so that I can plan the heavy AI work.
- As the platform admin, I want a number field in the business dialog, so that I can give one business more or fewer AI calls without touching the database.

## Functional Requirements

### Must Have (P0)
- [ ] **The owner's card:** in the business tab (owner only, existing), a short block «שימוש ב-AI החודש» reads `GeminiService.fetchUsage()` once when the tab opens and shows «נוצלו {{used}} מתוך {{total}} קריאות AI · מתחדש ב-{{date}}» from `mine` (used, allowance, renewsOn; the date short, day and month, with the app's existing date formatter). While loading nothing shows; if the answer has no `mine`, nothing shows; if the read fails, «לא ניתן לטעון את שימוש ה-AI» shows and the rest of the tab is unaffected. Staff and consultants cannot open the tab (existing rule); they see the same numbers in the AI windows (plan 796).
- [ ] **Scans are not counted, said once:** under the owner's line, one short sentence from the key `settings_ai_scans_free` («סריקות חשבוניות אינן נספרות במכסה») in the same block, no new piece. The AI windows' calls-left line (`aiCallsLeftLine` in `gemini-usage.util.ts`) shows «נשארו לעסק {{left}} מתוך {{total}} קריאות AI החודש» (key `ai_calls_left_business`) when `mine.scope` is `business`, and the existing line otherwise; `GeminiUserAllowance` and `readMine` carry `scope` and `renewsOn`.
- [ ] **The admin field:** in the platform business dialog, one number field «קריאות AI בחודש» (`.c-input`, `appNumberBox`) next to the token-cap field, prefilled with the stored `aiMonthlyCalls` (empty = default 300), with the hint as a tooltip-style hint and the line «נוצלו {{used}} החודש» from `aiCallsThisMonth`. A whole number from 0 to 100000 or empty is valid; anything else shows «מספר שלם בין 0 ל-100000» and nothing is sent. Save sends `aiMonthlyCalls` only when it changed (empty sends `null`), through the existing platform write; the table reloads as today. A failed save keeps the old number and shows the existing server-error toast.
- [ ] `PlatformAdminService` types: the business row gains `aiMonthlyCalls: number | null` and `aiCallsThisMonth: number`; the platform write body gains optional `aiMonthlyCalls?: number | null`; the row mapper fills the defaults (`null`, `0`) when the server omits them.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: none — the card is a block inside the existing Settings business tab and the field is one more row in the existing platform dialog; no new page or frame.
- RTL; logical properties only; no new CSS class (the block reuses the tab's existing card styling).
- Dictionary keys to append in `public/assets/data/dictionary.json` (section `general`): `settings_ai_title` («שימוש ב-AI החודש»), `settings_ai_line` («נוצלו {{used}} מתוך {{total}} קריאות AI · מתחדש ב-{{date}}»), `settings_ai_load_failed` («לא ניתן לטעון את שימוש ה-AI»), `settings_ai_scans_free` («סריקות חשבוניות אינן נספרות במכסה»), `ai_calls_left_business` («נשארו לעסק {{left}} מתוך {{total}} קריאות AI החודש»), `platform_ai_calls` («קריאות AI בחודש»), `platform_ai_calls_hint` («ריק = ברירת המחדל (300). נספרת קריאה על כל בקשה שהצליחה. מתחדש ב-1 בכל חודש.»), `platform_ai_calls_used` («נוצלו {{used}} החודש»), `platform_ai_calls_invalid` («מספר שלם בין 0 ל-100000»).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Show the owner this month's AI use and renewal date in Settings — a block in the business tab, nothing while loading, a short error line when the read fails; spec for used, none used, no `mine` and failed read — src/app/pages/settings/components/business-settings-tab/**
- [ ] A2: Add the monthly AI number to the platform business dialog — empty means default, whole number 0 to 100000, shows this month's calls, sent only when changed; row and body types; spec for valid, invalid, cleared, unchanged and failed save — src/app/pages/platform-dashboard/components/platform-business-dialog/**, src/app/core/services/platform-admin.service.ts
- [ ] A2b: Word the calls-left line of the AI windows for the whole business — the business wording when the answer's scope is business, keeping the old line otherwise; spec for both — src/app/core/utils/gemini-usage.util.ts, src/app/core/utils/gemini-usage.util.spec.ts
- [ ] A3: Add the Hebrew words — the keys of UI/UX Notes — public/assets/data/dictionary.json
- [ ] A4: Write the two short browser checks and run every check — `e2e/ui/797-1.spec.ts` (card shows) and `e2e/ui/797-2.spec.ts` (failed read shows the error line, tab still shows), both with `signInQa` and a screenshot; paste outputs under Execution Notes — e2e/ui/797-1.spec.ts, e2e/ui/797-2.spec.ts

## What happens when
- The owner opens the tab with no AI use yet: «נוצלו 0 מתוך 300».
- The platform admin set 0: the line reads «נוצלו 0 מתוך 0» and AI is refused with plan 796's message.
- The platform admin acting in the business opens the tab: sees the business's numbers.
- The read fails (network): the error line shows, the rest of the tab works.
- The admin types a negative number or text: the field shows the error and save is not sent.

## Technical Considerations
- Dependencies: plan 796 (`mine.scope`, `renewsOn`, row fields, `aiMonthlyCalls` in the platform body); plan 783 (dialog leave rule) and plan 799 (also edits the dialog).
- New files needed: `e2e/ui/797-1.spec.ts`, `e2e/ui/797-2.spec.ts`.
- Model changes: row and body types in `platform-admin.service.ts`; the dialog row type in `platform-business-dialog.service.ts`.
- Backend / API: none (uses plan 796's).
- Auth and validation: the field is validated in the browser and again by the server's `platformUpdateSchema`; the card is read-only.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query item; dictionary keys named above; no new Lucide icon, collection or `.c-*` class; no new file in a folder with a `breadcrumbs.md`.

## Out of Scope
- Plan 796: the allowance rule, the exempt invoice-scan list, the counters, the platform route, the messages and the usage answer.
- The invoice import page works only through AI (a real dead end when the allowance is spent) — follow-up: manual invoice entry, pilot-readiness wave 2 (C-03).
- Follow-ups A–E of plan 796 (import-page manual button, knowledge import message, retry button in the AI windows, per-day consumption view for the admin, relabelling the per-user number).
- A warning before the allowance is spent, an e-mail to the owner, a progress bar.

## Critical Questions
- none — the default number (300) was decided by the Human on 2026-12-02 in plan 796.

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-10. Decisions: Human 2026-12-02.
