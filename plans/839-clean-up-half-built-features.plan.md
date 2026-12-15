# Plan 839 — Clean up half-built features

Status: draft
Depends-on: none
Snapshot: 35ccfbad

## Problem Statement

The pilot report (audit C-10) listed five things that "appear on a screen or in the model with no code behind them". A pilot customer who meets a control that does nothing files a bug and costs a support call. I checked each one against `origin/orch/pilot-1b` and decided hide, finish or leave, because most of them turned out to be invisible to a customer already.

What the code really does:

| Item | Report said | Found in code | Decision |
| --- | --- | --- | --- |
| Auto labels | triggers can be set, nothing computes them | WRONG. `computeAutoLabels` in `recipe-form.service.ts` runs on every recipe save (`recipe-builder.page.ts` lines 755 and 982): a label with triggers is put on a recipe when one of its products has a chosen category or allergen. The real trap is different: the label popup never says this, and a recipe saved before the label existed keeps no tag until its next save, so a chef who sets a trigger and looks at the recipe book sees "nothing happened". | FINISH the explanation (this plan). The bulk re-tag of old recipes is a follow-up. |
| Month close | `closedAt` / `frozen` have no writer | True, and harmless: no screen offers "close the month". The sales page (`dish-sales.page.ts` `isClosed_`) only reacts to a month that is already closed, which cannot happen yet. No control is visible. | LEAVE; nothing to hide. Closing a month is a follow-up product feature. |
| `latestExport` (event), `resolvedItems` (logistics) | model only | True. No screen reads or shows either; `resolvedItems` is only passed through (`events.js`, `venue-link-chip.component.ts`). | LEAVE; invisible. |
| `POST /api/v1/ai/parse-receipt-photo` | route with no screen | True. It is owner-only (`editMoney`), rate-limited and metered as `receipt_photo`, so it is not an open door. The modules brief (A5) keeps it until the new invoice screen replaces it, and its removal is listed there as out of scope. | LEAVE as is. |
| Old price fields (`buy_price_global_`, `supplierIds_`) | marked deprecated, still used as fallback | The product form still edits and saves `buy_price_global_` as the cheapest supplier price, and costing reads it. It is live, not half-built. Removing it would change stored prices. | LEAVE. Never delete or rewrite stored prices. |

So this plan does the one item a pilot user can actually hit. In the label popup, the block "מקורות תיוג אוטומטי" gets a hover explanation of when the label is applied, and an empty state that says why there is nothing to tick. Nothing stored changes and no user's data is deleted.

Facts checked on `origin/orch/pilot-1b`: the popup is `src/app/shared/label-creation-modal/` (`triggerOptions_` lists the registry's categories and allergens; with none it shows the odd text "ללא קטגוריה / אלרגנים"); the same popup serves "add label" and "edit label" in the metadata manager and in the recipe builder.

## Goals & Success Criteria

**Primary:** a chef who opens the label popup understands what the auto-tag block does and when it takes effect, and never sees a control whose result is a mystery.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/shared/label-creation-modal/label-creation-modal.component.spec.ts`.
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/839-1.spec.ts`: signed in as the QA account, open `/dashboard?tab=metadata`, open the labels section and press "הוסף תווית חדשה", hover the heading "מקורות תיוג אוטומטי" → a tooltip shows the text "התווית תיתווסף למתכון כשהוא נשמר".
- [human] Create a label with one trigger, then open a recipe that uses a product from that category, save it, and check the recipe book shows the label; open an older recipe you did not save and check it does not, as the hint says.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the heading "מקורות תיוג אוטומטי" in the label popup)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the label popup and its auto-tag heading)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the heading "מקורות תיוג אוטומטי")
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off (here: the tooltip on the auto-tag heading)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the same heading in the label popup)

## Execution Mode
- Parallel: yes — touches one shared popup and appends keys to the dictionary; no sibling 835–842 or 827–834 plan edits the label popup.
- Concurrent plans: none known
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/label-creation-modal/label-creation-modal.component.html
src/app/shared/label-creation-modal/label-creation-modal.component.ts
src/app/shared/label-creation-modal/label-creation-modal.component.scss
src/app/shared/label-creation-modal/label-creation-modal.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/839-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — only a hint and an empty-state line in one popup change; no stored field, route, schema or money path is touched.

## Reuse Check

- none — this plan creates no new component, util, pipe, service or `.c-*` class. It adds `[appTooltip]` (family `tooltip`) to a heading inside the existing popup.

## Adopt Check

