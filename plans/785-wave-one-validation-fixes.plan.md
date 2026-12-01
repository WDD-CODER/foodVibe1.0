# Plan 785 — Wave one validation fixes: add from the count search, cost box on phones, undo icon, metadata asks before leaving

Status: draft
Depends-on: 782, 783
Snapshot: 8219acde

## Problem Statement

Dandan validated run `cleanup-w1` (plans 779–783) on 2026-12-01 on wt-2 (`orch/cleanup-w1` @ c4fe73b8). Cards ①–⑥,
⑧, ⑩–⑫, ⑭–⑳ passed; five findings remain. This plan fixes them on the same run branch, before `merge it`.

1. **Stock count: no way to add a product that the search does not find (card ⑦).** The no-match line
   (`stock-count.component.html:304-307`, `app-empty-state messageKey="no_products_match"`) offers nothing. The only
   add path is the voice/AI unmatched line (`addNewForSpoken`, `stock-count.component.ts:674`). Dandan: "if there isn't
   a found item there is nowhere to allow the user to add one". The add-option rule (`docs/agent/standards-domain.md`
   → Add-option rule) and the `leave-and-return` default apply.
2. **"Something went wrong" toast from the quick-edit popup (card ⑨b).** App log, 14 × `error.unhandled` NG0950
   "Input is required but no value is available yet": `QuickEditProductModalComponent.hasChanges()`
   (`quick-edit-product-modal.component.ts:26`) → `QuickEditProductPanelComponent.hasChanges()` reads the required
   `product` input before it is set. Added by plan 783; 779's new unexpected-error toast makes it visible.
3. **The missing-prices box (cost chip) looks broken on a phone (card ⑨b).** Dandan: "in mobile view the modal of the
   cost chip … is totally bad". `src/app/shared/partial-cost-badge/**`.
4. **The toast's undo button shows an empty white box (card ⑬).** `user-msg.component.html:5-7` renders the text
   «בטל» with `color: inherit` on `--bg-glass` (`user-msg.component.scss:29-41`), so on a coloured toast it reads as an
   empty white container. The undo works.
5. **Metadata page: leaving with an unsaved change asks only for coefficients (card ㉑).** Dandan changed a user's AI
   calls allowance, did not save, left the page — no question. `metadata-manager.page.component.ts:150-157`
   `hasRealChanges()` / `confirmLeave()` count only the coefficient manager and `hasCardDraft()`. Dandan: "validate
   that all of the different metadata sections are working correctly".

## Goals & Success Criteria

Goal: the five findings are fixed on `orch/cleanup-w1` and the run can be merged.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new spec cases: stock count no-match add
  action navigates to `/inventory/add` with `name` = the search text and `returnUrl=/inventory/count`; quick-edit modal
  `hasChanges()` returns false (no throw) before the panel has its product; user-msg undo button renders a
  `lucide-icon`; the metadata page's `hasRealChanges()` is true when any one editable section holds an unsaved change
  (one case per section listed in A5).
- [ui] `e2e/ui/785-1.spec.ts`: stock count → type a name no product has → the no-match line shows the button
  «הוספת מוצר חדש» → press it → the product form opens with that name filled in.
- [ui] `e2e/ui/785-2.spec.ts`: metadata page → user management → change one user's AI calls allowance → click the
  dashboard link in the header → the leave question (`unsaved_changes_confirm`) appears.
- [human] Stock count: search a name that does not exist, press «הוספת מוצר חדש», save the product · you are back on
  the count with your numbers kept and the new product in the list.
- [human] Phone width, recipe builder: open the cost chip's missing-prices box · it is fully on screen, readable, rows
  not squeezed or overlapping; open a product's quick edit from it · no "something went wrong" message.
- [human] Cook view, edit mode: remove a prep step · the toast's undo button shows an undo icon and readable text.
- [human] Metadata page: in each section (coefficients, AI models, logistics items, staff stages, stations, section
  and preparation categories, kinds, units, AI examples sharing, user management) change something without saving
  and click a header link · each one asks before leaving.

