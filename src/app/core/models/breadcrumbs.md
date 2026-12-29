# core/models — Breadcrumbs

## Purpose

TypeScript interfaces, types, and small constants for domain entities and shared structures. No business logic; consumed by services, components, and resolvers.

## Navigation

| File/Directory | Purpose | Key Exports |
|---------------|---------|-------------|
| `product.model.ts` | Product entity, purchase options | Product, PurchaseOption_ |
| `recipe.model.ts` | Recipe, prep, steps | Recipe, RecipeStep, PrepCategory, MiseItem, FlatPrepItem |
| `course.model.ts` | Course / dish-type definition | CourseDefinition |
| `event-template.model.ts` | A saved event menu (plan 832; mirror of the schema) | EventTemplate |
| `ingredient.model.ts` | Ingredient row types | Ingredient |
| `supplier.model.ts` | Supplier entity | Supplier |
| `equipment.model.ts` | Equipment entity, scaling rules | Equipment, EquipmentCategory, ScalingRule |
| `venue.model.ts` | Venue profile / infra | VenueProfile, VenueInfraItem, EnvironmentType |
| `logistics.model.ts` | Event/dish logistics | EventLogistics, DishLogistics, BaselineEntry, ServiceOverride, etc. |
| `menu-event.model.ts` | Menu builder event model (plan 579: logistics answer section is a string, payer ours, hiddenKeys on the site logistics) | MenuEvent, MenuSection, MenuTypeDefinition, ALL_DISH_FIELDS |
| `menu-dish.model.ts` | Standing-menu dish, mirror of the menu dish schema (plan 725) | MenuDish, DishCostSource, DISH_COST_SOURCES |
| `dish-sales-month.model.ts` | One month of dish sales and returns, mirror of the month schema (plan 726) | DishSalesMonth, DishSalesRow, DishReturnReasonLine, DISH_RETURN_REASONS |
| `production-unit.model.ts` | A saved group of events bought and prepped together, mirror of the production unit schema (plan 850) | ProductionUnit, ProductionUnitSent, NewProductionUnit |
| `purchase-order.model.ts` | A saved order to one supplier, mirror of the purchase order schema (plan 845) | PurchaseOrder, PurchaseOrderLine, PurchaseOrderSentLine, NewPurchaseOrder, PURCHASE_ORDER_STATUSES |
| `menu-design.model.ts` | Menu design types, taken from the shared schema (plan 764) | MenuDesign, MenuDesignDraft, NewMenuDesign |
| `menu-design.model.ts` | Menu design types, taken from the shared schema (plan 764); used by the designs screens (plan 765) | MenuDesign, MenuDesignDraft, NewMenuDesign |
| `menu-import.model.ts` | Kept menu import types, taken from the shared schema, and the builder's "saved" note key (plan 882) | MenuImport, MenuImportChange, MenuImportRow, MENU_IMPORT_SAVED_NOTE |
| `client.model.ts` | Client entity (who an event is for), mirror of the client schema | Client, ClientType, CLIENT_TYPES |
| `knowledge-item.model.ts` | Knowledge item (a fact the business knows about itself), mirror of the schema (plan 554) | KnowledgeItem, KNOWLEDGE_TOPICS |
| `front-desk-profile.model.ts` | Front desk profile type and constants, mirror of the profile schema | FrontDeskProfile, BUSINESS_TYPES, FRONT_DESK_STATUSES |
| `ai-shot.model.ts` | Recipe AI example rows of the platform admin's shared pool (plan 600) | AiShotRow, AiShotsReport |
| `ai-usage.model.ts` | AI usage ledger report shapes (platform admin) | AiUsageRow, AiUsageReport, AiUsageParams, AiUsageGroupBy |
| `ai-capabilities.model.ts` | What the server's AI provider can do (plan 1020) | AiCapabilities, AiCapability |
| `user.model.ts` | User/session | User |
| `msg.model.ts` | User message / toast | Msg |
| `label.model.ts` | Label definitions for UI | LabelDefinition, LABEL_COLOR_PALETTE |
| `admin-user.model.ts` | Admin user entity (plan 736: with the AI allowance and used count) | AdminUser, AiAllowanceSaved |
| `ai-menu-draft.model.ts` | AI-drafted menu + match types | AiMenuDraft, AiMenuSectionDraft, AiMenuDishDraft, AiMenuPatch, MatchedMenu, MatchedSection, MatchedDish |
| `ai-product-draft.model.ts` | AI-drafted product | AiProductDraft, AiProductPatch |
| `business-stats.model.ts` | Dashboard read model of the business stats route (plan 447) | StatsPeriod, BusinessStats, BusinessStatsCards, CountCard, FunnelStage, UpcomingEvent |
| `business-report.model.ts` | Read model of the business report route (plan 568) | BusinessReport, ReportMetricKey, ReportValue, ReportPoint, ReportFinding |
| `frontdesk-stats.model.ts` | Read model of the front desk numbers, owner route and platform admin table (plan 559) | FrontDeskStats, FrontDeskAdminRow, FrontDeskAdminStats |
| `parsed-result.model.ts` | Parsed recipe/dish import result | ParsedResult, ParsedResultType, ParsedRecipe, ParsedDish, ParsedIngredient, ParsedStep |
| `v2/` | v2 entity types inferred from the shared Zod schemas; `v2/conformance.ts` locks them to the client interfaces at compile time | V2ConformsToClient |
| `request.model.ts` | Customer request type (plan 549) | FrontDeskRequest, ManualRequestInput, DECLINE_REASONS |
| `prep-sheet.model.ts` | Live prep sheet types, mirror of the shared schema, and the Israel-day helpers (plan 848) | PrepSheet, PrepSheetLine, PrepSheetDone, PrepSheetSaveInput, PrepSheetSaveResult, israelDayOf, shiftPrepDay |
| `waitlist-entry.model.ts` | Waiting-list entry, mirror of the shared schema (plan 673) | WaitlistEntry, WaitlistStatus, WAITLIST_STATUSES, NewWaitlistInput |
| `conversation.model.ts` | A guest conversation and its message (mirror of the shared schemas), the list row with `client` and `last`, the linked card line (plan 677) | Conversation, ConversationRow, Message, MessageStatus, LinkedCard |
| `assistant-run.model.ts` | One run of the front-desk assistant (mirror of the shared schema), its list row and the filter (plan 752); plan 756: the setup read | AssistantRunView, AssistantRunRow, RunFilter, RunStep, RunOutcome, RUN_STEP_KEYS, AssistantSetup, AssistantEngine, AssistantBusinessSetup |
| `booking.model.ts` | Booking type (plan 549); table-call types (plan 685) | Booking, BookingSlot, BookingAlternative, TableHoldRange, NewBookingInput, WalkInInput, BookingWhenChange |
| `floor-plan.model.ts` | Floor plan types, body and issue codes (plan 664) | FloorPlan, FloorPlanBody, FloorPlanIssue |

## Architecture Context

Models are the type layer for `core/services` and `pages/`. Product and recipe models are the most central; logistics and menu-event support menu intelligence and library flows.

## Patterns & Conventions

- Prefer interfaces for entities; `export type` for unions and aliases.
- File name aligns with primary type (`product.model.ts` → `Product`).

## Dependencies

- **Imports from**: None between model files (pure types; Angular only in consuming layers).
- **Used by**: Services, resolvers, page and shared components.

## Development Notes

- New persisted entity: add model here, then data service, resolver, and routes.


---
*Last updated: 2026-09-27*
*Updated by: breadcrumbs*
