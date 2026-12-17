# Plan 918 — Staff can no longer add or change the business's category lists, suppliers or venues

Status: draft
Track: fix
Depends-on: 917
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-21 (findings F-077)

## Problem Statement

Dandan's rule of 2026-12-16: staff may open every page but may not change anything business-wide. On the metadata page
(`/dashboard?tab=metadata`) a staff user types a name in "סוגי מנות", presses "הוסף", types the key `staff_test_term` and
"שמור קטגוריה": `POST /api/v1/data/taxonomyTerms` answers 201 and the new term (kind `course`) is now in everyone's lists
([F-077](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-077.md), repeated by a second agent). The add boxes, the "הוסף"
buttons and the column tick boxes of the own serving style "בופה / משפחתי" are enabled for staff in all three client types.

Cause: `server/utils/permissions.js` lets staff create anything except `OWNER_ONLY_TYPES` and the four `LOCKED_TAXONOMY_KINDS`
(`eventType`, `menuType`, `station`, `dishReturnReason`); every other taxonomy kind (course, label, allergen, unit, ingredient
category, preparation, logistics item ...) and the `suppliers` and `venues` collections are writable by staff, and the browser
mirror (`PermissionService`) does not know the lists at all, so no button is locked.

Decided (Q-007, 2026-12-16): staff MAY save, mark sent and email supplier orders in the business's name — finding F-112 is
intended behaviour and is NOT fixed here; staff may still add their own products and recipes. Not for staff: suppliers and venues,
and every business-wide list (categories and terms, serving styles).

## Goals & Success Criteria

Goal: a staff user cannot add, change or delete a taxonomy term, a supplier or a venue, the server refuses it, and no screen offers it as if it worked.

