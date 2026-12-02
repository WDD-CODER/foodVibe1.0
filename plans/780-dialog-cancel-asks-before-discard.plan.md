# Plan 780 — Cancel and X ask before throwing away changes, the same as Escape

Status: draft
Depends-on: none
Snapshot: 3cbd51f5

## Problem Statement

A chef types into a popup (a new product, an AI recipe draft, a new unit), then presses the popup's own Cancel button
or its X. Everything typed is gone at once, with no question. Pressing Escape or clicking outside the same popup does
ask first (`app-modal-shell [hasChanges]`, plan 498). So the safe path is the accidental one and the deliberate-looking
button is the dangerous one.

The Human decided on 2026-11-30 ("yes fix cancel"): Cancel and X ask exactly like Escape. This reverses plan 498's
D2 ("explicit Cancel / X does not ask"; human-decisions D130 covered only Escape / backdrop).

This plan fixes the shared popup frame and the 14 popups that already tell it they hold edits. Plan 783 (Depends-on:
780) does the popups and panels that do not know their edits yet, and the two line removals with no undo.

## Goals & Success Criteria

**Primary:** in the 14 popups that pass `[hasChanges]`, Cancel, X, Escape and a click outside all go through one
discard question; with no edits they close at once.

- [auto] `pnpm run test:ci` passes, including the new `src/app/shared/modal-shell/modal-shell.component.spec.ts`
  cases: `requestClose()` with `hasChanges` false emits `dismissed` at once; with `hasChanges` true it asks, emits on
  "leave", does not emit on "stay"; with `dismissible` false it does nothing; with `saveAndClose` set it offers the
  third button.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] `e2e/ui/780-1.spec.ts`: inventory list → open quick add product → type a name → press Cancel → the
  confirm popup with the text of `unsaved_changes_confirm` appears; press stay → the quick add popup is still open
  with the name kept.
- [human] Quick add product, AI recipe, new unit · type something, then press Cancel, then try the X · each time a
  question asks whether to leave without saving; "stay" keeps what you typed; with nothing typed Cancel closes at once.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed
  (default confirm-destructive-action) — here the "delete" is discarding typed edits: quick add product · type a
  name, press Cancel, then "stay" · nothing typed is lost.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
  (default house-keyboard-focus) — here also: open quick add product, type, press Cancel → the question; press
  Escape → only the question closes, the popup stays with what you typed.

