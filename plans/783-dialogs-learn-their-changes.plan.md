# Plan 783 — Every popup and panel knows when it holds changes, and the last two line removals get an undo

Status: draft
Depends-on: 780
Snapshot: 3cbd51f5

## Problem Statement

After plan 780, a popup's Cancel and X ask before discarding, but only in popups that tell the frame they hold edits.
Several do not: adding or editing a client, a knowledge answer, a new inquiry, and the three platform dialogs close
without a word whatever was typed. The quick-edit product panel asks with a hand-made box instead of the app's confirm
popup. Three inline "cancel" buttons on the metadata page drop a draft without asking, and the metadata page's leave
check only counts one of its drafts. The client profile route has a leave guard that never fires, because the page
does not say when it has changes. Two line removals (a cook-view step, clearing a recipe ingredient line) remove the
line with no undo, while every other line removal offers one.

The Human decided on 2026-11-30: Cancel and X ask like Escape ("yes fix cancel"), and removing one line keeps an undo
instead of a confirm ("undo for lines"; D131).

## Goals & Success Criteria

**Primary:** every popup and inline editor that holds typed edits asks before Cancel / X / Escape throws them away,
the client profile asks before leaving with an open edit, and every single-line removal has an undo.

- [auto] `pnpm run test:ci` passes, including new spec cases: client form Cancel inside a shell calls
  `requestClose()` and outside one emits `cancelled`; quick-edit panel inline cancel with changes asks through
  `ConfirmModalService.openTernary`; client profile `hasRealChanges()` is true only with the edit popup open and
  changed; metadata page `hasRealChanges()` counts the AI-model and logistics drafts; `removeWorkflowItem` and
  `clearIngredient` restore the line on undo.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/783-1.spec.ts`: clients list → add client → type a name → press Cancel → the confirm popup with the
  text of `unsaved_changes_confirm` appears; press stay → the add-client popup is still open with the name kept.
- [human] New client, edit client, knowledge answer, new inquiry, a platform dialog · type something, then press
  Cancel · a question asks whether to leave without saving; "stay" keeps what you typed; with nothing typed Cancel
  closes at once.
- [human] Recipe builder · open a product's quick edit inside an ingredient row, change the price, press Cancel · the
  app's own confirm popup asks (leave / save and leave / stay), not a small box inside the row.
- [human] Metadata page · change a coefficient (or reorder AI models, or edit a logistics item) and press its
  Cancel · you are asked before the change is dropped.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed
  (default confirm-destructive-action) — here, the declared undo exception: cook view (edit mode) · remove a prep
  step · the step is gone and an undo message appears; press undo · the step is back in the same place. Recipe
  builder: clear an ingredient line → undo brings back its name, amount, unit and supplier.
- [human] the form's page · change one field, then follow a link out of the page · a question asks whether to leave or stay
  (default unsaved-changes-on-leave) — here: a client's profile · open "edit client", change the phone, click a menu
  link in the header.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
  (default house-keyboard-focus)

## Execution Mode
- Parallel: yes
- Concurrent plans: the other wave 1 plans (779, 781, 782). Starts only after 780 is merged (Depends-on: 780).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/shared/client-form/**
src/app/shared/new-inquiry-dialog/**
src/app/pages/clients/components/client-list/client-list.component.html
src/app/pages/clients/components/client-profile/**
src/app/pages/frontdesk/knowledge/knowledge.page.ts
src/app/pages/frontdesk/knowledge/knowledge.page.html
src/app/pages/frontdesk/knowledge/knowledge.page.spec.ts
src/app/pages/platform-dashboard/components/front-desk-admin-dialog/**
src/app/pages/platform-dashboard/components/grant-access-dialog/**
src/app/pages/platform-dashboard/components/platform-business-dialog/**
src/app/pages/metadata-manager/components/ai-model-manager/**
src/app/pages/metadata-manager/components/coefficient-manager/**
src/app/pages/metadata-manager/components/logistics-item-manager/**
src/app/pages/metadata-manager/metadata-manager.page.component.ts
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/cook-view/cook-view.page.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
public/assets/data/dictionary.json
e2e/ui/783-1.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts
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

- INV-3: preserves — the metadata-manager edits only add a confirm question before a client-side draft is dropped
  and widen the page's leave check; nothing about cross-document writes changes.
- INV-6: preserves — `ai-model-manager` only gains a confirm before its reorder draft is dropped; no AI call moves or
  is added.

## Reuse Check

- none — every piece exists: the shell's `requestClose()` (plan 780), `ConfirmModalService`,
  `UserMsgService.onLineRemoved`, `pendingChangesGuard`; this plan only wires them in.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: src/app/core/services/confirm-modal.service.ts (through the shell's
  discard question, and directly for the inline metadata cancels and the inline quick-edit panel)
- confirm-destructive-action — exception — why: removing one line (a cook-view step, clearing a recipe ingredient
  line) keeps an undo that restores it at once (Human 2026-11-30 "undo for lines"; D131)
- unsaved-changes-on-leave — applies — how: src/app/core/guards/pending-changes.guard.ts (client profile gets the
  `hasRealChanges()` hook its route already expects; metadata page's hook counts every draft); popups use the shell's
  `[hasChanges]`
- house-keyboard-focus — applies — how: family modal-shell (app-modal-shell owns Escape, the Tab trap and the return
  of focus)
- empty-state-on-list — exception — why: no list's empty case is added or changed (empty states are a later wave plan)
- loading-and-error-states — exception — why: no data request is added or changed (load errors are plan 779)
- app-list-container — exception — why: no list layout is added or changed; client list only gains `[hasChanges]` on
  its add popup
- row-action-icons — exception — why: no row action is added or changed; the cook-view step and ingredient-line
  remove buttons keep their current look (their icons are a later wave plan)
- tooltip-tap-dismiss — exception — why: no tooltip or disabled reason is added or changed
- one-breakpoint-set — exception — why: no `@media` rule is added; A2 only deletes the `.qep__unsaved-*` rules
- anchored-popup — exception — why: no floating box is added; the question is the centred confirm popup
- disabled-explains-why — exception — why: the only `[disabled]` kept are Cancel buttons disabled while their own
  save runs (the default's own exception); none is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want every popup's Cancel to ask before it throws away what I typed, so that no form is safer than
  another.
- As a chef, I want a removed step or a cleared ingredient line to have an undo, like every other line, so that a
  slip is fixed in one tap.
- As a chef, I want to be asked before I leave a client's profile with an unsaved edit open.

## Functional Requirements

### Must Have (P0)
- [ ] Client add / edit, knowledge add / edit, new inquiry and the three platform dialogs pass `[hasChanges]` and
      their Cancel uses `requestClose()`.
- [ ] The quick-edit product panel asks through `ConfirmModalService` (inside a popup through the shell; inline in
      the recipe accordion through `openTernary`); its hand-made `.qep__unsaved-overlay` is removed.
- [ ] The three metadata inline cancels ask when their draft has changes; the metadata page's `hasRealChanges()`
      also counts the AI-model and logistics drafts.
- [ ] Client profile implements `hasRealChanges()`, so the route's existing `pendingChangesGuard` asks.
- [ ] `removeWorkflowItem` (cook view) and `clearIngredient` (recipe ingredients table) show the `line_removed` undo
      toast and restore the line exactly on undo.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new screen, no layout change. Page recipe: none — no page or route is added or reframed.
- The question is the existing one (`unsaved_changes_confirm`, `leave_without_saving`, `save_and_leave`). The undo
  text is the existing `line_removed`. If any new text is needed, append it to `public/assets/data/dictionary.json`.
- With no edits, Cancel closes at once, exactly as today.

## Atomic Sub-tasks

- [x] A1: Teach the remaining popups that they hold edits —
  - `client-form.component.ts`: add public `hasChanges(): boolean` (true when a field differs from the client it
    opened with, or any field is filled for a new client); `inject(ModalShellComponent, { optional: true })`; its
    Cancel (`client-form.component.html:101`) calls `shell ? shell.requestClose() : cancelled.emit()`.
    `client-list.component.html:299` and `client-profile.component.html:218`: add `#form` on `<app-client-form>` and
    `[hasChanges]="form.hasChanges()"` on the shell.
  - `new-inquiry-dialog.component.ts/.html`: a computed `hasChanges_` (any of `eventName_`, `date_`, `guests_`,
    `eventType_`, `note_` non-empty, or a client picked); `#shell` and `[hasChanges]="hasChanges_()"` on the shell;
    Cancel (html:85) → `shell.requestClose()`.
  - `knowledge.page.ts/.html`: a computed `isFormDirty_` (question, answer, topic, public flag or variations differ
    from what the form opened with); `#shell` and `[hasChanges]="isFormDirty_()"` on the form popup (html:145); its
    Cancel → `shell.requestClose()`.
  - `front-desk-admin-dialog`, `grant-access-dialog`, `platform-business-dialog` (`.ts/.html`): a computed
    `hasChanges_` (a field differs from the values the dialog opened with); `#shell` and `[hasChanges]` on the shell;
    Cancel → `shell.requestClose()` (keep `[disabled]="isSaving_()"`). The business dialog's history close
    (html:132) is a step back, not a discard: leave it.
