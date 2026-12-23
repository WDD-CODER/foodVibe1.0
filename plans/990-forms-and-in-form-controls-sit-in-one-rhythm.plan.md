# Plan 990 — Forms and the controls inside them keep one rhythm: even gaps, no empty boxes, no frame inside a frame, buttons that do not touch

Status: draft
Track: fix
Depends-on: 989
Caused-by: unknown
Snapshot: 5546796c
Source: Style QA on main 2026-12-23, FINAL/styleqa-main-2026-12-23-all.md (V3-19b5ed54, V3-ae6ac374, V3-446747dc, V3-a5b7780a, V2-92fd22b7, V2-aa4a5442, V3-6c80d92d, V3-7387f6c1, V7-0011bc43, V7-28d4f73e, V2-0797194b, V2-ff93287b)

## Problem Statement

Style QA on main (2026-12-23, all 52 pages) found ten kinds of "a control inside a form that does not sit with its neighbours". Plan 972 already gave every field of the product and equipment forms one look (`--field-fill`, `app-form-field`); what is left is the space and the frames around the fields. Twelve findings, six causes.

**1. A toggle chip group carries 1 rem of block padding of its own (equipment form x2, waste form x1).**
- Equipment form, `/inventory/equipment/add` (V3-19b5ed54 empty 1440, V3-ae6ac374 default 1440): "the gap above and below the small consumable button is much larger than the gaps between the name, category and quantity fields". Screenshot `.claude/styleqa/screens/equipment-form-default-1440-1.png`: the "פריט מתכלה" chip floats between the quantity box and the scaling title, and the "הפעל סקלה" chip does the same under its hint.
- Waste form, `/inventory/waste` (V3-446747dc, default 1440): "the station label has a much larger gap above its chip than the other labels have above their fields, and the gaps around the quantity and reason labels differ". Screenshot `waste-default-1440-1.png`.
- One cause for all three: `src/styles.scss` line 2122 `.c-chip-group:has(> .c-chip--toggle) { padding-block: 1rem }` (plans 339/340, made for filter panels; 0.375 rem on a phone, line 2746). A form's own rhythm is the column gap (`.form-section { gap: var(--space-4) }` in the equipment form, `.c-stack` in the waste panel), so inside a form the toggle group adds 1 rem above and 1 rem below on top of the gap. The rule is in `src/styles.scss`, which is not in a cascade layer, so the layered page stylesheets (`@layer components.waste`) cannot override it; the fix is one more global rule.
- Wider reach, one look each: the supplier form's delivery-day chips (`supplier-form.component.html`, `.days-section`) and the platform business dialog's chip group sit in the same two contexts and lose the extra padding too.

**2. Two buttons touch (settings, team tab; V3-a5b7780a, 360 and 1440).** `/settings?tab=team`: "הזמן באימייל" (primary) and "הוסף בלי אימייל" (ghost) sit edge to edge. Cause: `.team-actions` is `display: flex; justify-content: center` with no `gap` and no wrap (`src/app/pages/settings/components/team-tab/team-tab.component.scss` line 18). Screenshot `settings-default-1440-1.png`. The red "שגיאת שרת, נסה שוב מאוחר יותר" toast in the same screenshot is the QA account's missing data, not a style defect; nothing changes for it.

**3. The purchase-unit block is an empty tinted box (product form x2, V2-92fd22b7 empty 1440, V2-aa4a5442 default 1440).** `/inventory/add`: a wide pale-teal box holds one small white "הוסף יחידת רכש" button. Cause: `.form-section--purchase.border-top` always gets `background: var(--color-primary-soft)` and `padding: var(--space-5)` (`product-form.component.scss` lines 65–69; the phone padding at line 497), also when the product has no purchase unit yet and the box holds only the button. The design system says it in its first page: "a box inside a box reads as an empty container" (`.interface-design/system.md`). Screenshot `product-form-default-1440-1.png`.

