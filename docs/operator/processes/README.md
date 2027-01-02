# Process pages of the app

One page per process (P01–P74): where the member does it, the data and the API, the fields, the rules, the undo, the
risk class and what a skill must ask or resolve. The rules shared by all of them are in [00-rules.md](00-rules.md).
The companion research files the pages name (`fields-reference.md`, `special-actions.md`, `field-gaps-1008.md`) are in
`../research/`.

## How a page is made

A page starts with `key: <JSON>` lines between two `---` lines, then the text under `# Pxx <heading>`.

| Key | Value |
| --- | --- |
| `id` | `"P18"`, the same as the file name's prefix |
| `title`, `area` | the process and its section |
| `actions` | ids of `server/operator/actions.json`; `[]` when the assistant has none |
| `entities`, `routes` | the entity types it reads or writes; its page and API routes |
| `risk` | `"R"` read, `"S"` safe change, `"D"` destructive, `"N"` not for the assistant alone (§0.4) |
| `skill` | the file of `server/operator/skills/` whose `actions` share an id with the page's, else `null` |

The skill lists its pages back in its `processes` line. `pnpm run operator:coverage` checks that both sides agree, and
that every action that is on has a page and a skill (or a line in [coverage-pending.json](../coverage-pending.json)).

## All pages

Written by `node scripts/operator-coverage.mjs --write-index`; do not edit between the markers.