## Execution Mode
- Parallel: no — one plan, run into `orch/cleanup-w1` after 779–783.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/stock-count/**
src/app/shared/quick-edit-product-modal/**
src/app/shared/quick-edit-product-panel/**
src/app/shared/partial-cost-badge/**
src/app/core/components/user-msg/**
src/app/pages/metadata-manager/**
public/assets/data/dictionary.json
e2e/ui/785-1.spec.ts
e2e/ui/785-2.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
src/app/pages/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no data path changes; the stock count reuses the existing add-product navigation.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — `src/app/pages/metadata-manager/**` gets only unsaved-state reporting (read of each section's
  own draft), no cross-document write and no change to how anything saves.
- INV-6: preserves — the AI-model and AI-examples sections only report unsaved drafts; no AI call is added or moved,
  all stay behind `server/routes/ai.js`.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Stock count: `app-empty-state`'s CTA inputs
  (`ctaLabelKey`, `(ctaClick)`) — family `empty-state`, rung 1 — and the existing `addNewForSpoken` path
  (`ReturnToService.setPending`, `returnUrl`) generalised to a typed name. Undo icon: `lucide-icon` as every icon
  button — family `icons`, rung 1. Metadata: each section exposes `hasRealChanges()` / `confirmLeave()` the way
  `coefficient-manager.component.ts:165,242` already does — family `forms`, rung 1.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- leave-and-return — applies — how: the count's no-match add saves the count first and returns to `/inventory/count`, as `addNewForSpoken` does
- unsaved-changes-on-leave — applies — how: every editable metadata section reports its draft to the page's `hasRealChanges()` / `confirmLeave()`
- row-action-icons — applies — how: the toast's undo button gets the `undo-2` lucide icon beside its text
- confirm-destructive-action — exception — why: no delete is added; the undo toast is the declared undo exception of plan 783
- loading-and-error-states — applies — how: the NG0950 fix removes a false "something went wrong" toast

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef counting stock, I want to add a product the search cannot find, so that I can finish the count.
- As a chef on a phone, I want the missing-prices box to be readable and work without errors.
- As a manager, I want every metadata section to warn me before I leave with unsaved changes.

## Functional Requirements

### Must Have (P0)
- [ ] The stock count's no-match line shows «הוספת מוצר חדש» when the search has text; pressing it saves the count
  first (no confirm, as today's spoken path), then opens `/inventory/add?name=<search text>&returnUrl=/inventory/count`.
- [ ] The quick-edit modal never reads the panel's product before it is set; no NG0950 in the app log while opening,
  editing or closing the quick edit from the cost chip, the recipe builder or the product list.
- [ ] At 390 px width the missing-prices box fits the screen width with the 16 px gutter, rows stack name above
  controls, nothing overlaps, and its own body scrolls when taller than the screen.
- [ ] The toast's undo button shows the `undo-2` icon and «בטל» with readable contrast on every toast kind.
- [ ] The metadata page's leave guard asks when any editable section holds an unsaved change: coefficients, AI models,
  logistics items, staff stages, stations, section categories, preparation categories, taxonomy kinds, units, AI
  examples sharing, user management (AI calls allowance and any other editable field there). A section with nothing
  editable is listed in Execution Notes as such.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipes: stock count (list), metadata (settings panels), popups. No new colours; the undo button uses the
  toast's own text colour on a transparent background with a thin border in that colour.
- New `dictionary.json` key only if «הוספת מוצר חדש» has no key yet (reuse the spoken-line key when it exists).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Let the stock count add a product the search cannot find, and come back to the count — CTA on the no-match empty state; generalise addNewForSpoken to take a name; spec; 785-1 — src/app/pages/inventory/components/stock-count/**, e2e/ui/785-1.spec.ts
- [ ] A2: Stop the quick-edit popup from throwing before its product is set — modal hasChanges guards the panel; panel hasChanges returns false without a product; spec — src/app/shared/quick-edit-product-modal/**, src/app/shared/quick-edit-product-panel/**
- [ ] A3: Make the missing-prices box readable and on screen at phone width — phone layout, own scroll; screenshot at 390 px in Execution Notes — src/app/shared/partial-cost-badge/**
- [ ] A4: Give the toast's undo button an icon and readable colours — lucide undo-2, contrast on every toast kind; spec — src/app/core/components/user-msg/**
- [ ] A5: Make every metadata section warn before leaving with unsaved changes — each editable manager exposes hasRealChanges/confirmLeave, the page counts them all; spec case per section; 785-2 — src/app/pages/metadata-manager/**, e2e/ui/785-2.spec.ts

## Technical Considerations
- A2: `viewChild` may be undefined and the panel's `product` input unset on the first change-detection pass; read
  through a guard, never a required input in a computed that runs before binding.
- A5: the page already routes `canDeactivate` through `confirmLeave()`; add the sections there, do not add a second
  guard. Questions run one after the other when several sections hold drafts (as plan 783 D45 describes).
- New files needed: `e2e/ui/785-1.spec.ts`, `e2e/ui/785-2.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- Converting the remaining browser `title` hints to the shared tooltip (its own plan).
- The style waves 703–718.

## Critical Questions
- none

## Execution Notes
- origin: Dandan's card replies on run cleanup-w1, 2026-12-01. Card ⑦ and ⑨a were partly card mistakes (the add
  existed only on the spoken line; the link field shows only for an unlinked ingredient) — the stock-count gap is real
  and is A1.
- review (Architect + PM, Planner 2026-12-01): five findings, one sub-task each, all on the run branch before merge;
  no invariant touched. open: A3 has no screenshot from Dandan — the builder screenshots at 390 px and the [human]
  card confirms.