**4. The five section tiles place icon and text differently (product form x2, V3-6c80d92d empty 1440, V3-7387f6c1 default 1440).** "ספק", "אלרגנים", "לוגיקת פחת וניצולת", "רמת מלאי מינימלית", "ימי תוקף ברירת מחדל": the first two have the icon next to the text, the other three have the icon at the far edge and the text on two lines. Cause: `.collapsible-field__header` is a `row-reverse` flex row, and its icon has `margin-inline-end: auto` (`product-form.component.scss` line 297) — the icon is pushed to the end of the free space, so it sits next to the text when the text is short and far from it when the text wraps and fills the tile. Screenshot `product-form-default-1440-1.png`.

**5. The supplier form has a hand-made nav above its own page header (supplier form x2, V7-0011bc43 default 360 and 1440, V7-28d4f73e empty 360 and 1440).** `/suppliers/add` and `/suppliers/edit/:id`: above the form card sit a filled teal pill "הוסף ספק" and a ghost button "רשימת ספקים". The form card already has its own page header with the same title "הוסף ספק", so the screen shows the title twice and two teal buttons. Cause: `src/app/pages/suppliers/suppliers.page.html` draws `nav.suppliers-nav` on every non-list route: a back button plus one route chip (`navRoutes_ = [{ labelKey: 'add_supplier', path: 'add' }]`, a `routerLinkActive` tab that is filled teal on `/suppliers/add`). The house rule for a form page (`docs/agent/house-style.md`, `### recipe-form`) is: page header with title and back, fields, one button row; its "gaps today" line names this page: "supplier-form ... get 'back' from a hand-made nav". Screenshot `supplier-form-default-360-1.png`. Not a false reading: the nav is real and duplicates the header.

**6. The labels field of the recipe builder is a framed box inside a box (V2-0797194b default 360 and 1440, V2-ff93287b empty 360 and 1440).** `/recipe-builder`: "a teal-outlined fieldset with a second bordered select inside it". Cause: `recipe-header.component.html` passes `triggerTitle="labels"`, and `custom-multi-select.component.scss` lines 28–33 give the titled variant (`.custom-multi-select-wrap--titled`) its own `border: 1px solid var(--border-focus)` and padding around the trigger, which has its own border. Only the recipe header uses `triggerTitle` (checked by search of `src/app`).

**Not changed (false readings and decisions):** the red server-error toast on settings (QA data); `P2-6a3abfd4` and `P2-e144d775` ("5 action buttons in one row", `app-rating-stars` in the recipe builder) — the Human decided 2026-12-23 that the five stars are one control, so this is an exception, not a defect; `P2-10265ca4`, `P2-8bb6041a`, `P2-ad138b6d` on waste ("3 action buttons in one row at the phone width") — they are the chip groups of the waste form measured at 600 px, which is a tablet in this project (`$break-tablet-min: 600px`); the probe's `PHONE_MAX = 620` is wrong and has its own plan; the scroll-rail arrows stay 28 px (decision 2026-12-23).

## Goals & Success Criteria

