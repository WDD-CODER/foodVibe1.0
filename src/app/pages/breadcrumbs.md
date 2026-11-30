# src/app/pages — breadcrumbs

One folder per lazy-loaded route segment (loaded from `app.routes.ts`). Each page owns its layout and keeps list / form / detail views under its own `components/`.

| Entry | Purpose |
| --- | --- |
| `welcome/` | `/welcome` — the signed-out front door: the mark, the promise, sign-up and sign-in; `/` leads here for a first-time visitor (home-redirect.ts) |
| `dashboard/` | `/dashboard` — overview tabs; also hosts metadata (`/command-center` redirects to `dashboard?tab=metadata`) |
| `report/` | `/report` — the business report: measured start vs latest, monthly trend, findings, one-page A4 print (plan 568); the platform admin opens it with `?businessId=` |
| `restaurant-menu/` | `/restaurant-menu` — the restaurant's standing menu: dishes with price, net price, cost per portion, profit and profit percent (module `dish_analysis`, owner only; plan 725); the type chips and the removed-dishes toggle sit in the list's filter panel (plan 748); the VAT rate on the net-price title and each dish's VAT amount on its net price show in the shared tooltip (plan 759); `restaurant-menu/dish-sales/` — `/restaurant-menu/sales?month=YYYY-MM`: type a month's dish sales and returns, the month pager sits above the column titles (plan 748), its reasons popup is the return-reasons-dialog component (plan 726) |
| `monthly-plan/` | `/monthly-plan?month=YYYY-MM` — the monthly plan: open a month, type expected and actual revenue (net, `null` = not entered), five targets with the Israeli band; module `monthly_plan`, owner and consultant only (plan 727); shows «תמונת החודש» (`app-month-figures`) and the dish-price calculator card app-dish-price-calc (plan 728); plan 729: the cards app-fixed-costs-card (starter and own fixed lines or one estimated total) and app-labour-card (one team total, the employer cost an estimate) plus the typed purchases box; plan 749: the figures follow what is typed, before saving (`monthly-plan/month-draft.ts`: `draftOf`, `liveMonthOf`), every forecast / actual pair is app-month-pair (`monthly-plan/components/month-pair/`: two chips that open short boxes, the forecast faded in an empty actual), staff cost is gross pay × factor only (a stored employer total is read back as gross), «חלקי» and the target norms are hover hints (`monthly-plan/month-hints.ts`), the fixed modes are «עלויות מפורטות» / «עלויות משוערות»; plan 759: leaving a pair's box closes it back to its chip, and once any actual is typed the picture fills each empty actual from its forecast, faded, with a shared-tooltip hint |
| `diagnosis/` | `/diagnosis` — the consultant's diagnosis: invoice queue, menu with prices, printable margin report (plan 634) |
| `inventory/` | `/inventory` — products list + form; `equipment` child routes live under it |
| `equipment/` | Equipment list + form components, routed under `/inventory/equipment` (no page of its own) |
| `dev-catalog/` | `/dev/catalog` — dev-only page that renders every shared UI family (route absent in production builds) |
| `venues/` | `/venues` — venue list, detail (tour-video upload button) and form |
| `suppliers/` | `/suppliers` — supplier list and form |
| `recipe-book/` | `/recipe-book` — recipe list and filters |
| `recipe-builder/` | `/recipe-builder/:id` — single-recipe editor with local `services/` and `utils/` |
| `cook-view/` | `/cook/:id` — step-by-step cook workflow |
| `menu-library/` | `/menu-library` — menu list and filters |
| `menu-design/` | `/menu-design` — the menu designs list (rename, copy, delete, default) and `/menu-design/new`, `/menu-design/:id` — one design in the designer; needs the `menu_design` module (plan 765); a new design opens straight in the editor, with no starting-look popup (plan 775) |
| `menu-intelligence/` | `/menu-intelligence/:id` — menu editor and costing views; the event-logistics-panel component = collapsed phone-intake / site-visit checklist under the notes log (plan 522; plan 579: questions by event date, hide on one event, one "נדרש" toggle + "עלינו" / "באחריות הלקוח"); plan 769, with the `menu_design` and `events` modules: the sheet wears the menu's design (the menu-design-sheet helper in that folder), the menu-design-switcher component = toolbar pill that changes the design or opens the designer, plus a subtitle and a bottom note |
| `metadata-manager/` | (plan 600: owner card ai-examples-share, opt-in to the shared AI example pool; plan 736: the platform admin's user list sets each user's AI allowance) Categories, allergens, units, preparations, event-logistics questions (`metadata-manager/components/logistics-item-manager/`, plans 523, 581: edit, remove/restore, own sections) (`metadata-manager/metadata-manager.page.component.ts`) |
| `clients/` | Front Desk: the client list (plan 547), profile (`/clients/:id`) from plan 551 |
| `requests/` | `/requests` — Front Desk work queue: one card per request with fit verdict, approve / ask / decline, phone request dialog, day load strip (plan 552) |
| `bookings/` | `/bookings` — Front Desk agenda: day / week bookings with arrival actions (plan 552) |
| `public-request/` | `/book/:slug` (the guest request form, three steps) and `/book/:slug/r/:token` (the guest's status page with cancel) — bare routes, no app header (plan 555); `PublicRequestService` is page-scoped |
| `frontdesk/` | `/frontdesk/*` — Front Desk settings screen (`/frontdesk/settings`, plan 553): the owner's profile editor; knowledge base (`/frontdesk/knowledge`, plan 554); the printable onboarding intake form (`/frontdesk/onboarding`, plan 556); the owner's data export card (`frontdesk/frontdesk-settings/components/data-export-card`, plan 557: clients, requests, bookings as CSV). `platform-dashboard/` also holds the platform admin's front desk dialog (`platform-dashboard/components/front-desk-admin-dialog`, plan 557) |
| `trash/` | `/trash` — soft-deleted items and restore |
| `platform-dashboard/` | (plan 600: platform-ai-shots component, the admin's shared recipe AI example pool) `/platform` — platform-admin-only table of every business (activity, events, internal flag) + the logistics-items list (plan 532: each business's own logistics items grouped, promote to shared); each row can enter the business and give a consultant access (plan 632, `platform-dashboard/components/grant-access-dialog`) |
| `settings/` | `/settings` — owner-only tabs chosen by `?tab=`; the Team tab adds and removes staff; the Access tab (plan 632) lists the consultants who have access and removes it; the business tab also sets the VAT rate and the dealer type (plan 723) |

## Key exports
`DashboardPage`, `InventoryPage`, `VenuesPage`, `SuppliersPage`, `RecipeBookPage`, `RecipeBuilderPage`, `CookViewPage`, `MenuLibraryPage`, `MenuIntelligencePage`, `MetadataManagerComponent`, `TrashPage`, `PlatformDashboardPage`, `SettingsPage`, `WelcomePage`, `RequestsPage`, `BookingsPage`, `FrontdeskSettingsPage`

---
*Updated by: breadcrumbs*
