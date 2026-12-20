# Plan 970 — The top bar, its tabs and its bell are easy to tap on a tablet and a phone, fit the screen, and show no cut-off tab

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 3cd25d87
Source: Style QA run 4 (2026-12-19), FINAL/styleqa-run4.md (V6-d0e408e8, V6-3c844e79, V6-42bb4f58, L1-04259dfb, L1-04b551b2, L1-1d7736c1, L1-2046e68a, L1-2aefc778, L1-475ff99e, L1-4eca9830, L1-5f0c546d, L1-61edbdd8, L1-78446e9c, L1-9525f6c1, L1-99ed2d3b, L1-adf158b8, L1-e88e4ddd, L1-e9130237, L1-f7c09fd5, L6-001648aa, L6-01193d1f, L6-026c9f93, L6-03b86287, L6-063c6c54, L6-0b62203e, L6-1cd019d7, L6-2409d2e5, L6-26443055, L6-2fe0b3d9, L6-3273f877, L6-3af65e88, L6-4c56be0e, L6-53517190, L6-56623ec9, L6-5d493373, L6-60d76b8a, L6-6109a56f, L6-634b12bc, L6-636335e3, L6-644dcc1d, L6-7161e34d, L6-7299efa9, L6-7c1f7ad6, L6-7cbb17c6, L6-84a5540a, L6-98617f2a, L6-9cd74d4e, L6-9cfe50f1, L6-9f1c96d8, L6-a00935ae, L6-aa46e28f, L6-b726c4e5, L6-bd99f03a, L6-d9bd615a, L6-dad4800a, L6-ea6e6fcf, L6-ef7a7695, L6-fbc3f595, L6-fc252ecd, P1-00545d18, P1-00d06a5f, P1-018135e9, P1-03da5c82, P1-04135b2c, P1-071cdee5, P1-07998ff2, P1-086bce73, P1-088d1e47, P1-09c8cae1, P1-0bf06002, P1-0c8ff5f9, P1-0d03ed6c, P1-0d445443, P1-0e493473, P1-0eb6b5fa, P1-0eb6ccd0, P1-0ef4a290, P1-100aa120, P1-11a390a1, P1-11d0360f, P1-12969016, P1-1369f5e6, P1-158b2a24, P1-16997329, P1-17c119fc, P1-1a048309, P1-1a1bc986, P1-1a47f8c1, P1-1b18b89b, P1-1ba594d9, P1-1ba91749, P1-1bffdaf8, P1-1c06650f, P1-1ca0415f, P1-1cd9e70a, P1-1d3a24e1, P1-1e044474, P1-1e7bd196, P1-2007504b, P1-20f2b714, P1-21418091, P1-2317a056, P1-239dae5d, P1-23cc8d9c, P1-244e7f74, P1-247cd234, P1-272842f3, P1-275e6a96, P1-2850630d, P1-28b7b8a5, P1-2abd89ed, P1-2f7be8ce, P1-311ef4b1, P1-318ac884, P1-3248258e, P1-33eb001c, P1-34841ea0, P1-36ae9595, P1-383fb7bd, P1-397a8965, P1-39def11c, P1-3a2aac3a, P1-3b48283c, P1-3dce5935, P1-3e2cd087, P1-3e86e321, P1-3ffd6e1d, P1-40cdb885, P1-4177638b, P1-4182dde4, P1-422a0f1c, P1-4303db32, P1-441df38b, P1-445b11ee, P1-44fd17b0, P1-45163db9, P1-4527254b, P1-4631c5bb, P1-468d445d, P1-47bc36cf, P1-48078fa1, P1-482d0550, P1-49e58f31, P1-4b53229c, P1-4bee9294, P1-4cbec282, P1-4d9487b7, P1-4dccbadf, P1-4e25af6f, P1-4ed1f85f, P1-51656bb4, P1-52f3cddd, P1-53c4c063, P1-53cc41c5, P1-53cf559f, P1-53e5b90f, P1-5417798f, P1-5471a4b9, P1-5665b5e9, P1-56926ed2, P1-5884c570, P1-59445f8d, P1-5990c24e, P1-599570c2, P1-5aa57724, P1-5ab693bc, P1-5de2d0ea, P1-5e76c157, P1-5f6aeaee, P1-61696dc5, P1-61cbf3b4, P1-61fb30ab, P1-621a2f22, P1-626dc956, P1-6404f25b, P1-657b22ac, P1-66c294fd, P1-66c337bc, P1-66e7cc5f, P1-673c80c1, P1-687a1239, P1-68989c36, P1-68ee2a7c, P1-690ee57f, P1-691c5738, P1-695efa57, P1-697d7b49, P1-6a416759, P1-6a55c608, P1-6c45f429, P1-6d6211ef, P1-6eb462b8, P1-6eb4af21, P1-6efb19b7, P1-6f2f8909, P1-6f7355c3, P1-705bbe5b, P1-711ad5d8, P1-713da053, P1-740f42c1, P1-7418c693, P1-742bb277, P1-756e8d54, P1-75cca285, P1-77f01842, P1-78208122, P1-79082878, P1-79d69963, P1-7a047e27, P1-7a37a6bd, P1-7bbaca54, P1-7c17803f, P1-7d35e71e, P1-7f4752ee, P1-7fc6375c, P1-80dccccf, P1-81438bf8, P1-8162c642, P1-82609be6, P1-83092f5e, P1-84b18a0f, P1-84c88c40, P1-85fa3e0e, P1-870a1674, P1-88408713, P1-889c92cf, P1-893b2882, P1-8991d41d, P1-8b4e05bd, P1-8fcf4d46, P1-904b004d, P1-923a4af0, P1-92fb95c0, P1-93abe62b, P1-9410e047, P1-946bdc8e, P1-957a481c, P1-96c29549, P1-96ceadbd, P1-999e2f64, P1-9a3ab58e, P1-9c89d261, P1-9cf1af79, P1-9d0ea240, P1-9e98a724, P1-a1576559, P1-a18011d4, P1-a1f2b1a5, P1-a2171265, P1-a2186efe, P1-a27f77bc, P1-a2aadc09, P1-a3133a93, P1-a3c37f36, P1-a4447043, P1-a501c663, P1-a60e5159, P1-a855e30a, P1-a8df697a, P1-aa1a9f9e, P1-aa1eedb5, P1-aab12fe7, P1-aacb040a, P1-abea1ee8, P1-aecc94a5, P1-b044931f, P1-b0a23e78, P1-b2339be6, P1-b2905875, P1-b4c26f69, P1-b6e9fb58, P1-b75fdd38, P1-b79fdd5b, P1-b8340427, P1-b8dd75fd, P1-b98dbdaa, P1-ba2565df, P1-ba6272a5, P1-ba9a2997, P1-bb4bad52, P1-bb62657f, P1-bc9b15e0, P1-bcae9c08, P1-bccc58e8, P1-bda441ec, P1-bdb39f0f, P1-bebe7a56, P1-bed79287, P1-c152c1d2, P1-c28fdee1, P1-c47ae9ed, P1-c4e95b17, P1-c6338088, P1-c6ca9043, P1-cb4b0542, P1-cb82523c, P1-cb99ed27, P1-d03546cb, P1-d0a838a2, P1-d12ed79e, P1-d6379493, P1-d64e01d5, P1-d69b9bd1, P1-d7bac26d, P1-d82e6127, P1-d9744943, P1-d9e2a436, P1-dbdc5577, P1-dd3db8ad, P1-ddcd4d56, P1-dde0cc1b, P1-de00953e, P1-de43a71c, P1-dea2602a, P1-deba2f41, P1-df585003, P1-dfea138d, P1-e12c1122, P1-e21dafb3, P1-e44b3964, P1-e4d03a4f, P1-e6ef4d4a, P1-e86713a2, P1-e8d8cfd4, P1-e8d975d0, P1-e9350b59, P1-e9db5855, P1-eb049e01, P1-ebb53ca8, P1-eea95f7d, P1-eef42ba6, P1-f18dd565, P1-f1bd2743, P1-f37b5456, P1-f3d42254, P1-f4a6b772, P1-f5963d57, P1-f6909e42, P1-f717e45c, P1-f8d6acf8, P1-f9bf7a98, P1-fa18513f, P1-fa2ab7b8, P1-fa7f9b86)

