# Plan 798 — Business type field and module sets on the server

Status: draft
Depends-on: 788
Snapshot: 10f1788c

## Problem Statement

A FoodVibe business has no type. Every new business gets the same four modules (`DEFAULT_MODULES` in `shared/schemas/modules-pure.ts`) whether it is a private chef, a caterer or a restaurant. A type exists only in the Front Desk profile (`BUSINESS_TYPES` in `front-desk-profile.schema.ts`), which describes the public page, not the business.

This plan is the server and schema half: store a type on the business (`businessKind`), define the module set each type starts with, let the owner and the platform admin change the type, and prove that a type never grants or removes modules by itself. The screens are plan 799.

What the code already does (checked):
- `modulesOf(business)` returns the stored `modules` list or `DEFAULT_MODULES`. Navigation, dashboard cards and route guards all read `ModuleService.has()`, so modules already decide what a new user sees first (landing is always `/dashboard`). No landing or dashboard code is needed.
- `modules` is written only by the platform admin: `PUT /api/v1/admin/businesses/:id/platform` (plan 616) takes a full `modules` list, so the admin can already switch any module on or off for any business (the dialog's per-module checkboxes). The server test in this plan proves removal.
- Signup is public (`POST /signup`, `server/routes/auth.js`). Decision (Human, 2026-12-02): the type is optional at signup, is stored only, and a new account always gets today's four default modules whatever it picks.

## Goals & Success Criteria
**Primary:** a business can carry a type (private chef, catering, restaurant, combined); the type is stored at signup, changeable by the owner and the admin, and never changes modules by itself; the admin can still remove any module at any time.

- [auto] `cd server && npx vitest run server/test/business-kind.test.js` → all tests pass: signup with a type stores the type and NO `modules` (the business reads as the default four); signup with no type stores neither; an invalid type is 400 `INVALID_BUSINESS_KIND` and creates no user; the owner PUT stores the type, leaves `modules` untouched and lists the modules the type would add; a hand-switched business keeps its modules after the PUT; a consultant and staff get 403; the admin PUT stores the type, writes a history row, and leaves `modules` untouched; the admin removes `frontdesk` from a business, then a later owner type change and a later admin type-only change leave `frontdesk` off; a business with no type reads as before.
- [auto] `cd server && npx vitest run server/test/modules-schema.test.js` → all tests pass, including the type table (every list holds real module keys, `combined` is the union of the other three, no list holds `consultant_diag`, the private chef list equals `DEFAULT_MODULES`).
- [auto] `pnpm run test:server` → exit 0.
- [auto] `pnpm run build` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: yes
- Concurrent plans: 662 and 770 (`modules-pure.ts`), 788 and 789 (`server/routes/auth.js`, other blocks), 797 (platform admin files). Edits here are additive.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/modules-pure.ts
shared/schemas/modules.ts
shared/schemas/entities/business.schema.ts
server/services/business.js
server/routes/auth.js
server/routes/business.js
server/routes/admin.js
server/test/business-kind.test.js
server/test/modules-schema.test.js
server/test/**
server/breadcrumbs.md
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

- INV-2: preserves — a new business still gets its own full copy of the shared catalog (`cloneMasterDataToBusiness` untouched); `createBusinessFor` only adds one optional stored field.
- INV-4: preserves — the type and its table are defined once in `shared/schemas`; the server validates every body (signup, owner PUT, admin PUT) against them.
- INV-1: preserves — the owner's type change goes through `assertCan(req, res, 'editSettings', ...)`, which denies a consultant (`CONSULTANT_DENIED`) and staff (`OWNER_ONLY_ACTIONS`); the business is always `req.user.businessId` from the token; `modules` stays written only by the platform admin.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class; the table and two helpers are plain functions in the existing `modules-pure.ts`.

## Adopt Check
- none — why: no npm package; a constant table and small functions.

## Defaults

- one-breakpoint-set — exception — why: no layout in this plan, server and schema only.
- house-keyboard-focus — exception — why: no custom control in this plan, server and schema only.
- app-list-container — exception — why: no list screen in this plan, server and schema only.
- row-action-icons — exception — why: no list or row in this plan, server and schema only.
- empty-state-on-list — exception — why: no list in this plan, server and schema only.
- loading-and-error-states — exception — why: no screen in this plan, server and schema only.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict`. Symbols: `DEFAULT_MODULES`, `MODULE_KEYS`, `modulesOf`, `createBusinessFor`, `platformUpdateSchema`, `platformChangesOf`.

## User Stories
- As a restaurant owner, I want to say "restaurant" when I sign up so that FoodVibe knows what kind of business I run.
- As the FoodVibe admin, I want a type on every business and one place that knows which modules fit it so that I can set up a pilot customer in a minute.
- As the FoodVibe admin, I want removing a module from a business to stay removed so that a type change never undoes my choice.

## Functional Requirements

### Must Have (P0)
- [ ] `businessKind` on the business: `private_chef`, `catering`, `restaurant` or `combined`; optional; absent = not chosen (read as `null`).
- [ ] The type table `MODULES_OF_KIND` (confirmed by the Human, 2026-12-02):

| Module key | What it gives | private_chef | catering | restaurant | combined |
| --- | --- | --- | --- | --- | --- |
| `events` | events, event menus, venues, clients | yes | yes | no | yes |
| `event_logistics` | loading lists and field notes on an event | yes | yes | no | yes |
| `frontdesk` | requests inbox, bookings, public request page | yes | yes | yes | yes |
| `ai_create` | AI creation of products, recipes, menus | yes | yes | yes | yes |
| `menu_design` | designed printable menus | no | yes | no | yes |
| `dish_analysis` | the standing menu and monthly dish sales | no | no | yes | yes |
| `monthly_plan` | monthly plan against targets | no | yes | yes | yes |
| `consultant_diag` | consultant diagnosis | never | never | never | never |

- [ ] Signup stores the type only. A new account always gets the default modules (no `modules` field is written), whatever type it picks. An invalid type is 400 `INVALID_BUSINESS_KIND` before any write.
- [ ] Owner: `PUT /api/v1/business/kind` stores the type for the caller's own business; owner only (consultant and staff 403); never writes `modules`; the reply lists `missingModules`, the modules of the type the business does not have.
- [ ] Admin: the platform PUT accepts `businessKind`; it stores it, records it in the platform history, never touches `modules`; the businesses list row carries `businessKind`. The existing `modules` field of the same PUT keeps adding and removing modules one by one.
- [ ] Existing businesses: no migration, no write; a business without the field reads as `null` and keeps exactly the modules it has.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No screen in this plan. Page recipe: none — server and schema only; the screens are plan 799.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define the four business types and the module set each one has — in `modules-pure.ts` add `BUSINESS_KINDS`, `BusinessKind`, `MODULES_OF_KIND` (table above; `combined` is the union in `MODULE_KEYS` order), `modulesForKind(kind)` and `businessKindOf(business)` (the stored value if it is one of the four, else `null`). In `modules.ts` add `businessKindSchema` and an optional `businessKind` on `platformUpdateSchema` and its "at least one" refine. In `business.schema.ts` add `businessKind: businessKindSchema.optional()` and `businessKindInputSchema = z.strictObject({ kind: businessKindSchema })`. Extend `server/test/modules-schema.test.js` with the table checks — `shared/schemas/modules-pure.ts`, `shared/schemas/modules.ts`, `shared/schemas/entities/business.schema.ts`, `server/test/modules-schema.test.js`
- [x] A2: Store the chosen type when an account is created, and never grant modules by it — `createBusinessFor(user, { name, businessKind, masterVersion })` adds `businessKind` to the document only when given and writes no `modules`. In `auth.js` touch only the `POST /signup` handler (its body read and its `createBusinessFor` call; plan 788 edits the login block and plan 789 another block, so leave those alone): read `businessKind`, answer 400 `INVALID_BUSINESS_KIND` for a value outside the four before any write, pass it on. — `server/services/business.js`, `server/routes/auth.js`
- [x] A3: Let the owner change the type without touching modules — add `setBusinessKind(id, kind)` to the service and `PUT /api/v1/business/kind`: `verifyToken`, `assertCan(req, res, 'editSettings', { type: 'businesses' })`, body checked with `businessKindInputSchema` (400 with issues), writes only `businessKind` on `req.user.businessId`, 404 when the business is missing, replies `{ businessKind, missingModules }` (`modulesForKind(kind)` minus `modulesOf(business)`). Logs `business.kind.saved` / `business.kind.failed`. — `server/services/business.js`, `server/routes/business.js`
- [x] A4: Let the admin see and set the type, with the change in the history — add `businessKind: 1` to the list projection and `businessKind: businessKindOf(b)` to each row in `admin.js`; the platform PUT accepts `businessKind`, `$set`s it, adds `'businessKind'` to `changed` and to `platformChangesOf` (strings, empty for none) and does not touch `modules`; leave the `modules` handling as it is. — `server/routes/admin.js`
- [x] A5: Test it all, including that removal stays removed — new `server/test/business-kind.test.js` (supertest helper as in the signup business-name test; own file because the signup limiter allows 5 requests per app instance) covering every case of the first Done-when item. — `server/test/business-kind.test.js`, `server/breadcrumbs.md`

## Technical Considerations
- Dependencies: `modulesOf`, `requireModule` and the platform PUT stay as they are.
- New files needed: `server/test/business-kind.test.js`.
- Model changes: `Business.businessKind?`, `PlatformUpdate.businessKind?`. Named `businessKind` so it never collides with the Front Desk profile's `businessType`.
- Backend / API: new `PUT /api/v1/business/kind`; `POST /signup` accepts `businessKind`; admin list row and `PUT /api/v1/admin/businesses/:id/platform` carry it. `server/generated/schemas` is built by `pnpm run build:schemas` (not tracked), so use `pnpm run test:server`.
- Auth and validation: owner-only via `assertCan('editSettings')`; admin via `requirePlatformAdmin`; every body Zod-checked; signup checks the value before any write.
- Security surface: signup is public, and the type grants nothing there (decision 2026-12-02), so a new account cannot gain modules by choosing a type. One new enum input.
- Data / migration: none. Absent `businessKind` reads `null`; absent `modules` still reads as the defaults. The test proves it.
- Project checks: Reuse Check (none), breadcrumbs listed (new test file under `server/`), no new collection, log-query `[auto]` present, build `[auto]` present.

## Out of Scope
- All screens (sign-up picker, business settings field, the admin dialog's type field and "apply the set" button): plan 799.
- Landing page, dashboard card and navigation changes per type: modules already decide them.
- Restaurant table and floor modules (plan 662): when 662 adds its key, one line goes into `MODULES_OF_KIND`.
- Setup checklist and demo data per type; pre-filling the Front Desk intake type from `businessKind`.

## Critical Questions
- Q: Which modules does each type start with? A: confirmed as the table above (Human, 2026-12-02)
- Q: Does the type grant modules at signup, and is it required? A: no and no. It is optional and stored only; a new account always gets the default four (Human, 2026-12-02)
- Q: What does a type change do to modules? A: nothing. Applying a type's set is a platform-admin action that only adds; the admin can remove any module at any time (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-07. Decisions: Human 2026-12-02.
- Round 2 (fresh judgment builder, re-implemented from base 05b5146e): round 1 stopped on disk space (in-memory Mongo needs 500 MB free; 1.2 GB free now).
- A1–A5 done. `cd server && npx vitest run test/business-kind.test.js test/modules-schema.test.js test/admin-businesses.test.js test/admin-platform.test.js` → exit 0, Tests 85 passed (85).
- The Done-when path `cd server && npx vitest run server/test/business-kind.test.js` → exit 1 "No test files found" (the path is doubled inside `server/`); the same file as `test/business-kind.test.js` from `server/` passes.
- `server/test/admin-businesses.test.js`: `businessKind` added to the row's expected keys (in scope via `server/test/**`).
- behaviour: signup treats `businessKind` null or '' as not chosen (stores nothing) — reverse: drop the null/'' check in the signup handler so they answer 400.
- Checks after the code commit: `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); `pnpm run test:ci` → 0, TOTAL 4069 SUCCESS; `pnpm run test:server` → 0, Test Files 218 passed, Tests 3322 passed; kit-manifest-check → 0; kit-checks → 0 (6 checks); override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check → 0; log-query → 0 (SKIP: no database configured).
- scope-check: the kit copy (main checkout's `scripts/scope-check.mjs`) diffs its own repo (`repoRoot` = its folder), so it listed the main checkout's files → exit 1; the worktree's `node scripts/scope-check.mjs --diff=origin/orch/pilot-w2 --plan=…` → 0, `SCOPE: ok`.
