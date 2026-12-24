# Plan 995 — Every confirmation and notice says what the action really is: a delete says delete, a failed load says it could not load, a save says saved

Status: draft
Track: fix
Depends-on: 987, 990
Caused-by: unknown
Snapshot: 5546796c
Source: Human 2026-12-23 in the Planner session — messages match the action

## Problem Statement

The Human's rule (2026-12-23): save, delete and load each have their own wording everywhere. A delete/remove/archive/discard confirmation's button and its result notice say remove or delete, never "save" ("שמור"); a successful delete says it was removed, not saved or updated; a save says saved; a failed read (load, fetch, list, count, export) says it could not load, never "השמירה נכשלה" (`save_failed`); a failed delete says the delete failed. Generic keys per kind are fine; the three kinds must never be mixed.

An audit of every message and confirm call in `src/app/**` (499 `UserMsgService` calls in 134 files, 108 `ConfirmModalService` calls in 61 files; full table with file:line, action kind, keys and Hebrew: `drafts/995-message-audit.md`) found **45 mismatches in 27 files** (20 wrong notices, 25 wrong confirm buttons), plus 2 that plan 986 already owns (the dashboard performance card's `save_failed` and the `moduleGuard` notice kind). This plan fixes **36** of them in 17 source files; the other **9** sit in three files that open plans 931 and 932 also write, so they are split off as **995b** (see Out of Scope). The mismatches come from five causes:

**1. One shared helper makes most delete confirms say "שמור" (25 confirm calls in the audit; 12 fixed in one place).** `ConfirmModalService.resolveSaveLabel` (`src/app/core/services/confirm-modal.service.ts`) returns the key `save` ("שמור") whenever the caller passes no `saveLabel` and a `title` that does not start with `approve_` or `add_`; `confirm-modal.component.html` prints it on the confirm button. So `open(message, { variant: 'danger' })` shows a red button that says "שמור" (equipment-list delete and bulk delete, knowledge-item delete, the metadata cascade delete, recipe-book delete and bulk delete, restaurant-menu remove, venue-list delete and bulk delete: 9 calls), and `title: 'remove'` / `title: 'labour_rate_remove'` also fall through to "שמור" (access-tab, business-settings-tab, team-tab remove: 3 calls). Those 12 are fixed in the helper, without touching their files. Ten more have a `warning` or default variant, or are a cancel / withdraw (a "danger → delete" fallback would be wrong for them too), so they get an explicit `saveLabel` at the call site: station / prep-category / section-category / coefficient removes, the logistics-item delete and hide, the front-desk question remove, the team invite cancel, the quote withdraw, the table-sheet cancel booking. (The last three — the front-desk "discard changes" confirm and the two public-status cancel confirms — are in 995b.)

**2. One shared interceptor says "save failed" for a refused delete (1).** `auth.interceptor.ts` (plan 540): a data-API 400 on POST, PUT, PATCH **or DELETE** shows `saveRefusalMessage(...)` — `save_refused_fields` / `save_refused_hidden` / `save_refused_generic`, all starting "השמירה נכשלה". A refused DELETE should say the delete failed.

**3. Metadata removes say "עודכן בהצלחה" (4).** After a confirmed remove, the station, prep-category, section-category and event-type managers show `metadata_updated_success` ("עודכן בהצלחה", "updated") instead of the existing `metadata_delete_success` ("המחיקה בוצעה בהצלחה").

**4. A delete or cancel failure that says "could not save" (3).** Daily-prep remove (`daily_prep_save_failed` "לא ניתן לשמור את הדף"), live-prep (prep-day) remove (`live_prep_save_failed`, same text) and waste "cancel entry" (`waste_save_failed` "לא ניתן לשמור את הפסולת").

**5. A read, export or send failure that says "השמירה נכשלה" (6).** The platform dashboard's AI-usage load and drill-down read (`save_failed`) and its two CSV downloads; the accounting journal download in invoices-list; the front-desk onboarding test-request send (`onboarding_save_failed` "שמירת הטופס נכשלה" for a send).

Not mismatches, left as they are (the audit lists them): neutral generic notices (`server_error` "שגיאת שרת, נסה שוב מאוחר יותר", 32 calls; `knowledge_error` and `platform_ai_shots_error` "הפעולה נכשלה"; `rq_decision_failed` "הפעולה לא נשמרה — נסו שוב" on a status write); and one borderline wording, `push_registry_master_error` "שגיאה בעדכון התבנית המשותפת" shown when a metadata remove fails to push the delete to the shared template.

## Goals & Success Criteria

Goal: after this plan no confirm button says "שמור" on a delete, remove, cancel or withdraw (outside the three 995b spots); no successful delete says "עודכן"; no failed delete, read, export or send says "השמירה נכשלה" or "לא ניתן לשמור" (outside the 995b spots); every save keeps saying saved. A diff rule (proposed in Execution Notes) keeps it that way.
Source: the Human's rule of 2026-12-23 (see Source) and the audit file.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/confirm-modal.service.spec.ts` passes. New cases (one per rule of the label picker): no options → the button key is `confirm`; `{ variant: 'danger' }` → `delete`; `{ variant: 'warning' }` → `confirm`; `{ title: 'remove', variant: 'danger' }` and `{ title: 'labour_rate_remove' }` → `remove`; `{ title: 'save_price' }` → `save`; `{ title: 'add_supplier' }` → `save_supplier`; `{ title: 'approve_category' }` → `save_approved_category`; an explicit `saveLabel` always wins (also over `variant: 'danger'`); `openTernary` follows the same rules for its confirm button.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/interceptors/auth.interceptor.spec.ts` passes. New cases: a data-API 400 refusal on a DELETE shows `delete_error_generic` once and still logs `save.refused`; the same refusal on a POST and on a PUT still shows the `save_refused_*` text; a GET 400 still shows nothing.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/metadata-manager/components/station-manager/station-manager.component.spec.ts --include=src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.spec.ts --include=src/app/pages/metadata-manager/components/logistics-item-manager/logistics-item-manager.component.spec.ts` passes. Changed cases: a confirmed remove shows `metadata_delete_success` (not `metadata_updated_success`) and opens the confirm with `saveLabel: 'delete'` (station, event type); a confirmed station rename still shows `metadata_updated_success` and opens the confirm with `saveLabel: 'save'`; the logistics question delete opens the confirm with `'delete'` and the hide with `'remove'`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/daily-prep/daily-prep.page.spec.ts --include=src/app/pages/prep-day/prep-day.page.spec.ts --include=src/app/pages/inventory/components/waste/waste.component.spec.ts` passes. Changed cases: a failed remove shows `delete_error_generic` (daily-prep, prep-day); a failed waste cancel shows `waste_cancel_failed`; a failed waste save still shows `waste_save_failed`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts --include=src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts --include=src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.spec.ts` passes. New or changed cases: a failed AI-usage load and a failed drill-down show `load_failed`; a failed CSV download (front desk, AI usage) and a failed journal download show `export_failed`; a failed "internal" toggle still shows `save_failed`; none of those four read/export failures shows `save_failed`; a failed onboarding test send shows `pb_send_failed` and a failed onboarding save still shows `onboarding_save_failed`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/bookings/components/table-sheet/table-sheet.component.spec.ts --include=src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts --include=src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.spec.ts` passes. Changed cases: the confirm is opened with `saveLabel: 'bk_cancel_yes'` (cancel booking), `'event_quote_withdraw'` (withdraw) and `'remove'` (front-desk question remove).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/confirm-modal/confirm-modal.component.spec.ts` passes (the one other reader of the picker's output).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Equipment list (`/inventory/equipment`), 1440 px, the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed; the question reads "האם למחוק את פריט הציוד "…"?" and the red button reads "מחיקה" (before this plan it read "שמור"). The delete is the trash icon at the end of a row, the cancel is "ביטול".
- [human] Metadata cards (`/dashboard?tab=metadata`), 1440 px, card "תחנות עבודה" · type a new station name, add it, then press its remove icon · the dialog asks "למחוק את התחנה "…"", its button reads "מחיקה" (before: "שמור"); confirm · the notice reads "המחיקה בוצעה בהצלחה" (before: "עודכן בהצלחה").
- [human] Same card, save check · rename any station · the dialog button still reads "שמור" and after confirming the notice reads "עודכן בהצלחה" (a save keeps its save wording).
- [human] Daily prep (`/daily-prep`), 1440 px, today's sheet showing, then the API stopped · press "מחיקת הדף" and confirm with "מחיקת הדף" · the notice reads "שגיאה בעת המחיקה" (before: "לא ניתן לשמור את הדף"); restart the API afterwards.
- [human] Platform (`/platform`), 1440 px, signed in as the platform admin, card "שימוש ב-AI החודש" showing its table, then the API stopped · click one business row of that table to open its breakdown · the notice reads "לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב." (before: "השמירה נכשלה"); restart the API afterwards.