- none — why: no npm package is added; a tooltip directive already exists.

## Defaults

- hints-in-tooltips — applies — how: the explanation of the auto-tag block is `[appTooltip]` on its heading, not text on the popup.
- house-tooltip — applies — how: the hover hint uses `[appTooltip]` (family `tooltip`), never a browser `title`.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive handles tap dismissal; no hint of its own is added.
- house-keyboard-focus — applies — how: the heading gets `tabindex="0"` so a keyboard user can focus it and read the tooltip; it takes the global focus ring and no custom focus style is added.
- modal-centered — applies — how: no new popup; the change lives inside the existing `app-modal-shell`.
- one-breakpoint-set — applies — how: the only style added is icon spacing with logical properties and no `@media`; if one is needed it uses `$break-phone-max` / `$break-tablet-max` from `src/styles.scss`.
- anchored-popup — applies — how: the tooltip is the shared `[appTooltip]` directive, which already places the box inside the viewport; no popup of its own is added.
- house-scroll — applies — how: unchanged, the popup keeps `app-modal-shell`, which uses `app-scroll-area`.
- row-action-icons — exception — why: no row actions are added; the change is a heading hint and an empty-state line.
- modal-scrollable — applies — how: unchanged, the popup keeps its shell body scroll.
- confirm-destructive-action — exception — why: nothing is deleted or removed.
- loading-and-error-states — exception — why: the popup reads the already-loaded category and allergen registries; there is no data request.
- unsaved-changes-on-leave — exception — why: the popup already asks before it closes with edits (plan 498, `hasChanges()`); this plan adds no field.
- app-list-container — exception — why: not a list page.
- empty-state-on-list — exception — why: the empty line belongs to a checklist inside a popup, not a list page.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `triggerOptions_` and the `auto_trigger_sources` block in the label popup, `computeAutoLabels` in `recipe-form.service.ts`, the `"auto_trigger_sources"` key in `dictionary.json`.

## User Stories
- As a chef, I want the label popup to tell me when an auto-tag is applied so that I do not think it is broken when an old recipe does not get the label at once.
- As a chef with no categories or allergens yet, I want a clear line instead of an empty box so that I know what to set up first.
- As the owner, I want half-finished features that no customer can see left alone and written down, so that nothing stored is changed or lost before the pilot.

## Functional Requirements

### Must Have (P0)
- [ ] The heading "מקורות תיוג אוטומטי" in the label popup has a hover tooltip: "התווית תיתווסף למתכון כשהוא נשמר, אם אחד ממוצריו בקטגוריה או באלרגן שסימנתם. מתכונים שכבר נשמרו יתוייגו בשמירה הבאה שלהם."
- [ ] When the registry has no categories and no allergens, the checklist shows the line "עוד אין קטגוריות או אלרגנים. הוסיפו אותם במוצרים כדי לתייג אוטומטית." instead of "ללא קטגוריה / אלרגנים".
- [ ] No stored document, schema, route or field is changed or deleted.

### Should Have (P1)
- [ ] The heading is keyboard-focusable and the tooltip shows on focus too.

### Nice to Have (P2)
- [ ] none — see Out of Scope for the follow-ups.

