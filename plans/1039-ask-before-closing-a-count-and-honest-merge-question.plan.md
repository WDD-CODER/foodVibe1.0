# Plan 1039 — Ask before a stock count is closed, and say plainly that a client merge is final

Status: done
Track: fix
Depends-on: 1034, 1038
Caused-by: unknown
Snapshot: 30175289f819776b96cd6bb62586c56d751ab735

## Problem Statement

Two actions that cannot be taken back do not say so at the moment of the press.

1. **"סיום ספירה" closes a stock count on one press.** The stock of every counted product is set to the typed amounts,
   and a closed count cannot be edited, deleted or reopened (the server answers `COUNT_FINAL`). The button sits beside
   the save button, and the only question it ever asks is about unsaved changes in the area editor.
2. **The merge question promises a way back that does not exist.** "מיזוג לקוח כפול" asks: "…והלקוח הזה יעבור לסל
   המחזור. להמשיך?". The merged client cannot be restored: the server refuses it and the app itself has the text
   "הלקוח הזה מוזג ללקוח אחר ולא ניתן לשחזר אותו".

Found by the capability audit of 2026-12-30.

## Goals & Success Criteria

**Primary:** closing a count asks once and does nothing on cancel; the merge question says the merge cannot be undone.

- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` passes. New cases: a press on `[data-testid="stk-finalize"]` opens the confirm question with the key `stk_finalize_confirm`; on cancel no finalize request is sent, the sheet keeps its typed amounts and the view stays on the sheet; on confirm the count is closed once, as today; with the area editor open and unsaved, its own leave question still comes first.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/clients/components/client-profile/client-profile.component.spec.ts` passes. New case: picking a client to merge into opens the confirm question with the key `client_merge_confirm_final`.
- [x] [auto] `node scripts/app-guide.mjs --check` → exit 0.
- [x] [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [human] `/inventory/count` · mark one product as counted and press "סיום ספירה" · a question says the stock will be updated and that it cannot be undone; "ביטול" leaves the sheet as it was, with the amount still typed.
- [x] [human] The same question · confirm · "הספירה נסגרה" shows and the screen moves to "מתחת למינימום", as before.
- [x] [human] A client's page · press "מיזוג לקוח כפול" and pick another client · the question says this client will be deleted and that the merge cannot be undone, with no mention of "סל המחזור"; "ביטול" changes nothing.

## Execution Mode
- Parallel: no — it changes `stock-count.component.ts`, as plan 1038 does
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/clients/components/client-profile/client-profile.component.ts
src/app/pages/clients/components/client-profile/client-profile.component.spec.ts
public/assets/data/dictionary.json
docs/app-guide/stock-count.md
docs/app-guide/client-profile.md
public/assets/data/tours.he.json
e2e/ui/636-3.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — two client components ask a question before calls they already make; no server file, data service or schema changes.

## Reuse Check

- none — both questions use the shared `ConfirmModalService` (`src/app/core/services/confirm-modal.service.ts`) as it is; uses: none (no template or stylesheet changes)

## Adopt Check

- none — why: no new capability and no package change

## Defaults

- confirm-destructive-action — exception — why: nothing is deleted by the count, and the merge already asks; the plan itself adds the shared confirm question to the count and corrects the merge's text, and its own [human] items check both
- unsaved-changes-on-leave — exception — why: no form is added or changed; the count keeps its own leave question
- loading-and-error-states — exception — why: no data request is added or changed
- one-breakpoint-set — exception — why: no stylesheet changes
- modal-centered — exception — why: the question is the shared confirm modal as it is; no popup is built or changed
- modal-scrollable — exception — why: the question is the shared confirm modal as it is; no popup is built or changed
- disabled-explains-why — exception — why: the button's disabled state and its reason are untouched
- house-keyboard-focus — exception — why: the shared confirm modal already owns Escape, Enter and the return of focus
- tooltip-tap-dismiss — exception — why: no tooltip is added or changed
- house-scroll — exception — why: no scrolling block is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want to be asked before a count is closed so that a slip of the finger does not overwrite my stock.
- As a chef, I want the merge question to tell me the truth so that I do not merge a client believing I can get it back.

## Functional Requirements

### Must Have (P0)
- [x] "סיום ספירה" asks through the shared confirm modal before the finalize request, after the area editor's own leave question.
- [x] Cancel sends nothing and keeps every typed amount.
- [x] The merge question uses a new text that says the client is deleted and the merge cannot be undone.
- [x] The guide pages of both screens say the truth.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-form — ספירת מלאי (`/inventory/count`): no frame change; the button asks through the shared confirm modal.
- Page recipe: recipe-detail — כרטיס לקוח (`/clients/:id`): no frame change; only the text of its existing question changes.
- New keys in `public/assets/data/dictionary.json` (appended; `client_merge_confirm` stays in the file, unused):
  - `stk_finalize_confirm`: "סיום הספירה מעדכן את המלאי של כל מה שסומן ״נספר״, ואי אפשר לערוך או לבטל אותה אחר כך. לסיים?"
  - `client_merge_confirm_final`: "כל האירועים, הבקשות וההזמנות של הלקוח יעברו ללקוח שבחרת, והלקוח הזה יימחק. אי אפשר לבטל מיזוג. להמשיך?"
- Existing keys used as they are: `stk_finalize` (the confirm button's label), `client_merge`.

## Mockups
- none — no page changes its look: the count gets the shared confirm question the app already shows elsewhere, and the merge question keeps its window with a corrected sentence

## Atomic Sub-tasks

- [x] A1: Ask once before a stock count is closed, because a closed count cannot be changed — in `stock-count.component.ts` inject `ConfirmModalService` (`src/app/core/services/confirm-modal.service.ts`) and change `finalize()` to: `if (!(await this.leaveEditor_())) return false`, then `if (!(await this.confirmModal_.open('stk_finalize_confirm', { saveLabel: 'stk_finalize' }))) return false`, then `return this.run(true)`. The button's disabled state and its `appDisabledWhy` reason are untouched, so the question never opens for a blocked button. Append the key `stk_finalize_confirm`. Add the spec cases of the first Done-when item — `src/app/pages/inventory/components/stock-count/stock-count.component.ts`, `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A2: Tell the truth in the merge question: the client is deleted and cannot be restored — in `client-profile.component.ts` `onMergePicked`, open the confirm with `'client_merge_confirm_final'` in place of `'client_merge_confirm'` (the `saveLabel: 'client_merge'` stays). Append the key `client_merge_confirm_final`; leave `client_merge_confirm` in the dictionary. Add or update the spec case — `src/app/pages/clients/components/client-profile/client-profile.component.ts`, `src/app/pages/clients/components/client-profile/client-profile.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A3: Make the guide pages of both screens match — `docs/app-guide/stock-count.md`: in the "סיום ספירה" row replace "No confirmation window." with "Asks once before closing."; `docs/app-guide/client-profile.md`: in the "מיזוג לקוח כפול" row replace "this client goes to the trash" with "this client is deleted for good, after a question that says so". The tour steps of both screens keep their texts. Then run `node scripts/app-guide.mjs --write` and `node scripts/app-guide.mjs --check` — `docs/app-guide/stock-count.md`, `docs/app-guide/client-profile.md`, `public/assets/data/tours.he.json`

## Technical Considerations
- Dependencies: `ConfirmModalService`; `StockCountComponent.finalize`, `leaveEditor_`, `run`; `ClientProfileComponent.onMergePicked`.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: the log-query Done-when item; Page recipe lines; new dictionary keys named; hotspots appended only. The guide files reach `main` with the app-guide run, and plan 1038 changes the same component file first.

## Out of Scope
- Reopening, editing or deleting a closed count.
- Restoring a merged client.
- A question before a request is approved: approving stays one press, because its result (the booking or the event) can still be cancelled or changed.
- The question before a goods receipt is saved (plan 1037).

## Critical Questions
- none

## Execution Notes
- 2026-12-30, by hand in wt-3, on top of the 1038 branch. The new cases failed on the old code; all 118 tests of the two files pass now; build ok, lint 0 errors, guide ok, kit-checks and scope ok (against the 1038 branch). Tried in the running app: cancel sends nothing and keeps the amount, confirm closes once; the merge question was cancelled, nothing merged.
- open: `e2e/ui/636-3.spec.ts` presses "סיום ספירה" and expects "הספירה נסגרה" at once; it now needs one more press on the question. The file is outside this scope and does not run in CI: waits for the Human's `approved:`.
- approved: `e2e/ui/636-3.spec.ts` (the Human, 2026-12-31). It presses the new question once more; the open line above is closed.
