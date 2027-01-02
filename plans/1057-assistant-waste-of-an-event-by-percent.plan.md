# Plan 1057 — "At the last event we threw away 40% of the chicken" becomes one correct card

Status: draft
Depends-on: 1056
Snapshot: d75155aae093b2f3dcc6c32675023a9346cd2483

## Problem Statement
Step 2, plan B of the Human's second assistant program (`docs/operator/program-2.md`). After plan 1056 the assistant finds the event and knows what was ordered and received, but:

1. A waste entry has no link to an event, so waste of an event cannot be recorded or shown.
2. "40% of the chicken" has no amount. The model would have to calculate it, and a model must never do arithmetic on business numbers.

## Goals & Success Criteria
**Primary:** the sentence "באירוע האחרון זרקנו בערך 40% מהעוף, התקלקל" gives one card with the right event, product, calculated amount and reason, with no question asked.

- [auto] `pnpm --dir server exec vitest run waste operator-record-actions operator-lookups operator-skills operator-evals-replay` passes, with the new cases of A1 to A4.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/waste/waste.component.spec.ts --include=src/app/core/utils/operator-card-format.util.spec.ts` passes, with the new cases of A3 and A5.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → the last line starts with `EVALS: pass`, with the new case `waste-last-event-percent`.
- [auto] `node scripts/operator-sim/run-evals.mjs --model replay --stale` → the last line starts with `EVALS: pass`.
- [auto] The replay set holds a case with two events on the last day that ends in a question and no card.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `node scripts/breadcrumbs-check.mjs` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Paste the sentence above in the assistant: the card shows the event, the product, the amount, how it was calculated and the reason.
- [human] On the waste page the new entry shows the name of its event.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-operator.schema.ts
shared/schemas/waste/**
shared/schemas/entities/waste-entry.schema.ts
server/routes/waste.js
server/operator/**
server/services/operator-*.js
server/test/waste*.test.js
server/test/operator-*.test.js
scripts/operator-sim/**
src/app/pages/inventory/components/waste/**
src/app/core/utils/operator-card-format.util.ts
src/app/core/utils/operator-card-format.util.spec.ts
src/app/core/components/operator-widget/**
public/assets/data/dictionary.json
docs/operator/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/breadcrumbs.md
src/app/core/components/hero-fab/hero-fab.component.spec.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the event is read with the member's own access before the card, and the waste route checks it again.
- INV-2: preserves — the route accepts only an event of the same business, and refuses an unknown one.
- INV-3: preserves — one entry and its stock movement, written by the waste route as today.
- INV-4: preserves — `eventId` and `eventName` are fields of the shared schemas, checked on the server.
- INV-6: preserves — the model is still called only by the server.

## Reuse Check

- shareOfEvent — family: operator-assistant — rung: 3 — why: a pure calculation on top of `eventFacts` (plan 1056), used by the existing D1 action — uses: .c-note, .c-ellipsis

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — exception — why: the event is found by plan 1056's tool, which already counts from today.
- empty-state-on-list — exception — why: the waste list keeps its empty state.
- loading-and-error-states — exception — why: the waste page keeps its states; the card uses the existing ones.
- hints-in-tooltips — exception — why: no hint is added.
- unit-dropdown-add — exception — why: no dropdown is added.
- leave-and-return — exception — why: no new page state.
- app-list-container — exception — why: one more text on an existing row.
- one-breakpoint-set — exception — why: no breakpoint is added.
- house-tooltip — exception — why: no tooltip is added.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no summary panel.
- tooltip-tap-dismiss — exception — why: no tooltip is added.
- show-source-file — exception — why: nothing is imported from a file.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols this plan relies on: `wasteInputSchema`, `wasteEntrySchema`, the `waste` row of `RECORD_ACTIONS` (`special-actions.js`), `verifyRecord`, `eventFacts`, `findEvent` (plan 1056), `D1.void` (plan 1055), `rowsOf` (`operator-card-format.util.ts`).

## User Stories
- As a chef, I want to say what share of a product we threw away, so that I do not have to weigh it or calculate it.
- As an owner, I want to see which event the waste belongs to, so that I know which events lose money.

## Functional Requirements

### Must Have (P0)
**The event.**
- [ ] A waste entry may hold `eventId`. The route accepts it only for a live event of the same business (`UNKNOWN_EVENT` otherwise) and stores a copy of its name as `eventName`, as it does for the item. Old entries stay valid.
- [ ] The date of the entry stays the day it is recorded, unless the member says another day.

**The share.**
- [ ] `propose_action` D1 takes either `quantity` with `unit`, or `percent` (above 0, up to 100) with `eventId`. Both, or `percent` without an event, is refused with `bad_args`.
- [ ] The server picks the base: what was received for the event, else what was ordered. Only orders for this one event count (the Human, 2027-01-01). Neither: `no_base_amount`, and the assistant asks for the kilos.
- [ ] The amount is the base times the percent, in the base unit, rounded to 3 decimals. A result of 0 is refused.
- [ ] The card shows event, product, amount with unit, reason, and the sentence of the calculation, for example `40% מתוך 30 ק״ג שהתקבלו = 12 ק״ג`. The sentence is made by the server from the same numbers.
- [ ] At the confirm the server calculates again. Another result is `changed_since`. What is stored is the amount, not the percent.
- [ ] A percent works for products only. For a dish or a preparation the assistant asks for the amount.
- [ ] More waste than was received is allowed and not blocked.

**The model.**
- [ ] The prompt and the waste skill say: never calculate an amount, a share or a sum; pass the percent. "Half" is 50, "a quarter" is 25, "a third" is 33.3. Words with no number, such as "most of it" or "a lot", are asked about.

## UI/UX Notes
- Page recipe: recipe-list — the waste page: the name of the event as one more text on the entry's existing second line; no new control and no change of the frame.
- Page recipe: recipe-board — the assistant widget: one more row and one note line on the existing card.
- New keys: `op_field_event_id` (`אירוע`), `op_share_received` (`{percent}% מתוך {base} {unit} שהתקבלו = {amount} {unit}`), `op_share_ordered` (the same with `שהוזמנו`), `waste_event` (`אירוע: {name}`).

## Mockups
- none — why: one more row and a note line on the existing card, and one more text on an existing line of the waste list; no new piece and no change of layout.

## Atomic Sub-tasks

- [x] A1: Let a waste entry belong to an event — `eventId` in the input schema, `eventId` and `eventName` in the entry schema, the check and the copy in the route, `GET /waste?eventId=` in place of the dates. Tests: another business's event, a deleted event, an entry without an event, the list of one event without cancelled entries — shared/schemas/waste/waste-input.schema.ts, shared/schemas/entities/waste-entry.schema.ts, server/routes/waste.js, server/test/waste*.test.js
- [x] A2: Calculate a share of what an event received, in code — `shareOfEvent({ facts, productId, percent })` gives `{ amount, unit, base, source }` or the error; the D1 row prepares with it and the confirm calculates again. Tests: received wins over ordered; only a shared order gives `no_base_amount`; rounding; a base that changed between card and confirm — server/operator/special-actions.js, server/services/operator-lookups.js, server/services/operator-action-tools.js, shared/schemas/ai-operator.schema.ts, server/test/operator-record-actions.test.js, server/test/operator-lookups.test.js
- [x] A3: Show on the card which event it is and how the amount was reached — the event's name through `names`, the calculation as the step's note; the percent itself is no row. Tests: the two wordings; a card without an event looks as today — server/operator/proposal-view.js, src/app/core/utils/operator-card-format.util.ts, src/app/core/utils/operator-card-format.util.spec.ts, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json, server/test/operator-proposal-view.test.js
- [x] A4: Teach the waste skill events and shares, with the sentence that ends this step as a test — skill `waste` next version, the prompt's rule against arithmetic, `event_facts` gains `wasted`. Cases: the sentence itself; two events on the last day asks; no order and no receipt asks for kilos; "half of the tomatoes"; a percent of a dish; a correction that keeps the event. At least 6 new cases and 25 phrasings in natural kitchen Hebrew, 8 of them `holdout: true`; the one who tunes does not read their failures — server/operator/skills/waste.md, server/services/operator-prompt.js, server/services/operator-lookups.js, server/operator/evals/**, server/test/operator-skills.test.js, server/test/operator-evals-replay.test.js
- [x] A5: Show the event on the waste page — the name on the entry's line in the list. Test: with and without an event — src/app/pages/inventory/components/waste/**, public/assets/data/dictionary.json
- [x] A6: Write down the new rule for the next builder — P28, the actions list, registry rows, folder map, manifest — docs/operator/**, docs/brain/component-families.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 862 (waste), 1027 (waste as an action), 1055 and 1056.
- New files needed: none.
- Model changes: two optional fields on `wasteEntries`. Backend / API: one optional query on `GET /waste`.
- Auth and validation: as the waste route today. Data / migration: none; old entries have no event.
- Security surface: none new.
- Behaviour: choosing an event by hand on the waste page, and a waste part on the event page, are not in this plan. They come with the waste flow of Step 4, after the new screen is chosen.
- Measuring with a model is not a builder's step: it takes longer than a builder may run. The Planner runs the waste skill with the stand-in after the merge and writes the scoreboard.
- Model option: the model understands the sentence; the amount, the base and the event are code, because money and stock must be the same every time.
- Project checks: log query is a Done-when; every text through `translatePipe`; folder maps in scope; the dictionary is append-only.

## Out of Scope
- Planned amounts as a base: they exist only in the browser.
- Dividing a shared order between its events.
- Warnings about unusual waste (Step 6).

## Critical Questions
- none

## Execution Notes

- Step 0 (2027-01-02): `scope-check --drift` said `REALITY: drift`; every symbol the plan names is still there, built as the plan expects.
- `pnpm --dir server exec vitest run <the 65 server files builder-tests lists>` -> exit 0, 65 files, 1345 tests passed (includes waste, operator-record-actions, operator-lookups, operator-skills, operator-evals-replay).
- `pnpm exec ng test --watch=false --browsers=ChromeHeadless <the listed specs>` -> exit 0, TOTAL: 796 SUCCESS (includes waste.component and operator-card-format).
- `node scripts/operator-sim/run-evals.mjs --model replay` -> `EVALS: pass 219/219`; with `--stale` -> `EVALS: pass 219/219`. New cases: 8 (33 phrasings, 9 holdout); two events on the last day: `server/operator/evals/waste-two-events.yaml`. The recorded answers of the new cases are scripted from their expectations, not from a model.
- `node --test <the scripts/test files builder-tests lists>` -> 86 pass, 1 fail: `scripts/test/style-720.test.mjs:106`, on `src/styles.scss`, which this branch does not change.
- behaviour: the calculation sentence is made on the server (`proposal-view.js`, `shareNote`) from the dictionary keys, and the proposal carries `share` (percent, base, unit, source) so the confirm can calculate again — reverse: drop `share` and `shareNote` from the proposal schema.
- behaviour: a member's kilos may also carry the event (the way to answer "no base amount"), and the event is read with his access before the card — reverse: drop `eventId` from the D1 fields without a percent.
- behaviour: a received amount that has no base unit (`notConverted`) is left out of the base, as `event_facts` already leaves it out — reverse: refuse the share in `shareOfEvent` when the product has such a line.
- The card of a cancelling (D1.void) shows the stored entry as before, without its event.
- Round 2 (tester findings): `waste-day-ignored` and `share-of-nothing-arrived` fixed; both tester scripts print OK. Server `vitest run waste operator` -> 373 passed; the other focused server files -> 549 passed; the focused Angular specs with waste and operator-card-format -> 402 SUCCESS.
- behaviour: a waste entry for a day the member names is held as `wastedOn` (today and the 29 days before, else `bad_day`), shows as a card row, is saved at noon of that day, and a correction keeps it — reverse: drop `wastedOn` from the D1 fields and the skill.
- behaviour: a share is refused with `no_base_amount` when the closed order's receipt says nothing of the product was kept (a substitute is not it); a line no receipt names still counts as ordered — reverse: drop `neverArrived`.
