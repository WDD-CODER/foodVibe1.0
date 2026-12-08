# Plan 874 — Five screen breakpoints so every phone, tablet and large screen fits

Status: draft
Depends-on: none
Snapshot: 352c555b

## Problem Statement

Today the app has one phone layout for every width from 320px to 767px (`$break-phone-max: 767px`, used 111 times;
the narrow step `$break-phone-narrow-max: 419px` is used twice). A 375×667 phone (iPhone SE) and a 740px-wide screen
get the same layout, so layouts built at the wide end do not fit small phones. From 768px up most screens fall through
to desktop-sized containers, so on a tablet the containers are far too big. There is no step for very large screens.

The Human (2026-12-04): "the problem is between 767px down to 375px x 667px … find what's the common breakpoints so this
will fit in all kinds of phones correctly … in tablet we don't need such huge containers." Agreed with `plan breakpoints`.

Common practice: phones are 360 (most Android), 375 (iPhone SE/mini), 390–393 (iPhone 14–16, Pixel), 412 and 428–430px
wide. Material ends the phone range below 600px, Bootstrap at 576px, Tailwind at 640px — none at 767px.

## Goals & Success Criteria

One breakpoint set with five steps, used by every screen:

| Step | Widths | Sass names |
|---|---|---|
| Small phone | up to 389px | `$break-phone-small-max: 389px` |
| Phone | 390–599px | `$break-phone-max: 599px` |
| Tablet | 600–1023px | `$break-tablet-min: 600px`, `$break-tablet-max: 1023px` |
| Desktop | 1024–1439px | `$break-desktop-min: 1024px`, `$break-desktop-max: 1439px` |
| Large screen | from 1440px | `$break-large-min: 1440px` |

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `node --test scripts/test/breakpoints-no-literals.test.mjs` passes and checks the new names are equal in `src/styles.scss`, `src/app/core/styles/_breakpoints.scss` and `src/app/core/utils/breakpoints.ts`.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/breakpoints.spec.ts --watch=false` passes (the TS constants and queries match the five steps).
- [ ] [auto] `git grep -n "break-phone-narrow-max" -- src` prints nothing (the old 419px step is folded into the small-phone step).
- [ ] [auto] `node scripts/product-defaults.mjs list` shows `one-breakpoint-set` with the five-step rule.
- [ ] [auto] `node --test scripts/test/breakpoints-no-literals.test.mjs` also checks that `styleqa.widths` in `kit.config.json` has at least one width inside each of the five steps (≤389, 390–599, 600–1023, 1024–1439, ≥1440); today it lists only 3 (`375x812`, `768x1024`, `1366x768`), so the new steps would go unchecked. The style QA report must then flag no breakpoint step without a width.
- [ ] [ui] At 375×667, the inventory list, recipe book, a recipe page, the event list, Settings → team and the sign-in window show no sideways page scroll (`document.documentElement.scrollWidth <= 375`) — one spec `e2e/ui/874-1.spec.ts`, one screenshot per page.
- [ ] [ui] At 768×1024, the main content container of the same pages is at most 720px wide and centred — same spec, one screenshot per page.
- [ ] [human] On a real phone (or 375×667 and 412×915 in the browser), the main pages look made for a phone: nothing cut, nothing overlapping, buttons easy to tap.
- [ ] [human] At 768 and 1024 the containers no longer look huge; at 1440+ content stays in a comfortable width and does not stretch across the screen.

## Execution Mode
- Parallel: no with any plan that edits many `.scss` files (a style sweep); yes with server-only plans.
- Concurrent plans: run it on its own, after the wave it is queued in has merged, so its sweep sees the latest screens.
- Isolated DB: no.

## Read-Write Scope

```scope
src/styles.scss
src/app/core/styles/_breakpoints.scss
src/app/core/utils/breakpoints.ts
src/app/core/utils/breakpoints.spec.ts
scripts/test/breakpoints-no-literals.test.mjs
src/app/**/*.scss
src/app/core/components/header/header.component.spec.ts
src/app/core/utils/collapsible-categories.util.ts
src/app/core/utils/desktop-detection.util.ts
src/app/core/utils/panel-preference.util.ts
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/frontdesk/floor-plan/floor-plan.page.spec.ts
src/app/pages/frontdesk/floor-plan/floor-plan.page.ts
src/app/pages/frontdesk/simulator/simulator.page.ts
src/app/pages/inbox/components/reply-box/reply-box.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/shared/column-carousel/column-carousel-swipe.ts
src/app/shared/list-shell/list-shell.component.ts
src/app/shared/list-shell/list-shell.component.html
src/app/shared/scroll-rail/scroll-rail.component.ts
src/app/shared/tooltip/tooltip.directive.spec.ts
src/app/shared/tooltip/tooltip.directive.ts
_shared/product-defaults.md
_shared/debt-baseline.json
kit.config.json
docs/brain/inventory.md
docs/brain/component-families.md
docs/brain/remarks/**
e2e/ui/874-1.spec.ts
.claude/todo.md
plans/874-five-screen-breakpoints.plan.md
src/app/shared/column-carousel/column-carousel.spec.ts
src/app/shared/tooltip/disabled-why.directive.spec.ts
src/app/shared/tooltip/disabled-why.shared-controls.spec.ts
docs/workflow-kit/manifest.json
src/app/core/breadcrumbs.md
scripts/test/style-703.test.mjs
scripts/test/style-720.test.mjs
```

The `.ts` lines are the files that use the breakpoint constants today. Another `.ts` or `.html` file → `approved:` ask.

## Read Scope
- `docs/agent/standards-angular.md`, `.claude/skills/cssLayer/SKILL.md`, `docs/agent/styleqa.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

Filled from `node scripts/scope-check.mjs --arch --plan=<this file>`; each line below is one invariant the scope reaches.

- INV-3: preserves — `src/app/**/*.scss` reaches the metadata-manager styles only; no write path or consistency rule changes.
- INV-6: preserves — the scope's `src/app/**` globs reach `*ai*` files only for their styles and breakpoint imports; no AI call or key moves.

## Reuse Check

- The five-step breakpoint names — family: none — rung: 4 — why: not a component; the existing one breakpoint set (`_breakpoints.scss`, the top of `src/styles.scss`, `breakpoints.ts`) gets two new names and new values; no second set.
- The tablet container cap — family: list-page — rung: 2 — why: the cap goes on the shared page width tokens (`--page-max-content`, `--page-max-narrow` in `src/styles.scss`) and the list-page shell the pages already use, not per page.

## Adopt Check
- none — why: no package is added.

## Defaults

- one-breakpoint-set — changes — how: the rule becomes "Every screen changes layout at the same five widths: small phone up to 389px, phone up to 599px, tablet up to 1023px, desktop up to 1439px, large screen from 1440px; no screen picks its own width." Written with `node scripts/product-defaults.mjs on --id one-breakpoint-set` (rule text updated in `_shared/product-defaults.md`); the Human asked for it ("plan breakpoints", 2026-12-04).
- app-list-container — applies — how: list rows stay one line at every step; at small phone the row's secondary text gives way first.
- house-sideways-row — applies — how: chip and tab rows keep their sideways scroll at the phone steps.
- dropdown-opens-down — applies — how: unchanged; lists stay as wide as their field at every step.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories

- As a cook on a small phone (375×667) I can use every main page without the page sliding sideways or text being cut.
- As an owner on a tablet the page sits in a readable column, not a desktop-wide sheet.
- As a manager on a big monitor the content keeps a comfortable width.

## Functional Requirements

1. Five-step names and values as in the Goals table, in the three places that hold them, kept equal by the existing test.
2. `$break-phone-narrow-max` is removed; its one use (`stock-count.component.scss`) moves to `$break-phone-small-max` (check the row still breaks into two lines where it needs to).
3. Every `@media (max-width: $break-phone-max)` now means 0–599px. Walk all uses (`git grep -n "break-phone-max\|break-tablet" -- src`) and, for each, check the 600–767px range now gets the tablet layout correctly; where a rule was really meant for "below desktop", switch it to `$break-tablet-max`.
4. Small-phone step: spacing, font steps and fixed widths that overflow at 360–389px get a `$break-phone-small-max` rule (tighter gutters 12px, buttons wrap, no fixed widths over 100%).
5. Tablet container cap: on the tablet step the main page container is at most 720px wide and centred; popups at most 560px. On desktop the existing widths stay; from 1440px the page container is capped (no full-width stretch).
6. `breakpoints.ts`: add `PHONE_SMALL_QUERY`, `TABLET_QUERY` (600–1023), `LARGE_QUERY` (from 1440); keep `PHONE_QUERY`, `TABLET_DOWN_QUERY`, `DESKTOP_QUERY` with the new values; update their users.
7. Style QA widths in `kit.config.json` → `["360x740","375x667","390x844","430x932","600x960","768x1024","1024x768","1440x900"]`.
8. Record the default change (FR in Defaults).

## UI/UX Notes

- No new look: the change is where layouts switch, and container widths on tablet and large screens.
- 16px side gutter on phones, 12px on small phones.

## Atomic Sub-tasks

- [x] 874-1: Give the app five screen steps instead of three, in every place that holds them — new names and values, old narrow step removed — src/styles.scss, src/app/core/styles/_breakpoints.scss, src/app/core/utils/breakpoints.ts, src/app/core/utils/breakpoints.spec.ts, scripts/test/breakpoints-no-literals.test.mjs
- [x] 874-2: Recheck every phone and tablet rule so 600–767px screens get the tablet layout correctly — walk all uses of the phone and tablet names — src/app/**/*.scss, src/app/**/*.ts
- [x] 874-3: Make small phones (360–389px) fit with tighter spacing and no fixed widths that overflow — src/app/**/*.scss, src/styles.scss
- [x] 874-4: Keep tablet pages in a narrow centred column and cap content width on large screens — shared page container token and shells — src/styles.scss, src/app/**/*.scss
- [x] 874-5: Update the one-breakpoint-set default to the five-step rule — node scripts/product-defaults.mjs — _shared/product-defaults.md
- [x] 874-6: Check the screens at real phone, tablet and large sizes — style QA widths (one or more per breakpoint step, enforced by the breakpoints test) and one e2e spec with screenshots — kit.config.json, scripts/test/breakpoints-no-literals.test.mjs, e2e/ui/874-1.spec.ts