- [x] A2: Replace the quick-edit panel's hand-made question with the app's confirm popup —
  `quick-edit-product-panel.component.ts`: inject the shell optionally (replacing the `insideShell_` check where it
  is used); `onCancel()` → inside a shell `shell.requestClose()`, else `requestClose()`. `requestClose()` (inline, the
  recipe accordion), when dirty, asks with `ConfirmModalService.openTernary('unsaved_changes_confirm', { variant:
  'warning', saveLabel: 'leave_without_saving', saveButtonLabel: 'save_and_leave' })`: confirm → `cancelled.emit()`,
  save → `onSave()`, cancel → stay. Delete `shouldShowUnsavedConfirm_`, `onDiscardAndClose()`, the
  `.qep__unsaved-overlay` block in the template and the `.qep__unsaved-*` rules in the component SCSS. Update the
  spec. Touch `quick-edit-product-modal` only if the panel's `cancelled` wiring needs it.
- [x] A3: Ask before an inline metadata cancel drops a draft — `ai-model-manager.component.html:87`,
  `coefficient-manager.component.html:125`, `logistics-item-manager.component.html:222`: the cancel handler, when the
  draft is dirty (`isDirty_()` / `isDirty()` / `isDirty()`), awaits `ConfirmModalService.open('unsaved_changes_confirm',
  { variant: 'warning', saveLabel: 'leave_without_saving' })` and drops the draft only on yes.
  `metadata-manager.page.component.ts:147` `hasRealChanges()` also returns true when the AI-model manager or the
  logistics manager is dirty (read them through `viewChild` as the coefficients one is; expose a public
  `hasChanges()` on each where the dirty check is protected). Spec case in `src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts`.
