/**
 * Single source of truth for every collection the generic data API serves.
 * Temporary JS form — this moves into `shared/schemas/collections.ts` in Plan 321
 * Phase 2a, once the shared Zod schema package exists. Until then, this is the one
 * place every collection list derives from: `ALL_USER_ENTITY_TYPES`, `CLONEABLE_TYPES`,
 * `SEARCHABLE_ENTITY_TYPES`, `BACKUP_ENTITY_TYPES` (all server; the client copy of the
 * backup list was removed with the localStorage mode in Plan 321 P1.3).
 *
 * Flags:
 *   userData   — reachable through the generic `/api/v1/data/:type` CRUD pipe
 *   cloneable  — copied into a new user's namespace at signup / kept in sync at login; only these carry
 *                `_masterId` / `_userModified` (the generic routes stamp them from this flag, plan 771)
 *   backup     — was the client localStorage mirror list (removed in Plan 321 P1.3); no runtime consumer today
 *   searchable — has the lean prefix-match `/search` endpoint
 *   softDelete — delete stamps `deletedAt`/`deletedBy` on the doc; Trash lists it (plan 407)
 *   routerWrites — generic API reads only; every write goes through the type's own router (plan 549)
 *
 * Rules:
 *  - Never use db.listCollections() to derive any of this — that picks up system
 *    collections and `users` (see the `system.views` gotcha in
 *    docs/brain/gotchas/backend.md).
 *  - Add a new entry here whenever a new entity type is introduced to the app.
 *  - Keep in sync with `docs/agent/standards-backend.md` §1.
 */