Goal: inside a form, a toggle chip sits at the same distance from its neighbours as a field does; the team tab's two invite buttons have a gap; the purchase-unit area of the product form is a plain button until a unit is added; the five section tiles of the product form look the same; the supplier form has one header with a back arrow and no tab row above it; the recipe builder's labels field is one box, like the selects beside it.
Source findings: see Source ([styleqa-main-2026-12-23-all.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\styleqa-main-2026-12-23-all.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/equipment/components/equipment-form/equipment-form.component.spec.ts` passes. New case (add mode, real browser styles with `src/styles.scss`): the computed `padding-block-start` and `padding-block-end` of the `.c-chip-group` that holds the consumable toggle are `0px`, and the distance from the bottom of the quantity field (`app-form-field` of `owned_quantity`) to the top of that chip group equals, within 1 px, the distance from the bottom of the name field to the top of the category field.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/waste/waste.component.spec.ts` passes. New case: the `.c-chip-group` inside the station `app-form-field` has computed `padding-block-start` `0px`, and the distance from the station label's bottom to the first station chip's top equals, within 1 px, the same distance for the note field (label to input).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/settings/components/team-tab/team-tab.component.spec.ts` passes. New case: `[data-testid="team-invite-open"]` and `[data-testid="team-add-open"]` do not touch — the horizontal distance between their rectangles is at least 8 px — and `.team-actions` has computed `flex-wrap: wrap`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-form/product-form.component.spec.ts` passes. New cases: (a) a new product with no purchase unit: the computed `background-color` of `.form-section--purchase` is transparent (`rgba(0, 0, 0, 0)`) and its `padding-inline-start` is `0px`; after `addPurchaseOption()` and `detectChanges()` its background is the `--color-primary-soft` colour and its padding is `--space-5`; (b) with a 50 rem wide host, the five `.collapsible-field__header--btn` tiles have the same distance between the icon box and the text box (within 1 px), and all five have computed `justify-content: center`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/suppliers/components/supplier-form/supplier-form.component.spec.ts` passes. New cases: the page header shows one back button (`.ph-back`) whose `aria-label` is the text of `supplier_list`; clicking it calls `ReturnToService.goBack` with the list URL (`/suppliers/list`); the form has exactly one `h1`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/custom-multi-select/custom-multi-select.component.spec.ts` passes. New case (`triggerTitle` set to `labels`): `.custom-multi-select-wrap--titled` has computed `border-top-width` `0px` and `padding-top` `0px`; the trigger button is the only bordered box inside it (`border-top-width` `1px`); with `clearable` true the clear button is still rendered and emits `cleared` when clicked.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Equipment form, add (`/inventory/equipment/add`), 1440 px · look at the gaps between "שם", "קטגוריה", "כמות בבעלות", the small chip "פריט מתכלה" and the title "כלל סקלה" · the chip sits as far from the quantity box as the boxes sit from each other, and the chip "הפעל סקלה" sits close under the grey hint line, not alone in a wide band.
- [human] Waste (`/inventory/waste`), 1440 px · look at the labels "מה נזרק", "כמות", "סיבה", "עמדה", "תאריך" and the controls under them · every label has the same small gap above its control, including "עמדה" with its chips.
- [human] Settings, team tab (`/settings?tab=team`), 1440 px and 360 px · look at the two buttons "הזמן באימייל" and "הוסף בלי אימייל" · there is a visible gap of a few millimetres between them; at 360 px they either sit side by side with the gap or stack, never touching.
- [human] Product form, add (`/inventory/add`), 1440 px · look under the base-unit box · there is a line and the white button "הוסף יחידת רכש" on the page itself, no pale teal box around it; press the button · the pale teal box appears around the new unit row; delete the row with the trash icon · the box is gone again.
- [human] Product form, add (`/inventory/add`), 1440 px · look at the five tiles "ספק", "אלרגנים", "לוגיקת פחת וניצולת", "רמת מלאי מינימלית", "ימי תוקף ברירת מחדל" · each tile shows its small icon right next to its text, centred, the same way in all five; the same at 360 px.
- [human] Supplier form, add (`/suppliers/add`), 1440 px and 360 px · look at the top of the page · there is no pale teal pill "הוסף ספק" and no ghost button above the card; the card's own header shows the title "הוסף ספק" with a small back arrow before it; press the arrow · the list of suppliers opens. Open a supplier from the list with its edit button · the same header with the title "עריכה: <name>" and the back arrow; the delivery-day chips under "ימי משלוח" sit close under their title.
- [human] Recipe builder (`/recipe-builder`), 1440 px and 360 px · look at the labels box next to the course and station selects · one plain box with the word "תוויות" (and, once a label is chosen, the small link "נקה הכל"); no teal frame around it.

Re-checked by (Phase 3, run by the loop, not the builder): the loop's Style QA visual review on equipment-form, waste, product-form, supplier-form, recipe-builder and settings for V3-19b5ed54, V3-ae6ac374, V3-446747dc, V3-a5b7780a, V2-92fd22b7, V2-aa4a5442, V3-6c80d92d, V3-7387f6c1, V7-0011bc43, V7-28d4f73e, V2-0797194b, V2-ff93287b.

## Execution Mode
- Parallel: no — runs after 989 (both append to `src/styles.scss`; Planner review 2026-12-23). Otherwise shares no file with the style plans of this round; it edits `src/styles.scss` (append-only hotspot) and `product-form.component.scss` (plan 972 is merged; no open plan names it).
- Concurrent plans: none known; a plan that also appends to `src/styles.scss` merges by position, not by line.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/styles.scss
src/app/pages/equipment/components/equipment-form/equipment-form.component.spec.ts
src/app/pages/inventory/components/waste/waste.component.spec.ts
src/app/pages/settings/components/team-tab/team-tab.component.scss
src/app/pages/settings/components/team-tab/team-tab.component.spec.ts
src/app/pages/inventory/components/product-form/product-form.component.scss
src/app/pages/inventory/components/product-form/product-form.component.spec.ts
src/app/pages/suppliers/suppliers.page.html
src/app/pages/suppliers/suppliers.page.ts
src/app/pages/suppliers/suppliers.page.scss
src/app/pages/suppliers/components/supplier-form/supplier-form.component.html
src/app/pages/suppliers/components/supplier-form/supplier-form.component.spec.ts
src/app/shared/custom-multi-select/custom-multi-select.component.scss
src/app/shared/custom-multi-select/custom-multi-select.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the scope is one global stylesheet rule, page and shared-component stylesheets, one page template and one page class (a hand-made nav removed), and specs; no server route, schema, permission, tenancy or routing rule is touched.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the toggle-group fix is one more context rule on the existing `.c-chip-group` (family `chip`, `docs/brain/component-families.md`); the supplier form's back arrow is the existing `app-page-header` `showBack` / `back` (family `list-page`, recipe `recipe-form`); the purchase block uses `:has()` on the existing rows, no new state class. uses: `.c-chip-group`, `.c-chip--toggle`, `.c-form-page`, `app-form-field`, `app-page-header`, `--space-1`, `--space-2`, `--space-4`, `--space-5`, `--color-primary-soft`, `--border-default`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: every new `@media` in the changed stylesheets uses `$break-phone-max` / `$break-tablet-max` from `core/styles/breakpoints`; no typed width. The team-tab, product-form and suppliers stylesheets already import it; the global rule needs no media query.
- hints-in-tooltips — exception — why: no hint is added or changed
- dropdown-opens-down — exception — why: no dropdown list is changed; only the frame around the closed labels box
- unsaved-changes-on-leave — exception — why: no form logic, route or guard changes; the supplier form keeps its guard and its `onCancel()`, and its new back arrow calls that same method
- empty-state-on-list — exception — why: no list or empty state is touched
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: the new back arrow is the page header's own `.ph-back` button, which already has the house ring; no popup or Escape behaviour changes
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no tooltip is touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data differently
- leave-and-return — exception — why: the back arrow of the supplier form uses the same `ReturnToService.goBack` the cancel button uses today; where a supplier form opens from another page it still returns there
- house-column-carousel — exception — why: no column carousel is touched
- house-sideways-row — exception — why: no sideways row is touched
- confirm-destructive-action — exception — why: no delete or discard action is added or changed; the card only presses the existing trash icon of a purchase-unit row, which this plan does not touch
- modal-centered — exception — why: no popup is added or changed; the platform business dialog is only looked at once for the new chip-group rule
- modal-scrollable — exception — why: no popup is added or changed; the platform business dialog is only looked at once for the new chip-group rule
- deleted-product-keeps-recipe-row — exception — why: no product is deleted or unlinked; no recipe row changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef filling in a form, I want the small toggle chips to sit at the same distance as the boxes, so that the form reads as one even column.
- As an owner inviting a team member, I want the two invite buttons to have a gap, so that I do not press the wrong one.
- As a chef adding a product, I want the purchase-unit area to be a plain button until I add a unit, so that I do not wonder what the empty tinted box is for.
- As a chef opening the supplier form, I want one header with a back arrow, so that I do not see the title twice and two teal buttons.
- As a chef in the recipe builder, I want the labels field to be one box like the selects beside it.

## Functional Requirements

### Must Have (P0)
- [ ] `src/styles.scss` gets one appended rule right after the phone override of `.c-chip-group:has(> .c-chip--toggle)` (line 2746 block): inside a form field or a form page a toggle group adds no block padding: `app-form-field .c-chip-group:has(> .c-chip--toggle), .c-form-page .c-chip-group:has(> .c-chip--toggle) { padding-block: 0 }`, under a comment `/* Plan 990: in a form the column gap sets the rhythm; the 1 rem of the filter-panel toggle group is not added on top. */`. Specificity 0,3,1 and 0,4,0 beats the 0,3,0 base and the phone rule at any width; the filter panels and the waste kind row (not in a form field) keep their padding.
- [ ] `.team-actions` in `team-tab.component.scss` gets `flex-wrap: wrap; align-items: center; gap: var(--space-2)`.
- [ ] The purchase block of the product form is tinted only when it holds a row: in `product-form.component.scss` the `&.border-top` rule of `.form-section--purchase` (lines 65–69) becomes `&.border-top:has(> .scaling-box)`, and the phone rule at line 497 `.form-section--purchase.border-top` gets the same `:has(> .scaling-box)` (no new class, no template change). With no row the block keeps its divider line and top padding (`.border-top`, line 81) and shows the ghost button on the page.
- [ ] The five section tiles share one layout: in `.collapsible-field__header` of `product-form.component.scss` the rule `lucide-icon { margin-inline-end: auto }` (line 297) becomes `lucide-icon { flex-shrink: 0 }`, and the header gets `justify-content: center` and `text-align: center`; its `flex-direction: row-reverse` (icon left of the text) and `gap: var(--space-2)` stay.
- [ ] The supplier form loses the hand-made nav and gets the house back arrow: `suppliers.page.html` keeps only `<router-outlet></router-outlet>`; `suppliers.page.ts` drops `navRoutes_`, `goBackToList()`, the `RouterLink`, `RouterLinkActive`, `LucideAngularModule` and `TranslatePipe` imports and keeps `isListRoute_` (the host class `is-form-route` still pads the form pages); `suppliers.page.scss` drops the `.suppliers-nav` block; `supplier-form.component.html` gives its `app-page-header` `[showBack]="true"`, `backLabelKey="supplier_list"` and `(back)="onCancel()"` (the existing method, `ReturnToService.goBack(route, LIST_URL)`).
- [ ] The titled variant of `app-custom-multi-select` has no frame: in `custom-multi-select.component.scss` `.custom-multi-select-wrap--titled` becomes `padding: 0; border: none` (it keeps `position: relative`); the legend becomes a small muted caption above the trigger (`padding-inline: 0`, `margin-block-end: var(--space-1)`, `color: var(--color-text-muted)`, `font-size: var(--fs-xs)`), the clear link stays in the legend. No template change.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — equipment-form, product-form, supplier-form (equipment: the toggles sit in the form's rhythm; product: the purchase block is a button until a unit is added and the section tiles share one layout; supplier: page header with back replaces the hand-made nav)
- Page recipe: recipe-form — waste (the log panel's toggle groups take the field rhythm; no frame change)
- Page recipe: recipe-settings — settings, team tab (the group's two buttons keep a gap; no frame change)
- Page recipe: new — recipe-builder (same answer as plan 973: the builder's panels predate the recipes; only the frame of the labels field changes, `open:` answered "no new recipe needed for a polish plan")
- RTL: logical properties only (`padding-block`, `margin-block-end`, `padding-inline`, `justify-content`); the back arrow is the page header's own (`arrow-right` points the RTL way).
- No dictionary key is added: the back label uses the existing `supplier_list`; the labels caption uses the existing `labels`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Take the toggle group's own padding away inside forms — append the rule of the first Must Have after the phone override at line 2746 of `src/styles.scss` — `src/styles.scss`
- [x] A2: Cover A1 with two specs — equipment form: the consumable chip group has no block padding and sits as far from the quantity field as the category field from the name field (add mode); waste: the station chip group has no block padding and the label-to-chips distance equals the label-to-input distance of the note field — `src/app/pages/equipment/components/equipment-form/equipment-form.component.spec.ts`, `src/app/pages/inventory/components/waste/waste.component.spec.ts`
- [x] A3: Give the two invite buttons a gap — `.team-actions { flex-wrap: wrap; align-items: center; gap: var(--space-2) }` and the spec case (the two rectangles at least 8 px apart, computed `flex-wrap`) — `src/app/pages/settings/components/team-tab/team-tab.component.scss`, `src/app/pages/settings/components/team-tab/team-tab.component.spec.ts`
- [x] A4: Make the purchase block a plain button until a unit is added — the two selectors of the third Must Have; spec (a) of the product-form Done-when item — `src/app/pages/inventory/components/product-form/product-form.component.scss`, `src/app/pages/inventory/components/product-form/product-form.component.spec.ts`
- [x] A5: Give the five section tiles one icon-and-text layout — the fourth Must Have; spec (b) — `src/app/pages/inventory/components/product-form/product-form.component.scss`, `src/app/pages/inventory/components/product-form/product-form.component.spec.ts`
- [x] A6: Remove the suppliers page nav and give the supplier form its back arrow — the fifth Must Have in `suppliers.page.html`, `suppliers.page.ts`, `suppliers.page.scss`, `supplier-form.component.html`; spec: one `.ph-back` with the `supplier_list` label, a click calls `goBack` with `/suppliers/list`, one `h1` (the existing spec file provides `ReturnToService` as `{}`; the new describe provides a spy with `goBack`) — `src/app/pages/suppliers/suppliers.page.html`, `src/app/pages/suppliers/suppliers.page.ts`, `src/app/pages/suppliers/suppliers.page.scss`, `src/app/pages/suppliers/components/supplier-form/supplier-form.component.html`, `src/app/pages/suppliers/components/supplier-form/supplier-form.component.spec.ts`
- [x] A7: Take the frame off the labels field — the sixth Must Have; spec for the titled variant (no border, no padding, trigger still bordered, clear button still there) — `src/app/shared/custom-multi-select/custom-multi-select.component.scss`, `src/app/shared/custom-multi-select/custom-multi-select.component.spec.ts`
- [x] A8: Look once at the two places that gain the new rule without a finding: the supplier form's `ימי משלוח` chips (`/suppliers/add`) and the platform business dialog's chip group (`/platform`, "business" dialog); write in Execution Notes one line each: even or not — no file

## Technical Considerations
- Dependencies: `.c-form-page` is the frame of the product, supplier, equipment forms and the dev catalog page; `app-form-field` is used by 53 templates, and only two put a toggle chip group inside it (the waste form and `platform-business-dialog`). `app-custom-multi-select` is used by six templates; only the recipe header sets `triggerTitle`, so the other five are unaffected. `app-page-header`'s `back` output and `showBack` input exist (`src/app/shared/page-header/page-header.component.ts`).
- Layering: `src/styles.scss` is unlayered, so a rule in a `@layer components.*` stylesheet cannot beat `.c-chip-group:has(> .c-chip--toggle)`; this is why the fix sits in `src/styles.scss` (append-only) and not in `waste.component.scss` / `equipment-form.component.scss` (plan 972 hit the same wall).
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; no `.c-*` class defined in a component stylesheet; logical properties and tokens only; no dictionary key; no typed width in any `@media`.

## Out of Scope
- Left for a later plan (found by the same run, not planned here to keep this plan at 14 files): venue form, the "active" toggle chip with no label (V5-52318486, V5-ae100c39: `venue-form.component.html` `.venue-active` — give it an `app-form-field` label and a new dictionary key; the venues page has the same hand-made nav as the suppliers page did, `venues.page.html`, and its form draws its own `form-header`: one plan for both); file import (V3-37a54f1d three action buttons wrap raggedly at 360 px: stack them at one width under `$break-phone-max`; V5-5c989885 the template download shown twice: drop the empty state's `ctaLabelKey="file_import_template"` button, the action row keeps it; P2-37415302 is the 600 px probe width, see below); product import (V3-7d4086fa: two `<p class="import-hint">` keep the browser's 1 em margins inside a `.c-stack`, wrap them in one block with `margin: 0`); menu library (V3-81ad43dd: the sort-direction `c-btn-ghost--sm` stacks under the select with no gap, put select and button in one `.c-cluster` row).
- Waste page title about as large as the card title (V5-f6193bfd): it is the shared page header's title size, not a form control; the page-header owner's plan.
- The floating flame button covering a list row (V6-e6ebdcd9, menu-library): decided 2026-12-23 — it hides while the page scrolls and returns when scrolling stops; its own plan.
- All `P1` scroll-rail tap findings (arrows stay 28 px on tablet, decision 2026-12-23), the 3-action P2 findings measured at 600 px (probe `PHONE_MAX`, own plan), `app-rating-stars` P2 (exception), the counter control (stays 32 px, plan 651).
- Contrast findings (`A1-*`, already known) and `L2`/`P1` list-shell findings.
- The venue form's frame and its own `form-header`, the product form's two-primary-buttons history, and the dev catalog page.

## Critical Questions
- Q: Fix the toggle padding once globally or per page? A: decided by Planner (recommended): once, in `src/styles.scss`, because the page stylesheets are layered and lose to it (plan 972 ran into the same layer) and because four forms show the same defect.
- Q: Keep or drop the caption "תוויות" above the labels box? A: decided by Planner (recommended): keep it as a small caption — the trigger shows the same word only while empty, and the "נקה הכל" link lives in the legend; the other two selects beside it have no caption. Reverse by removing `triggerTitle` in `recipe-header.component.html` (the clear link then has to move).
- Q: Remove the supplier nav entirely, or keep a back button in it? A: decided by Planner (recommended): remove it entirely — the house form recipe says the page header carries title and back, and the chip duplicated the title.

## Execution Notes
- Human 2026-12-23 (Planner review, "go with recommendations"): keep the small "תוויות" caption above the recipe-builder labels field (it holds "נקה הכל"); the toggle-group padding inside forms is fixed once, globally in src/styles.scss. The five left-out findings moved to plan 994.
- behaviour: the toggle group's padding goes only inside `app-form-field` and `.c-form-page`; filter panels and the waste kind row keep it — reverse: delete the appended rule.
- behaviour: the purchase block keeps its divider and top padding with no unit added; only the tint and the box padding wait for the first unit.
- behaviour: the section tiles centre their icon and text; the icon stays left of the text (row-reverse kept).
- behaviour: the supplier form's back arrow runs `onCancel()`, so it returns to the page that opened the form (plan 782) and keeps the unsaved-changes question.
- behaviour: the labels field keeps its caption (small, muted) and drops the frame.
- behaviour: P2-6a3abfd4 and P2-e144d775 (rating stars) are an exception — the five stars are one control (Human, 2026-12-23); no fix.
- size: 14 files.
- Overlap: plan 972 (merged) set the field look of the product and equipment forms and the dashboard footers; it touched `product-form.component.scss` in other rules (`.product-form-container` variables), not the ones changed here. Plan 973 (merged) touched `recipe-builder` files, not `recipe-header` or `custom-multi-select`.
- cause note: Caused-by unknown — found by Style QA, not by a card.
- build: the rule of A1 sits at the END of `src/styles.scss`, not after the phone override: two append-only tests (style-703, style-720) freeze everything above their marker. Higher specificity, so it wins in either place.
- A8 (not seen in a browser): supplier form `ימי משלוח` — even: the chips sit 16 px under the title, the section gap (measured once in ChromeHeadless).
- A8 (not seen in a browser): platform business dialog — module chips are inside `app-form-field`, so even; the separate private-AI toggle group is outside a form field and keeps its padding (read from the template).
- evidence: `ng test` one file at a time -> equipment-form 15, waste 21, team-tab 18, product-form 57, supplier-form 3, custom-multi-select 12, all SUCCESS, exit 0; the 8 other named specs together 157 SUCCESS; `server/test/menu-design-template.test.js` 25 passed.
- evidence: the named `scripts/test` files -> 2 failures, `style-703` "each new piece exactly once" and `style-979` "front-desk panel"; both also fail with the run branch's `src/styles.scss`.