- [x] A4: Make the client profile's leave guard work — `client-profile.component.ts` implements `hasRealChanges()`:
  true while `isEditOpen_()` and the client form (`viewChild(ClientFormComponent)`) `hasChanges()`. The route already
  has `canDeactivate: [pendingChangesGuard]` (`app.routes.ts:180`); routes are not edited. Spec case beside it.
- [x] A5: Give the two bare line removals an undo — `cook-view.page.ts:1158` `removeWorkflowItem`: keep the removed
  control and its index, renumber, then `userMsg.onLineRemoved(translation.translate('line_removed'), restore,
  destroyRef)`; restore inserts the same control back at the index and renumbers again.
  `recipe-ingredients-table.component.ts:612` `clearIngredient`: snapshot `group.getRawValue()` and the row options
  before clearing; restore patches them back and re-runs `updateValueAndValidity`. Shape as in
  `recipe-builder.page.ts:1143`. Spec cases in `src/app/pages/cook-view/cook-view.page.spec.ts` and the table's spec.
- [x] A6: Write `e2e/ui/783-1.spec.ts` (the [ui] card).

## Technical Considerations
- Dependencies: `ModalShellComponent.requestClose()` (plan 780), `ConfirmModalService`, `UserMsgService.onLineRemoved`,
  `pendingChangesGuard`.
- New files needed: `e2e/ui/783-1.spec.ts`.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: `[auto]` log-query item present; `app.routes.ts` not edited; `dictionary.json` append-only if a
  key is needed; no new Lucide icon; no file added under a `breadcrumbs.md` folder.
