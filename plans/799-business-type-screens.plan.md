# Plan 799 — Business type screens: sign-up choice, settings field, admin set button

Status: draft
Depends-on: 798
Snapshot: 10f1788c

## Problem Statement

Plan 798 gives a business a type (`businessKind`) and the module set of each type on the server. Nobody can see or choose it yet. This plan adds the three screens: an optional type choice on sign-up, a type field in the owner's business settings, and in the platform business dialog a type field plus one button that applies the type's module set.

Decisions (Human, 2026-12-02): the type is optional at signup and grants nothing; the owner changing the type changes no modules (the settings screen says which modules the type would add and that the platform admin switches them on); "apply the set" is an admin button that only ADDS missing modules; the admin can remove modules one by one at any time.

Checked in code: the platform business dialog (`platform-business-dialog.component.html`) already shows one checkbox per module (`MODULE_KEYS`), `toggleModule` switches each on or off, and the platform PUT stores the full list with a required reason. So removal one by one already works and needs no new code; this plan only proves it with a browser check and keeps it intact.

## Goals & Success Criteria
**Primary:** a user can pick a type at sign-up, the owner can change it in settings, and the admin can set it and add its modules in one click while keeping the power to remove any module.

- [auto] `pnpm run test:ci` → exit 0 (includes the new auth modal, settings tab and platform dialog specs).
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] On `/settings`, business tab, as the owner, choose "מסעדה" in "סוג העסק" → the toast "סוג העסק נשמר" appears (`e2e/ui/799-1.spec.ts`).
- [ui] On `/platform`, open a business, untick one module, enter a reason and save, then reopen the business → that module's checkbox is still unticked (`e2e/ui/799-2.spec.ts`; proves removal works and stays).
- [human] Sign up a new account choosing "מסעדה": the top menu still shows today's default entries (the type grants nothing). In the platform dialog press the button for the restaurant set, save with a reason, then reload that account: the restaurant menu entry and monthly plan now show.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it
- [human] any form with a dropdown on a field near the bottom of the screen · open the dropdown · the page scrolls down a little and the whole list shows right under the field, as wide as the field; nothing opens above the field or to its side

