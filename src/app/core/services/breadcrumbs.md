# core/services — Breadcrumbs

## Purpose

Singleton services for data, state, modals, HTTP concerns, logging, export, and cross-cutting behavior. Pages and shared components use `inject()`. Domain persistence goes through `StorageService` (async-storage); data services use shared storage keys and signals where applicable.

## Navigation

| File/Directory | Purpose | Key Exports |
|---------------|---------|-------------|
| `ai-capabilities.service.ts` | What the server's AI provider can do, read after sign-in; unknown counts as available (plan 1020) | AiCapabilitiesService |
| `assistant-panel.service.ts` | Whether the assistant's side panel is open, who may see it, and `--assistant-w`; closes on sign-out and, on a phone, on a page change (plan 1058) | AssistantPanelService |
| `ai-recipe-draft.service.ts` | Hands an AI draft to the recipe builder, with its photo or stored source file (plan 890) | AiRecipeDraftService |
| `async-storage.service.ts` | Key-value persistence (IndexedDB/localStorage) | StorageService, BACKUP_ENTITY_TYPES, STORAGE_ERROR_MESSAGE |
| `product-data.service.ts` | Product CRUD (on BaseEntityDataService; loads on start) | ProductDataService |
| `dish-data.service.ts` | Dish CRUD (on BaseEntityDataService) | DishDataService |
| `recipe-data.service.ts` | Recipe CRUD (on BaseEntityDataService) | RecipeDataService |
| `supplier-data.service.ts` | Supplier CRUD | SupplierDataService |
| `equipment-data.service.ts` | Equipment CRUD | EquipmentDataService, ERR_DUPLICATE_EQUIPMENT_NAME |
| `invoice-data.service.ts` | Saved invoices, read-only list | InvoiceDataService |
| `source-file.service.ts` | Plan 885: keeps the file something was made from (`upload`) and opens a stored file in a new tab (`open`) | SourceFileService |
| `venue-data.service.ts` | Venue CRUD; `reverseGeocode(lat, lng)` → street address or null (plan 373) | VenueDataService |
| `kitchen-state.service.ts` | Central state for kitchen flows; save/delete methods return Promises | KitchenStateService |
| `live.service.ts` | One Server-Sent Events channel per signed-in tab; routes notices to the data services (`onRemoteChange`) and `session-ended` to sign-out (plan 872) | LiveService |
| `password-reset.service.ts` | The two public password-reset calls: `requestLink(email)`, `setNewPassword(token, plain)` (hashes in the browser; plan 790) | PasswordResetService |
| `return-to.service.ts` | Safe `returnUrl` reader and the pending line kept while the person adds something elsewhere; kept drafts can be peeked (plan 905, the recipe leave chain) | ReturnToService, ReturnToPending |
| `metadata-registry.service.ts` | Categories, allergens, units registry | MetadataRegistryService |
| `taxonomy-store.service.ts` | Single store for all taxonomy terms (categories, units, preparations…); the registry services are thin facades over it and load through `loadSafely` / `reloadSafely` | TaxonomyStore, TermInUseError, TermReadOnlyError, TaxonomyLoadLog |
| `unit-registry.service.ts` | Units (mass, volume, dish); `awaitUnitCreated()` resolves the saved unit or null | UnitRegistryService, SYSTEM_UNITS |
| `preparation-registry.service.ts` | Preparation entries | PreparationRegistryService |
| `menu-section-categories.service.ts` | Menu section category registry | MenuSectionCategoriesService |
| `conversion.service.ts` | Unit conversion | ConversionService |
| `recipe-cost.service.ts` | Recipe costing, bruto/volume | RecipeCostService |
| `scaling.service.ts` | Scale by yield | ScalingService, ScaledIngredientRow, ScaledPrepRow |
| `cook-view-state.service.ts` | Cook-view workflow state | CookViewStateService |
| `menu-event-data.service.ts` | Menu events CRUD (on BaseEntityDataService) | MenuEventDataService |
| `menu-design-data.service.ts` | Menu designs CRUD (on BaseEntityDataService; loads on `ensureLoaded()` only, plan 764); plan 765: duplicate, the default design, a remembered load failure and the route resolver | MenuDesignDataService, menuDesignsEnsureLoadedResolver |
| `menu-import-data.service.ts` | Plan 882: kept menu imports — browser copy at every change, server record shortly after, the newer of the two on opening | MenuImportDataService, MENU_IMPORT_SAVE_DELAY_MS |
| `access.service.ts` | The businesses the user may enter, and the consultant grants of a business: load, create, remove (plan 632; `canSwitch_` drives the header switcher) | AccessService |
| `client-data.service.ts` | Clients CRUD (on BaseEntityDataService; owner writes, staff read name + phone) | ClientDataService |
| `menu-dish-data.service.ts` | Standing-menu dishes (`menuDishes`) load / add / update; leaving the menu is `active: false` (plan 725) | MenuDishDataService |
| `menu-dish-cost.service.ts` | One cost rule of a menu dish: recipe, bought product, typed cost or units only; net price; what is left per dish (plan 725) | MenuDishCostService |
| `production-unit-data.service.ts` | Saved production units (`productionUnits`): `ensureLoaded`, `allUnits_`, `add`, `update`, `remove`, and the route resolver (plan 850) | ProductionUnitDataService, productionUnitsEnsureLoadedResolver |
| `purchase-order-data.service.ts` | Saved supplier orders (`purchaseOrders`): `load` when the supplier-orders dialog opens, `ordersForEvent(eventId)`, `create`, `update` (plan 845) | PurchaseOrderDataService |
| `dish-sales-month-data.service.ts` | Typed monthly dish sales (`dishSalesMonths`): load, `monthOf(key)`, `saveMonth` (POST or PUT, one request, retries once on 409 MONTH_EXISTS; plan 726) | DishSalesMonthDataService |
| `knowledge-item-data.service.ts` | Knowledge items CRUD plus `importDrafts` (AI import) and `approve` (bulk), on BaseEntityDataService (plan 554) | KnowledgeItemDataService |
| `front-desk-profile-data.service.ts` | Front desk profile CRUD, one per business (owner writes; createFromTemplate; setConfirmMode, the one-button confirm-mode switch, plan 667) | FrontDeskProfileDataService |
| `menu-intelligence.service.ts` | Menu intelligence logic | MenuIntelligenceService |
| `trash.service.ts` | Trash/restore | TrashService |
| `business.service.ts` | The signed-in user's business (`business_`) and its owner-only writes, the default menu design among them (plan 765) | BusinessService |
| `module.service.ts` | Which modules the business has (`has`, `hasType`, `ready`); the browser only hides, the server gates (plan 620) | ModuleService |
| `permission.service.ts` | Client mirror of the server permission checker; UI hides/locks by the same rules | PermissionService, PermissionAction |
| `activity-log.service.ts` | Activity log | ActivityLogService, ActivityEntry, ACTIVITY_STORAGE_KEY |
| `version-history.service.ts` | Version history | VersionHistoryService, VersionEntry |
| `translation.service.ts` | Dictionary / Hebrew resolution | TranslationService |
| `key-resolution.service.ts` | Canonical key resolution helpers; a unit's key is derived from its Hebrew name (plan 930) | KeyResolutionService |
| `keyboard-inset.service.ts` | Detects the on-screen keyboard (visualViewport) and exposes the inset as `--kb-inset` / `kb-open` | KeyboardInsetService, KEYBOARD_OPEN_THRESHOLD_PX |
| `number-select.service.ts` | Selects the whole number on the first focus of any number box, app-wide (plan 1052) | NumberSelectService |
| `user-msg.service.ts` | Global user messages | UserMsgService |
| `logging.service.ts` | App-wide logging; masks a guest token in the URLs it sends (plan 555) | LoggingService, LogEvent, maskTokenUrl |
| `layout-mode.service.ts` | Signal bare_ is true on a route marked bare in its route data (public pages), so the shell hides header, tabs and quick-add (plan 555) | LayoutModeService |
| `modal-controller.ts` | Signal-only open/close/result controller every popup service composes + the shell stack for Escape | ModalController, pushModalShell, popModalShell, isTopModalShell |
| `add-item-modal.service.ts` | Add-item modal orchestration | AddItemModalService, AddItemConfig |
| `add-supplier-flow.service.ts` | Add-supplier from product form | AddSupplierFlowService |
| `add-equipment-modal.service.ts` | Add-equipment modal | AddEquipmentModalService |
| `auth-modal.service.ts` | Sign-in / auth modal | AuthModalService |
| `quick-add-product-modal.service.ts` | Quick-add product modal | QuickAddProductModalService |
| `confirm-modal.service.ts` | Confirm dialog | ConfirmModalService, ConfirmModalOptions |
| `global-specific-modal.service.ts` | Global vs specific choice | GlobalSpecificModalService |
| `restore-choice-modal.service.ts` | Restore-from-trash choice | RestoreChoiceModalService |
| `translation-key-modal.service.ts` | English key + Hebrew modal | TranslationKeyModalService |
| `user.service.ts` | User/session | UserService, LoginCredentials |
| `event-template-data.service.ts` | Saved event menus (plan 832; owner-only write, loads on `ensureLoaded()`) | EventTemplateDataService |
| `signed-out-redirect.service.ts` | Moves a signed-out visitor to /welcome (not on /welcome or /cook/) | SignedOutRedirectService |
| `util.service.ts` | Shared utilities | UtilService |
| `hero-fab.service.ts` | Floating action button state per route | HeroFabService |
| `export.service.ts` | Data export orchestration | ExportService |
| `global-error.handler.ts` | Angular ErrorHandler implementation | GlobalErrorHandler |
| `base-entity-data.service.ts` | Shared load/reload base for every entity data service | BaseEntityDataService\<T\>, EntityLoadOptions |
| `ai-recipe-draft.service.ts` | AI-drafted recipe staging | AiRecipeDraftService |
| `app-update.service.ts` | App update/reload prompt | AppUpdateService |
| `cloudinary.service.ts` | Image upload and `uploadVideo` (progress, 100MB cap) to Cloudinary | CloudinaryService |
| `equipment-category-registry.service.ts` | Equipment category registry | EquipmentCategoryRegistryService |
| `excel-workbook.util.ts` | Excel export style constants and the one house-style sheet helper (plan 471) | XLSX_MIME, EXCEL_TEAL, EXCEL_HEADER_GRAY, EXCEL_SUBTITLE_GRAY, EXCEL_BORDER_THIN, EXCEL_BORDER_MEDIUM, addStyledTableSheet, uniqueSheetName, addRecipeInfoSheet, HOUSE_PAGE_SETUP |
| `gemini.service.ts` | Gemini AI calls (proxied via server/routes/ai.js) | GeminiService |
| `menu-design-ai.service.ts` | The menu designer's two AI calls (variants and refine); shrinks a reference picture to the server's limit (plan 766) | MenuDesignAiService, MenuDesignImageTooLargeError, MenuDesignAiReference |
| `product-name-matcher.service.ts` | Links a typed or pasted product name to an existing product: exact + plural/spelling variants in the browser, then one AI call for the rest (plan 463) | ProductNameMatcherService |
| `gemini-shots.service.ts` | Gemini image/shot capture flow | GeminiShotsService |
| `http-storage.adapter.ts` | HTTP-backed storage adapter; its path map also names the month plan routes (plan 727; client in pages/monthly-plan/services) | HttpStorageAdapter |
| `master-push.service.ts` | Push local entity to master/global | MasterPushService |
| `menu-event-type.service.ts` | Menu event type registry | MenuEventTypeService |
| `event-quote.service.ts` | Client of the quote routes of one event (`/api/v1/events/:id/quotes`): `list`, `create`, `sendEmail`, `markSent`, `withdraw`, and `linkOf(token)` (the browser origin + `/q/<token>`); plan 829 | EventQuoteService |
| `event-pipeline.service.ts` | Client of the events API routes (`API` in `http-storage.adapter`): stage moves and notes; writes the returned event into the store (plan 443) | EventPipelineService |
| `event-type-snapshot.service.ts` | Freezes an event's event-type and serving-type coefficients when picked (plan 441) | EventTypeSnapshotService |
| `menu-export.service.ts` | Menu export orchestration; every sheet through `addStyledTableSheet`, testable `build…Workbook` builders (plan 471) | MenuExportService |
| `waste-export.service.ts` | The waste report's preview payload and Excel workbook (one sheet per section), cost columns for the owner only (plan 893) | WasteExportService |
| `quick-edit-product-modal.service.ts` | Quick-edit product modal orchestration | QuickEditProductModalService |
| `recipe-export.service.ts` | Recipe export orchestration; every sheet through `addStyledTableSheet`, testable `build…Workbook` builders, the printed full recipe `getFullRecipePreviewPayload` (plan 471), the shopping list split by supplier `buildShoppingListBySupplierWorkbook` / `getShoppingListBySupplierPreviewPayload` over `core/utils/recipe-supplier-split.util.ts` (plan 897) | RecipeExportService |
| `server-heartbeat.service.ts` | Server availability heartbeat | ServerHeartbeatService |
| `server-waking.service.ts` | Plan 795: `isWaking_` is true when a request to our server waits 8 s and the health address stays silent 3 s more; fed by `serverWakingInterceptor` | ServerWakingService |
| `logistics-item-registry.service.ts` | Event-logistics checklist items (taxonomy kind `logisticsItem`) by phase and environment (plan 521); plan 579: the date rule `forEvent`, removed / folded terms, the business hide list, own sections | LogisticsItemRegistryService |
| `station-registry.service.ts` | Kitchen stations (taxonomy kind `station`) for the recipe header and metadata manager | StationRegistryService |
| `business-stats.service.ts` | The dashboard numbers for the signed-in business, computed by the server (plan 447) | BusinessStatsService |
| `business-stats.service.ts` (getReport) | Plan 568: `getReport(months, businessId?)` reads the business report | BusinessStatsService |
| `plan-snapshot.service.ts` | Builds an event's planning snapshot from today's prices and the supplier orders (plan 446) | PlanSnapshotService, LivePlan |
| `platform-admin.service.ts` | Cross-business counts for the platform admin; the server refuses everyone else (plan 448); plan 600: `getAiShots`, `promoteAiShot`, `removeSharedAiShot` | PlatformAdminService, BusinessRow |
| `product-import.service.ts` | Supplier price-list import: cleaned rows from the server, then apply (plan 432) | ProductImportService, ImportRow, ApplyRow, ApplyResult |
| `unlinked-ingredient-link.service.ts` | Turns a free-text ingredient into a product-linked one in the stored recipes and dishes (plan 466) | UnlinkedIngredientLinkService, LinkUnlinkedRequest |
| `user-admin.service.ts` | User admin management: list, delete, plan 736 `setAiAllowance` | UserAdminService |
| `loading.service.ts` | Global loading indicator state | LoadingService |
| `request-data.service.ts` | Customer requests through the server routes (plan 549) | RequestDataService |
| `terms.service.ts` | Loads the terms file, posts the acceptance (plan 584) | TermsService |
| `booking-data.service.ts` | Booking status moves through the server routes (plan 549); table calls `availability`, `create`, `walkIn`, `setTables`, `setWhen` (plan 685) | BookingDataService |
| `prep-sheet.service.ts` | Live prep sheets through `/api/v1/prep-sheets`: the day list in `sheets_` with loading and error signals, the event's sheet, save / update, an optimistic tick with rollback, delete; `linesFromGroups` turns the station groups of `buildPrepSheetGroups` into saved lines (plan 848) | PrepSheetService, linesFromGroups |
| `offline-sync.service.ts` | Plan 869: keeps unsent work (one entry per kind + key) and the last read of a list on the phone, per signed-in user, in `localStorage` (never a token or personal data); `online_`, `pending_`, `registerFlusher`, `flush` (on the `online` event, every 30 s while waiting, or called by a page); `isNetworkError` | OfflineSyncService, OfflineEntry |
| `daily-prep.service.ts` | The restaurant's daily prep sheet through `/api/v1/daily-prep`: the day's sheet in `sheet_` with loading and error signals, create / refresh, an optimistic tick and shelf amount with rollback, delete; `parLinesFor(date)` / `parLinesFromRecipes` read plan 858's pars of the date's weekday (plan 859) | DailyPrepService, parLinesFromRecipes |
| `waitlist-data.service.ts` | The waiting list's five calls `list`, `add`, `notify`, `seat`, `left` through `/api/v1/waitlist`; each returns its result or the server's code (plan 673) | WaitlistDataService |
| `conversation-data.service.ts` | The conversations routes through `/api/v1/conversations`: `list`, `open`, `reply`, `sendTemplate`, `takeOver`, `handBack`, `close`, `suggest`, `fixAnswer` (plan 682); the list, the open thread and their failures are signals; a refused write comes back as `{ ok: false, code }` (plan 677) | ConversationDataService |
| `assistant-run-data.service.ts` | The assistant's run records through `/api/v1/assistant-runs` (plan 752): `list`, `loadMore`, `open`, `closeRun`; the list, the open run and their failures are signals; plan 756: the setup read (`loadSetup`, `setup_`), kept for the signed-in user and business only | AssistantRunDataService |
| `inbox-badge.service.ts` | The one root signal for conversations a person must answer (`status: human`, unread, not test); loads when signed in, reloads on focus (60 s gap) (plan 677) | InboxBadgeService |
| `floor-plan-data.service.ts` | The business's one floor plan: load, ensureLoaded, save with the server's refusals (plan 664) | FloorPlanDataService |
| `front-desk-badge.service.ts` | Waiting-requests count for the header and tab chips; reloads on focus (plan 552) | FrontDeskBadgeService |
| `open-balance-badge.service.ts` | Count and total of the events that still owe money, for the header; zero without the events module or the money permission (plan 880) | OpenBalanceBadgeService |