## UI/UX Notes
- Page recipe: none — a change inside an existing popup (`app-modal-shell`); no page is added or reframed.
- The hint is a tooltip on the heading, with a small `info` icon after the heading text as the visible cue (the `info` icon is already registered in `src/app/app.config.ts`). Hebrew RTL; the icon sits at the end of the line; logical CSS properties only; no `.c-*` class is added; any style goes in the popup's own stylesheet.
- Dictionary keys to add to `public/assets/data/dictionary.json` (next to `auto_trigger_sources`): `auto_trigger_hint` "התווית תיתווסף למתכון כשהוא נשמר, אם אחד ממוצריו בקטגוריה או באלרגן שסימנתם. מתכונים שכבר נשמרו יתוייגו בשמירה הבאה שלהם." and `auto_trigger_none` "עוד אין קטגוריות או אלרגנים. הוסיפו אותם במוצרים כדי לתייג אוטומטית.". The old text stays in the dictionary (other screens may use `no_category`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Explain when an auto-tag is applied — add the two keys `auto_trigger_hint` and `auto_trigger_none` to `dictionary.json` (append next to `auto_trigger_sources`, never rewrite an existing key) with the exact Hebrew text under UI/UX Notes — `public/assets/data/dictionary.json`
- [x] A2: Show the hint on the auto-tag heading — in the popup template put `[appTooltip]="'auto_trigger_hint' | translatePipe"` and `tabindex="0"` on the `<label>` that shows `auto_trigger_sources`, add a trailing `<app-icon name="info">` (use the same icon element the other templates use) with `aria-hidden="true"`; import `TooltipDirective` in the component's `imports` and the icon component if the popup does not import it yet; nothing changes for a keyboard user who tabs past it — `label-creation-modal.component.html`, `label-creation-modal.component.ts`, `label-creation-modal.component.scss` (only for icon spacing, logical properties)
- [x] A3: Say why the checklist is empty — replace the `trigger-empty` text `'no_category' | translatePipe / 'allergens' | translatePipe` with `'auto_trigger_none' | translatePipe`; the `@if (triggerOptions_().length === 0)` condition is unchanged — `label-creation-modal.component.html`
- [x] A4: Component tests — write `src/app/shared/label-creation-modal/label-creation-modal.component.spec.ts`, using the popup's existing service (`LabelCreationModalService`) opened with `open`/prefill and a stubbed `MetadataRegistryService` (`allCategories_`, `allAllergens_`, `allLabels_` as signals): the heading carries the tooltip text from `auto_trigger_hint`; with no categories and no allergens the line from `auto_trigger_none` shows and no checkbox does; with one category and one allergen two chips show, ticking one adds it to `selectedTriggers_`, and saving still returns `autoTriggers` unchanged (the popup's behaviour is the same as before) — `src/app/shared/label-creation-modal/label-creation-modal.component.spec.ts`
- [x] A5: One browser check — write `e2e/ui/839-1.spec.ts` as in the Done-when, signing in with the `signInQa` helper from `e2e/helpers/qa-session` like the other QA UI checks; open `/dashboard?tab=metadata`, find the labels section's add control by its text "הוסף תווית חדשה" (the dictionary key `add_new_label`; if the control carries another visible text, use its `data-testid` or the dictionary value it shows), hover the heading, assert the tooltip text, save `screens/839-1.png`; close the popup without saving so the QA data is unchanged — `e2e/ui/839-1.spec.ts`

## Technical Considerations
- Dependencies: the label popup and its service, the shared `TooltipDirective`, `MetadataRegistryService` (read only).
- New files needed: `src/app/shared/label-creation-modal/label-creation-modal.component.spec.ts`, `e2e/ui/839-1.spec.ts`. No new component.
- Model changes: none.
- Backend / API: none. The re-checked-and-left items (`POST /ai/parse-receipt-photo`, `closedAt` / `frozen` on dish months, `latestExport`, `resolvedItems`, `buy_price_global_`) are deliberately not touched.
- Auth and validation: none.
- Security surface: none. No new input, secret or route; `parse-receipt-photo` stays owner-only and metered.
- Data / migration: none. Nothing stored is changed, removed or rewritten; old price fields stay because the product form and costing still use them.
- Project checks: Hebrew UI strings through `translatePipe` and `dictionary.json`; the `info` icon is already registered in `app.config.ts` (`pnpm run lint:icons` confirms); no new folder, so no `breadcrumbs.md` row; log-query and build checks in Done-when; page recipe stated (none, a popup). Shared scope file with other plans: only the append-only `dictionary.json`.

## Out of Scope
- Re-tagging every existing recipe when a label's triggers change (a bulk save of many recipes through the master-push flow) — follow-up; today the hint tells the chef it happens at the recipe's next save.
- A month-close feature for dish sales (button, `closedAt`, `frozen` written by the server) — follow-up product decision; today nothing shows it.
- Showing or using `latestExport` and `resolvedItems` — they stay in the model, invisible.
- A screen for photographing a receipt that calls `POST /ai/parse-receipt-photo`, or removing that route — the invoice screen plans own it (modules brief A5).
- Removing or migrating the old price fields (`buy_price_global_`, `supplierIds_`) — they are live; any removal is a data migration with its own plan and a backup.
- Anything that deletes a user's stored data. This plan deletes none.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-C.md C-10. Decisions: Human 2026-12-01 / 2026-12-03.
- Audit vs code: auto labels ARE computed on recipe save; month close, `latestExport`, `resolvedItems` and the receipt route have no visible screen, so there is nothing to hide; the old price fields are live. The decision table is in Problem Statement.
- Evidence: pnpm run build exit 0; lint 0 errors; lint:icons exit 0; test:ci exit 0 (4224 of 4224 SUCCESS, incl. the new popup spec). [ui] 839-1: written, not run.
