# Plan 904 — Product form: price history opens in a popup over the form

Status: active
Track: split
Depends-on: none
Snapshot: 6d0e3d87

## Problem Statement

Card reply of 2026-12-15 on the product form (`/inventory/edit/:id`): "the history button (c-btn-ghost) should open a
modal instead of sending the user to a different page; the history should show in a modal on top of the product
form". Today `src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html` ~4-12
is a `routerLink` to `/inventory/price-history/:id` (`app.routes.ts` ~106), the page
`src/app/pages/inventory/components/price-history/` (`PriceHistoryComponent`, plan 856). That page reads the id from
the route and draws its own page header with a back link.

## Goals & Success Criteria

Goal: the price history opens as a centred popup over the product form and closes back to it with nothing lost.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/price-history/price-history.component.spec.ts --include=src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.spec.ts` passes.
- [ui] `e2e/ui/904-1.spec.ts`: on `/inventory/edit/<a product with prices>`, the history button opens a dialog with the price history and the URL stays on `/inventory/edit/`; Escape closes it.
- [human] Product form · press the price history button, scroll the history, close it · the history shows in a popup over the form, and the form is just as you left it.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/price-history/**
src/app/pages/inventory/components/product-form/supplier-prices/**
e2e/ui/904-1.spec.ts
src/app/pages/breadcrumbs.md
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- price history in a popup — family: import-preview-embedded — rung: 2 — why: the price history page gets a product id input and an embedded mode, hosted in the shared modal shell, as the product import is

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — applies — how: the embedded history keeps its loader, empty state and retry
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — applies — how: the shared modal shell
- modal-scrollable — applies — how: the history scrolls inside the popup
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — applies — how: Escape closes, focus returns to the history button
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — applies — how: the loader sits in the middle of the popup body

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef editing a product, I want to glance at its price history without losing my place.

## Functional Requirements

### Must Have (P0)
- [x] The price history component takes a product id input (used before the route param) and an embedded mode that hides its page header and back link.
- [x] The supplier-prices history button opens it inside the shared modal shell over the product form; the route `/inventory/price-history/:id` stays for direct links.
- [x] Unsaved product form changes are untouched by opening and closing the popup.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — a popup over the existing product form.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] C1: Let the price history show without its page frame when it sits in a popup — product id input and embedded mode — src/app/pages/inventory/components/price-history/**
- [x] C2: Open the price history in a popup from the product form instead of leaving the page — supplier-prices button and modal shell — src/app/pages/inventory/components/product-form/supplier-prices/**
- [x] C3: Prove the popup with a screen test — 904-1 — e2e/ui/904-1.spec.ts

## Technical Considerations
- Pattern: `app-product-import` `embedded` input, hosted in `diag-invoice-queue` and `invoice-batch`.
- Use `app-modal-shell` (never a hand-drawn overlay; lint `hand-drawn-modal-overlay`, `own-dialog-role`).

## Out of Scope
- Changing what the history shows.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- product page extra a.
- Step 0: REALITY drift listed old pilot commits; the only ones touching scope (843, 856, 881) are the base this plan describes - all ok.
- C1: `productId` input (wins over the route `:id`) and `embedded` input (no page header / back link; the product name as a muted line). The route stays for direct links (856-1 still green).
- C2: the history link is now a button (`aria-haspopup="dialog"`, same testid) that opens `app-modal-shell` size md, title `price_history_title`, with a Close button; Escape and the backdrop close it, focus returns to the button (shell opener restore).
- behaviour: the popup uses `topLayer` - the product form card has `backdrop-filter`, which makes it the containing block of a fixed overlay, so without the top layer the popup was trapped in the card and not centred.
- Evidence: price-history + supplier-prices specs 16/16; UI 904-1 + 856-1 green on 4203/3003; build ok; lint 0 errors (75 warnings baseline); log-query no entries; REUSE ok; breadcrumbs clean.
