# Plan 906 — Event pricing: staff fields fold behind an add-staff button, compact and labelled

Status: active
Track: design
Depends-on: none
Snapshot: 6d0e3d87

## Problem Statement

Card reply of 2026-12-15 on the event page (`/menu-intelligence/:id`): "meter-body - make sure all the staff inputs
sit in a container and have a button saying add staff; only when clicked it opens the staff inputs, so it won't take
up space if not needed. The staff container and inputs need to take minimum space, no unneeded width on the inputs,
and something stating what each input is, e.g. amount, hours, price."

Today the labour block (`src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.html`
~120-179, `.meter-labour`) is always open; each `.labour-row` has a role select on its own line
(`flex: 1 1 100%`), then count, hours (per-hour roles) and rate boxes with only an aria-label, no visible label.

## Goals & Success Criteria

Goal: the staff section takes one line until the chef opens it, and each staff line is compact with a small label on every box.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts` passes.
- [ui] `e2e/ui/906-1.spec.ts`: on `/menu-intelligence/<an event with no labour>`, the meter shows an add-staff button and no labour inputs; pressing it shows one staff line whose boxes have visible labels; on an event with labour, the closed section shows the labour total.
- [human] Event page · look at the pricing panel, then press add staff and fill a line · closed it takes one line; open, each box is just wide enough and says what it is (role, amount, hours, price).
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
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
src/app/pages/menu-intelligence/components/pricing-meter/**
e2e/ui/906-1.spec.ts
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

- staff section fold — family: chip — rung: 1 — why: the same aria-expanded chip toggle the meter already uses for the targets section

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — applies — how: the rate hint stays a tooltip
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — applies — how: the toggle is a button with aria-expanded; opening focuses the first box
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — applies — how: the labour total and the meter recalculate live while typing
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a caterer pricing an event, I want the staff fields out of the way until I need them, and clear when I do.

## Functional Requirements

### Must Have (P0)
- [x] With no labour lines the section shows only an add-staff button; pressing it opens the section with one new line.
- [x] With labour lines the section starts closed, showing the labour total and the number of lines; a tap opens it.
- [x] Each line: role, amount, hours (per-hour roles only) and price per unit, each with a small visible label; boxes sized to their content; the role select no longer takes a full line on a wide panel.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — a section inside the existing pricing meter.
- Labels from the dictionary (role, amount, hours, price); logical properties only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] E1: Fold the staff fields behind an add-staff button and show the labour total while closed — toggle like the targets chip — src/app/pages/menu-intelligence/components/pricing-meter/**
- [x] E2: Make each staff line compact with a small label over every box — role, amount, hours, price — src/app/pages/menu-intelligence/components/pricing-meter/**
- [x] E3: Prove the fold and the labels with a screen test — 906-1 — e2e/ui/906-1.spec.ts

## Technical Considerations
- The meter body renders in the bar and in a phone sheet (`app-modal-shell`, ~21-53): both get the fold.

## Out of Scope
- How labour cost is calculated.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- menu-intelligence extra.
- Loop 2026-12-17 (merges into orch/cardfix-w3 pre-approved by Dandan; main waits for his ok).
- E1: `isStaffOpen_` (starts closed). No lines: one "הוספת צוות" chip that opens the section with one line, focused on its amount. With lines: a "צוות · שורות: N" chip (aria-expanded) plus the staff total while closed.
- E2: each box sits in a `.labour-field` with a small label (תפקיד / כמות / שעות / מחיר לשעה|לאירוע); role 7-9rem instead of a full line; numbers 4.25rem, price 5.25rem. The old aria-labels gave way to the visible labels.
- Found while building: on the dark bar the chip engine fill made the "יעד לאירוע זה" chip a blank white pill (white text on white); both bar chips now have a transparent fill.
- behaviour: the closed add-staff chip has no native `disabled` (reuse ratchet `house-disabled-why`); `appDisabledWhy` explains and the handler adds nothing without roles or rights.
- Evidence: pricing-meter spec 34/34; UI 906-1 green 3/3 on 4203/3003 (one run failed on a backend watch restart, not the code); build ok; lint 0 errors; log-query no entries; REUSE ok; breadcrumbs clean.
- Card reply 2026-12-17 ("add an option to remove each staff line"): the remove button existed but was the engine muted grey at 0.7 on the dark bar, unseen. It now uses the bar colour; the line cost and its remove sit in one group that wraps together. Evidence: meter spec 34/34, 906-1 green, probe: remove buttons white, opacity 1, on screen.