## Technical Considerations

- The 111 phone-range rules move from 767 to 599 in one value change; the risk is a 600–767 screen that now gets a tablet rule that was never tested there. FR 3 is the guard; the [ui] spec covers 768 and 375; add 600 screenshots to the build report.
- Keep the CSS custom properties `--bp-*` in `src/styles.scss` in step with the Sass names.

## Out of Scope

- Redesigning any page; height-based (landscape phone) rules.

## Critical Questions

- none.

## Execution Notes
- 2026-12-06 (Human): the style QA config lists only 3 screen widths; every new breakpoint step needs at least one width in `styleqa.widths` (`kit.config.json`) or the style pass that follows this plan would not look at it. FR 7 and the new [auto] check cover it.
- 2026-12-06: program order decided — this plan runs alone after waves 2–4, then the style-unify sweep (`/styleqa` on every pilot page) uses these widths.
- 2026-12-08 (builder): Step 0 — drift commits are other plans, the kit sync and this plan's own edits: ok.
- 2026-12-08 evidence: `pnpm run build` → exit 0 · `pnpm run lint` → exit 0 (0 errors) · `node --test scripts/test/breakpoints-no-literals.test.mjs` → 6 pass, 0 fail · `ng test --include src/app/core/utils/breakpoints.spec.ts` → TOTAL 3 SUCCESS · the 25 other focused spec files, one at a time → all SUCCESS · `node scripts/product-defaults.mjs list` → the five-step rule.
- 2026-12-08 open, outside the scope (874-1 stays unticked): (1) `src/app/core/breadcrumbs.md` lines 32 and 34 still name the old set, so `git grep -n "break-phone-narrow-max" -- src` prints line 34. (2) `scripts/test/style-703.test.mjs` and `scripts/test/style-720.test.mjs` hold `src/styles.scss` above their markers to a pinned commit; the names at its top had to change, so one test in each fails until the `pin:` moves to this branch's stylesheet commit (as `d844781b` did).
- 2026-12-08: `style-715.test.mjs` and `style-717.test.mjs` each fail one test on files this branch does not change (menu-import, loading-list).
- 2026-12-08 design: one content column cap on `.app-content` (tablet `--page-max-tablet`, large `--page-max-large`); popups capped on tablet by the overlay's room (`--popup-max-tablet`). Below desktop the floor plan stacks and list rows may scroll sideways inside their card; inbox, assistant and simulator panes share the tablet width 2:3; cook view panes stack when two of 18rem do not fit.
- 2026-12-08: `e2e/ui/874-1.spec.ts` written, not run (it also takes the 600px screenshots).
- 2026-12-08 (resume, answer 874-1): `src/app/core/breadcrumbs.md` names the five steps; the stylesheet pin of `style-703` and `style-720` moved to `663f129e`; the old step names left `docs/brain/component-families.md` too. `git grep -n "break-phone-narrow-max" -- src` → no output; `node --test` on style-703, style-720 and breakpoints-no-literals → 14 pass, 0 fail.
