# Plan 806 — Orders go to the few suppliers a kitchen actually uses, not the cheapest per product

Status: draft
Depends-on: 805
Snapshot: c8218190

## Problem Statement

Supplier orders pick the cheapest priced supplier per product (`cheapestSupplier()`,
`src/app/core/engine/supplier-choice.ts:36`, used by `src/app/core/utils/supplier-orders.util.ts`). Dandan,
2026-12-02: "you can't always order one product from this supplier and another one from that supplier … we're not
going to have 7 different vegetable suppliers for the restaurant, probably just one." A kitchen picks its suppliers per
kind of goods (vegetables, meat, dry goods …) and orders everything of that kind from them.

This plan is a placeholder so the work is not forgotten. It needs a design round with Dandan before it can run.

## Goals & Success Criteria

Goal: orders are split by the suppliers the kitchen chose for each kind of goods, with the cheapest rule only as a
fallback.

Done when:
- [human] Dandan approves the design (questions below) and this plan is rewritten with its sub-tasks.

## Execution Mode
- Parallel: no
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
plans/806-order-suppliers-by-category.plan.md
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — design only; no code until rewritten.

## Reuse Check

- none — design only; no new component, util, pipe, service or `.c-*` class yet.

## Adopt Check
- none — why: design only.

## Defaults

- confirm-destructive-action — exception — why: design only, no UI yet

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`.

## User Stories
- As a manager, I want orders to go to my chosen supplier for each kind of goods, so I don't order from seven suppliers.

## Functional Requirements

### Must Have (P0)
- [ ] To be written after the design round.

## UI/UX Notes
- To be designed.

## Atomic Sub-tasks

- [ ] A1: Hold a short design round with Dandan and rewrite this plan with its real sub-tasks — answers to the critical questions — plans/806-order-suppliers-by-category.plan.md

## Technical Considerations
- Product categories exist on products (`categories`); suppliers carry delivery days and minimum order. A per-kitchen
  "supplier per category" setting is one candidate; per-event overrides already exist (`supplierMoves`).

## Out of Scope
- The costing rule (plan 805).

## Critical Questions
- Q: Is the choice "one supplier per product category", "a short list of preferred suppliers with a fallback", or something else?
- Q: Where is it set — kitchen settings, per event, or both?
- Q: When the chosen supplier has no price for a product, fall back to cheapest, to the next preferred supplier, or ask?

## Execution Notes
- origin: Dandan 2026-12-02, while deciding plan 805 ("we need to dig into this later; write something so we execute a plan for this").