Re-checked by (Phase 3, run by the loop, not the builder): none — this plan does not come from Style QA.

## Execution Mode
- Parallel: no — `Depends-on: 987, 990`: plan 987 also writes `src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts` and plan 990 also writes `src/app/pages/inventory/components/waste/waste.component.spec.ts`. Every other file is disjoint from drafts 984–994 and from plan 986 (`user-msg.service.ts`, `module.guard.ts` and `business-performance.component.ts` are 986's and are not touched here). Open plans 931 and 932 write the front-desk settings and public-request files; those files are left out of 995 on purpose (995b).
- Concurrent plans: none against the files below; `public/assets/data/dictionary.json` is an append-only hotspot shared with 987 (this plan appends one key at the end of the last section).
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/settings/components/team-tab/team-tab.component.spec.ts
src/app/core/services/confirm-modal.service.ts
src/app/core/services/confirm-modal.service.spec.ts
src/app/core/interceptors/auth.interceptor.ts
src/app/core/interceptors/auth.interceptor.spec.ts
src/app/pages/metadata-manager/components/station-manager/station-manager.component.ts
src/app/pages/metadata-manager/components/station-manager/station-manager.component.spec.ts
src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.ts
src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.spec.ts
src/app/pages/metadata-manager/components/preparation-category-manager/preparation-category-manager.component.ts
src/app/pages/metadata-manager/components/section-category-manager/section-category-manager.component.ts
src/app/pages/metadata-manager/components/logistics-item-manager/logistics-item-manager.component.ts
src/app/pages/metadata-manager/components/logistics-item-manager/logistics-item-manager.component.spec.ts
src/app/pages/settings/components/team-tab/team-tab.component.ts
src/app/pages/daily-prep/daily-prep.page.ts
src/app/pages/daily-prep/daily-prep.page.spec.ts
src/app/pages/prep-day/prep-day.page.ts
src/app/pages/prep-day/prep-day.page.spec.ts
src/app/pages/inventory/components/waste/waste.component.ts
src/app/pages/inventory/components/waste/waste.component.spec.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.ts
src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts
src/app/pages/platform-dashboard/platform-dashboard.page.ts
src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.ts
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts
src/app/pages/bookings/components/table-sheet/table-sheet.component.ts
src/app/pages/bookings/components/table-sheet/table-sheet.component.spec.ts
src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.ts
src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.spec.ts
src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.ts
src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/pages/frontdesk/frontdesk-onboarding/front-desk-onboarding.component.spec.ts
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
src/app/pages/settings/settings.page.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-3: preserves — the metadata-manager files change only the confirm-button key and the success-notice key shown after a remove; the remove calls, the cascade to recipes and dishes and the server-side consistency are untouched.
- INV-6: preserves — the glob `src/app/**/*ai*` matches only the letters "ai" in `daily-prep` and `frontdesk-onboarding`; no model call is added or changed, the browser still calls no model.
- The scope is otherwise client-side wording: one shared confirm-button picker, one interceptor toast choice by HTTP method, call-site keys and one dictionary key; no server route, schema, permission, tenancy or storage rule changes, and every confirm still blocks the action until the user answers.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the confirm modal (`ConfirmModalService`, family `feedback`, `docs/brain/component-families.md`) keeps its API and only chooses a better default button key; every notice reuses the existing message service and existing generic keys. uses: `delete`, `remove`, `confirm`, `team_invite_cancel`, `event_quote_withdraw`, `bk_cancel_yes`, `delete_error_generic`, `metadata_delete_success`, `load_failed`, `export_failed`, `pb_send_failed`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: every delete / remove / cancel confirm in scope still goes through `ConfirmModalService` and still does nothing on cancel; this plan only changes the button text; the first [human] card presses cancel once and sees nothing removed.
- loading-and-error-states — exception — why: no screen loads differently and no retry is added; only the wording of existing failure notices changes (the platform dashboard's failed read now says `load_failed`)
- modal-centered — exception — why: the confirm modal's shell, position and size are not touched; only the text of its confirm button
- modal-scrollable — exception — why: the confirm modal's shell and body are not touched; only the text of its confirm button
- ai-knows-now — exception — why: no model call is added or changed
- deleted-product-keeps-recipe-row — exception — why: no delete behaviour changes (what is removed, what stays in recipes); only the confirm-button text and the notice wording
- one-breakpoint-set — exception — why: no stylesheet or media query is touched
- hints-in-tooltips — exception — why: no hint or tooltip is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes; only the wording of confirm buttons and notices
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is added or moved; the delete icons keep their place and aria-labels
- house-keyboard-focus — exception — why: no control gains or loses focus behaviour; the confirm modal keeps its markup
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: no loader is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef deleting an item, I want the red button to say "מחיקה", not "שמור", so that I know I am deleting and not keeping.
- As a chef whose delete or load failed, I want the notice to say that the delete or the load failed, so that I do not think I lost something I saved.
- As a chef saving a form, I want the notice to keep saying it was saved.

## Functional Requirements

### Must Have (P0)
- [ ] `ConfirmModalService.resolveSaveLabel` picks the confirm-button key in this order: an explicit `saveLabel`; a `title` starting `approve_` → `save_approved_<rest>`; a `title` starting `add_` → `save_<rest>`; a `title` starting `save` → `save` (keeps `save_price`); a `title` equal to `remove` or ending `_remove` → `remove`; `variant: 'danger'` → `delete`; anything else → `confirm`. The signal defaults and the reset in `choose()` stay as they are (they are never shown).
- [ ] In `auth.interceptor.ts` the refusal toast for a request whose method is DELETE is `translate('delete_error_generic')`; POST, PUT and PATCH keep `saveRefusalMessage(...)`; the `save.refused` log line is unchanged.
- [ ] One dictionary key is appended at the end of `public/assets/data/dictionary.json` (last section, after `pb_replies_waiting`): `waste_cancel_failed` = "ביטול הרשומה נכשל, נסו שוב".
- [ ] Notices (key now → key after): station / prep-category / section-category / event-type remove success `metadata_updated_success` → `metadata_delete_success`; daily-prep and prep-day remove failure `daily_prep_save_failed` / `live_prep_save_failed` → `delete_error_generic`; waste cancel failure `waste_save_failed` → `waste_cancel_failed`; platform-dashboard `loadAiUsage` and `toggleAiDrill` `save_failed` → `load_failed`, `exportFrontDeskCsv` and `downloadCsv` `save_failed` → `export_failed` (`toggleInternal` keeps `save_failed`); invoices-list `downloadExport` `save_failed` → `export_failed`; front-desk onboarding `sendTestRequest` `onboarding_save_failed` → `pb_send_failed` (its `save` keeps `onboarding_save_failed`).
- [ ] Confirm buttons given at the call site (`saveLabel`): station remove `'delete'` (its text says "למחוק"), coefficient event-type remove `'delete'`, logistics question delete `'delete'`, logistics hide `'remove'`, prep-category remove `'remove'`, section-category remove `'remove'`, front-desk question remove `'remove'`, team-tab invite cancel `'team_invite_cancel'` (replaces its `title`), event-quote withdraw `'event_quote_withdraw'`, table-sheet cancel booking `'bk_cancel_yes'`. The nine danger-variant deletes and the three `title: 'remove'` / `'labour_rate_remove'` removes need no edit: the helper fixes them.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: wording of confirm buttons and notices only; no page frame, list or section changes.
- RTL: no layout change; all texts are dictionary keys through `translatePipe` / `translate`.
- Hebrew value added: `waste_cancel_failed` "ביטול הרשומה נכשל, נסו שוב". Reused Hebrew: `delete` "מחיקה", `remove` "הסר", `confirm` "אשר", `delete_error_generic` "שגיאה בעת המחיקה", `metadata_delete_success` "המחיקה בוצעה בהצלחה", `load_failed` "לא הצלחנו לטעון את הנתונים. בדקו את החיבור ונסו שוב.", `export_failed` "הייצוא נכשל, נסו שוב", `pb_send_failed` "הבקשה לא נשלחה — נסו שוב", `bk_cancel_yes` "כן, לבטל את ההזמנה", `team_invite_cancel` "בטל הזמנה", `event_quote_withdraw` "ביטול הגרסה".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Fix the confirm-button picker once — rewrite `resolveSaveLabel` to the order in Must Have (explicit → `approve_` → `add_` → `save…` → `remove` / `*_remove` → danger → `confirm`); add the cases listed in Done-when — `src/app/core/services/confirm-modal.service.ts`, `src/app/core/services/confirm-modal.service.spec.ts`
- [x] A2: Fix the refused-delete toast once — in the `refusal && isWrite` branch choose `delete_error_generic` when `req.method === 'DELETE'`, else `saveRefusalMessage(...)`; add the three cases — `src/app/core/interceptors/auth.interceptor.ts`, `src/app/core/interceptors/auth.interceptor.spec.ts`
- [x] A3: Append the dictionary key `waste_cancel_failed` (Hebrew exactly as in Must Have) once, after the last entry of the last section — `public/assets/data/dictionary.json`
- [x] A4: Metadata removes — station (label `'delete'`), coefficient event type (label `'delete'`), preparation category and section category (label `'remove'`): pass `saveLabel`, and show `metadata_delete_success` after the remove; update the station and coefficient specs (remove case: label and success key; add a rename case in the station spec that keeps `metadata_updated_success` and `saveLabel: 'save'`) — `src/app/pages/metadata-manager/components/station-manager/station-manager.component.ts`, `src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.ts`, `src/app/pages/metadata-manager/components/preparation-category-manager/preparation-category-manager.component.ts`, `src/app/pages/metadata-manager/components/section-category-manager/section-category-manager.component.ts`, `src/app/pages/metadata-manager/components/station-manager/station-manager.component.spec.ts`, `src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.spec.ts`
- [x] A5: Call-site confirm labels the helper cannot guess — logistics question delete `'delete'` and hide `'remove'`, front-desk question remove `'remove'`, team-tab invite cancel `saveLabel: 'team_invite_cancel'` instead of `title`, event-quote withdraw `'event_quote_withdraw'`, table-sheet cancel booking `'bk_cancel_yes'` (the spec's `toHaveBeenCalledWith('bk_cancel_confirm')` gets the options object); `src/app/pages/settings/components/team-tab/team-tab.component.spec.ts` is not changed (it only checks `toHaveBeenCalled()` and belongs to plan 990's scope) — `src/app/pages/metadata-manager/components/logistics-item-manager/logistics-item-manager.component.ts`, `src/app/pages/metadata-manager/components/logistics-item-manager/logistics-item-manager.component.spec.ts`, `src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.ts`, `src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/request-kind-card.component.spec.ts`, `src/app/pages/settings/components/team-tab/team-tab.component.ts`, `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.ts`, `src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts`, `src/app/pages/bookings/components/table-sheet/table-sheet.component.ts`, `src/app/pages/bookings/components/table-sheet/table-sheet.component.spec.ts`
- [x] A6: Failed deletes and cancels say so — daily-prep `remove` and prep-day `remove` catch → `delete_error_generic`; waste `cancel` catch → `waste_cancel_failed` (waste `save` keeps `waste_save_failed`); update the three specs (in the daily-prep spec the line `expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('daily_prep_save_failed')` belongs to the save-on-hand case and stays; add or change the remove case) — `src/app/pages/daily-prep/daily-prep.page.ts`, `src/app/pages/daily-prep/daily-prep.page.spec.ts`, `src/app/pages/prep-day/prep-day.page.ts`, `src/app/pages/prep-day/prep-day.page.spec.ts`, `src/app/pages/inventory/components/waste/waste.component.ts`, `src/app/pages/inventory/components/waste/waste.component.spec.ts`
- [x] A7: Failed reads, exports and sends say so — platform-dashboard (`loadAiUsage`, `toggleAiDrill` → `load_failed`; `exportFrontDeskCsv`, `downloadCsv` → `export_failed`; `toggleInternal` unchanged), invoices-list `downloadExport` → `export_failed`, front-desk onboarding `sendTestRequest` → `pb_send_failed`; add the spec cases — `src/app/pages/platform-dashboard/platform-dashboard.page.ts`, `src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts`, `src/app/pages/inventory/components/invoices-list/invoices-list.component.ts`, `src/app/pages/inventory/components/invoices-list/invoices-list.component.spec.ts`, `src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.ts`, `src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.spec.ts`
- [x] A8: Check the one other reader of the picker — run `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/confirm-modal/confirm-modal.component.spec.ts` and write the result in Execution Notes; if that spec or any spec outside the scope pins `'save'` as the default button key of a no-label confirm, STOP and offer `approved: <spec path>` — no file

## Technical Considerations
- Dependencies: `ConfirmModalService` is `providedIn: 'root'` and called from 61 files; its public API (`open`, `openTernary`, `choose`, the readonly signals) does not change, only the default of `saveLabel()` for callers that pass no label (`save` → `confirm`, or `delete` for `variant: 'danger'`). Callers that pass `saveLabel` or a `title` starting `approve_`, `add_` or `save` are unchanged. The nine danger-variant calls listed in the audit change from "שמור" to "מחיקה" and the three `title: 'remove'` / `'labour_rate_remove'` ones to "הסר"; the other no-label calls (file-import change kind, timeline replace, logistics phase done, dish-sales fills, platform promote, three metadata renames, quick-edit price change, front-desk assistant level, and the three 995b cancel and discard confirms until 995b lands) change from "שמור" to "אשר", which is true for them (none of them is a save).
- `refusalShownToUser(err)` is true for every data-API 400, so a page's own catch shows nothing after the interceptor's toast; the toast is therefore the only wording a refused delete shows.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `any`, single quotes, no semicolons in `.ts`; Hebrew only through dictionary keys; no new `.c-*` class; one dictionary key appended only.

## Out of Scope
- **995b** (the Human drafts it; 9 call sites in 3 source files that open plans 931 and 932 also write, so they wait for those plans): `src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts` (+ spec) — `copyLink` `save_failed` → new `copy_failed` "ההעתקה נכשלה, נסו שוב", discard confirm (`fd_discard_confirm`, line 489) `saveLabel: 'undo_changes'`; `src/app/pages/public-request/public-request.page.ts` (+ spec) — `copyLink` → `copy_failed`, `addToCalendar` `save_failed` → new `calendar_add_failed` "ההוספה ליומן נכשלה, נסו שוב"; `src/app/pages/public-request/public-request-status/public-request-status.page.ts` (+ spec) — `addToCalendar` → `calendar_add_failed`, `cancel` and `cancelBooking` `pb_send_failed` → new `pb_cancel_failed` "הביטול לא הצליח — נסו שוב", cancel confirms `saveLabel: 'pb_cancel'` and `'pb_cancel_booking'`. Until 995b lands, those three confirm buttons say "אשר" (this plan's helper) instead of "שמור".
- The dashboard business-performance card's `save_failed` and the `moduleGuard` notice kind — plan 986.
- Wording of messages that are already the right kind but could be nicer (`server_error` generic text, "עודכן בהצלחה" after adding or renaming a metadata term).
- `push_registry_master_error` "שגיאה בעדכון התבנית המשותפת" on a failed delete push in `metadata-manager.page.component.ts` (lines 521, 596): borderline, left as is.
- A shared helper for the notice itself (e.g. a `userMsg.failed('delete')` API): not built — the kinds are chosen by key at the call site, and the diff rule below guards against a relapse.
- Plan 986's `onSetInfoMsg` kind and the notice box look.

## Critical Questions
- Q: Should the default confirm button, when the caller gives no label and no danger variant, say "אשר" (`confirm`) instead of "שמור"? A: decided by Planner (recommended): yes — none of those callers is a save, and a rename or price change is confirmed, not saved, at that moment.
- Q: A danger-variant confirm with no label now says "מחיקה". Is that right for every such call? A: decided by Planner (recommended): yes for the nine found (all delete or remove); the one danger call that is not a delete (quote withdraw) gets its own label in this plan, and the diff rule asks for an explicit label on any new danger call that is not a delete.
- Q: Keep the three files of plans 931 and 932 out of 995 (995b)? A: decided by Planner (recommended): yes — two open plans write them; 995 stays at 17 source files that no other plan touches (except `src/app/pages/inventory/components/waste/waste.component.spec.ts` with 990 and `invoices-list.component.spec.ts` with 987, hence `Depends-on: 987, 990`).
- Q: "עודכן בהצלחה" after adding a metadata term or confirming a rename is a save wearing the word "updated". Change it to "נשמר"? A: decided by Planner (recommended): leave — it is not a delete or a load, so no kinds are mixed.

## Execution Notes
- behaviour (Planner, 2026-12-23, recommended answer; the Human grades it): "עודכן בהצלחה" stays after a metadata add or rename (a save); `push_registry_master_error` stays on a failed delete push (generic, not "save").
- The 9 call sites first listed as "995b" are plan 997 (plans 931 and 932 are merged, so those files are free).
- Audit: `drafts/995-message-audit.md` (499 notice calls, 108 confirm calls, 45 mismatches in 27 files, mismatches first, then a count of correct ones per kind: save 134, delete 60, load 8, other/generic 275 notices; delete/remove/cancel 21, save 11, discard/leave 19, other 32 confirms). Copy it next to the plan when it is saved.
- behaviour: the confirm button falls back to `confirm` ("אשר"), or `delete` ("מחיקה") for a danger variant — reverse: restore `return 'save'` at the end of `resolveSaveLabel`.
- behaviour: a refused DELETE shows `delete_error_generic`, not the save-refused text.
- behaviour: export and cancel failures get their own short keys (`export_failed`, `waste_cancel_failed`) instead of the save or send text.
- behaviour: "עודכן בהצלחה" stays for metadata adds and renames.
- size: 17 source files, 14 spec files, 1 dictionary file.
- Overlap: plan 986 changes `business-performance.component.ts` and `module.guard.ts`; this plan does not touch them. Plan 990 writes `src/app/pages/inventory/components/waste/waste.component.spec.ts` and `src/app/pages/settings/components/team-tab/team-tab.component.spec.ts`: this plan writes only the first. Plan 987 writes `invoices-list.component.html/.scss/.spec.ts`: this plan writes `invoices-list.component.ts` and the same spec. Hence `Depends-on: 987, 990`. Plan 987 appends to `dictionary.json` too (append-only, no clash of entries). Open plans 678, 918, 813, 768 share only a folder glob with this scope, not a file. Plans 931 and 932 write the three 995b files.
- cause note: Caused-by unknown — the wrong words come from many plans over time (447 dashboard card, 540 refusal toast, the original confirm default).
- Proposed default for `_shared/product-defaults.md` (do not edit that file here; the Human turns it on): id `message-matches-action`, `applies when: destructive-action`, rule "A save notice says saved, a delete notice and its confirm button say deleted or removed, and a failed read says it could not load; the three never share a word." `how`: `src/app/core/services/confirm-modal.service.ts` (the button picker) and the generic keys `delete_error_generic`, `metadata_delete_success`, `load_failed`, `export_failed`. Two `check:` lines a diff check can read (both measured on main `5546796c` by a throwaway script: rule A found 13 spots, all real mismatches — 8 fixed here, 4 in 995b, 1 in plan 986 — and no false positive; rule B found exactly the four metadata removes):
  - `check: files: src/app/**/*.ts; trigger: \n  (?:(?:async|private|protected|public)\s+)*\w*(?:[Dd]elete|[Rr]emove|[Cc]ancel|[Dd]iscard|[Ll]oad|[Ee]xport|[Cc]opy|[Dd]ownload|[Cc]alendar|[Dd]rill)\w*\s*\([^)]*\)[^{;]*\{(?:(?!\n  (?:(?:async|private|protected|public|readonly)\s+)*[#\w]+\s*\()[\s\S]){0,2500}?['"`](?:save_failed|\w+_save_failed|error_saving_\w+)['"`]; evidence: (?!x)x; exclude: **/*.spec.ts` — a member named delete, remove, cancel, discard, load, export, copy, download, calendar or drill that names a save-failed key.
  - `check: files: src/app/**/*.ts; trigger: \n  (?:(?:async|private|protected|public)\s+)*\w*(?:[Dd]elete|[Rr]emove)\w*\s*\([^)]*\)[^{;]*\{(?:(?!\n  (?:(?:async|private|protected|public|readonly)\s+)*[#\w]+\s*\()[\s\S]){0,2500}?onSetSuccessMsg\([^)]*['"`](?:\w*_saved\w*|\w*updated_success|\w*update_success|settings_saved)['"`]; evidence: (?!x)x; exclude: **/*.spec.ts` — a delete or remove member whose success notice says saved or updated.
  - plus `card`: the page with a delete button · press delete · the red button reads "מחיקה" or "הסר" and the notice after it says deleted or removed. The regexes cannot see a confirm button (a call's options are data), so the confirm half stays a card; after A1 a danger-variant confirm cannot say "שמור" by construction. Turn the rule on after 995, 995b and plan 986 are merged (zero existing gaps, no debt-baseline entry needed). Known blind spots: a key held in a variable, a method named `send` or `cancel` that names a send key, and a notice raised in a service the page calls.
- Not run here: the specs and the build (this is a draft); the audit and the two regexes were run read-only against the repo, the plan checks (`--arch --reuse --adopt --defaults --deps`, name similarity) were run on the draft.

Builder, 2026-12-24:
- `pnpm run build` → exit 0.
- `pnpm exec ng test` on the 20 changed and neighbouring specs → 355 of 356; the one failure was a new coefficient case of mine, fixed, then that spec alone → 17 SUCCESS.
- `pnpm exec ng test` on the other specs of the focused list → 1347 SUCCESS, 2 FAILED (`menu-export.service` section fallback, `file-import` plan 994 phone layout); both specs run alone → 36 SUCCESS (order-dependent, not from this diff).
- `vitest run` on the 10 focused server tests and `node --test` on the 5 `scripts/test/style-*` files → all exit 0.
- A8: `confirm-modal.component.spec.ts` passed unchanged; no spec pins `'save'` as the default key of a no-label confirm.
- e2e specs in the focused list were not run (no running app in this folder).
