# Plan 813 — The users list keeps the name on hover and stops showing staff ids

Status: draft
Depends-on: 808
Snapshot: ad4869c7

## Goal

Dandan, 2026-12-02, validating plan 808 on the users list (Dashboard → מטא-דאטה → "ניהול משתמשים"):
"if i hover the container the name of the user and his details disappear" and "can we remove the user id from that
container, it's redundant and shouldn't be shown".

1. **Hover:** moving the mouse over a user row makes the left cell (`.user-info`: name, email line, business name)
   vanish. It must stay visible on hover and on keyboard focus. Find the cause before changing anything: the row's
   hover rules are `src/styles.scss` lines ~2924–2931 (`.c-list-row:hover … > .c-list-body-cell` and
   `.c-list-row:is(:hover, :focus-within) .c-icon-btn`), the page's grid is `--list-cols: minmax(0, 1fr) auto auto`
   in `user-management.component.scss`, and plan 808 added a chip plus a tooltip wrapper `<span [appTooltip]>` to
   the actions cell, which grows when hovered. The likely cause is the `auto` actions column or its contents getting
   wider on hover and squeezing the `minmax(0, 1fr)` info column to nothing. Fix it in the page's own
   `.scss`/template (for example a minimum width for the info column), never in `src/styles.scss`.
2. **Staff ids:** a staff member added without an email gets the made-up address `<userId>@staff.foodvibe.invalid`
   (`STAFF_EMAIL_DOMAIN`, `server/routes/business.js:26`). The users list shows it as the email line, which is just
   the user id. Do not show an email that ends with `@staff.foodvibe.invalid`: no email line for that row (name and
   business stay). A real email is still shown. Client-side only: the API and the stored value do not change.

## Done when

- [auto] `pnpm run build` and `pnpm run lint` pass; the tests related to the changed files pass, including new cases
  in `src/app/pages/metadata-manager/components/user-management/user-management.component.spec.ts`: "a staff address ending in @staff.foodvibe.invalid is not shown" (no
  `.user-email` text containing `staff.foodvibe.invalid` in that row) and "a real email is still shown".
- [human] Users list: hovering any user row, the name, email and business stay visible, and staff added without an
  email show no id line.

## Read-Write Scope

```scope
src/app/pages/metadata-manager/components/user-management/user-management.component.html
src/app/pages/metadata-manager/components/user-management/user-management.component.scss
src/app/pages/metadata-manager/components/user-management/user-management.component.ts
src/app/pages/metadata-manager/components/user-management/user-management.component.spec.ts
```

## Architecture Impact

- INV-3: preserves — display-only change in one admin page; no write, no cross-document update, the server still owns every change.

## Cards

- ▸ Users list — http://localhost:4203/dashboard?tab=metadata → "ניהול משתמשים", signed in as the platform admin.
  ① Hover a user row (and Tab onto its buttons): the name, email and business line stay visible.
  ② A staff member added without an email (e.g. "cook1" or "reuse492"): no line with a long id
  `…@staff.foodvibe.invalid`; the name and business still show.

## Execution Notes

- Runs into run `img-off` (branch `orch/img-off`), after 808: `node scripts/run-supervisor.mjs --run img-off --plans 813 --approve-asks` (a full plan: it names INV-3, so it cannot be lite).
- Builder: plan 818 already replaced the grid rows with cards (no `.c-list-row` hover rules apply) and `shownEmail()` already hides `@staff.foodvibe.invalid`. Only the two named spec cases were added. Focused spec `ng test --include user-management.component.spec.ts` -> exit 0, 26 SUCCESS; eslint on the folder -> exit 0.