- A child component inside a shell reaches it with `inject(ModalShellComponent, { optional: true })`: the element
  injector follows where the child is declared, and it is declared inside `<app-modal-shell>` in the host template.
  Outside a shell the inject returns null and the old output is used.

## Out of Scope
- Moving hand-made overlays (supplier-orders, prep-sheets, event-closing, deposit-paid, not-closed, menu export
  sheet, paste-ingredients, trash history, equipment mobile panel, export preview) onto `app-modal-shell`.
- Adding `canDeactivate` to routes that have none (knowledge, public request, diagnosis).
- Other confirm-destructive breaks the audit found (menu types, AI shots, closed dates, diagnosis rows …).
- Popups with nothing to lose (client merge pick, do-not-contact reason, knowledge import) — unchanged.

## Critical Questions
- Q: Cancel / X ask like Escape? A: decided — the Human, 2026-11-30, "yes fix cancel".
- Q: Removing one line: undo or confirm? A: decided — undo (the Human, 2026-11-30, "undo for lines"; D131).

## Execution Notes
- order: runs before 703–718, 720 and 757 (714 shares the metadata managers, 715 the recipe ingredients table, 716
  `cook-view.page.ts`, 707 knowledge); they rebase after (Human 2026-11-30).
- split: this is Milestone 2 of plan 780's first draft (Human 2026-11-30).
- decision: behaviour: the client profile's leave check counts only the open edit popup (the profile page has no
  other form) — reverse: extend `hasRealChanges()`.
- decision: behaviour: the platform business dialog's history sub-view close is a step back and does not ask —
  reverse: route it through `requestClose()`.
- decision: behaviour: the client form reaches the shell only when the host's own template frames it
  (`inject(…, { host: true })`); inside the client picker its Cancel still steps back at once, because the outer
  shell's `requestClose()` would close the whole new-request popup — reverse: drop `host: true`.
- decision: behaviour: the new-inquiry popup does not ask while the add-client view shows (Escape there is a step
  back) — reverse: bind `[hasChanges]="hasChanges_()"`.
- decision: behaviour: the metadata page's `confirmLeave()` also asks the plain leave question for a logistics or
  AI-model draft (the route guard calls `confirmLeave`, so counting in `hasRealChanges()` alone would not ask); with
  a coefficient draft too, two questions in turn — reverse: return only the coefficients' `confirmLeave()`.
- decision: behaviour: a click inside any popup no longer counts as a click outside the open quick-edit row, so
  answering the discard question does not ask again — reverse: remove the `POPUP_SELECTOR` line in
  `onAccordionClickOutside`.
- decision: behaviour: the cook-view step undo does nothing once edit mode was entered again (the rebuilt form
  already holds the saved step) — reverse: drop the `workflowResetTrigger_` check.
- decision: behaviour: no reload / tab-close warning added to the client profile (not in the plan) — reverse: call
  `warnBeforeUnload` with `hasRealChanges()`.
- seen: `src/app/shared/client-picker/client-picker.component.html:2` — the add-client view inside a popup drops a
  typed name or phone on Cancel or Escape without asking (new inquiry, new request); the picker is outside the scope.
- evidence (code at 824237c9):
  - `pnpm run build` → exit 0
  - `pnpm run lint` → exit 0 (0 errors, 71 warnings)
  - `pnpm run test:ci` → exit 0, `TOTAL: 3400 SUCCESS`
  - `orch-state.mjs prepare` → ok; `kit-manifest-check.mjs --root .` → ok, 0 unclassified;
    `scope-check.mjs --diff=origin/orch/cleanup-w1` → `SCOPE: ok`; `kit-checks.mjs` → `KIT_CHECKS: ok (6 checks)`
  - `override-check`, `lint:icons`, `lint:no-native-select`, `plan-ledger-check`, `breadcrumbs-check` → exit 0;
    `ci-scope-check --checkout-branch` → exit 0 (skipped: no branch argument)
  - `log-query.mjs --since=plan-start --level=error` → exit 0, `SKIP: no database configured`
  - `e2e/ui/783-1.spec.ts` written, not run