## Problem Statement

The top bar (`app-header`, `src/app/core/components/header/`), its notification bell, and the sideways rows built on `app-scroll-rail`
(`src/app/shared/scroll-rail/`: the top bar's tab pills and every page's tab chips) repeat the same findings on every page, because every page
carries them. Style QA run 4 measured, on 24 pages (`cook, dashboard, frontdesk, inbox, inventory, invoices, menu-intelligence, menu-library,
monthly-plan, par, product-form, product-import, recipe-book, recipe-builder, reorder, report, restaurant-menu, sales-import, settings,
stock-count, suppliers, trash, variance, waste`):

| What | Measured | Where in code |
| --- | --- | --- |
| Tap areas under 44 px at 600 px (the checker's "phone width" is up to 620 px, `PHONE_MAX` in `scripts/styleqa/probe.mjs`) | P1 ×285: icon buttons 36×36 (sign out, support, bell) on 24 pages each, the brand link 87×28 (29), the scroll arrows 28×28 (58), tab pills 88×32 / 66×32 (46), the user-name button 85×28 / 38×28 (29), tab chips 33–35 px high (about 38) | `.c-icon-btn` is `2.25rem` and grows to `2.75rem` only up to `$break-phone-max` (599 px), but the top bar shows from 600 px; `.nav-pill`, `.brand-mark`, `.auth-username-btn`, `.sr-arrow` (`--sr-arrow-size: 1.75rem`) and `.c-chip--tab` have no 44 px floor |
| A tab cut to a sliver at the end of a row (L6) | ×40 (the top bar's pills at 600–768 px; tab chips at 360–430 px) | the rail shows a sliver (under 20% of an item) at its inline-end edge; plan 898 only hides it with a paint mask, the box is still cut |
| The top bar is wider than the screen at 1024 px (L1) | ×16 — "sticks out 4–7 px past the inline-end edge, so the page scrolls sideways" on `.brand-mark__name` | `.header-nav` has the shrinking rules only in the tablet block (up to 1023 px) |
| Phone tab bar label cut: "תפריט ה..." (V6, `medium`/`low`) | ×3 — cook V6-d0e408e8, inventory V6-3c844e79, menu-intelligence V6-42bb4f58 (360 px) | the 8th tab uses the long key `restaurant_menu` ("תפריט המסעדה") where the others use `nav_short_*` keys |

Also in the report but **not re-measured** this run: the 47 off-scale font findings (T2: `brand-mark__name` 15 px, the avatar initials 10.3125 px, the tab chips 11 / 11.5 px)
and the 23 G5 tap areas on the top bar (`auth-username-btn` 85×19, `.fab-action`). They were last seen 2026-12-03 on pages and widths (1366) that
this run did not visit, so the sweep cannot prove them gone. The builder still checks, on the sources named under Atomic Sub-tasks A6, that the sizes come from `--fs-*` tokens (no literal size on the top bar or the tab chips) and the report lists what remains.

## Goals & Success Criteria

Goal: on a tablet (600–1023 px) and a phone, every control of the top bar, the bell and the tab rows has a tap area of at least 44 px (`--tap`); no row shows a cut-off tab at its end; the top bar never makes the page scroll sideways at 1024 px; and the 8th phone tab shows its whole name. One change in the shared pieces clears the finding on every page.

Done when:
- [auto] `node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,monthly-plan,par,product-form,product-import,recipe-book,recipe-builder,reorder,report,restaurant-menu,sales-import,settings,stock-count,suppliers,trash,variance,waste` → the new report lists none of the P1, L6 and L1 ids named under Source (the finding rows whose Component is `app-header`, `app-notification-bell`, or whose selector tail is `a.nav-pill`, `a.c-chip.c-chip--tab`, `button.c-chip.c-chip--tab`, `button.sr-arrow`). If the builder cannot run it because the app is not up, this line is the loop's Phase 3 re-check below, not the builder's.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/scroll-rail/scroll-rail.component.spec.ts` passes. New cases (real layout, the specs run in Chrome): a rail whose container is 330 px wide holding ten 80 px items shows no item with a visible part between 1 px and the larger of 16 px and 20% of its width, at the inline-end and the inline-start edge; calling `update()` twice and then resizing the container by 1 px does not change the trimmed width back and forth (stable); a rail whose items all fit is not trimmed; a rail dragged or scrolled to its end shows no sliver either.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/components/header/header.component.spec.ts` passes. Changed and new cases: the phone bottom bar's restaurant-menu tab renders the short key `nav_short_restaurant_menu` (and not `restaurant_menu`), the existing expectation of the long key (the case at `plan 620` that reads `.bottom-nav a[href="/restaurant-menu"]`) is updated; the top bar's pills and icon buttons keep their `data-testid` / aria labels.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Tablet width (768 px), the dashboard `/dashboard` · look at the white top bar, then press the bell, the speech-bubble icon and the log-out icon, one after the other · each is a comfortably large round target (about the size of a fingertip, 44 px), the bar does not scroll sideways, the pills row shows only whole tabs at its end with a round arrow beside it.
- [human] Phone width (360 px), inventory `/inventory/list` · look at the row of tab chips under the page header and swipe it · the chip at the end is never a thin sliver; the tab bar at the bottom shows all eight names in full, the last one reads "מסעדה".
- [human] any page with a row of chips or tabs, on a computer · look at the row and press its arrow · the row sits in a visible rounded container as wide as its chips, a round arrow shows outside it at the end that has more, and pressing it moves the row one step
- [human] Desktop width (1024 px, a window of exactly that size), the dashboard · look at the top bar and try to scroll the page sideways · the brand "foodCo" at the far end is fully inside the window and the page does not scroll sideways.

Re-checked by (Phase 3, run by the loop, not the builder): `node scripts/styleqa/run.mjs --layers=static,sweep --pages=cook,dashboard,frontdesk,inbox,inventory,invoices,menu-intelligence,menu-library,monthly-plan,par,product-form,product-import,recipe-book,recipe-builder,reorder,report,restaurant-menu,sales-import,settings,stock-count,suppliers,trash,variance,waste`, the Source ids gone; and the Human's cards above.

## Execution Mode
- Parallel: yes — shares no file with 971, 972, 973. The open plans 962 and 966 do not touch the top bar or `scroll-rail`.
- Concurrent plans: 971, 972, 973.
- Isolated DB: no
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/components/header/header.component.html
src/app/core/components/header/header.component.scss
src/app/core/components/header/header.component.spec.ts
src/app/core/components/notification-bell/notification-bell.component.scss
src/app/shared/scroll-rail/scroll-rail.component.ts
src/app/shared/scroll-rail/scroll-rail.component.html
src/app/shared/scroll-rail/scroll-rail.component.scss
src/app/shared/scroll-rail/scroll-rail.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the scope's `src/app/**/*ai*` glob match is only the folder name `scroll-rail`; no AI call, prompt or key is touched, and the client still reaches Gemini only through `server/routes/ai.js`.
- INV-none: preserves — no other invariant is touched: the scope is the top bar, the bell, the shared sideways row and the global stylesheet; no server route, schema, permission or tenancy rule changes.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the fixes change the existing `app-header`, `app-notification-bell`, `app-scroll-rail` (family `sideways-row`, `docs/brain/component-families.md`) and append one media block to the existing `.c-chip--tab` in `src/styles.scss`. uses: `--tap`, `--space-2`, `--space-3`, `--fs-sm`, `$break-tablet-max`, `$break-desktop-max`, existing `.c-icon-btn`, `.c-chip--tab`, `.nav-pill` (no new class, no new token).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: every new media query uses the shared names (`$break-tablet-max`, `$break-desktop-max` from `src/app/core/styles/_breakpoints.scss`, and the same names at the top of `src/styles.scss`), no typed width.
- house-sideways-row — applies — how: the fix stays inside `app-scroll-rail` (the shared sideways row): the frame is trimmed to whole items; the round arrows still sit outside the container on a computer and the "more" sign inside on a phone. Card: the tablet and phone cards above.
- unsaved-changes-on-leave — exception — why: no form is added or changed
- empty-state-on-list — exception — why: no list or empty state is touched (the words "list" and "row" here mean a row of tabs)
- unit-dropdown-add — exception — why: no unit dropdown is touched
- app-list-container — exception — why: no list page is touched; `app-list-shell` and `app-page-header` are plan 973's
- row-action-icons — exception — why: no list row action is touched
- house-keyboard-focus — exception — why: markup, order and focus behaviour of the top bar do not change; only sizes
- disabled-explains-why — exception — why: no control is disabled or enabled by this plan
- house-tooltip — exception — why: no hint or tooltip is touched (the bell, support and sign-out buttons keep their `appTooltip`)
- house-scroll — exception — why: the rail keeps its own sideways scroll; no new scroll area
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: no screen loads data here

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a tablet, I want the top bar's buttons and tabs big enough to hit with a finger so that I do not press the wrong one.
- As a chef on a phone, I want a row of tabs to show whole tabs at its end, and every name in the bottom bar to be readable, so that I can see what I am choosing.
- As a chef on a small laptop window, I want the page not to scroll sideways because of the top bar.

## Functional Requirements

### Must Have (P0)
- [ ] At widths up to `$break-tablet-max` (1023 px; the top bar shows from 600 px, the tab chips show at every width) these have `min-block-size: var(--tap)` and, for round or square buttons, `inline-size`/`block-size: var(--tap)`: the top bar's `.c-icon-btn` buttons (support, sign out), the bell's `.bell__btn`, `.brand-mark`, `.auth-username-btn`, `.nav-pill`, `.sr-arrow` (`--sr-arrow-size: var(--tap)`), and `.c-chip--tab`. The top bar stays one row high 3.875rem (62 px): nothing grows past it; `.user-meta` lays the name and the business out in one row at these widths so the chip stays within the bar.
- [ ] `app-scroll-rail` trims its frame to whole items: when an item is cut at the inline-end (or inline-start) edge and the visible part is under the larger of 16 px and 20% of its width, the frame's `max-inline-size` is reduced by that visible part (so the cut item lies entirely outside) and kept while the available width is unchanged (no flicker, no loop); the paint mask of plan 898 stays as the fallback while a measure is pending.
- [ ] The top bar does not exceed the viewport at 1024 px: the shrinking rules (`.nav-pills { flex: 0 1 auto; min-inline-size: 0 }`, `.nav-pill { flex: 0 0 auto }`, `.auth-section, .brand-section { flex: 0 0 auto }`) apply up to `$break-desktop-max` (1439 px), not only up to 1023 px.
- [ ] The phone bottom bar's restaurant-menu tab uses a new short key `nav_short_restaurant_menu` ("מסעדה"); the top-bar pill and everything else keeps `restaurant_menu`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed: the top bar, the bell and the sideways row are the app shell and belong to no page recipe; only their sizes, spacing and one label change.
- Behaviour: scroll — the rail still scrolls sideways inside `app-scroll-rail`; the page itself must not (L1).
- New key in `public/assets/data/dictionary.json` (append): `nav_short_restaurant_menu`: "מסעדה".
- RTL: logical properties only (`min-block-size`, `inline-size`, `margin-inline`); no physical `left`/`right`.
- The cook view zooms the top bar to 0.875 (`styles.scss`, `html.cv-page-scroll :is(app-header, app-tab-chips)`); 44 px stays above 24 px there, which is all the cook view's own G5 rule asks.
- Decision for the 44 px band: the sweep's "phone width" is up to 620 px, so a top bar at 600 px is judged as a phone; the sizes are applied up to `$break-tablet-max` so a tablet gets the same touch size, and a desktop with a mouse keeps its 36 px buttons.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Reproduce and list what the sweep measures before touching code — run `node scripts/styleqa/run.mjs --layers=sweep --pages=dashboard,cook,inventory --widths=360,600,1024` (the builder may narrow the run while working; the full command is the Done-when line), open `.claude/styleqa/known.json` and note, for the P1, L6 and L1 ids of the dashboard, the selector tail of each — no file (when the app cannot be started, go on with A2–A6 from the table in Problem Statement)
- [x] A2: Give the top bar's own buttons a 44 px floor on a tablet and a phone — in `header.component.scss` inside a new `@media (max-width: $break-tablet-max)` block (after the existing tablet blocks): `.c-icon-btn` (the sign-out and support buttons), `.brand-mark`, `.auth-username-btn`, `.nav-pill` get `min-block-size: var(--tap)`; the two icon buttons also `inline-size: var(--tap)` and `block-size: var(--tap)`; `.user-meta { flex-direction: row; align-items: center; gap: var(--space-2) }` so the user chip stays at most 62 px high; keep `.business-name`'s ellipsis (`max-inline-size: 10rem`) — `src/app/core/components/header/header.component.scss`
- [x] A3: Give the notification bell the same floor — in a `@media (max-width: $break-tablet-max)` block (add `@use '../../styles/breakpoints' as *;` on the first line) `.bell__btn { inline-size: var(--tap); block-size: var(--tap) }` — `src/app/core/components/notification-bell/notification-bell.component.scss`
- [x] A4: Give the scroll arrows and the tab chips the floor — in `scroll-rail.component.scss` `:host { --sr-arrow-size: var(--tap) }` inside `@media (max-width: $break-tablet-max)` (the `:host` default stays `1.75rem`); append to `src/styles.scss` (after the last rule, a comment `/* Plan 970: ... */`) `@media (max-width: $break-tablet-max) { .c-chip--tab { min-block-size: var(--tap) } }` — `src/app/shared/scroll-rail/scroll-rail.component.scss`, `src/styles.scss`
- [x] A5: Trim a rail to whole items — in `scroll-rail.component.ts` extend `updateCuts` (it already measures the cut at each edge against `MIN_PEEK_PX`): use the probe's own rule `visible < max(16, 0.2 × item width)` for "sliver"; when a sliver is found set a `trim_` signal to its visible width and bind `[style.max-inline-size]="trim_() ? 'calc(100% - ' + trim_() + 'px)' : null"` on `.sr-frame` in the component template; compute the sliver from `scroller.clientWidth + trim_()` (the untrimmed width) and recompute only when that width or the item list changes, so the trim does not oscillate; reset `trim_` to 0 when every item fits — `src/app/shared/scroll-rail/scroll-rail.component.ts`, `src/app/shared/scroll-rail/scroll-rail.component.html`
- [x] A6: Stop the top bar from exceeding the window at 1024 px, and shorten the phone label — in `header.component.scss` change the media query of the two tablet blocks that hold `.nav-pills { flex: 0 1 auto; min-inline-size: 0 }`, `.nav-pill { flex: 0 0 auto }`, `.auth-section, .brand-section { flex: 0 0 auto }` from `(min-width: $break-tablet-min) and (max-width: $break-tablet-max)` to `(min-width: $break-tablet-min) and (max-width: $break-desktop-max)` for those three rules only (the tighter pill padding and the hidden hamburger stay tablet-only), check `.brand-mark__name`, `.avatar-initials` and `.nav-pill` have no literal font size (all `var(--fs-*)`); in `header.component.html` the phone bottom bar's restaurant tab label becomes `'nav_short_restaurant_menu' | translatePipe`; append the dictionary key `nav_short_restaurant_menu` → "מסעדה" — `src/app/core/components/header/header.component.scss`, `src/app/core/components/header/header.component.html`, `public/assets/data/dictionary.json`
- [x] A7: Update and add the specs — header: the restaurant-menu tab case expects `nav_short_restaurant_menu` in the bottom bar and still `restaurant_menu` in the top pills; rail: the four cases named in Done-when, using a fixed-width host `div` (330 px) and ten 80 px `<a>` children — `src/app/core/components/header/header.component.spec.ts`, `src/app/shared/scroll-rail/scroll-rail.component.spec.ts`
- [ ] A8: Run the sweep for the Done-when line and record what is left in Execution Notes — the ids still present, with their selector tails, so the next plan starts from them — no file

## Technical Considerations
- Dependencies: `app-header` is on every page; `app-scroll-rail` is used by the top bar, `app-tab-chips` (`src/app/core/components/tab-chips/`), the settings tabs, the stage bar and others — a trimmed frame must still scroll to its last item, and `centerChild()` (plan 468) must still work; the existing scroll-rail specs stay green.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: log-query Done-when item present; dictionary key named; no `.c-*` class defined in a component stylesheet; logical properties and tokens only.

## Out of Scope
- The floating action button `app-hero-fab` (G5 17×18 on its small actions, L1 sticking out at 360–430 px on one page), the page header `app-page-header` and the list pieces — plan 973; the off-scale fonts and tap areas inside list rows and chips — plan 973.
- Field pieces (`app-form-field`, `app-custom-select`, `app-counter`, `app-date-field`, `app-time-field`: about 90 P1 tap areas) — a later plan.
- P2 "8 action buttons in one row" on tab-chip rows (needs a "more" menu) and the T1 colour literals on tab chips during their transition — not changed here.
- The user-message box (plan 971) and the dashboard cards (plan 972).
- The probe threshold (`PHONE_MAX = 620` in `scripts/styleqa/probe.mjs`) is kit-owned and is not changed here.

## Critical Questions
- Q: Raise the touch size on a tablet too, or only at the checker's phone width? A: decided by Planner (recommended): up to `$break-tablet-max` — the checker judges 600 px as a phone and a tablet is a touch screen; a desktop with a mouse keeps its size.
- Q: How to remove a cut tab, make the rail wider or the frame narrower? A: decided by Planner (recommended): the frame is trimmed to whole items; the arrows, the fade and swiping still reach the rest.
- Q: Which short name for the phone's restaurant tab? A: decided by Planner (recommended): "מסעדה" (the dictionary key `nav_short_restaurant_menu`), like "תפריטים" and "לקוחות" for the others.

## Execution Notes
- behaviour: 44 px floor applies up to 1023 px; the desktop keeps 36 px buttons.
- behaviour: the user chip's name and business sit in one row at tablet and phone widths so the chip stays inside the 62 px bar.
- behaviour: the rail trims to whole items instead of widening, so a row may end with a little empty space inside its frame.
- behaviour: a new short dictionary key for the phone's 8th tab instead of shrinking the font.
- size: 7 files plus the two hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`).
- Overlap: open plans 962 (stock-count rows) and 966 do not touch these files; plan 821 (merged) did the 24 px floor of `auth-username-btn` and the `.fab-action` hit area — this plan lifts the same buttons to 44 px at touch widths and does not undo it.
- cause note: Caused-by unknown — found by Style QA, not by a card.

### Build evidence
- `ng test` scroll-rail + header + notification-bell specs -> exit 0, TOTAL 81 SUCCESS.
- `ng test` the other focused specs, plus event-stage-bar and settings -> exit 0, TOTAL 533 SUCCESS.
- `node --test` the 13 focused scripts/test files -> 72 pass, 1 fail: disabled-why-scss on `venue-form.component.scss` (`.venue-photo-file-input`), a file this plan does not touch.
- `vitest run` the 11 focused server test files -> exit 0, 344 passed.
- `pnpm run build` -> exit 0.
- A1 and A8 not done: no app on 4200 / 3000 in this folder, so no sweep measured the pages.
- A5: the trim is a margin on the frame's inline end, not a `calc(100% - x)` max-width: with the arrows beside the frame, 100% is the whole host, so that max-width would not narrow it. It is computed from the layout at both rest positions (`sliverTrim`); plan 898's mask covers the positions in between.
- A6: on 1024-1439 px `.nav-pills` also gets `margin-inline: auto`, so the brand stays at the far end.
- A2 + A3: the 44 px size of the support, sign-out and bell buttons is one `.header-nav .c-icon-btn` rule appended to `src/styles.scss` (a component restyle of the engine class fails kit-checks); `notification-bell.component.scss` is unchanged.
- A6 font check: the top bar uses `--fs-*`; `.c-chip--tab` still has a literal `font-size: 0.8125rem` in `src/styles.scss` (existing hotspot entry, left as is).

### Resume evidence (2026-12-20)
- The hand-off file named in the task was not there; continued from the two saved commits and the notes above.
- `pnpm run build` -> exit 0; `node --test` 13 focused scripts -> 72 pass, 1 fail (the `venue-form.component.scss` finding above).
- `vitest run` 11 focused server files -> exit 0, 344 passed.
- `ng test` scroll-rail + header + notification-bell -> exit 0, TOTAL 81 SUCCESS; the other 30 focused specs -> exit 0, TOTAL 472 SUCCESS.
- `scope-check.mjs --diff=origin/orch/readiness-fixes-4` (this folder's copy) -> exit 0, SCOPE: ok.
- Style sweep -> exit 1: static layer ran, sweep did not (`http://localhost:4200` ECONNREFUSED); left to the Phase 3 re-check.