## Execution Mode
- Parallel: yes
- Concurrent plans: the other wave 1 plans (779, 781, 782). 783 waits for this one (Depends-on: 780).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/modal-shell/**
src/app/shared/ai-recipe-modal/ai-recipe-modal.component.html
src/app/shared/ai-product-modal/ai-product-modal.component.html
src/app/shared/ai-menu-modal/ai-menu-modal.component.html
src/app/shared/quick-add-product-modal/quick-add-product-modal.component.html
src/app/shared/unit-creator/unit-creator.component.html
src/app/shared/add-equipment-modal/add-equipment-modal.component.html
src/app/shared/add-item-modal/add-item-modal.component.html
src/app/shared/label-creation-modal/label-creation-modal.component.html
src/app/pages/metadata-manager/components/unit-edit-dialog/unit-edit-dialog.component.html
src/app/pages/requests/components/ask-dialog/ask-dialog.component.html
src/app/pages/requests/components/decline-dialog/decline-dialog.component.html
src/app/pages/requests/components/new-request-dialog/new-request-dialog.component.html
src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.html
src/app/pages/restaurant-menu/dish-sales/components/return-reasons-dialog/return-reasons-dialog.component.html
e2e/ui/780-1.spec.ts
docs/brain/component-families.md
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

- INV-3: preserves — `unit-edit-dialog` (under metadata-manager) only changes which handler its Cancel calls; no
  cross-document write changes.
- INV-6: preserves — the AI popups (`ai-recipe-modal`, `ai-product-modal`, `ai-menu-modal`) only change which handler
  their Cancel / X calls; no AI call moves or is added.

## Reuse Check

- `ModalShellComponent.requestClose()` (a public method on the existing shell) — family: modal-shell — rung: 3 — why:
  extends the one popup frame so Cancel / X reuse the discard question Escape already uses; no new piece.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: src/app/core/services/confirm-modal.service.ts (the shell's discard
  question, unchanged)
- house-keyboard-focus — applies — how: family modal-shell (app-modal-shell owns Escape, the Tab trap and the return
  of focus); "stay" on the question returns focus into the popup
- unsaved-changes-on-leave — exception — why: no page form or route changes here; popups keep their `[hasChanges]`
  (page leave checks are in plan 783)
- loading-and-error-states — exception — why: no data request is added or changed (load errors are plan 779)
- unit-dropdown-add — exception — why: the unit creator's Cancel only changes handler; no unit dropdown is added or
  changed
- row-action-icons — exception — why: no row action is added or changed
- tooltip-tap-dismiss — exception — why: no tooltip or disabled reason is added or changed
- one-breakpoint-set — exception — why: no `@media` rule is added
- anchored-popup — exception — why: no floating box is added; the question is the centred confirm popup
- disabled-explains-why — exception — why: the only `[disabled]` kept is a Cancel disabled while its own save runs
  (the default's own exception); none is added

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want Cancel to ask before it throws away what I typed, so that one wrong tap does not cost me a
  product or a recipe draft.

## Functional Requirements

### Must Have (P0)
- [ ] `app-modal-shell` has a public `requestClose()` that runs the same discard question as Escape / backdrop
      (respects `dismissible`, `hasChanges`, `saveAndClose`, and the "already asking" guard), then emits `dismissed`.
- [ ] Every Cancel and X button of the 14 popups that pass `[hasChanges]` calls `requestClose()`.

### Should Have (P1)
- [ ] `docs/brain/component-families.md` modal-shell entry names `requestClose()` and the rule.

### Nice to Have (P2)
- none

## UI/UX Notes
- No new screen, no layout change. Page recipe: none — no page or route is added or reframed.
- The question is the existing one: text `unsaved_changes_confirm`, buttons `leave_without_saving` / stay (and
  `save_and_leave` where the popup passes `saveAndClose`). No new translation key.
- With no edits, Cancel / X close at once, exactly as today.

## Atomic Sub-tasks

- [x] A1: Give the popup frame one close request that Cancel / X can use — add `requestClose(): Promise<void>` to
  `ModalShellComponent` (public). It returns when `!dismissible()`; otherwise calls the existing private
  `requestDismiss_()`. `onEscape` / `onBackdropClick` keep their top-most check. Update the `hasChanges` doc comment:
  "Escape, a backdrop click, or `requestClose()` (the popup's Cancel / X) then asks …" and remove the sentence that
  Cancel never asks. Add the four spec cases from Done-when. —
  `src/app/shared/modal-shell/modal-shell.component.ts`, `src/app/shared/modal-shell/modal-shell.component.spec.ts`
- [x] A2: Point every Cancel / X of the 14 guarded popups at the frame — in each template add `#shell` on
  `<app-modal-shell>` and change the Cancel / X `(click)` to `shell.requestClose()`. Keep `(dismissed)` as the one
  place that closes. Lines: `ai-recipe-modal.component.html` 13, 83 · `ai-product-modal.component.html` 13, 73, 225 ·
  `ai-menu-modal.component.html` 13, 69, 149 · `quick-add-product-modal.component.html` 184 ·
  `unit-creator.component.html` 71 · `add-equipment-modal.component.html` 37 · `add-item-modal.component.html` 27 ·
  `label-creation-modal.component.html` 66 · `unit-edit-dialog.component.html` 47 · `ask-dialog.component.html` 30 ·
  `decline-dialog.component.html` 32 · `new-request-dialog.component.html` 189 (not line 13: that link leaves for
  another page on purpose) · `menu-dish-dialog.component.html` 163 · `return-reasons-dialog.component.html` 55.
  A button that stays `[disabled]` while busy keeps it.
- [x] A3: Record the rule and the card — `docs/brain/component-families.md`, modal-shell family: add `requestClose()`
  and "a popup's Cancel / X call `shell.requestClose()` (a child component injects the shell optionally); never the
  close handler directly — plan 780". Write `e2e/ui/780-1.spec.ts` (the [ui] card).

## Technical Considerations
- Dependencies: `ModalShellComponent`, `ConfirmModalService`.
- New files needed: `e2e/ui/780-1.spec.ts`.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: `[auto]` log-query item present; no hotspot edited; no new key or Lucide icon; no `breadcrumbs.md`
  change.
- The discard question is itself a shell, so Escape on it closes only the question (top-most rule).

## Out of Scope
- Popups and panels that pass no `[hasChanges]` yet, the quick-edit panel's own question, metadata inline cancels,
  the client profile leave check, the two line undos — plan 783.
- Hand-made overlays not on `app-modal-shell`; routes with no `canDeactivate` — later wave plans.
- Popups with nothing to lose (confirm, restore choice, global/specific, auth, terms, loading list, pricing sheet,
  dev catalog, translation key) — unchanged.

## Critical Questions
- Q: Plan 498 D2 said an explicit Cancel / X never asks; this plan reverses it. A: decided — the Human, 2026-11-30,
  "yes fix cancel".

## Execution Notes
- order: runs before 703–718, 720 and 757 (720 and 757 share `src/app/shared/modal-shell/**`; 713 moves more popups
  onto the shell and its new hosts use `requestClose()`); they rebase after (Human 2026-11-30).
- split: Milestone 2 of the first draft moved to plan 783 (Human 2026-11-30).
- decision: behaviour: the new-request dialog's "go to settings" link (html:13) leaves on purpose and does not ask —
  reverse: route it through `requestClose()` before navigating.
- decision: removes: while a popup is busy (AI request, saving, AI fill) its Cancel / X now do nothing, where before
  they closed it at once (ai-recipe, ai-product, ai-menu, quick-add product, unit creator, new request), because
  `requestClose()` respects `dismissible` — reverse: let `requestClose()` emit `dismissed` while not dismissible.
- decision: behaviour: `e2e/ui/780-1.spec.ts` opens quick add product from the recipe builder's ingredient search, not
  the inventory list, whose add button opens the full product page (inventory-product-list.component.ts:591) —
  reverse: point the test at another opener.
- evidence: `scope-check.mjs --drift` → exit 0, `REALITY: clean`.
- evidence: `pnpm run build` → exit 0 (budget and template warnings only).
- evidence: `pnpm run lint` → exit 0, 0 errors, 71 warnings.
- evidence: `pnpm run test:ci` → exit 0, `TOTAL: 3327 SUCCESS` (includes the four new `requestClose` cases).
- evidence: `kit-checks.mjs` → first run exit 1 (`reuse-registry-missing-piece`), fixed in component-families.md,
  then `KIT_CHECKS: ok (6 checks)`.
- evidence: `log-query.mjs --since=plan-start --level=error` → exit 0, `SKIP: no database configured`.
- `[ui]` `e2e/ui/780-1.spec.ts` written, not run (no running app or QA login in this folder).
