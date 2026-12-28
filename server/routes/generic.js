const { Router } = require('express');
const { publishAfterWrite } = require('../services/live-bus');
const mongoose = require('mongoose');
const { verifyToken, optionalToken, requirePlatformAdmin, isPlatformAdmin } = require('../middleware/auth');
const { ALL_USER_ENTITY_TYPES } = require('../constants/all-user-entity-types');
const { SEARCHABLE_ENTITY_TYPES } = require('../constants/searchable-entity-types');
const { requireModuleForType } = require('../middleware/require-module');
const { bumpMasterVersion } = require('../services/master-version');
const { newId: makeId } = require('../utils/id');
const { hasSchema: hasV2Schema } = require('../utils/schema-check');
const { checkStoredDoc } = require('../middleware/validate');
const { dataWriteLimiter } = require('../middleware/write-limit');
const { TERM_REFERENCES } = require('../generated/schemas/entities');
const { CLIENT_SERVER_FIELDS } = require('../generated/schemas/entities/client.schema');
const { PROFILE_SERVER_FIELDS } = require('../generated/schemas/entities/front-desk-profile.schema');
const { DISH_MONTH_SERVER_FIELDS } = require('../generated/schemas/entities/dish-sales-month.schema');
const { DISH_ALIAS_SERVER_FIELDS } = require('../generated/schemas/entities/dish-sales-alias.schema');
const { DISH_SOURCE_FIELDS } = require('../generated/schemas/entities/menu-dish.schema');
const { normalizeProductName } = require('../utils/price-list-import');
const { recordManualPrices } = require('../services/price-history');
const { linkSourceFile } = require('../services/file-store');
const { normalizePhone, phoneKey } = require('../generated/schemas/phone');
const { CLONEABLE_TYPES, SOFT_DELETE_TYPES, ROUTER_WRITE_TYPES } = require('../constants/collections');
const { expireDue } = require('../utils/request-expiry');
const { buildNewEventDoc, withoutServerEventFields, withSavedSnapshot } = require('../utils/event-create');
const { actorOf } = require('../utils/actor');
const { purgeRetained } = require('../jobs/retention');
const { LIVE, IN_TRASH, disposeDoc, purgeExpired } = require('../jobs/purge-deleted');
const { convertRecipeKind } = require('../utils/recipe-convert');
const { MASTER_BUSINESS_ID, scopeFilter, readScope, stampNew } = require('../utils/business-scope');
// Plan 477: staff read events only in the stages the owner allowed (plus their own) — wraps every menuEvents filter below.
const { withEventVisibility } = require('../utils/event-visibility');
const { PRODUCT_NAME_TAKEN, findProductNameClash, isRename } = require('../utils/product-name-guard');
// Plan 545: one find-or-create of a client by phone (R-01) and the event counter on each client.
const { PHONE_TAKEN, findLiveClientByPhoneKey, insertClientOrJoin, refreshClientEvents } = require('../utils/client-upsert');
// Plan 913: a delete remembers what it took away (recipe lines, supplier prices) so a restore puts it back.
const { DeleteLinksRefusal, unlinkProductFromRecipes, relinkProductLines, unlinkSupplierRemembering, relinkSupplier } = require('../utils/delete-links');
const { assertCan, staffProjection, stripMoneyFields, moneyFieldsChanged, hideMoneyFromStaff, restoreHiddenMoney, OWNER_ONLY_TYPES, SYSTEM_TYPES } = require('../utils/permissions');

const router = Router();

// Plan 872: after a successful write, tell the business's open live streams which entity and ids changed (ids only, never values).
function describeWrite(path, req, body) {
  const [type, second, third] = path.split('/').filter(Boolean)
  if (!type) return null
  const bulkIds = Array.isArray(req.body?.ids) ? req.body.ids : []
  if (req.method === 'POST') return { entity: type, ids: [body?._id ?? req.body?._id], kind: 'create' }
  if (req.method === 'DELETE') {
    if (second === 'bulk') return { entity: type, ids: bulkIds, kind: 'delete' }
    if (second === 'trash' || !second) return { entity: type, ids: [], kind: 'delete' }
    return { entity: type, ids: [second], kind: 'delete' }
  }
  if (second === 'trash') return { entity: type, ids: [], kind: 'restore' }
  if (!second) return { entity: type, ids: [], kind: 'update' }
  return { entity: type, ids: [second], kind: third === 'restore' ? 'restore' : 'update' }
}
router.use(publishAfterWrite(describeWrite));

// Write routes (POST/PUT/DELETE) require a valid JWT. Reads are public.

// Writes share one rate limit with the events router (server/middleware/write-limit.js).
/**
 * Plan 579: a shared term covers businesses' own terms of the same kind + key. A `logisticsItem` own term is kept
 * marked `foldedAt` (it dates when that business first had the question); every other kind is deleted.
 */
async function foldOwnTerms(kind, key) {
  const filter = { kind, key, businessId: { $ne: MASTER } };
  if (kind !== 'logisticsItem') return col(TAXONOMY).deleteMany(filter);
  const now = Date.now();
  return col(TAXONOMY).updateMany({ ...filter, foldedAt: { $exists: false } }, { $set: { foldedAt: now, updatedAt: now } });
}

router.use(dataWriteLimiter);

// Only known user-data entity types may be read/written through the generic data API.
// Everything else (auth's signed-users-db/users, ai.js's GEMINI_SHOTS/GEMINI_USAGE,
// or any arbitrary string) is rejected — prevents ad-hoc collection creation.
const ALLOWED_ENTITY_TYPES = new Set(ALL_USER_ENTITY_TYPES);
router.use('/:type', (req, res, next) => {
  if (!ALLOWED_ENTITY_TYPES.has(req.params.type)) {
    return res.status(403).json({ error: 'Access to this entity type is not permitted' });
  }
  next();
});

router.use('/:type', requireModuleForType);

// Plan 549: requests and bookings are read here, written only by their own routers (server/routes/requests.js, bookings.js).
const ROUTER_WRITES = new Set(ROUTER_WRITE_TYPES);
router.param('type', (req, res, next, type) => {
  if (req.method !== 'GET' && ROUTER_WRITES.has(type)) return res.status(405).json({ error: 'USE_ROUTER' });
  next();
});