const COLLECTIONS = [
  // name                         userData cloneable backup searchable
  { name: 'suppliers',        userData: true,  cloneable: true,  backup: true,  searchable: false, softDelete: true }, // must precede products in CLONEABLE_TYPES order so supplierIdMap is ready
  { name: 'products',             userData: true,  cloneable: true,  backup: true,  searchable: true, softDelete: true },
  { name: 'recipes',              userData: true,  cloneable: true,  backup: true,  searchable: true, softDelete: true },
  { name: 'dishes',                userData: true,  cloneable: true,  backup: true,  searchable: true, softDelete: true },
  { name: 'equipment',           userData: true,  cloneable: true,  backup: true,  searchable: false, softDelete: true },
  { name: 'venues',           userData: true,  cloneable: true,  backup: true,  searchable: false, softDelete: true },
  { name: 'menuEvents',          userData: true,  cloneable: true,  backup: true,  searchable: false, softDelete: true },
  // Plan 832: a saved menu an owner starts new events from; owner-only write, no clone, hard delete.
  { name: 'eventTemplates',          userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: false },
  // Plan 764 (C-DESIGN): the stored looks of a business's menus; not cloneable (no _masterId), soft delete (Trash).
  { name: 'menuDesigns',              userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: true },
  // Plan 850: a saved group of events bought and prepped together; not cloneable, soft delete (Trash).
  { name: 'productionUnits',         userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: true },
  { name: 'VERSION_HISTORY',         userData: true,  cloneable: false, backup: true,  searchable: false },
  { name: 'activity_log',             userData: true,  cloneable: false, backup: true,  searchable: false },
  // The v1 single-doc registries (KITCHEN_UNITS/PREPARATIONS/CATEGORIES/ALLERGENS/LABELS/
  // COURSES, MENU_TYPES, MENU_EVENT_TYPES, MENU_SECTION_CATEGORIES, EQUIPMENT_CUSTOM_CATEGORIES)
  // were replaced by taxonomyTerms (Plan 321 Phase 3) and dropped by migration 0004.
  // Plan 321 Phase 3: one doc per taxonomy term. Not cloneable — read live as master ∪ own
  // (generic.js ownerFilter).
  { name: 'taxonomyTerms',            userData: true,  cloneable: false, backup: true,  searchable: false },
  // Plan 512: the client record above events. Owner-only to write, staff read name, phone, tags + kinds
  // (permissions.js). Not cloneable (no _masterId). Soft delete, Trash (plan 544, ADR 0031).
  { name: 'clients',                  userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: true },
  // Plan 548 (C-PROFILE): one front desk profile per business; owner-only write, no clone, hard delete.
  { name: 'frontDeskProfiles',        userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: false },
  // Plan 554 (C-KB): short owner-approved facts about the business; owner-only write, no clone, soft delete (Trash).
  { name: 'knowledgeItems',           userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: true },
  // Plan 549 (C-REQUEST): customer requests and the bookings they become. The generic API reads them; every write goes
  // through server/routes/requests.js and server/routes/bookings.js.
  { name: 'requests',                 userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: false, routerWrites: true },
  { name: 'bookings',                 userData: true,  cloneable: false, backup: true,  searchable: false, softDelete: false, routerWrites: true },
  // Plan 550 (C-REQUEST): one row per approve / decline / ask, ids and numbers only. Server-only (no generic API); read later by
  // stats (559, 563). backup is false: the collections test requires userData for a backup entry.
  { name: 'decisionLog',              userData: false, cloneable: false, backup: false, searchable: false, softDelete: false },
  // Plan 322 M4: per-user Hebrew-dictionary overrides. Not cloneable — signup starts with none;
  // the shared '__global__' pseudo-user doc (own routes, see generic.js) is the admin-editable
  // layer every user merges in at runtime, separate from this per-user personal layer.
  { name: 'DICTIONARY_OVERRIDES',     userData: true,  cloneable: false, backup: true,  searchable: false },
  // server-only AI ledger (plan 566, C-AIUSAGE)
  { name: 'aiUsage',                  userData: false, cloneable: false, backup: false, searchable: false, softDelete: false },
  // Plan 615 (C-REGISTRY): the Modules program. The three readable types are read through the generic API; every write goes through their router.
  { name: 'invoices',                 userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // C-INVOICE, filled by plan 625
  { name: 'diagnoses',                userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // C-DIAG, filled by plan 633
  { name: 'stockCounts',              userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // C-STOCK, filled by plan 635
  // Plan 724: the dish analysis store, written through the generic API (owner and consultant).
  { name: 'menuDishes',               userData: true , cloneable: false, backup: true , searchable: false, softDelete: false },
  { name: 'dishSalesMonths',          userData: true , cloneable: false, backup: true , searchable: false, softDelete: false },
  { name: 'dishSalesAliases',         userData: true , cloneable: false, backup: true , searchable: false, softDelete: false },
  // Plan 845: a saved order to a supplier, written through the generic API (owner and staff); hard delete.
  { name: 'purchaseOrders',           userData: true , cloneable: false, backup: true , searchable: false, softDelete: false },
  // Plan 846: goods received against an order; read through the generic API, every write goes through routes/receiving.js.
  { name: 'goodsReceipts',            userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true },
  { name: 'stockMovements',           userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // plan 861
  { name: 'wasteEntries',             userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // plan 862
  // Server-only (no generic API).
  { name: 'priceHistory',             userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-INVOICE, plan 625
  { name: 'invoiceAliases',           userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-ALIAS, plan 627
  { name: 'supplierProfiles',         userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-ALIAS, plan 627
  { name: 'aiDrafts',                 userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-AIDRAFT, plan 618
  { name: 'storedFiles',              userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-FILES, plan 619
  { name: 'businessAccess',           userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-ACCESS, plan 631
  { name: 'notifications',             userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-NOTIFY, plan 646
  { name: 'dishSalesDays',            userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // plan 864, written only by routes/sales-days.js
  { name: 'monthPlans',              userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // plan 727, written only by routes/month-plans.js
  // Plan 662 (C-REGISTRY-R): the Restaurant program. The two readable types are read through the generic API (gated by
  // module `tables`); every write goes through their router.
  { name: 'floorPlans',               userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // C-FLOOR, filled by plan 664
  { name: 'waitlistEntries',          userData: true , cloneable: false, backup: true , searchable: false, softDelete: false, routerWrites: true }, // C-WAIT, filled by plan 673
  // Plan 863: storage areas of the stock count, written through the generic API (owner and consultant); staff read.
  { name: 'stockAreas',               userData: true , cloneable: false, backup: true , searchable: false, softDelete: false },
  // Plan 882: a menu import kept until it is done, written through the generic API; not cloneable, soft delete.
  { name: 'menuImports',              userData: true , cloneable: false, backup: true , searchable: false, softDelete: true },
  // Server-only (no generic API).
  { name: 'conversations',            userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-CONV, plan 675
  { name: 'messages',                 userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-CONV, plan 675
  { name: 'tableHolds',               userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-HOLD, INV-7, plan 667
  { name: 'assistantRuns',            userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // C-RUNS, plan 752: server-only; read through routes/assistant-runs.js
  { name: 'eventQuotes',             userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // plan 829: client price quotes, written only by routes/event-quotes.js
  { name: 'prepSheets',               userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // plan 848: live prep sheets, written only by routes/prep-sheets.js
  { name: 'dailyPrepSheets',          userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }, // plan 859: daily prep sheets by station, written only by routes/daily-prep.js
  // Plan 1012: the assistant's action log, server-only, written only by operator/action-log.js; read by its tools.
  { name: 'assistantActions',         userData: false, cloneable: false, backup: false, searchable: false, softDelete: false },
  // Plan 760: platform-wide settings, no businessId. One document so far (`assistant-engine`), written by the platform admin only.
  { name: 'platformSettings',         userData: false, cloneable: false, backup: false, searchable: false, softDelete: false },
]

const ALL_USER_ENTITY_TYPES = COLLECTIONS.filter(c => c.userData).map(c => c.name)
const CLONEABLE_TYPES = COLLECTIONS.filter(c => c.cloneable).map(c => c.name)
const SOFT_DELETE_TYPES = COLLECTIONS.filter(c => c.softDelete).map(c => c.name)
const SEARCHABLE_ENTITY_TYPES = COLLECTIONS.filter(c => c.searchable).map(c => c.name)
const BACKUP_ENTITY_TYPES = COLLECTIONS.filter(c => c.backup).map(c => c.name)
const ROUTER_WRITE_TYPES = COLLECTIONS.filter(c => c.routerWrites).map(c => c.name)

module.exports = { COLLECTIONS, ALL_USER_ENTITY_TYPES, CLONEABLE_TYPES, SEARCHABLE_ENTITY_TYPES, BACKUP_ENTITY_TYPES, SOFT_DELETE_TYPES, ROUTER_WRITE_TYPES }