Finding file: [F-077](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-077.md). F-112 (supplier orders by staff) is decided as intended and has no task here.

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/staff-business-wide-writes.test.js`) passes (new file; in-memory database): as a staff user, `POST /api/v1/data/taxonomyTerms` for kind `course` key `staff_test_term` answers 403 `FORBIDDEN` and stores nothing, the same for kinds `label`, `unit` and `ingredientCategory`; `PUT` and `DELETE` of an existing own-business term answer 403; `POST /api/v1/data/suppliers` and `POST /api/v1/data/venues` answer 403, and `PUT` / `DELETE` of an existing supplier or venue answer 403; the same calls as the owner answer 201 / 200; as staff, `POST /data/products` and `POST /data/recipes` still answer 201 (own items), and `POST /data/purchaseOrders` then `PUT` to status sent still answer 2xx (Q-007 stays).
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/permissions.test.js`) passes with new cases: `can(staff, 'create', { type: 'suppliers' })` and the same for `venues` are `{ ok: false, reason: 'OWNER_ONLY_TYPE' }`; `can(staff, 'editTaxonomy', ...)` stays `OWNER_ONLY`; `can(consultant, 'create', { type: 'suppliers' })` is ok.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/taxonomy-terms-api.test.js`) passes (its staff cases now expect 403 for every kind).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/permission.service.spec.ts` passes with new cases: a staff user cannot `create`, `edit` or `delete` of type `suppliers`, `venues` or `taxonomyTerms`, can create `products` and `recipes`; the owner and a consultant can everything of these.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/taxonomy-store.service.spec.ts` passes with a new case: `canEdit` and `canAdd` are false for a staff user, true for the owner, true for the platform admin on a shared term.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts` passes with a new case: for staff every add box and "הוסף" button of the page is locked and the serving-style tick boxes are locked; for the owner they work.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts` passes with a new case: for staff the add-supplier button is locked with the reason "אין לך הרשאה לפעולה הזו".
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/venues/components/venue-list/venue-list.component.spec.ts` passes with a new case: for staff the add-venue button is locked with the same reason.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/add-supplier-flow.service.spec.ts` passes with a new case: for staff `open()` opens no dialog, shows the "אין הרשאה" message and returns nothing.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Sign in as a staff user · `/dashboard?tab=metadata` · every "הוסף" button and add box is greyed, hovering one says "אין לך הרשאה לפעולה הזו", the multiplier and serving-style tick boxes cannot be ticked, and the lists still show every term.
- [human] Sign in as a staff user · suppliers page and venues page · the add button is greyed with the same hover text; an existing supplier opens read-only.
- [human] Sign in as the owner · the same three pages · adding a term, a supplier and a venue works as before.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the locked add buttons of the metadata, suppliers and venues pages, as a staff user).

Proved later by (Phase 3, run by the loop, not the builder): kept script roles.mjs (the finding names no truth row id).

## Execution Mode
- Parallel: no — shares `server/utils/permissions.js` and `server/routes/generic.js` with 917, which merges first.
- Concurrent plans: none.
- Isolated DB: no
- Hold: none — code-only. Terms, suppliers and venues staff already made stay as they are (they were test data); nothing is migrated or deleted.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/utils/permissions.js
server/routes/generic.js
server/test/staff-business-wide-writes.test.js
server/test/permissions.test.js
server/test/permissions-api.test.js
server/test/taxonomy-terms-api.test.js
src/app/core/services/permission.service.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/taxonomy-store.service.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/add-supplier-flow.service.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/pages/metadata-manager/metadata-manager.page.component.ts
src/app/pages/metadata-manager/metadata-manager.page.component.html
src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts
src/app/pages/metadata-manager/components/taxonomy-kind-manager/taxonomy-kind-manager.component.ts
src/app/pages/metadata-manager/components/taxonomy-kind-manager/taxonomy-kind-manager.component.html
src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.ts
src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.html
src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts
src/app/pages/suppliers/components/supplier-list/supplier-list.component.html
src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts
src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts
src/app/pages/suppliers/components/supplier-form/supplier-form.component.html
src/app/pages/venues/components/venue-list/venue-list.component.ts
src/app/pages/venues/components/venue-list/venue-list.component.html
src/app/pages/venues/components/venue-list/venue-list.component.spec.ts
src/app/pages/venues/components/venue-form/venue-form.component.ts
src/app/pages/venues/components/venue-form/venue-form.component.html
server/test/event-payments.test.js
server/test/restaurant-registry.test.js
src/app/core/services/event-type-snapshot.service.spec.ts
src/app/core/services/logistics-item-registry.service.spec.ts
src/app/core/services/logistics-visible-items.parity.spec.ts
src/app/core/services/open-balance-badge.service.spec.ts
src/app/core/services/unlinked-ingredient-link.service.spec.ts
src/app/core/services/waste-export.service.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/metadata-manager/components/station-manager/station-manager.component.spec.ts
docs/workflow-kit/manifest.json
src/app/pages/metadata-manager/components/logistics-item-manager/**
src/app/pages/metadata-manager/components/logistics-item-manager/logistics-item-manager.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — it is the rule: "staff ... never ... business settings, the team or event/serving types". The plan moves every taxonomy kind, supplier and venue write behind `assertCan` owner-only actions in `server/utils/permissions.js`, still the only write-permission path; reads are unchanged.
- INV-2: preserves — the platform admin still writes shared `__master__` terms (`MASTER_ONLY` check first); an owner still writes the business's own copy; terms are still read as master ∪ own.
- INV-3: preserves — no cross-document write or reference check changes; the existing "term in use" refusal on delete stays.
- INV-5: preserves — the taxonomy registry keeps one writer per kind; only who may call it narrows to owner, consultant and platform admin.

## Reuse Check

- none — one list entry added to the existing `OWNER_ONLY_TYPES`, one rule changed in the existing `writeAction`, the existing `PermissionService` mirror and the existing `[appDisabledWhy]` directive; no new component, util, pipe, service or `.c-*` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: the add-unit entry of a unit dropdown stays for the owner; for staff it is refused by the server and the supplier flow shows the no-permission message, the dropdown keeps its look
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — applies — how: every locked add box, add button, tick box and save button gets `[appDisabledWhy]="'no_permission' | translatePipe"` (the existing key, "אין לך הרשאה לפעולה הזו"); never a bare `disabled`
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want my kitchen staff to be unable to add categories, suppliers or venues, so that the lists every chef works from are mine alone.
- As a staff member, I want to see why a button is locked, so that I know to ask the owner.

## Functional Requirements

### Must Have (P0)
- [ ] The server refuses (403 `FORBIDDEN`, `messageKey: 'no_permission'`) a staff create, edit or delete of any taxonomy term of any kind, of a supplier and of a venue. Owner, consultant and platform admin are unchanged.
- [ ] Staff keep: creating, and editing or deleting what they created, of every other type (products, recipes, dishes, events ...); saving, marking sent and emailing supplier orders (Q-007).
- [ ] The browser mirror (`PermissionService.can`) answers the same for these types, so a screen can lock itself.
- [ ] The metadata page, the supplier pages and the venue pages lock their add and save controls for staff, each with the reason "אין לך הרשאה לפעולה הזו"; lists stay readable.
- [ ] The "add a supplier" flow used by the product form, the invoice import and the quick-edit panel shows the same message to staff instead of opening a dialog.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no page or frame changes; controls are locked in place.
- No new dictionary key: the reason is the existing `no_permission`.
- A locked control stays focusable and explains itself on hover, keyboard focus and tap (`[appDisabledWhy]`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make every taxonomy term write owner-only on the server — in `writeAction` return `editTaxonomy` for any taxonomy document, not only the four locked kinds (keep `LOCKED_TAXONOMY_KINDS` exported for its tests); add `suppliers` and `venues` to `OWNER_ONLY_TYPES` — server/utils/permissions.js, server/routes/generic.js
- [x] A2: Prove it with the finding's own call and the Q-007 guard — new test: staff `POST /data/taxonomyTerms` course `staff_test_term` is 403 and not stored, other kinds, PUT and DELETE, suppliers and venues refused, owner allowed, staff products, recipes and supplier orders (save, mark sent) still allowed; update the older permission and taxonomy tests whose staff cases change — server/test/staff-business-wide-writes.test.js, server/test/permissions.test.js, server/test/permissions-api.test.js, server/test/taxonomy-terms-api.test.js
- [x] A3: Teach the browser the same rule — `PermissionService.can` denies staff create, edit and delete of `suppliers`, `venues` and `taxonomyTerms`; `TaxonomyStoreService` gets `canAdd()` and its `canEdit` also needs the permission; specs — src/app/core/services/permission.service.ts, src/app/core/services/permission.service.spec.ts, src/app/core/services/taxonomy-store.service.ts, src/app/core/services/taxonomy-store.service.spec.ts
- [x] A4: Lock the add boxes and tick boxes of the metadata page for staff — pass the permission to each term manager and the coefficient manager, show the reason on hover; add the spec case — src/app/pages/metadata-manager/metadata-manager.page.component.ts, src/app/pages/metadata-manager/metadata-manager.page.component.html, src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts, src/app/pages/metadata-manager/components/taxonomy-kind-manager/taxonomy-kind-manager.component.ts, src/app/pages/metadata-manager/components/taxonomy-kind-manager/taxonomy-kind-manager.component.html, src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.ts, src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.html
- [x] A5: Lock adding and changing suppliers and venues for staff — add buttons and the save and delete buttons of the two forms get the reason; the shared add-supplier dialog flow answers staff with the no-permission message instead of opening — src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts, src/app/pages/suppliers/components/supplier-list/supplier-list.component.html, src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts, src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts, src/app/pages/suppliers/components/supplier-form/supplier-form.component.html, src/app/pages/venues/components/venue-list/venue-list.component.ts, src/app/pages/venues/components/venue-list/venue-list.component.html, src/app/pages/venues/components/venue-list/venue-list.component.spec.ts, src/app/pages/venues/components/venue-form/venue-form.component.ts, src/app/pages/venues/components/venue-form/venue-form.component.html, src/app/core/services/add-supplier-flow.service.ts, src/app/core/services/add-supplier-flow.service.spec.ts

## Technical Considerations
- Server: `can()` already answers `OWNER_ONLY_TYPE` for `create`, `edit` and `delete` of the listed types, and `OWNER_ONLY` for `editTaxonomy`; the plan only widens the two lists, so no new check path.
- A staff member who tries to add a new unit, label or category from inside a product or recipe form is refused by the server and sees the interceptor's "אין לך הרשאה" toast; the choice lists stay as the owner set them (decided with the rule "nothing business-wide").
- Supplier orders (`purchaseOrders`) are not in `OWNER_ONLY_TYPES`: Q-007 keeps them writable by staff. A test guards it.
- Backend / API impact: none new; the same 403 body as every refused write. Auth: the permission list only. Validation: none. Security surface: closes a write by the lowest role into business-wide data. Data / migration impact: none.

## Out of Scope
- Supplier orders by staff (F-112, decided as intended in Q-007).
- Equipment, menu designs, production units and other types the finding does not name.
- Money fields and what staff may read (plans 917 and 919).
- Deleting the test terms, suppliers and venues staff already added.

## Critical Questions
- Q: Which taxonomy kinds are owner-only? A: decided by Planner (recommended): all of them (course, label, allergen, unit, categories, preparations, logistics ...), as the finding's fix direction says "categories/terms, serving styles, settings" — not just the four locked kinds.
- Q: May staff add a supplier while building their own product? A: decided by Planner (recommended): no; Q-007 says staff may add products and recipes of their own, not suppliers or venues.
- Q: Does the consultant keep adding terms? A: decided by Planner (recommended): yes; ADR 0032 gives a consultant everything the owner may except the team and the settings.

## Execution Notes
- behaviour: every taxonomy kind, supplier and venue write by staff is refused with 403; the reason shown on screen is the existing "אין לך הרשאה לפעולה הזו".
- behaviour: the add-supplier dialog does not open for staff; the message shows instead.
- Evidence (round 2, 2026-12-17): the three server Done-when files plus `permissions-api.test.js`, run directly with
  `npx vitest run` in `server/` → exit 0, 106 tests pass; with 30 neighbouring server test files → 716 pass. The whole
  `pnpm run test:server` command is the gate's. Focused `ng test` over every spec the plan names and the pages that use
  the changed services → 2489 SUCCESS.
- behaviour: Trash of suppliers and venues is closed to staff too (restore, restore all, empty), because a restore or a
  purge changes the same list; the same guard now covers every `OWNER_ONLY_TYPES` collection (clients, event templates).
  Reverse: drop the type check in `trashOwnerFilter`.
- behaviour: a platform admin whose business role is staff still adds a shared term (`shared: true`), not an own one.
- behaviour: for staff the supplier and venue forms open with read-only fields, the venue hours show as text, and the
  phone's round add button has no "add" action on these two lists. Reverse: drop the `readOnly_` / `staffLocked_` uses.
- removes: staff lose renaming or deleting the terms, suppliers and venues they created themselves (plan 475 allowed own
  units) — reverse: the locked-kind list in `writeAction` and the two types in `OWNER_ONLY_TYPES`.
- Size: 29 files in scope (2 server, 4 server tests, 23 client including their specs); the server half (A1, A2) is shippable alone.
- Overlap: plan 917 changes `server/utils/permissions.js` and `server/routes/generic.js` (response filtering; Depends-on). Plans 913 and 914 also edit `server/routes/generic.js` (restore and convert paths, different handlers). Plan 919 opens other staff views (restaurant menu, settings business tab, crew panel) and shares no file with this plan; it depends on 917 only.