## Execution Mode
- Parallel: yes
- Concurrent plans: 797 (also edits the platform business dialog; this plan adds one select, one button and their handlers in separate blocks), 707 (settings tab), 702.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/business.service.ts
src/app/core/services/platform-admin.service.ts
src/app/core/services/user.service.ts
src/app/core/components/auth-modal/**
src/app/pages/settings/components/business-settings-tab/**
src/app/pages/platform-dashboard/components/platform-business-dialog/**
public/assets/data/dictionary.json
e2e/ui/**
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/services/access.service.spec.ts
src/app/core/services/assistant-run-data.service.spec.ts
src/app/core/services/front-desk-badge.service.spec.ts
src/app/core/services/inbox-badge.service.spec.ts
src/app/core/services/logistics-item-registry.service.spec.ts
src/app/core/services/logistics-visible-items.parity.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/menu-design-data.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/module.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/signed-out-redirect.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/terms.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts
src/app/pages/settings/settings.page.spec.ts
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

- INV-none: preserves — the scope touches no invariant's `Touches` globs; the screens only call the routes of plan 798, which keep INV-1 (owner-only type change, modules written only by the platform admin).

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The owner's field is the existing `app-custom-select` (as the dealer type in the same tab); the sign-up choice and the dialog button use the existing `c-chip-group`, `c-chip` and button classes.

## Adopt Check
- none — why: no npm package.

## Defaults

- disabled-explains-why — applies — how: the settings select is disabled while saving and says why through `appDisabledWhy`.
- dropdown-opens-down — applies — how: the settings and dialog selects use `app-custom-select`.
- unsaved-changes-on-leave — exception — why: the settings select saves the moment it changes, so nothing is left unsaved.
- confirm-destructive-action — exception — why: choosing a type and "apply the set" delete nothing and never switch a module off.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive and `appDisabledWhy` on the disabled select.
- one-breakpoint-set — exception — why: no new layout or media query; the select and chips sit in existing blocks.
- house-keyboard-focus — exception — why: only existing controls (custom select, chips, buttons) that already carry the shared focus ring.
- house-sideways-row — exception — why: the four sign-up chips wrap in the existing chip group; no scrolling row is added.
- row-action-icons — exception — why: no list row or row action is added.
- app-list-container — exception — why: no list is added.
- empty-state-on-list — exception — why: no list is added.
- loading-and-error-states — applies — how: the select shows its saving state and an error toast with the previous value back on failure.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict`. Symbols: `toggleModule`, `body_` (platform dialog), `updateName`, `BusinessRow`, `PlatformUpdateBody`, `callBackendSignup`.

## User Stories
- As a restaurant owner, I want to say "restaurant" when I sign up so that FoodVibe knows my kind of business.
- As an owner who picked the wrong type, I want to change it in my settings, and be told which tools of that type are still off and that FoodVibe switches them on.
- As the FoodVibe admin, I want one button that adds the tools of a business's type so that I set up a pilot customer in a minute, and I want to remove any tool again at any time.

## Functional Requirements

### Must Have (P0)
- [ ] Sign-up: an optional row "סוג העסק (לא חובה)" of four chips, none pre-selected; pressing the chosen chip clears it; the choice is sent as `businessKind` only when set.
- [ ] Settings business tab (owner only): a "סוג העסק" `app-custom-select` with the four types (and "לא נבחר" while none is stored) that saves on change; success toast; on failure an error toast and the previous value back. After saving it shows, when the reply lists missing modules, the line "הסוג הזה יוסיף את הכלים: {list}. מפעילים אותם ב-FoodVibe, לבקשתכם." and no module changes.
- [ ] Platform dialog: a "סוג העסק" select and, when the type's modules are not all ticked, a button "החילו את סט הכלים של {type}" that ticks the missing modules (and `events` first when `event_logistics` or `menu_design` needs it) and never unticks. Nothing is saved until the admin saves with a reason, as today. Per-module on/off stays exactly as it is.
- [ ] Existing businesses: the settings select shows "לא נבחר" and nothing else changes.

### Should Have (P1)
- [ ] The platform dialog shows the type's name beside the business name.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-settings — /settings business tab (one select added to the existing tab; the page frame is not changed).
- Page recipe: none — the sign-up form is the existing auth modal; one optional chip row is added, no new page frame.
- Page recipe: none — the platform business dialog is an existing modal; one select and one button are added.
- Hebrew, RTL, logical CSS only. Sign-up chips: `c-chip-group` with `c-chip c-chip--tap` buttons and `aria-pressed`, `data-testid="auth-kind-<kind>"`.
- Dictionary keys (append-only in `public/assets/data/dictionary.json`): `business_kind` "סוג העסק", `business_kind_optional_hint` "לא חובה. אפשר לשנות אחר כך בהגדרות.", `business_kind_private_chef` "שף פרטי", `business_kind_catering` "קייטרינג", `business_kind_restaurant` "מסעדה", `business_kind_combined` "משולב (שף, קייטרינג ומסעדה)", `business_kind_unset` "לא נבחר", `business_kind_saved` "סוג העסק נשמר", `business_kind_save_failed` "לא הצלחנו לשמור את סוג העסק", `business_kind_missing_modules` "הסוג הזה יוסיף את הכלים: {list}. מפעילים אותם ב-FoodVibe, לבקשתכם.", `business_kind_why_saving` "שומרים את הסוג…", `platform_biz_kind` "סוג העסק", `platform_biz_kind_apply` "החילו את סט הכלים של {type}". Module names come from the existing `module_*` keys.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A6: Offer the type when a new account is created — in the sign-up form add the optional chip row, keep it in a signal, pass it through `UserService.signup(…, businessKind)` into the signup body only when set, reset it where the form resets; an `INVALID_BUSINESS_KIND` answer takes the existing server-error path. Specs: chips render, the choice reaches the signup call, no choice sends no field. — `src/app/core/components/auth-modal/**`, `src/app/core/services/user.service.ts`
- [x] A7: Let the owner see and change the type in business settings — add `BusinessService.updateKind(kind)` (same `_put` as `updateName`, puts the stored kind into `business_()`, returns `missingModules`); in the business tab add the select that saves on change, disabled while saving with the reason, toasts and revert on failure, and the missing-modules line. Only owners reach this tab, so a consultant never sees it. Add a spec. — `src/app/core/services/business.service.ts`, `src/app/pages/settings/components/business-settings-tab/**`
- [x] A8: Let the admin set the type and add its tools in one click — add `businessKind` to `BusinessRow`, `PlatformUpdateBody` and the row defaults in `platform-admin.service.ts`; in the dialog add the select (own signal, own block of the template), send `businessKind` only when it differs, and the add-only button as described. Do not change `toggleModule`, `body_`'s modules part or the checkbox loop. Add a spec: the button ticks the missing modules and unticks none. — `src/app/core/services/platform-admin.service.ts`, `src/app/pages/platform-dashboard/components/platform-business-dialog/**`
- [x] A9: Add the Hebrew texts and the two browser checks — append the dictionary keys above; write `e2e/ui/799-1.spec.ts` (owner picks "מסעדה" in settings, asserts the toast "סוג העסק נשמר", screenshot) and `e2e/ui/799-2.spec.ts` (platform admin unticks one module of a business, saves with a reason, reopens, asserts it is still unticked, screenshot), both signing in with the QA sign-in helper (`signInQa`). — `public/assets/data/dictionary.json`, `e2e/ui/799-1.spec.ts`, `e2e/ui/799-2.spec.ts`

## Technical Considerations
- Dependencies: plan 798 (routes, schema, `modulesForKind`, `businessKindOf`); `ModuleService`, `app-custom-select`, the dialog's existing module checkboxes.
- New files needed: `e2e/ui/799-1.spec.ts`, `e2e/ui/799-2.spec.ts`.
- Model changes: `BusinessRow.businessKind`, `PlatformUpdateBody.businessKind`.
- Backend / API: none new; calls `PUT /api/v1/business/kind` and the platform PUT of plan 798.
- Auth and validation: the server enforces everything (plan 798); the screens only hide what a role cannot use.
- Security surface: none new; the sign-up choice grants nothing.
- Data / migration: none.
- Project checks: Page recipe lines above, dictionary listed, no new Lucide icon, Hebrew via `translatePipe`, logical CSS only, log-query `[auto]` present, `[ui]` specs in scope; no `breadcrumbs.md` needed (no file added under a mapped folder except `e2e/`).

## Out of Scope
- All server work (field, table, routes, tests): plan 798.
- Landing page, dashboard cards and navigation order per type: modules already decide them.
- Owner switching modules by themselves; removing modules automatically when a type changes.

## Critical Questions
- Q: What does the owner's type change do to modules? A: nothing; the screen says which modules the type would add and that FoodVibe switches them on (Human, 2026-12-02)
- Q: What does "apply the set" do? A: platform admin only, adds the type's missing modules, never removes; the admin can remove modules one by one at any time (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-07. Decisions: Human 2026-12-02.
- Built in order A6-A9. The platform page (platform-dashboard.page.ts) is outside the scope, so the dialog reads the business type from PlatformAdminService.rows_() when the opening target carries none (target.businessKind is optional).
- Evidence: pnpm run build -> exit 0; pnpm run lint -> exit 0 (0 errors); pnpm run test:ci -> exit 0, 4130 SUCCESS. e2e/ui/799-1 and 799-2 written, not run.