/** Plan 549: a read of requests first expires the business's stale ones (lazy, no timer). Plan 558: requests and bookings reads also run the retention sweep. */
async function expireRequestsOnRead(req, res, next) {
  try {
    const businessId = req.user?.businessId;
    if (req.params.type === 'requests' && businessId) await expireDue(mongoose.connection.db, businessId, Date.now());
    // Plan 558: the lazy retention sweep, for the caller's own business only (throttled to once per 24 hours).
    if ((req.params.type === 'requests' || req.params.type === 'bookings') && businessId) await purgeRetained(mongoose.connection.db, businessId, Date.now());
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Returns the native MongoDB collection for the given entity type.
 * Each entity type (products, recipes, etc.) gets its own collection.
 * Documents are stored flat — no entityType wrapper, no data wrapper.
 */
function col(type) {
  return mongoose.connection.db.collection(type);
}

/** Plan 407: collections whose delete is the soft-delete stamp (Trash). */
const SOFT_DELETE = new Set(SOFT_DELETE_TYPES);

function requireSoftDelete(req, res, next) {
  if (!SOFT_DELETE.has(req.params.type)) return res.status(400).json({ error: `Type ${req.params.type} has no Trash` });
  next();
}

// ---------------------------------------------------------------------------
// Plan 321 Phase 3 — taxonomyTerms (one doc per category/label/unit/... term).
// Read live as master ∪ own: master terms are shared, a user's own docs hold only
// the terms they added. Only an admin edits shared terms (Human, 2026-10-05): POST
// with `shared: true` creates one, PUT/DELETE by id reach master terms for admins.
// Terms are not cloneable, so they carry no clone-lineage fields (see LINEAGE below).
// ---------------------------------------------------------------------------
const TAXONOMY = 'taxonomyTerms';
const MASTER = '__master__';

/** businessId filter for writes to a term (plan 425): own business's terms, plus master's for a platform admin. */
function termWriteOwner(req) {
  const { businessId } = scopeFilter(req);
  return isPlatformAdmin(req) ? { businessId: { $in: [businessId, MASTER] } } : { businessId };
}

/** Businesses whose documents a term's key reaches: everyone for a shared term, else its own business. */
const termScope = term => (term.businessId === MASTER ? { $exists: true } : term.businessId);

const EVENTS = 'menuEvents';
const CLIENTS = 'clients';
const PROFILES = 'frontDeskProfiles';
const PROFILE_EXISTS = { error: 'PROFILE_EXISTS' };
// Plan 724: the dish analysis store.
const DISH_MONTHS = 'dishSalesMonths';
const DISH_ALIASES = 'dishSalesAliases';
const STOCK_AREAS = 'stockAreas';
const MONTH_CLOSED = { error: 'MONTH_CLOSED', messageKey: 'dish_month_closed' };
const MONTH_EXISTS = { error: 'MONTH_EXISTS', messageKey: 'dish_month_exists' };
const ALIAS_EXISTS = { error: 'ALIAS_EXISTS', messageKey: 'dish_alias_exists' };
/** Plan 724: the 409 body an E11000 on a dish month or alias answers; null for other types. */
const dishDuplicate = type => (type === DISH_MONTHS ? MONTH_EXISTS : type === DISH_ALIASES ? ALIAS_EXISTS : null);

/** Plan 724: body without the month or alias fields only the server writes. */
function withoutServerDishFields(type, body) {
  const fields = type === DISH_MONTHS ? DISH_MONTH_SERVER_FIELDS : type === DISH_ALIASES ? DISH_ALIAS_SERVER_FIELDS : null;
  if (!fields) return body;
  const copy = { ...body };
  for (const key of fields) delete copy[key];
  return copy;
}

const SLUG_TAKEN = { error: 'SLUG_TAKEN', messageKey: 'fd_slug_taken' };

/**
 * Plan 771: the types whose docs carry clone lineage (`_masterId`, `_userModified`) — the `cloneable` ones of
 * constants/collections.js. A non-cloneable type's strict schema rejects both fields.
 */
const LINEAGE = new Set(CLONEABLE_TYPES);

/** Plan 512: the Mongo projection that trims a staff member's read of `type`; `undefined` for everyone else. */
const readProjection = (req, type) => {
  const trimmed = (req.user?.businessRole === 'staff' ? staffProjection(type) : null) || undefined;
  // Plan 548: the business-routing WhatsApp id never leaves the server, for any caller.
  return type === PROFILES ? { ...trimmed, 'whatsapp.phoneNumberId': 0 } : trimmed;
};

/** Plan 917 (ADR 0038): what this caller may read of a stored document (or list); staff never get the money fields. */
const forReader = (req, type, docOrDocs) => hideMoneyFromStaff(req.user, type, docOrDocs);

/**
 * Plan 512 / 544: a client's `phoneNormalized` is always the digits of its `phone` and its `phoneKey` the match key
 * derived from them (R-01); client-sent values are ignored.
 */
function withPhoneNormalized(doc) {
  const digits = normalizePhone(doc.phone ?? '');
  return { ...doc, phoneNormalized: digits, phoneKey: phoneKey(digits) };
}

/** Plan 544: `body` without the client fields only the server writes (CLIENT_SERVER_FIELDS). */
function withoutServerClientFields(body) {
  const copy = { ...body };
  for (const key of CLIENT_SERVER_FIELDS) delete copy[key];
  return copy;
}

/** Plan 548: `body` without the profile fields only the server writes (PROFILE_SERVER_FIELDS). */
function withoutServerProfileFields(body) {
  const copy = { ...body };
  for (const key of PROFILE_SERVER_FIELDS) delete copy[key];
  return copy;
}

/** Plan 882: a menu import keeps `sourceFileId` only for a `menu` file of the caller's business; any other value is dropped. */
async function withLinkedMenuFile(req, type, body) {
  if (type !== 'menuImports' || !('sourceFileId' in body)) return body;
  const { sourceFileId, ...rest } = body;
  const linked = await linkSourceFile(req, sourceFileId, ['menu']);
  return linked ? { ...rest, sourceFileId: linked } : rest;
}

/** Plans 427, 918: permission action for writing a doc; a taxonomy term of any kind is owner-only. */
const writeAction = (type, fallback) => (type === TAXONOMY ? 'editTaxonomy' : fallback);

/** Plan 427: may this caller delete `doc`? Sends the 403 and returns false when not. System collections are exempt. */
function authorizeDelete(req, res, type, doc) {
  if (SYSTEM_TYPES.includes(type)) return true;
  return assertCan(req, res, writeAction(type, 'delete'), { type, doc });
}

/**
 * Plan 427: may this caller change `current` into `merged`? `edit` on the stored doc, plus `editMoney`
 * when a money field differs. Sends the 403 and returns false when not.
 */
function authorizeEdit(req, res, type, current, merged) {
  if (SYSTEM_TYPES.includes(type)) return true;
  if (!assertCan(req, res, writeAction(type, 'edit'), { type, doc: current })) return false;
  if (moneyFieldsChanged(type, current, merged)) return assertCan(req, res, 'editMoney', { type, doc: current });
  return true;
}

/**
 * Plan 427: extra Trash filter by role. Owner: whole Trash. Staff: only items they created, and nothing of an
 * owner-only type (plan 918). Anything else is refused (403 sent, `null` returned).
 */
function trashOwnerFilter(req, res, type) {
  const role = req.user?.businessRole;
  if (role === 'owner' || role === 'consultant') return {};
  if (role === 'staff' && !OWNER_ONLY_TYPES.has(type)) return { createdBy: req.user.userId };
  assertCan(req, res, 'delete', { type });
  return null;
}

/** Splits a TERM_REFERENCES path: `labels[]` -> { field: 'labels', isList: true }. */
const refPath = p => ({ field: p.replace(/\[\]$/, ''), isList: p.endsWith('[]') });

/**
 * Documents in the term's scope that still use its key (TERM_REFERENCES), up to `limit`.
 * Deleting a used term is blocked (Human, 2026-10-05) so no document is left pointing at a
 * key that no longer exists.
 */
async function findTermReferences(term, limit = 5) {
  const refs = [];
  for (const [type, paths] of Object.entries(TERM_REFERENCES[term.kind] ?? {})) {
    if (!paths.length || refs.length >= limit) continue;
    const docs = await col(type)
      .find(
        { businessId: termScope(term), ...LIVE, $or: paths.map(p => ({ [refPath(p).field]: term.key })) },
        { projection: { nameHebrew: 1, name: 1, businessId: 1 } }
      )
      .limit(limit - refs.length)
      .toArray();
    for (const d of docs) refs.push({ type, _id: d._id, name: d.nameHebrew ?? d.name ?? d._id, businessId: d.businessId });
  }
  return refs;
}

/**
 * Renames `term.key` -> `newKey` in every document of the term's scope (TERM_REFERENCES), so
 * re-keying never strands a document on the old key. Paths: `a[]` = array of keys, `a` = one
 * key, `a.b` / `a.b.c` = one key inside (nested) arrays of objects.
 */
async function renameTermEverywhere(term, newKey) {
  for (const [type, paths] of Object.entries(TERM_REFERENCES[term.kind] ?? {})) {
    for (const p of paths) {
      const { field, isList } = refPath(p);
      const filter = { businessId: termScope(term), [field]: term.key };
      const parts = field.split('.');
      if (isList) {
        await col(type).updateMany(filter, { $set: { [`${field}.$[k]`]: newKey } }, { arrayFilters: [{ k: term.key }] });
      } else if (parts.length === 1) {
        await col(type).updateMany(filter, { $set: { [field]: newKey } });
      } else {
        const leaf = parts.pop();
        const target = `${parts.map((s, i) => (i === parts.length - 1 ? `${s}.$[k]` : `${s}.$[]`)).join('.')}.${leaf}`;
        await col(type).updateMany(filter, { $set: { [target]: newKey } }, { arrayFilters: [{ [`k.${leaf}`]: term.key }] });
      }
    }
  }
}

/** 409 body for a term that is still used. */
function termInUse(term, refs) {
  return {
    error: `Term '${term.key}' is still used and cannot be removed`,
    kind: term.kind,
    key: term.key,
    referencedBy: refs,
  };
}

/** A user may not add or re-key an own term onto a key master already has for that kind. */
// Plans 475, 697: the messageKey a 409 "already exists for everyone" carries, so the client can name the clash.
const MASTER_CLASH_MESSAGE = { unit: 'unit_name_taken', logisticsItem: 'logistics_question_shared_taken' };
const masterClashKey = kind => (MASTER_CLASH_MESSAGE[kind] ? { messageKey: MASTER_CLASH_MESSAGE[kind] } : {});

async function masterHasTerm(kind, key) {
  return Boolean(await col(TAXONOMY).findOne({ businessId: MASTER, kind, key }, { projection: { _id: 1 } }));
}

// ---------------------------------------------------------------------------
// GET /api/v1/data/:type
// Authenticated → returns the user's own documents.
// Anonymous (no token) → returns __master__ documents (shared/public data).
// Optional ?filterEntityType=&filterEntityId= narrow the find (e.g. VERSION_HISTORY).
// ---------------------------------------------------------------------------
router.get('/:type', optionalToken, expireRequestsOnRead, async (req, res) => {
  // 1c perf instrumentation — a `debug` event (LOG_LEVEL=debug; the default outside
  // production). JSON.stringify-ing the response purely to measure its size is real CPU on
  // a 0.1-shared-CPU Render instance, so it only runs when debug is enabled.
  const perfLog = req.log.isLevelEnabled('debug');
  try {
    // Was capped at 500 (max 1000) — safe when no account had more than a few hundred
    // docs per collection. The legacy FoodComposer import (plan 300) pushed real
    // accounts past that (products/recipes/dishes now run 1,000-1,500+ docs
    // for an imported account), and the client never sends ?limit= for a full-collection
    // load — so every list fetch was silently truncated, not just for the importing user.
    // Raised well above current real-world collection sizes; still bounded (not
    // unlimited) to keep a ceiling on worst-case response size/memory for a single
    // request. gzip compression (see index.js) keeps the wire cost of a large response
    // low. Proper server-side search/pagination (so full-collection loads aren't needed
    // at all for most UI) is tracked separately — see plan 301.
    const limit = Math.min(parseInt(req.query.limit) || 20000, 20000);
    const skip = parseInt(req.query.skip) || 0;
    const filter = { ...readScope(req, req.params.type), ...LIVE };
    if (req.query.filterEntityType) {
      filter.entityType = String(req.query.filterEntityType);
    }
    if (req.query.filterEntityId) {
      filter.entityId = String(req.query.filterEntityId);
    }
    const findStart = perfLog ? Date.now() : 0;
    const docs = await col(req.params.type)
      .find(await withEventVisibility(req, req.params.type, filter), { projection: readProjection(req, req.params.type) })
      .skip(skip)
      .limit(limit)
      .toArray();
    if (perfLog) {
      const mongoMs = Date.now() - findStart;
      const serializeStart = Date.now();
      // Pre-compression byte count — what actually went over the wire before
      // compression() shrinks it is invisible to the response's content-length.
      const bytes = Buffer.byteLength(JSON.stringify(docs));
      const serializeMs = Date.now() - serializeStart;
      req.log.debug({ event: 'data.query.perf', type: req.params.type, docs: docs.length, bytes, mongoMs, serializeMs });
    }
    res.json(forReader(req, req.params.type, docs));
  } catch (err) {
    req.log.error({ err, event: 'data.query.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// Lean field projection per searchable type — only what the typeahead components
// actually render/consume (ingredient-search.component.ts, recipe-book-list.component.ts's
// filteredProductsForIngredientSearch_) rides along; not the full document. See plan 301.
const SEARCH_PROJECTIONS = {
  products: { _id: 1, nameHebrew: 1, baseUnit: 1, purchaseOptions: 1 },
  recipes: { _id: 1, nameHebrew: 1, yieldUnit: 1 },
  dishes: { _id: 1, nameHebrew: 1, yieldUnit: 1 },
};

/** Escapes regex metacharacters so a raw query is safe to anchor into a RegExp. */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---------------------------------------------------------------------------
// GET /api/v1/data/:type/search?q=&limit=
// Case-insensitive prefix match on nameHebrew, restricted to SEARCHABLE_ENTITY_TYPES
// and returning only the lean projection above — the point is a tiny response
// regardless of collection size (plan 301, Milestone 1). Must be registered before
// GET /:type/:id so "search" is never swallowed as an :id.
// Mirrors filterOptionsByStartsWith's client-side semantics: Hebrew queries have no
// case, so a plain (case-sensitive) anchored regex stays index-friendly; a Latin query
// adds the 'i' flag for case-insensitive matching (Mongo can't use the index for that
// case, but Latin queries are the rare path here).
// ---------------------------------------------------------------------------
router.get('/:type/search', optionalToken, async (req, res) => {
  try {
    if (!SEARCHABLE_ENTITY_TYPES.includes(req.params.type)) {
      return res.status(403).json({ error: 'Search is not available for this entity type' });
    }
    const q = String(req.query.q || '').trim();
    if (!q) return res.json([]);

    const limit = Math.min(Math.max(parseInt(req.query.limit) || 25, 1), 50);
    const isLatin = /[a-zA-Z]/.test(q);
    const regex = new RegExp('^' + escapeRegex(q), isLatin ? 'i' : '');

    const docs = await col(req.params.type)
      .find(
        { ...scopeFilter(req), ...LIVE, nameHebrew: regex },
        { projection: SEARCH_PROJECTIONS[req.params.type] }
      )
      .limit(limit)
      .toArray();
    res.json(forReader(req, req.params.type, docs));
  } catch (err) {
    req.log.error({ err, event: 'data.search.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/data/:type/count?filter=lowStock|unapproved
// Lightweight count so dashboard stats don't need the full collection loaded
// (plan 301, Milestone 3). Mirrors kitchen-state.service.ts's lowStockProducts_
// (minStockLevel > 0) and dashboard-overview.component.ts's unapprovedCount_
// (isApproved !== true) filters exactly, so a future client switch-over can't drift.
// Must be registered before GET /:type/:id so "count" is never swallowed as an :id.
// ---------------------------------------------------------------------------
router.get('/:type/count', optionalToken, async (req, res) => {
  try {
    const filter = { ...scopeFilter(req), ...LIVE };
    const filterName = req.query.filter;
    if (filterName === 'lowStock') {
      if (req.params.type !== 'products') {
        return res.status(400).json({ error: 'filter=lowStock is only valid for products' });
      }
      filter.minStockLevel = { $gt: 0 };
    } else if (filterName === 'unapproved') {
      if (req.params.type !== 'recipes' && req.params.type !== 'dishes') {
        return res.status(400).json({ error: 'filter=unapproved is only valid for recipes or dishes' });
      }
      filter.isApproved = { $ne: true };
    } else if (filterName) {
      return res.status(400).json({ error: `Unknown filter: ${filterName}` });
    }
    const count = await col(req.params.type).countDocuments(await withEventVisibility(req, req.params.type, filter));
    res.json({ count });
  } catch (err) {
    req.log.error({ err, event: 'data.count.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/data/DICTIONARY_OVERRIDES/global
// Plan 322 M4 — see the matching PUT route further below for the full comment.
// Defined here, BEFORE the generic `GET /:type/:id` below, which would otherwise
// treat "global" as an :id and swallow this route (Express matches top-to-bottom).
// ---------------------------------------------------------------------------
router.get('/DICTIONARY_OVERRIDES/global', verifyToken, async (req, res) => {
  try {
    const doc = await col('DICTIONARY_OVERRIDES').findOne({ userId: '__global__' });
    res.json({ items: doc?.items ?? {} });
  } catch (err) {
    req.log.error({ err, event: 'data.dictionary_global_get.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/data/:type/trash — plan 407 (see the Trash block near DELETE below). Registered
// before GET /:type/:id so "trash" is never swallowed as an :id. Purges the caller's (and
// master's) docs deleted more than 30 days ago first, so Trash never shows an expired item.
// ---------------------------------------------------------------------------
router.get('/:type/trash', verifyToken, requireSoftDelete, async (req, res) => {
  try {
    await purgeExpired(mongoose.connection.db, { businessIds: [scopeFilter(req).businessId, MASTER], types: [req.params.type] });
    const docs = await col(req.params.type)
      // Plan 544: a staff member's Trash read is trimmed like any other read (STAFF_READ_FIELDS).
      .find(await withEventVisibility(req, req.params.type, { ...scopeFilter(req), ...IN_TRASH }), { projection: readProjection(req, req.params.type) })
      .sort({ deletedAt: -1 })
      .toArray();
    res.json(forReader(req, req.params.type, docs));
  } catch (err) {
    req.log.error({ err, event: 'data.trash_list.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/:type/trash/restore-all', verifyToken, requireSoftDelete, async (req, res) => {
  try {
    const own = trashOwnerFilter(req, res, req.params.type);
    if (!own) return;
    const trashFilter = { ...scopeFilter(req), ...own, ...IN_TRASH };
    if (req.params.type === 'products') {
      // Plan 485: a trashed product whose name a live product (or one restored before it) now has stays in Trash.
      const trashed = await col('products').find(trashFilter, { projection: { _id: 1, nameHebrew: 1 } }).toArray();
      let restored = 0;
      const skipped = [];
      for (const doc of trashed) {
        if (await findProductNameClash(col('products'), scopeFilter(req), doc.nameHebrew, doc._id)) {
          skipped.push({ _id: doc._id, nameHebrew: doc.nameHebrew });
          continue;
        }
        const r = await col('products').updateOne({ ...trashFilter, _id: doc._id }, { $unset: { deletedAt: '', deletedBy: '' } });
        restored += r.modifiedCount;
      }
      return res.json({ ok: true, restored, skipped });
    }
    if (req.params.type === CLIENTS) {
      // Plan 545: a trashed client whose phone a live client now has stays in Trash.
      const trashed = await col(CLIENTS).find(trashFilter).toArray();
      let restored = 0;
      const skipped = [];
      for (const doc of trashed) {
        // Plan 551: a merged client never comes back (the merge is not undone by restore).
        if (doc.mergedInto) {
          skipped.push({ _id: doc._id, name: doc.name });
          continue;
        }
        if (await findLiveClientByPhoneKey(col(CLIENTS), scopeFilter(req).businessId, doc.phoneKey, doc._id)) {
          skipped.push({ _id: doc._id, name: doc.name });
          continue;
        }
        try {
          const r = await col(CLIENTS).updateOne(
            { ...trashFilter, _id: doc._id },
            { $unset: { deletedAt: '', deletedBy: '' }, ...(doc.phoneKey && !doc.mergedInto && { $set: { liveKey: doc.phoneKey } }) }
          );
          restored += r.modifiedCount;
        } catch (err) {
          if (err.code !== 11000) throw err;
          skipped.push({ _id: doc._id, name: doc.name });
        }
      }
      return res.json({ ok: true, restored, skipped });
    }
    const trashedClientIds = req.params.type === EVENTS
      ? (await col(EVENTS).find(trashFilter, { projection: { clientId: 1 } }).toArray()).map(d => d.clientId)
      : [];
    const result = await col(req.params.type).updateMany(
      trashFilter,
      { $unset: { deletedAt: '', deletedBy: '' } }
    );
    if (req.params.type === EVENTS) await refreshClientEvents(mongoose.connection.db, scopeFilter(req).businessId, trashedClientIds);
    res.json({ ok: true, restored: result.modifiedCount });
  } catch (err) {
    req.log.error({ err, event: 'data.trash_restore_all.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/:type/:id/restore', verifyToken, requireSoftDelete, async (req, res) => {
  try {
    const trashFilter = await withEventVisibility(req, req.params.type, { _id: req.params.id, ...scopeFilter(req), ...IN_TRASH });
    const inTrash = await col(req.params.type).findOne(trashFilter);
    if (!inTrash) return res.status(404).json({ error: `Item ${req.params.id} is not in Trash` });
    if (!authorizeDelete(req, res, req.params.type, inTrash)) return;
    // Plan 485: a product comes back only while no live product has its name.
    if (req.params.type === 'products' && await findProductNameClash(col('products'), scopeFilter(req), inTrash.nameHebrew, inTrash._id)) {
      return res.status(409).json({ ...PRODUCT_NAME_TAKEN, nameHebrew: inTrash.nameHebrew });
    }
    // Plan 545: a client comes back only while no live client has its phone; the restore re-takes the live key.
    const isClient = req.params.type === CLIENTS;
    // Plan 551: a merged client is not restorable.
    if (isClient && inTrash.mergedInto) return res.status(409).json({ error: 'CLIENT_MERGED', messageKey: 'client_merged_restore', mergedInto: inTrash.mergedInto });
    if (isClient && await findLiveClientByPhoneKey(col(CLIENTS), scopeFilter(req).businessId, inTrash.phoneKey, inTrash._id)) {
      return res.status(409).json(PHONE_TAKEN);
    }
    const restored = await col(req.params.type).findOneAndUpdate(
      trashFilter,
      {
        $unset: { deletedAt: '', deletedBy: '' },
        ...(isClient && inTrash.phoneKey && !inTrash.mergedInto && { $set: { liveKey: inTrash.phoneKey } }),
      },
      { returnDocument: 'after' }
    );
    if (!restored) return res.status(404).json({ error: `Item ${req.params.id} is not in Trash` });
    // Plan 913: put back the recipe lines / supplier prices the delete remembered, then forget them.
    if (req.params.type === 'products' && inTrash.removedFromRecipes) {
      await relinkProductLines(mongoose.connection.db, scopeFilter(req), inTrash);
      await col('products').updateOne({ _id: restored._id, businessId: restored.businessId }, { $unset: { removedFromRecipes: '' } });
      delete restored.removedFromRecipes;
    }
    if (req.params.type === 'suppliers' && inTrash.unlinkedFromProducts) {
      await relinkSupplier(mongoose.connection.db, scopeFilter(req).businessId, inTrash);
      await col('suppliers').updateOne({ _id: restored._id, businessId: restored.businessId }, { $unset: { unlinkedFromProducts: '' } });
      delete restored.unlinkedFromProducts;
    }
    if (req.params.type === EVENTS) await refreshClientEvents(mongoose.connection.db, scopeFilter(req).businessId, [restored.clientId]);
    res.json(forReader(req, req.params.type, restored));
  } catch (err) {
    if (err.code === 11000 && req.params.type === CLIENTS) return res.status(409).json(PHONE_TAKEN);
    req.log.error({ err, event: 'data.trash_restore.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/v1/data/:type/:id
// Authenticated → returns one document by _id scoped to the user.
// Anonymous → returns one document by _id from __master__.
// ---------------------------------------------------------------------------
router.get('/:type/:id', optionalToken, expireRequestsOnRead, async (req, res) => {
  try {
    const doc = await col(req.params.type).findOne(await withEventVisibility(req, req.params.type, {
      _id: req.params.id,
      ...readScope(req, req.params.type),
      ...LIVE,
    }), { projection: readProjection(req, req.params.type) });
    if (!doc) {
      return res.status(404).json({ error: `Cannot get, Item ${req.params.id} of type: ${req.params.type} does not exist` });
    }
    res.json(forReader(req, req.params.type, doc));
  } catch (err) {
    req.log.error({ err, event: 'data.get.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/v1/data/:type
// Inserts a new document stamped with the authenticated user's id.
//
// The server always makes the `_id` of a new record (plan 953): a client-sent one is
// dropped, so an id taken by another business and a free id are answered alike.
// Use the `_id` on the returned doc.
// ---------------------------------------------------------------------------
router.post('/:type', verifyToken, async (req, res) => {
  try {
    const entityType = req.params.type;
    const { _id: _i, userId: _u, businessId: _b, createdBy: _cb, _masterId: _m, _userModified: _um, ...body } = req.body;
    const _id = makeId();
    // Taxonomy terms: `shared: true` (admin only) creates a master term instead of an own one.
    let shared = false;
    let safeEntity = body;
    if (entityType === TAXONOMY) ({ shared = false, ...safeEntity } = body);
    // Plan 544: a client never sets its own match key, kinds, counters, consent history or do-not-contact flag.
    if (entityType === CLIENTS) safeEntity = withoutServerClientFields(safeEntity);
    // Plan 548: a client never sets a profile's status or WhatsApp routing; every profile starts as a draft.
    if (entityType === PROFILES) safeEntity = withoutServerProfileFields(safeEntity);
    // Plan 724: a client never sets a month's close fields or an alias's counters; the alias key is the normalised name.
    safeEntity = withoutServerDishFields(entityType, safeEntity);
    if (entityType === DISH_ALIASES) safeEntity = { ...safeEntity, nameKey: normalizeProductName(safeEntity.name), hits: 0 };
    // Plan 557: only the platform admin raises the assistant level; a new profile starts at 0.
    if (entityType === PROFILES && safeEntity.assistant && typeof safeEntity.assistant === 'object') {
      safeEntity = { ...safeEntity, assistant: { ...safeEntity.assistant, level: 0 } };
    }
    safeEntity = await withLinkedMenuFile(req, entityType, safeEntity);
    if (shared && !isPlatformAdmin(req)) return res.status(403).json({ error: 'Only an admin can add a shared term' });
    // Plan 427: permission before any write; a staff member's new doc is saved without money fields.
    if (!SYSTEM_TYPES.includes(entityType)) {
      // A shared term is a master document: only the platform admin gets here with one, whatever his role in the business.
      const ctx = { type: entityType, ...(shared && { doc: { businessId: MASTER_BUSINESS_ID } }) };
      if (!assertCan(req, res, writeAction(entityType, 'create'), ctx)) return;
      if (req.user.businessRole === 'staff') {
        safeEntity = stripMoneyFields(entityType, safeEntity);
        // A supplier source is only valid with its price (product schema), so a stripped source is dropped.
        if (entityType === 'products' && Array.isArray(safeEntity.sources)) {
          safeEntity.sources = safeEntity.sources.filter(src => typeof src?.price === 'number');
        }
      }
    }

    const now = Date.now();
    // Plan 442 / 550: a new event comes from the shared builder (no client stage, history or notes; it starts in "inquiry").
    const doc = stampNew(req, entityType === EVENTS
      ? buildNewEventDoc(safeEntity, {
        actor: actorOf(req),
        businessId: req.user.businessId,
        _id,
        now,
      })
      : {
        ...safeEntity,
        _id,
        userId: shared ? MASTER : req.user.userId,
        ...(LINEAGE.has(entityType) && { _masterId: _id, _userModified: false }),
        ...(hasV2Schema(entityType) && {
          schemaVersion: 2,
          // A restored/re-appended doc keeps its original createdAt; a brand-new one gets now.
          createdAt: typeof safeEntity.createdAt === 'number' ? safeEntity.createdAt : now,
          updatedAt: now,
        }),
      });
    // Plan 424: a shared term belongs to the master catalog, not to the admin's own business.
    if (shared) doc.businessId = MASTER_BUSINESS_ID;
    if (entityType === PROFILES) doc.status = 'draft';
    // Plan 545: a client the owner adds starts with the server-owned defaults.
    if (entityType === CLIENTS) {
      doc.source = typeof doc.source === 'string' && doc.source ? doc.source : 'manual';
      doc.firstSeenAt = now;
      doc.counters = { requests: 0, bookings: 0, events: 0, noShows: 0, conversations: 0 };
    }

    // Plan 512: derived from `phone` just before the schema check (the schema requires the field), never taken from the client.
    const toStore = entityType === CLIENTS ? withPhoneNormalized(doc) : doc;
    const check = checkStoredDoc(entityType, toStore);
    if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues });
    if (toStore !== doc) {
      doc.phoneNormalized = toStore.phoneNormalized;
      doc.phoneKey = toStore.phoneKey;
      // Plan 512 (D14): checkStoredDoc does not store the parsed default, so stamp it for consistent stored clients.
      if (!doc.clientType) doc.clientType = 'private';
    }

    // After validation, so kind/key are known plain strings before they reach a query.
    if (entityType === TAXONOMY && !shared && await masterHasTerm(doc.kind, doc.key)) {
      return res.status(409).json({ error: 'This term already exists for everyone', kind: doc.kind, key: doc.key, ...masterClashKey(doc.kind) });
    }

    // Plan 485: one live product per name in a business.
    if (entityType === 'products' && await findProductNameClash(col('products'), { businessId: doc.businessId }, doc.nameHebrew)) {
      return res.status(409).json({ ...PRODUCT_NAME_TAKEN, nameHebrew: doc.nameHebrew });
    }

    // Plan 545: the same phone is the same client — answer with the existing one and write nothing.
    if (entityType === CLIENTS) {
      const existing = await findLiveClientByPhoneKey(col(CLIENTS), doc.businessId, doc.phoneKey);
      if (existing) return res.status(200).json(existing);
      const { client, created } = await insertClientOrJoin(col(CLIENTS), doc);
      return res.status(created ? 201 : 200).json(client);
    }

    // Plan 548: one live profile per business.
    if (entityType === PROFILES && await col(PROFILES).findOne({ businessId: doc.businessId }, { projection: { _id: 1 } })) {
      return res.status(409).json(PROFILE_EXISTS);
    }

    await col(entityType).insertOne(doc);
    // Plan 844: a hand-typed supplier price leaves a history row; a failure is logged and never changes the answer.
    if (entityType === 'products') await recordManualPrices(mongoose.connection.db, { businessId: doc.businessId, userId: req.user.userId, before: { sources: [] }, after: doc, log: req.log });
    if (entityType === EVENTS) await refreshClientEvents(mongoose.connection.db, doc.businessId, [doc.clientId]);
    // A new shared term covers users' own terms with the same key — fold them into it.
    if (entityType === TAXONOMY && shared) {
      await foldOwnTerms(doc.kind, doc.key);
    }
    res.status(201).json(forReader(req, entityType, doc));
  } catch (err) {
    if (err.code === 11000 && dishDuplicate(req.params.type)) return res.status(409).json(dishDuplicate(req.params.type));
    if (err.code === 11000 && req.params.type === PROFILES) {
      return res.status(409).json(/businessId/.test(err.message) ? PROFILE_EXISTS : SLUG_TAKEN);
    }
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Entity already exists' });
    }
    req.log.error({ err, event: 'data.post.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/v1/data/DICTIONARY_OVERRIDES/global
//
// Plan 322 M4: the shared Hebrew-dictionary override layer every client merges
// in at runtime (dictionary.json base -> this global doc -> the caller's own
// personal DICTIONARY_OVERRIDES doc, read through the normal GET /:type route).
// Stored as a single doc under the reserved pseudo-user '__global__', same
// idiom as '__master__' elsewhere in this file — but unlike '__master__' (a
// signup-time clone template), this doc is read live by every request, so a
// write here reaches every existing user immediately, not just future signups.
// The matching GET is defined earlier, above, next to GET /:type/:id — Express
// route-ordering requires it there (see that route's own comment).
//
// Defined BEFORE the generic `PUT /:type/:id` route below — Express matches
// top-to-bottom, and `/:type/:id` would otherwise treat "global" as the :id.
// ---------------------------------------------------------------------------
router.put('/DICTIONARY_OVERRIDES/global', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    const { key, hebrewLabel } = req.body || {};
    if (typeof key !== 'string' || typeof hebrewLabel !== 'string' || !key.trim() || !hebrewLabel.trim()) {
      return res.status(400).json({ error: 'key and hebrewLabel are required strings' });
    }
    const normalizedKey = key.trim().toLowerCase();
    await col('DICTIONARY_OVERRIDES').updateOne(
      { userId: '__global__' },
      { $set: { [`items.${normalizedKey}`]: hebrewLabel.trim() } },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err, event: 'data.dictionary_global_put.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/v1/data/:type/:id
// Updates one document. Preserves userId, _masterId; sets _userModified: true.
// Strips reserved fields from req.body to prevent userId/master spoofing.
// ---------------------------------------------------------------------------
// Plan 914: a preparation becomes a dish (or back) with the same _id; events that use it follow in the same request.
router.put('/:type/:id/convert', verifyToken, async (req, res) => {
  try {
    const from = req.params.type;
    if (from !== 'recipes' && from !== 'dishes') return res.status(400).json({ error: 'Only recipes and dishes can be converted' });
    const to = from === 'recipes' ? 'dishes' : 'recipes';
    const scope = scopeFilter(req);
    const existing = await col(from).findOne({ _id: req.params.id, ...scope, ...LIVE });
    if (!existing) {
      if (await col(to).findOne({ _id: req.params.id, ...scope, ...LIVE }, { projection: { _id: 1 } })) return res.json({ ok: true, converted: false });
      return res.status(404).json({ error: `Cannot convert, item ${req.params.id} does not exist` });
    }
    if (!authorizeDelete(req, res, from, existing)) return;
    if (!assertCan(req, res, 'create', { type: to })) return;
    await convertRecipeKind(mongoose.connection.db, existing, from, to);
    res.json({ ok: true, converted: true });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'An item with this id already exists in the target collection' });
    req.log.error({ err, event: 'data.convert.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/:type/:id', verifyToken, async (req, res) => {
  try {
    // A2: nameSnapshot enforcement — every linked ingredient must carry a nameSnapshot
    // so the recipe remains readable if the product is later deleted or the DB is reset.
    if (req.params.type === 'recipes' || req.params.type === 'dishes') {
      // A non-array `ingredients` is left to the schema check below (400 Validation failed).
      const ings = Array.isArray(req.body.ingredients) ? req.body.ingredients : [];
      const orphan = ings.find(ing => ing.referenceId && !ing.nameSnapshot);
      if (orphan) {
        return res.status(400).json({
          error: 'Each linked ingredient must have a nameSnapshot',
          referenceId: orphan.referenceId,
        });
      }
    }

    // Destructure reserved fields out of req.body — client must not override them.
    const { userId: _, businessId: _bid, createdBy: _cby, _masterId: __, _userModified: ___, ...safeBody } = req.body;

    const isTerm = req.params.type === TAXONOMY;
    const filter = await withEventVisibility(req, req.params.type, { _id: req.params.id, ...(isTerm ? termWriteOwner(req) : scopeFilter(req)), ...LIVE });
    const stamps = {
      ...(hasV2Schema(req.params.type) && { schemaVersion: 2, updatedAt: Date.now() }),
      ...(LINEAGE.has(req.params.type) && { _userModified: true }),
    };
    // createdAt is server-owned: a client PUT never rewrites it.
    const { createdAt: _ca, ...clientUpdatable } = safeBody;
    // Plan 442: stage, history, closedAt and notes survive a client PUT unchanged (the events router owns them).
    let updatable = req.params.type === EVENTS ? withoutServerEventFields(clientUpdatable) : clientUpdatable;
    // Plan 544: the server-owned client fields survive a client PUT unchanged (`merged` keeps the stored values).
    if (req.params.type === CLIENTS) updatable = withoutServerClientFields(updatable);
    // Plan 548: the stored `status` and `whatsapp` survive a client PUT unchanged.
    if (req.params.type === PROFILES) updatable = withoutServerProfileFields(updatable);
    // Plan 724: stored close fields and alias counters survive a client PUT; the alias key follows a changed name.
    updatable = withoutServerDishFields(req.params.type, updatable);
    if (req.params.type === DISH_ALIASES && typeof updatable.name === 'string') {
      updatable = { ...updatable, nameKey: normalizeProductName(updatable.name) };
    }
    updatable = await withLinkedMenuFile(req, req.params.type, updatable);
    let rekeyed = null;
    let storedBefore = null;
    let previousEventClientId;
    // Plan 403: stored keys holding a stale `null` that this request didn't send. The schema
    // rejects null on optional keys, and a PUT validates the merge over the stored doc, so one
    // legacy null blocked every save of that doc. They are left out of the validated doc and
    // $unset in the same write. A null the client sends is still validated (and rejected).
    let staleNulls = [];
    // Plan 863: `cadence: null` on a storage area means "when needed": the stored rhythm is removed.
    const clearsCadence = req.params.type === STOCK_AREAS && updatable.cadence === null;
    if (clearsCadence) {
      const { cadence: _cadence, ...rest } = updatable;
      updatable = rest;
    }
    if (hasV2Schema(req.params.type)) {
      const current = await col(req.params.type).findOne(filter);
      if (!current) {
        return res.status(404).json({ error: `Cannot update, item ${req.params.id} does not exist` });
      }
      // Plan 724: a closed month is frozen.
      if (req.params.type === DISH_MONTHS && current.closedAt) return res.status(409).json(MONTH_CLOSED);
      // Plan 917: staff were never sent the money; put the stored values back before the money check and the write.
      if (req.user.businessRole === 'staff') updatable = restoreHiddenMoney(req.params.type, current, updatable);
      if (isTerm && updatable.kind !== undefined && updatable.kind !== current.kind) {
        return res.status(400).json({ error: "A term's kind cannot change" });
      }
      // Plan 446: a frozen planning snapshot survives a client save unchanged.
      if (req.params.type === EVENTS) updatable = withSavedSnapshot(updatable, current);
      // Plan 557: the stored assistant level survives a client PUT (adminHistory is already dropped above).
      if (req.params.type === PROFILES && updatable.assistant && typeof updatable.assistant === 'object') {
        updatable = { ...updatable, assistant: { ...updatable.assistant, level: current.assistant?.level ?? 0 } };
      }
      staleNulls = Object.keys(current).filter(k => current[k] === null && !(k in updatable));
      if (clearsCadence && current.cadence !== undefined) staleNulls.push('cadence');
      // Plan 883: a dish save that sends its cost source is the whole source; stored fields of another source go.
      if (req.params.type === 'menuDishes' && updatable.costSource !== undefined) {
        for (const k of DISH_SOURCE_FIELDS) {
          if (k in current && !(k in updatable) && !staleNulls.includes(k)) staleNulls.push(k);
        }
      }
      let merged = { ...current, ...updatable, ...stamps };
      for (const k of staleNulls) delete merged[k];
      // Plan 512 / 544: re-derived from the merged phone on every client write; a client-sent value is ignored.
      if (req.params.type === CLIENTS) {
        merged = withPhoneNormalized(merged);
        updatable = { ...updatable, phoneNormalized: merged.phoneNormalized, phoneKey: merged.phoneKey };
      }
      if (!authorizeEdit(req, res, req.params.type, current, merged)) return;
      storedBefore = current;
      const check = checkStoredDoc(req.params.type, merged);
      if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues });
      if (req.params.type === EVENTS) previousEventClientId = current.clientId;
      if (req.params.type === CLIENTS && !current.mergedInto) {
        // Plan 545: a phone change that would make a second live client is refused; the live key follows the phone.
        const taken = () => findLiveClientByPhoneKey(col(CLIENTS), current.businessId, merged.phoneKey, current._id);
        if (merged.phoneKey !== current.phoneKey) {
          if (await taken()) return res.status(409).json(PHONE_TAKEN);
          updatable = { ...updatable, liveKey: merged.phoneKey };
        } else if (!current.liveKey && merged.phoneKey && !(await taken())) {
          // Lazy fill for a client made before plan 545 (an old twin keeps no key rather than blocking its own edits).
          updatable = { ...updatable, liveKey: merged.phoneKey };
        }
      }
      // Plan 485: renaming a product to a name another live product of the business has is refused.
      // Keeping the saved name is always allowed (old twins must not block price or unit saves).
      if (req.params.type === 'products' && isRename(current.nameHebrew, merged.nameHebrew)
        && await findProductNameClash(col('products'), { businessId: current.businessId }, merged.nameHebrew, current._id)) {
        return res.status(409).json({ ...PRODUCT_NAME_TAKEN, nameHebrew: merged.nameHebrew });
      }
      // After validation, so the new key is a known plain string before it reaches a query.
      if (isTerm && updatable.key !== undefined && updatable.key !== current.key) {
        // Plan 475: units name a same-business clash with a message the chef can read (plan 697: the master clash uses MASTER_CLASH_MESSAGE).
        const clashKey = current.kind === 'unit' ? { messageKey: 'unit_name_taken' } : {};
        if (current.businessId !== MASTER && await masterHasTerm(current.kind, updatable.key)) {
          return res.status(409).json({ error: 'This term already exists for everyone', kind: current.kind, key: updatable.key, ...masterClashKey(current.kind) });
        }
        // Plan 475: a clash with another term of the same business is refused before anything is written.
        const sameScope = await col(TAXONOMY).findOne(
          { businessId: current.businessId, kind: current.kind, key: updatable.key, _id: { $ne: current._id } },
          { projection: { _id: 1 } }
        );
        if (sameScope) {
          return res.status(409).json({ error: 'TERM_KEY_TAKEN', kind: current.kind, key: updatable.key, ...clashKey });
        }
        rekeyed = current;
      }
    } else if (!SYSTEM_TYPES.includes(req.params.type)) {
      // Types without a v2 schema skip the merge above; the permission check still needs the stored doc.
      const current = await col(req.params.type).findOne(filter);
      if (current && req.user.businessRole === 'staff') updatable = restoreHiddenMoney(req.params.type, current, updatable);
      if (current && !authorizeEdit(req, res, req.params.type, current, { ...current, ...updatable })) return;
    }

    const result = await col(req.params.type).findOneAndUpdate(
      filter,
      {
        $set: { ...updatable, ...stamps },
        ...(staleNulls.length && { $unset: Object.fromEntries(staleNulls.map(k => [k, ''])) }),
      },
      { returnDocument: 'after' }
    );
    if (!result) {
      return res.status(404).json({ error: `Cannot update, item ${req.params.id} does not exist` });
    }
    // Plan 844: a hand-typed supplier price leaves a history row; a failure is logged and never changes the answer.
    if (req.params.type === 'products' && storedBefore) await recordManualPrices(mongoose.connection.db, { businessId: result.businessId, userId: req.user.userId, before: storedBefore, after: result, log: req.log });
    // Re-keyed term: carry the new key into every document that used the old one (the
    // owner's own, or everyone's for a shared term), and fold users' own same-key terms.
    if (rekeyed) {
      await renameTermEverywhere(rekeyed, result.key);
      if (rekeyed.businessId === MASTER) {
        await foldOwnTerms(result.kind, result.key);
      }
    }
    if (req.params.type === EVENTS) {
      await refreshClientEvents(mongoose.connection.db, result.businessId, [previousEventClientId, result.clientId]);
    }
    // Plan 548: the WhatsApp routing id is not sent back either.
    if (req.params.type === PROFILES && result.whatsapp) delete result.whatsapp.phoneNumberId;
    res.json(forReader(req, req.params.type, result));
  } catch (err) {
    if (err.code === 11000 && req.params.type === CLIENTS) return res.status(409).json(PHONE_TAKEN);
    if (err.code === 11000 && dishDuplicate(req.params.type)) return res.status(409).json(dishDuplicate(req.params.type));
    if (err.code === 11000 && req.params.type === PROFILES) return res.status(409).json(SLUG_TAKEN);
    if (err.code === 11000) return res.status(409).json({ error: 'Entity already exists' });
    req.log.error({ err, event: 'data.put.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/v1/data/:type/:id/push-to-master
//
// Pushes the calling user's own saved copy onto its linked __master__
// document, then bumps the master version so every other user picks it up on
// next login/refresh via syncMasterToUser.
//
// DELIBERATELY OPEN TO ANY SIGNED-IN USER. An automated security review flags
// this as privilege escalation, and it is: any authenticated account can
// rewrite the shared catalogue for everyone. The Human has accepted that
// explicitly for the current single-operator development phase, on condition
// the UI always confirms "this changes it for everybody" before calling it.
// To lock it down later, uncomment the guard below — that is the whole change.
//
//   if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' })
//
// ---------------------------------------------------------------------------

// Only entities that are actually cloned from master can be pushed back to it.
// Without this, :type is attacker-controlled and reaches col() unchecked.
const PUSHABLE_TYPES = new Set(['recipes', 'dishes', 'products', 'suppliers', 'equipment']);

// Plan 322 M9: pushes one doc to __master__, recursively pushing along any
// referenced recipes/dishes/products ingredient that has never
// itself been pushed — otherwise a recipe pushed to everyone could arrive
// for other users with an ingredient row pointing at a referenceId that only
// ever existed in the pushing user's own account (a brand-new product they
// never separately pushed). `visited` guards against a circular sub-recipe
// reference recursing forever; a doc already in it is left as-is rather than
// re-pushed. Returns the resolved __master__ _id, or null if the doc isn't
// the caller's own (or doesn't exist) — callers treat null as "leave as-is".
class MasterNameTakenError extends Error {
  constructor(name) {
    super(`The shared library already has an item named "${name}"`);
    this.nameHebrew = name;
  }
}

// Plan 649: a pushed product's source points at a supplier the shared catalog does not have (another business's, or none).
class BadSupplierRefError extends Error {
  constructor(supplierId) {
    super(`Supplier ${supplierId} is not a supplier of this business`);
    this.supplierId = supplierId;
  }
}

/**
 * Plan 649: a business supplier id → the master supplier id. A supplier with no master copy is pushed first;
 * an id that is already a master supplier stays; an id that is neither the business's nor master's throws.
 */
async function toMasterSupplierId(supplierId, businessId, visited, pusherId) {
  if (typeof supplierId !== 'string') throw new BadSupplierRefError(String(supplierId));
  const own = await col('suppliers').findOne({ _id: supplierId, businessId }, { projection: { _masterId: 1, _id: 1 } });
  if (!own) {
    const shared = await col('suppliers').findOne({ _id: supplierId, businessId: MASTER_BUSINESS_ID, ...LIVE }, { projection: { _id: 1 } });
    if (shared) return supplierId;
    throw new BadSupplierRefError(supplierId);
  }
  if (typeof own._masterId === 'string' && own._masterId !== own._id) return own._masterId;
  const pushed = await pushDocToMasterRecursive('suppliers', own._id, businessId, visited, pusherId);
  if (!pushed) throw new BadSupplierRefError(supplierId);
  return pushed;
}

async function pushDocToMasterRecursive(type, id, businessId, visited, pusherId) {
  const key = `${type}:${id}`;
  if (visited.has(key)) return null;
  visited.add(key);

  const existing = await col(type).findOne({ _id: id, businessId, ...LIVE });
  if (!existing) return null;
  if (typeof existing._masterId !== 'string') return null;

  // Only recipes/dishes have ingredients. Writing the field onto a product/supplier/equipment
  // master copy made the strict v2 schema reject every later PUT on it and on all its clones.
  const hasIngredients = type === 'recipes' || type === 'dishes';
  const sourceIngredients = hasIngredients && Array.isArray(existing.ingredients) ? existing.ingredients : [];
  const repointed = await Promise.all(
    sourceIngredients.map(async (ing) => {
      if (typeof ing.referenceId !== 'string' || !ing.referenceId) return ing;
      const lookupTypes = ing.type === 'recipe' ? ['recipes', 'dishes'] : ['products'];
      for (const t of lookupTypes) {
        const ref = await col(t).findOne(
          { _id: ing.referenceId, businessId },
          { projection: { _masterId: 1, _id: 1 } }
        );
        if (!ref) continue;
        if (typeof ref._masterId === 'string' && ref._masterId !== ref._id) {
          // Already linked to a real, previously-pushed master doc.
          return { ...ing, referenceId: ref._masterId };
        }
        // Never pushed (self-linked or missing _masterId) — push it now so the
        // master copy doesn't end up with a referenceId nobody else can resolve.
        const pushedId = await pushDocToMasterRecursive(t, ref._id, businessId, visited, pusherId);
        return { ...ing, referenceId: pushedId ?? ing.referenceId };
      }
      return ing;
    })
  );
  // Plan 536: a line's supplier id belongs to one business; it never reaches the shared catalog.
  const ingredients = repointed.map(({ supplierId: _s, ...rest }) => rest);

  // Plan 649: the shared product carries shared suppliers only. Checked before anything is written.
  let masterSources = null;
  if (type === 'products' && Array.isArray(existing.sources)) {
    masterSources = [];
    for (const src of existing.sources) {
      masterSources.push(src && src.supplierId ? { ...src, supplierId: await toMasterSupplierId(src.supplierId, businessId, visited, pusherId) } : src);
    }
  }

  // Per-user state never reaches the shared copy (plan 407): the owner's favorite mark and delete stamps.
  // Plan 885: nor does the link to a file of this business.
  const { userId: _u, businessId: _bz, createdBy: _cz, _masterId: _m, _userModified: _um, _id: _i, favorite: _f, deletedAt: _da, deletedBy: _db, purgedAt: _pa, sourceFileId: _sf, ...safeBody } = existing;
  const ingredientsField = { ...(hasIngredients ? { ingredients } : {}), ...(masterSources ? { sources: masterSources } : {}) };
  // 2026-09-30 fix (take 2): every new doc self-links (_masterId = its own _id, see POST
  // above). A naive upsert with that same _id fails — `_id` is uniquely indexed across the
  // WHOLE collection regardless of userId, and that exact _id is already taken by the
  // caller's own document. The first push for a self-linked doc must INSERT the master copy
  // under a FRESH _id, then re-point the caller's own _masterId at it (same shape a
  // clone-at-signup doc already has: _id and _masterId differing, _masterId pointing at the
  // real shared document). Only a doc that was already itself cloned FROM an existing master
  // item (_masterId !== _id) can go straight to update.
  const isFirstPush = existing._masterId === existing._id;
  let resolvedMasterId = existing._masterId;
  if (isFirstPush) {
    // Plan 379: master must never hold two docs under one name — every user gets a clone of
    // each, and recipes/dishes share one name namespace, so a duplicate blocks saving either.
    const name = typeof existing.nameHebrew === 'string' ? existing.nameHebrew.trim() : '';
    if (name) {
      const namespace = hasIngredients ? ['recipes', 'dishes'] : [type];
      for (const t of namespace) {
        // Plan 485: products compare by the one name rule (spaces / case), not the exact text.
        const twin = t === 'products'
          ? await findProductNameClash(col(t), { businessId: MASTER_BUSINESS_ID }, name)
          : await col(t).findOne({ businessId: MASTER_BUSINESS_ID, nameHebrew: name, ...LIVE }, { projection: { _id: 1 } });
        if (twin) throw new MasterNameTakenError(name);
      }
    }
    resolvedMasterId = makeId();
    await col(type).insertOne({
      ...safeBody,
      ...ingredientsField,
      _id: resolvedMasterId,
      userId: '__master__',
      businessId: MASTER_BUSINESS_ID,
      createdBy: pusherId,
      _masterId: resolvedMasterId,
      _userModified: false
    });
  } else {
    const result = await col(type).updateOne(
      { _id: resolvedMasterId, businessId: MASTER_BUSINESS_ID, ...LIVE },
      { $set: { ...safeBody, ...ingredientsField } }
    );
    if (result.matchedCount === 0) return null;
  }

  // Re-point the caller's own doc at the (possibly newly-created) master _id and clear
  // _userModified. A normal PUT sets _userModified true, and sync-master's Rule 3 then skips
  // that clone forever — so without this the user would publish their change to everyone and
  // simultaneously opt themselves out of every future master update. Their copy already
  // matches master, so letting Rule 2 manage it again is both safe and correct.
  await col(type).updateOne({ _id: id, businessId }, { $set: { _masterId: resolvedMasterId, _userModified: false } });

  return resolvedMasterId;
}

router.put('/:type/:id/push-to-master', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    if (!PUSHABLE_TYPES.has(req.params.type)) {
      return res.status(400).json({ error: `Type ${req.params.type} cannot be pushed to master` });
    }
    // _masterId / referenceId are read back out of Mongo, but they originally
    // entered through a client-supplied body (POST's `_id`, PUT's `ingredients`),
    // neither of which type-checks them. An object like { $ne: null } stored there
    // earlier would become a query *operator* rather than a value below — so
    // require plain strings before using either one in a selector. Checked once
    // up front here (pushDocToMasterRecursive re-checks internally too, for the
    // recursive calls it makes on referenced products/sub-recipes).
    const preCheck = await col(req.params.type).findOne(
      { _id: req.params.id, ...scopeFilter(req), ...LIVE },
      { projection: { _masterId: 1 } }
    );
    if (!preCheck) {
      return res.status(404).json({ error: `Cannot push, item ${req.params.id} does not exist` });
    }
    if (typeof preCheck._masterId !== 'string') {
      return res.status(400).json({ error: 'This item has no linked master recipe to update' });
    }
    // ADR 0041: a prepared kitchen holds one restaurant's estimated prices and products with emptied allergens;
    // none of it may reach the catalogue every business gets.
    if (await col('businesses').findOne({ _id: scopeFilter(req).businessId, prepared: { $exists: true } }, { projection: { _id: 1 } })) {
      return res.status(409).json({ error: 'PREPARED_KITCHEN' });
    }

    const resolvedMasterId = await pushDocToMasterRecursive(
      req.params.type,
      req.params.id,
      scopeFilter(req).businessId,
      new Set(),
      req.user.userId
    );
    if (!resolvedMasterId) {
      return res.status(404).json({ error: 'Linked master document no longer exists' });
    }

    await bumpMasterVersion();
    res.json({ ok: true, masterId: resolvedMasterId });
  } catch (err) {
    if (err instanceof MasterNameTakenError) {
      return res.status(409).json({ error: err.message, nameHebrew: err.nameHebrew });
    }
    if (err instanceof BadSupplierRefError) {
      return res.status(400).json({ error: 'BAD_SUPPLIER_REF', supplierId: err.supplierId });
    }
    req.log.error({ err, event: 'data.push_to_master.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/v1/data/:type/:id/delete-from-master
//
// Mirror of push-to-master for the delete path (Plan 322 M6). Removes the
// __master__ copy linked to the caller's own doc (via _masterId) so future/
// unsynced signups stop receiving it. Does NOT touch other users' already-
// cloned copies of this recipe/dish, and does NOT delete the caller's own
// doc either — that still goes through the normal DELETE /:type/:id route;
// this is only the "also retire it from the shared list" half of the choice.
// Recipes/dishes only (categories/allergens/etc. have no per-item trash
// concept the way recipes/dishes do). Same open-to-any-signed-in-user
// tradeoff as push-to-master, for the same reason.
//
// Suppliers (plan 366) go further — see purgeSupplierEverywhere below.
// ---------------------------------------------------------------------------
const DELETABLE_FROM_MASTER_TYPES = new Set(['recipes', 'dishes', 'products', 'suppliers']);

/** Plan 407: the soft-delete stamp — the doc stays where it is and Trash lists it. */
const deleteStamp = (userId, now = Date.now()) => ({ deletedAt: now, deletedBy: userId });

/** Removes supplier ids from the `sources` of one business's products (no dangling links). */
async function unlinkSuppliersFromProducts(businessId, supplierIds) {
  if (supplierIds.length === 0) return;
  await col('products').updateMany(
    { businessId, 'sources.supplierId': { $in: supplierIds } },
    { $pull: { sources: { supplierId: { $in: supplierIds } } }, $set: { updatedAt: Date.now() } }
  );
}

// ---------------------------------------------------------------------------
// Plan 366: "delete this supplier for everyone". Explicitly Human-requested,
// admin-only (the route is requirePlatformAdmin-gated) — like purge-ingredient-everywhere
// below, a deliberate exception to "one user's action never reaches another
// user's own documents"; not a general pattern to reuse elsewhere.
//
// Every other user's clone of the master supplier (found by _masterId, each with
// its own _id) is soft-deleted (lands in that user's Trash, plan 407), and that
// clone's id is pulled from that user's products' `sources`. The __master__
// products lose the master supplier too, so new signups don't get a dangling
// link. The caller's own copy and products go through the normal DELETE route.
// Runs in this one request (INV-3) so it can't half-finish from the client.
// ---------------------------------------------------------------------------
async function purgeSupplierEverywhere(masterId, callerId, callerBusinessId) {
  const clones = await col('suppliers')
    .find({ _masterId: masterId, businessId: { $nin: [MASTER_BUSINESS_ID, callerBusinessId] } })
    .toArray();
  const stamp = deleteStamp(callerId);
  for (const clone of clones) {
    await unlinkSuppliersFromProducts(clone.businessId, [clone._id]);
    if (clone.deletedAt === undefined) {
      await col('suppliers').updateOne({ _id: clone._id, businessId: clone.businessId, ...LIVE }, { $set: stamp });
    }
  }
  await unlinkSuppliersFromProducts(MASTER_BUSINESS_ID, [masterId]);
  return new Set(clones.map(c => c.businessId)).size;
}

router.put('/:type/:id/delete-from-master', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    if (!DELETABLE_FROM_MASTER_TYPES.has(req.params.type)) {
      return res.status(400).json({ error: `Type ${req.params.type} cannot be removed from master` });
    }
    const existing = await col(req.params.type).findOne({
      _id: req.params.id,
      ...scopeFilter(req),
    });
    if (!existing) {
      return res.status(404).json({ error: `Item ${req.params.id} not found` });
    }
    if (typeof existing._masterId !== 'string') {
      return res.status(400).json({ error: 'This item has no linked master copy to remove' });
    }

    const masterDoc = await col(req.params.type).findOne({ _id: existing._masterId, businessId: MASTER_BUSINESS_ID, ...LIVE });
    if (masterDoc) {
      // Soft-deleted like any doc: signup clone and login sync skip it; the purge removes it later.
      await col(req.params.type).updateOne(
        { _id: existing._masterId, businessId: MASTER_BUSINESS_ID },
        { $set: deleteStamp(req.user.userId) }
      );
    }
    // masterDoc already gone (e.g. removed by a previous call) — the supplier purge still
    // runs, so a retry after a half-failed call finishes the job.

    const usersAffected = req.params.type === 'suppliers'
      ? await purgeSupplierEverywhere(existing._masterId, req.user.userId, scopeFilter(req).businessId)
      : undefined;
    if (masterDoc || usersAffected) await bumpMasterVersion();

    res.json(usersAffected === undefined ? { ok: true } : { ok: true, usersAffected });
  } catch (err) {
    req.log.error({ err, event: 'data.delete_from_master.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/v1/data/:type/:id/purge-ingredient-everywhere
//
// Plan 322 M8. products only. Explicitly Human-requested, dev-only,
// higher-risk than delete-from-master above: strips this product's ingredient
// line out of every OTHER user's own recipes/dishes docs, not just the
// shared __master__ copy. Nothing else in this codebase reaches into another
// user's own documents from one user's action — this is a deliberate,
// explicitly-requested exception for local development use, not a general
// pattern to reuse elsewhere.
//
// Each user's own product clone gets its OWN _id at signup (clone-master.js
// generates a fresh _id per user, linked back via _masterId) — so "the same
// product" across users is identified by _masterId, and each affected user's
// recipes/dishes are pulled using THAT user's own product _id, never the
// caller's _id directly.
// ---------------------------------------------------------------------------
const PURGE_EVERYWHERE_TYPES = new Set(['products']);

router.put('/:type/:id/purge-ingredient-everywhere', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    if (!PURGE_EVERYWHERE_TYPES.has(req.params.type)) {
      return res.status(400).json({ error: `Type ${req.params.type} does not support purge-ingredient-everywhere` });
    }
    const existing = await col(req.params.type).findOne({
      _id: req.params.id,
      ...scopeFilter(req),
    });
    if (!existing) {
      return res.status(404).json({ error: `Item ${req.params.id} not found` });
    }
    if (typeof existing._masterId !== 'string') {
      // Nothing shared to trace other users' clones back to — nothing to purge.
      return res.json({ ok: true, usersAffected: 0 });
    }

    const otherClones = await col('products')
      .find({ _masterId: existing._masterId, businessId: { $nin: [MASTER_BUSINESS_ID, scopeFilter(req).businessId] } })
      .project({ _id: 1, businessId: 1 })
      .toArray();

    await Promise.all(
      otherClones.flatMap((clone) =>
        ['recipes', 'dishes'].map((ingredientType) =>
          col(ingredientType).updateMany(
            { businessId: clone.businessId, 'ingredients.referenceId': clone._id },
            { $pull: { ingredients: { referenceId: clone._id } } }
          )
        )
      )
    );

    res.json({ ok: true, usersAffected: otherClones.length });
  } catch (err) {
    req.log.error({ err, event: 'data.purge_ingredient_everywhere.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Runs deleteMany + insertMany as one atomic unit for the given userId/docs.
 * Prefers a real Mongo transaction (works whenever the deployment is a replica set —
 * Atlas always is). Standalone Mongo (common in local dev) rejects transactions with
 * error code 20 ("Transaction numbers are only allowed on a replica set member or
 * mongos"); on that specific error we fall back to an upsert-then-delete swap: upsert the new
 * docs by _id, then delete the user's docs not in the set. A crash
 * mid-fallback can leave a brief window where deleted docs are still present, but
 * it never leaves the user with an empty collection.
 */
async function replaceCollection(type, businessId, docs) {
  let session;
  try {
    session = await mongoose.connection.startSession();
  } catch (err) {
    return replaceCollectionFallback(type, businessId, docs);
  }
  try {
    await session.withTransaction(async () => {
      await col(type).deleteMany({ businessId }, { session });
      if (docs.length > 0) {
        await col(type).insertMany(docs, { ordered: true, session });
      }
    });
  } catch (err) {
    // Plan 911: driver 7 reports a standalone server as "does not support retryable writes", with code 20 on the
    // nested error, so all three shapes are read.
    const isStandalone =
      err.code === 20 ||
      err.errorResponse?.code === 20 ||
      err.originalError?.code === 20 ||
      /replica set|mongos|retryable writes/i.test(err.message || '');
    if (isStandalone) {
      return replaceCollectionFallback(type, businessId, docs);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

async function replaceCollectionFallback(type, businessId, docs) {
  // No transactions (standalone Mongo): upsert every incoming doc by _id first (re-inserting a
  // doc that is being kept would hit a duplicate key), then drop the user's docs not in the set.
  if (docs.length > 0) {
    await col(type).bulkWrite(
      docs.map(d => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })),
      { ordered: true }
    );
  }
  await col(type).deleteMany({ businessId, _id: { $nin: docs.map(d => d._id) } });
}

// ---------------------------------------------------------------------------
// PUT /api/v1/data/:type  (no id segment)
// Replaces the entire collection for the authenticated user — deleteMany + insertMany,
// run atomically via replaceCollection() so a mid-request failure/crash can never leave
// the user with a partially-deleted or empty collection.
// Body must be an array of entity objects. Each must have _id.
//
// Restricted (Plan 321 Phase 1) to the specific collections that actually still need
// atomic whole-collection replace today: the VERSION_HISTORY trim flow (Trash moved onto
// `deletedAt` in plan 407; the registries moved to taxonomyTerms in Phase 3). Every real entity-data collection
// (products, recipes, ...) must go through per-document POST/PUT/DELETE —
// wiping a user's whole catalog in one call was never an intended use of this route.
// ---------------------------------------------------------------------------
const REPLACEABLE_TYPES = new Set(['VERSION_HISTORY']);

router.put('/:type', verifyToken, async (req, res) => {
  try {
    // Plan 449: replacing a whole list bypasses every per-document rule, so only an owner may do it.
    if (!assertCan(req, res, 'editSettings', { type: req.params.type })) return;
    if (!REPLACEABLE_TYPES.has(req.params.type)) {
      return res.status(400).json({ error: `Whole-collection replace is not permitted for ${req.params.type}` });
    }
    if (req.headers['x-confirm-replace'] !== 'true') {
      return res.status(400).json({ error: 'X-Confirm-Replace: true header is required for bulk replace' });
    }
    const entities = req.body;
    if (!Array.isArray(entities)) {
      return res.status(400).json({ error: 'Body must be an array of entity objects' });
    }

    const incomingIds = entities.length > 0
      ? entities.map(e => e._id).filter(Boolean)
      : [];

    // Conflict query runs before any delete — no race with the eventual deleteMany.
    const conflictDocs = incomingIds.length > 0
      ? await col(req.params.type)
          .find(
            { _id: { $in: incomingIds }, businessId: { $ne: scopeFilter(req).businessId } },
            { projection: { _id: 1 } }
          )
          .toArray()
      : [];

    const stillTaken = new Set(conflictDocs.map(d => d._id));

    const docs = entities.map(e => {
      const { userId: _u, businessId: _b, createdBy: _cb, _masterId: _m, _userModified: _um, ...clientEntity } = e;
      const safeEntity = req.params.type === EVENTS ? withoutServerEventFields(clientEntity) : clientEntity;
      return stampNew(req, {
        ...safeEntity,
        _id: stillTaken.has(safeEntity._id) ? makeId() : (safeEntity._id || makeId()),
        userId: req.user.userId,
        _masterId: null,
        _userModified: false,
      });
    });

    try {
      await replaceCollection(req.params.type, scopeFilter(req).businessId, docs);
    } catch (txErr) {
      req.log.error({ err: txErr, event: 'data.replace_all.tx_aborted' });
      return res.status(500).json({ error: 'Replace failed, no changes were made' });
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err, event: 'data.replace_all.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/v1/data/:type/bulk
// Removes many documents by _id, scoped to the authenticated user.
// Body: { ids: string[] }. Must be registered before /:type/:id so "bulk" is not an id.
// ---------------------------------------------------------------------------
router.delete('/:type/bulk', verifyToken, async (req, res) => {
  try {
    const ids = req.body && req.body.ids;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Body must include a non-empty ids array' });
    }
    if (!ids.every(id => typeof id === 'string' && id.length > 0)) {
      return res.status(400).json({ error: 'Each id must be a non-empty string' });
    }

    // Plan 477: a hidden event is neither checked nor deleted (it does not exist for this caller).
    const bulkFilter = await withEventVisibility(req, req.params.type, { _id: { $in: ids }, ...scopeFilter(req) });
    // Plan 427: every doc must be deletable by the caller, else nothing is deleted.
    if (!SYSTEM_TYPES.includes(req.params.type)) {
      const docs = await col(req.params.type).find(bulkFilter).toArray();
      for (const doc of docs) if (!authorizeDelete(req, res, req.params.type, doc)) return;
    }

    if (req.params.type === TAXONOMY) {
      const terms = await col(TAXONOMY).find({ _id: { $in: ids }, ...scopeFilter(req) }).toArray();
      for (const term of terms) {
        const refs = await findTermReferences(term);
        if (refs.length) return res.status(409).json(termInUse(term, refs));
      }
    }

    const deletedEventClientIds = req.params.type === EVENTS
      ? (await col(EVENTS).find(bulkFilter, { projection: { clientId: 1 } }).toArray()).map(d => d.clientId)
      : [];
    const result = await col(req.params.type).deleteMany(bulkFilter);
    if (req.params.type === EVENTS) await refreshClientEvents(mongoose.connection.db, scopeFilter(req).businessId, deletedEventClientIds);
    // Plan 366: a deleted supplier leaves no dangling ids in the caller's products.
    if (req.params.type === 'suppliers') await unlinkSuppliersFromProducts(scopeFilter(req).businessId, ids);

    res.json({ ok: true, deletedCount: result.deletedCount });
  } catch (err) {
    req.log.error({ err, event: 'data.delete_bulk.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// Plan 407 — Trash on the soft-delete stamp. One set of routes for every SOFT_DELETE_TYPES
// collection; all scoped to the caller's own documents.
//   GET    /:type/trash               the caller's deleted docs (runs the 30-day purge first)
//   PUT    /:type/:id/restore         unset deletedAt/deletedBy on one doc
//   PUT    /:type/trash/restore-all   the same for every doc in the caller's Trash
//   DELETE /:type/trash               remove every doc in the caller's Trash for good
// ---------------------------------------------------------------------------
router.delete('/:type/trash', verifyToken, requireSoftDelete, async (req, res) => {
  try {
    const own = trashOwnerFilter(req, res, req.params.type);
    if (!own) return;
    const docs = await col(req.params.type)
      .find({ ...scopeFilter(req), ...own, ...IN_TRASH }, { projection: { _id: 1, userId: 1, businessId: 1, _masterId: 1, deletedAt: 1, deletedBy: 1 } })
      .toArray();
    const now = Date.now();
    for (const doc of docs) await disposeDoc(col(req.params.type), doc, now);
    res.json({ ok: true, disposed: docs.length });
  } catch (err) {
    req.log.error({ err, event: 'data.trash_empty.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/v1/data/:type/:id[?permanent=true]
// Plan 407: for SOFT_DELETE_TYPES a plain delete stamps deletedAt/deletedBy (the item goes to
// Trash); `?permanent=true` removes it for good (also from Trash) — a stub for a master clone so
// sync never clones it back, a hard delete otherwise. Other collections are hard-deleted.
// ---------------------------------------------------------------------------
router.delete('/:type/:id', verifyToken, async (req, res) => {
  try {
    const type = req.params.type;
    const softType = SOFT_DELETE.has(type);
    const permanent = req.query.permanent === 'true';
    const existing = await col(type).findOne(await withEventVisibility(req, type, {
      _id: req.params.id,
      ...(type === TAXONOMY ? termWriteOwner(req) : scopeFilter(req)),
      ...(softType && permanent ? { purgedAt: { $exists: false } } : LIVE),
    }));
    if (!existing) {
      return res.status(404).json({ error: `Cannot remove, item ${req.params.id} of type: ${type} does not exist` });
    }
    if (!authorizeDelete(req, res, type, existing)) return;
    // Plan 724: a closed month is never deleted.
    if (type === DISH_MONTHS && existing.closedAt) return res.status(409).json(MONTH_CLOSED);

    // A1: referential integrity — block deleting a live product that a live recipe/dish uses.
    // Prevents orphaned ingredient referenceIds in recipes and dishes.
    // Plan 913: with ?removeFromRecipes=true the server unlinks the lines itself (one request, plan 966) and remembers them.
    let removedFromRecipes;
    let unlinkedFromProducts;
    if (type === 'products' && existing.deletedAt === undefined) {
      const refFilter = { ...scopeFilter(req), 'ingredients.referenceId': req.params.id, ...LIVE };
      const ref = await col('recipes').findOne(refFilter) || await col('dishes').findOne(refFilter);
      if (ref && req.query.removeFromRecipes !== 'true') {
        return res.status(409).json({
          error: 'Product is used in one or more recipes',
          referencedBy: ref.nameHebrew || ref._id,
        });
      }
      if (ref) {
        removedFromRecipes = await unlinkProductFromRecipes(
          mongoose.connection.db, scopeFilter(req), existing,
          (collection, doc) => assertCan(req, res, 'edit', { type: collection, doc })
        );
      }
    }
    // Plan 913: a client that live events use is never deleted (soft or permanent); merge it instead.
    if (type === CLIENTS) {
      const eventCount = await col(EVENTS).countDocuments({ ...scopeFilter(req), clientId: existing._id, ...LIVE });
      if (eventCount > 0) {
        return res.status(409).json({ error: 'CLIENT_IN_USE', messageKey: 'client_in_use', eventCount });
      }
    }
    // Plan 913: a live supplier's prices are remembered on it before they leave the products.
    if (type === 'suppliers' && existing.deletedAt === undefined) {
      unlinkedFromProducts = await unlinkSupplierRemembering(mongoose.connection.db, scopeFilter(req).businessId, req.params.id);
    }

    // Plan 321 Phase 3: a term still used (own docs, or anyone's for a shared term) can't be deleted.
    if (type === TAXONOMY) {
      const refs = await findTermReferences(existing);
      if (refs.length) return res.status(409).json(termInUse(existing, refs));
      await col(TAXONOMY).deleteOne({ _id: existing._id, businessId: existing.businessId });
      return res.json({ ok: true });
    }

    if (!softType) {
      await col(type).deleteOne({ _id: existing._id, businessId: existing.businessId });
    } else if (permanent) {
      await disposeDoc(col(type), existing);
    } else {
      // Plan 545: a deleted client gives its phone back (the live key goes with it).
      await col(type).updateOne(
        { _id: existing._id, businessId: existing.businessId },
        {
          $set: {
            ...deleteStamp(req.user.userId),
            ...(removedFromRecipes?.length && { removedFromRecipes }),
            ...(unlinkedFromProducts?.length && { unlinkedFromProducts }),
          },
          ...(type === CLIENTS && { $unset: { liveKey: '' } }),
        }
      );
    }
    if (type === EVENTS) await refreshClientEvents(mongoose.connection.db, existing.businessId, [existing.clientId]);
    // Plan 366: a deleted supplier leaves no dangling ids in the caller's products (done above, with the memory, plan 913).

    res.json({ ok: true });
  } catch (err) {
    if (err instanceof DeleteLinksRefusal) {
      if (!res.headersSent) res.status(err.status).json(err.body);
      return;
    }
    req.log.error({ err, event: 'data.delete.failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