<!-- index:start -->
| Id | Title | Area | Actions | Skill | Risk |
| --- | --- | --- | --- | --- | --- |
| [P01](P01-add-a-product.md) | Add a product | A Inventory and products | A1 | [products](../../../server/operator/skills/products.md) | S |
| [P02](P02-edit-a-product.md) | Edit a product | A Inventory and products | A2 | [products](../../../server/operator/skills/products.md) | S |
| [P03](P03-delete-restore-a-product.md) | Delete / restore a product | A Inventory and products | A5.trash, A5.restore | [products](../../../server/operator/skills/products.md) | D |
| [P04](P04-set-or-change-a-supplier-s-price-on-a-product.md) | Set or change a supplier's price on a product | A Inventory and products | A3 | — | S |
| [P05](P05-par-levels.md) | Par levels | A Inventory and products | A1, A2 | [products](../../../server/operator/skills/products.md) | S |
| [P06](P06-import-a-supplier-price-list-from-pasted-text.md) | Import a supplier price list from pasted text | A Inventory and products | A4 | — | S |
| [P07](P07-import-from-a-spreadsheet-csv-file.md) | Import from a spreadsheet/CSV file | A Inventory and products | — | — | S |
| [P08](P08-invoice-read-a-photo-pdf-and-apply-its-prices.md) | Invoice: read a photo/PDF and apply its prices | A Inventory and products | — | — | N |
| [P09](P09-price-history-and-price-rises.md) | Price history and price rises | A Inventory and products | R4 | [stock-and-prices](../../../server/operator/skills/stock-and-prices.md) | R |
| [P10](P10-inventory-quality.md) | Inventory quality | A Inventory and products | R1 | [reads](../../../server/operator/skills/reads.md) | R |
| [P11](P11-create-a-recipe-or-dish.md) | Create a recipe or dish | B Recipes and dishes | B1.recipes, B1.dishes | — | S |
| [P12](P12-edit-a-recipe-dish-approve-mark-favourite.md) | Edit a recipe/dish; approve; mark favourite | B Recipes and dishes | B2.recipes, B2.dishes | — | S |
| [P13](P13-draft-a-recipe-product-menu-with-ai.md) | Draft a recipe/product/menu with AI | B Recipes and dishes | B1.recipes, B1.dishes | — | R |
| [P14](P14-convert-a-preparation-into-a-dish.md) | Convert a preparation into a dish | B Recipes and dishes | B3 | — | S |
| [P15](P15-import-recipes.md) | Import recipes | B Recipes and dishes | — | — | S |
| [P16](P16-delete-restore-a-recipe-or-dish.md) | Delete / restore a recipe or dish | B Recipes and dishes | B4.recipes.trash, B4.recipes.restore, B4.dishes.trash, B4.dishes.restore | — | D |
| [P17](P17-cook-mode.md) | Cook mode | B Recipes and dishes | R1 | [reads](../../../server/operator/skills/reads.md) | R |
| [P18](P18-add-a-supplier.md) | Add a supplier | C Suppliers, ordering, purchase orders, receiving | C1 | [suppliers](../../../server/operator/skills/suppliers.md) | S |
| [P19](P19-edit-a-supplier-bulk-change-delivery-days.md) | Edit a supplier / bulk-change delivery days | C Suppliers, ordering, purchase orders, receiving | C2 | [suppliers](../../../server/operator/skills/suppliers.md) | S |
| [P20](P20-delete-restore-a-supplier.md) | Delete / restore a supplier | C Suppliers, ordering, purchase orders, receiving | C3.trash, C3.restore | [suppliers](../../../server/operator/skills/suppliers.md) | D |
| [P21](P21-import-suppliers-from-a-file.md) | Import suppliers from a file | C Suppliers, ordering, purchase orders, receiving | — | — | S |
| [P22](P22-build-a-purchase-order.md) | Build a purchase order | C Suppliers, ordering, purchase orders, receiving | C4 | — | S |
| [P23](P23-send-a-purchase-order.md) | Send a purchase order | C Suppliers, ordering, purchase orders, receiving | C5 | [sends](../../../server/operator/skills/sends.md) | N |
| [P24](P24-receive-goods-against-an-order.md) | Receive goods against an order | C Suppliers, ordering, purchase orders, receiving | C6 | — | N |
| [P25](P25-mark-a-supplier-credit-received.md) | Mark a supplier credit received | C Suppliers, ordering, purchase orders, receiving | C7 | — | N |
| [P26](P26-count-the-stock.md) | Count the stock | D Stock counts, movements, storage areas, waste | D2, D3 | — | S |
| [P27](P27-storage-areas.md) | Storage areas | D Stock counts, movements, storage areas, waste | D4.create, D4.update | — | S |
| [P28](P28-log-waste.md) | Log waste | D Stock counts, movements, storage areas, waste | D1, D1.void | [waste](../../../server/operator/skills/waste.md) | S |
| [P29](P29-stock-on-hand-movements-variance.md) | Stock on hand, movements, variance | D Stock counts, movements, storage areas, waste | R2 | [stock-and-prices](../../../server/operator/skills/stock-and-prices.md) | R |
| [P30](P30-create-an-event.md) | Create an event | E Events, quotes, logistics, tables | E1 | [events-intake](../../../server/operator/skills/events-intake.md) | S |
| [P31](P31-edit-an-event.md) | Edit an event | E Events, quotes, logistics, tables | E2 | [events-intake](../../../server/operator/skills/events-intake.md) | S |
| [P32](P32-move-an-event-through-the-stages.md) | Move an event through the stages | E Events, quotes, logistics, tables | E3 | [events-intake](../../../server/operator/skills/events-intake.md) | S |
| [P33](P33-notes-deposit-and-payments-crew-and-labour.md) | Notes, deposit and payments, crew and labour | E Events, quotes, logistics, tables | E4 | — | S |
| [P34](P34-close-the-event-closing-finish-reopen.md) | Close the event: closing, finish, reopen | E Events, quotes, logistics, tables | E6.quote, E6.finish | [sends](../../../server/operator/skills/sends.md) | S |
| [P35](P35-client-price-quote.md) | Client price quote | E Events, quotes, logistics, tables | E5, E6.quote, E6.finish | [sends](../../../server/operator/skills/sends.md) | S |
| [P36](P36-site-logistics-checklist-intake-site-visit-loading-list-returns.md) | Site logistics checklist (intake / site visit), loading list, returns | E Events, quotes, logistics, tables | E7 | — | S |
| [P37](P37-dietary-needs-of-the-guests.md) | Dietary needs of the guests | E Events, quotes, logistics, tables | E7 | — | S |
| [P38](P38-shopping-trip-and-prep-sheet-of-an-event.md) | Shopping trip and prep sheet of an event | E Events, quotes, logistics, tables | — | — | S |
| [P39](P39-event-day-timeline.md) | Event day timeline | E Events, quotes, logistics, tables | E7 | — | S |
| [P40](P40-delete-restore-an-event.md) | Delete / restore an event | E Events, quotes, logistics, tables | E8.trash, E8.restore | — | D |
| [P41](P41-event-templates.md) | Event templates | E Events, quotes, logistics, tables | — | — | S |
| [P42](P42-production-units.md) | Production units | E Events, quotes, logistics, tables | — | — | S |
| [P43](P43-calendar-and-day-schedule.md) | Calendar and day schedule | E Events, quotes, logistics, tables | R3 | [reads](../../../server/operator/skills/reads.md) | R |
| [P44](P44-venues.md) | Venues | E Events, quotes, logistics, tables | E9.venues.create, E9.venues.update, E9.equipment.create, E9.equipment.update | — | S |
| [P45](P45-equipment.md) | Equipment | E Events, quotes, logistics, tables | E9.venues.create, E9.venues.update, E9.equipment.create, E9.equipment.update | — | S |
| [P46](P46-add-a-client.md) | Add a client | F Clients, requests, front desk | F1 | [clients](../../../server/operator/skills/clients.md) | S |
| [P47](P47-edit-a-client-tags.md) | Edit a client; tags | F Clients, requests, front desk | F2 | [clients](../../../server/operator/skills/clients.md) | S |
| [P48](P48-delete-restore-a-client.md) | Delete / restore a client | F Clients, requests, front desk | F3.trash, F3.restore | [clients](../../../server/operator/skills/clients.md) | D |
| [P49](P49-merge-two-clients-do-not-contact.md) | Merge two clients; do-not-contact | F Clients, requests, front desk | F4.merge, F4.dnc | — | N |
| [P50](P50-import-clients-from-a-file.md) | Import clients from a file | F Clients, requests, front desk | — | — | S |
| [P51](P51-handle-a-customer-request.md) | Handle a customer request | F Clients, requests, front desk | F5 | [sends](../../../server/operator/skills/sends.md) | R |
| [P52](P52-table-bookings-walk-ins-waitlist.md) | Table bookings, walk-ins, waitlist | F Clients, requests, front desk | F6 | — | S |
| [P53](P53-floor-plan.md) | Floor plan | F Clients, requests, front desk | — | — | S |
| [P54](P54-conversations.md) | Conversations | F Clients, requests, front desk | F7 | [sends](../../../server/operator/skills/sends.md) | R |
| [P55](P55-front-desk-profile-onboarding-assistant-on-off.md) | Front-desk profile, onboarding, assistant on/off | F Clients, requests, front desk | — | — | N |
| [P56](P56-knowledge-items.md) | Knowledge items | F Clients, requests, front desk | — | — | S |
| [P57](P57-menu-design.md) | Menu design | G Menus, menu design, menu import | G1.create, G1.update | — | S |
| [P58](P58-ai-menu-design.md) | AI menu design | G Menus, menu design, menu import | G2 | — | N |
| [P59](P59-export-a-menu.md) | Export a menu | G Menus, menu design, menu import | — | — | R |
| [P60](P60-import-a-menu-from-a-photo-text.md) | Import a menu from a photo/text | G Menus, menu design, menu import | — | — | S |
| [P61](P61-live-prep-sheet-of-an-event.md) | Live prep sheet of an event | H Prep sheets, production, month plan, dish analysis | G3 | — | S |
| [P62](P62-daily-prep-sheet-for-a-restaurant.md) | Daily prep sheet for a restaurant | H Prep sheets, production, month plan, dish analysis | G3 | — | S |
| [P63](P63-dish-analysis-dishes-with-prices-and-costs.md) | Dish analysis: dishes with prices and costs | H Prep sheets, production, month plan, dish analysis | — | — | S |
| [P64](P64-dish-sales-month-and-day.md) | Dish sales: month and day | H Prep sheets, production, month plan, dish analysis | G4 | — | S |
| [P65](P65-monthly-plan.md) | Monthly plan | H Prep sheets, production, month plan, dish analysis | G4 | — | S |
| [P66](P66-consultant-diagnosis.md) | Consultant diagnosis | H Prep sheets, production, month plan, dish analysis | — | — | S |
| [P67](P67-business-settings.md) | Business settings | J Settings, business, team, taxonomy | J2 | — | S |
| [P68](P68-business-name-kind-staff-visible-stages-hidden-logistics-questions-baseline.md) | Business name, kind, staff-visible stages, hidden logistics questions, baseline | J Settings, business, team, taxonomy | J2 | — | S |
| [P69](P69-team.md) | Team | J Settings, business, team, taxonomy | J2 | — | N |
| [P70](P70-taxonomy-terms.md) | Taxonomy terms | J Settings, business, team, taxonomy | J1 | [products](../../../server/operator/skills/products.md) | S |
| [P71](P71-notifications-ai-usage-dashboard-and-reports.md) | Notifications, AI usage, dashboard and reports | J Settings, business, team, taxonomy | R5 | [stock-and-prices](../../../server/operator/skills/stock-and-prices.md) | R |
| [P72](P72-consultant-access.md) | Consultant access | J Settings, business, team, taxonomy | J2 | — | N |
| [P73](P73-look-at-the-trash-restore-empty.md) | Look at the Trash, restore, empty | K Trash and restore | R6 | [reads](../../../server/operator/skills/reads.md) | S |
| [P74](P74-ask-the-assistant-read-and-confirm-a-change.md) | Ask the assistant (read) and confirm a change | L The assistant's own process | L1, L2 | [reads](../../../server/operator/skills/reads.md) | R |
<!-- index:end -->