## Architecture Context

Services live under `core/` and are injected into pages and shared UI. Data services delegate to `StorageService`. Modal flows pair with components under `shared/` or `core/components`.

## Patterns & Conventions

- `@Injectable({ providedIn: 'root' })` unless scoped otherwise.
- Data services: typical `getAll`, `getById`, `add`, `update`, `delete`; storage keys such as `KITCHEN_PRODUCTS`.
- Expose mutable state via signals with `.asReadonly()` where used.

## Dependencies

- **Imports from**: `../models/*`, `async-storage.service`, `@angular/core`, `@angular/common/http` where needed.
- **Used by**: All pages, shared components, resolvers, interceptors.

## Development Notes

- `notifications.service.ts`: the signed-in user's alerts (signals, polls every 60 s while the tab is visible, `markRead`, `markAllRead`); used by the header bell (plan 646).
- `support.service.ts`: the support channel (plan 840): `config()` reads the WhatsApp link once, `send()` posts a problem or an idea (429 → `rate_limited`), and for the platform admin `list`, `setStatus`, `remove`; used by the report dialog.
- `operator-chat.service.ts`: plan 1056: a turn names the item open on the screen (`page`, a closed list of addresses, no query). It is the operator assistant's one conversation (plan 1007), in memory only: `send`, `retry`, `confirm`, `cancel`, `clear`, and the typed line (`draft`, `setDraft`); the plan of proposed changes waits in `pending` until the member confirms, then `result` has a line per step and `undo` takes the last done one back (`isUndoing`); `links` are the pages of what is switched off; another account starts with an empty chat (plan 1014); used by the assistant widget (`core/components/operator-widget/`, plan 1009). Plan 1058: `loadRecent` reads the recent actions (`recent`, `changes`); `undo` also takes one of them. Plan 1055: divided into jobs (`jobs`, `refresh`, `isCardExpired`): only the open job is sent, and an undo card of a typed request is confirmed by `confirm`.

- New entity CRUD: model in `core/models/`, service here, resolver in `core/resolvers/`, routes in `app.routes.ts`.
- Jasmine specs colocated as `*.spec.ts`.


---
*Last updated: 2026-10-22*
*Updated by: breadcrumbs*
