'use strict'
/**
 * Plan 427 (contract C-PERM): the one place that decides what an owner, a staff member or a consultant may do.
 * Plan 631 (C-ACCESS, ADR 0032): a consultant acting in a client business may do what the owner may, except
 * manage the team and change the business settings (`CONSULTANT_DENIED`).
 * Generic write routes call `assertCan` before every write; later plans (428, 429, 442, 445, 446) call it
 * for their own actions instead of inventing role checks. Deny by default.
 */

const { MONEY_FIELDS, STAFF_HIDDEN_MONEY_FIELDS } = require('../generated/schemas/money-fields')
const { STAFF_READ_FIELDS } = require('../generated/schemas/staff-fields')
const { SCHEMA_BY_COLLECTION } = require('../generated/schemas/entities')
const { MASTER_BUSINESS_ID } = require('./business-scope')

const ACTIONS = [
  'create', 'edit', 'delete', 'editMoney', 'changeStage',
  'addNote', 'markArrival', 'manageTeam', 'editSettings', 'editTaxonomy', 'editLogistics', 'editFrontDesk',
  'manageRequests', 'manageConversations',
]
const OWNER_ONLY_ACTIONS = new Set(['editMoney', 'manageTeam', 'editSettings', 'editTaxonomy', 'editLogistics', 'editFrontDesk'])
/** Plan 631: the two actions a consultant is refused in the business he advises. */
const CONSULTANT_DENIED = new Set(['manageTeam', 'editSettings'])
const EVENTS = 'menuEvents'
/**
 * Plan 512: types only an owner may create, edit or delete (staff read them through `staffProjection`).
 * Plan 918: suppliers and venues are business-wide lists. Every taxonomy term is owner-only too, through `editTaxonomy`.
 */
const OWNER_ONLY_TYPES = new Set(['clients', 'frontDeskProfiles', 'knowledgeItems', 'invoices', 'diagnoses', 'floorPlans', 'menuDishes', 'dishSalesMonths', 'dishSalesAliases', 'monthPlans', 'dishSalesDays', 'eventTemplates', 'stockAreas', 'suppliers', 'venues'])
/** Fields every stored document carries; a staff projection never hides them. */
const BASE_FIELDS = ['_id', 'schemaVersion', 'userId', 'businessId', 'createdBy', 'createdAt', 'updatedAt', 'deletedAt', 'deletedBy']

/** The first taxonomy kinds locked for staff (plan 427); since plan 918 the write routes lock every kind. */
const LOCKED_TAXONOMY_KINDS = ['eventType', 'menuType', 'station', 'dishReturnReason']
/** Written by the app on every member's behalf (history, activity, translation keys): not checked per creator. */
const SYSTEM_TYPES = ['VERSION_HISTORY', 'activity_log', 'DICTIONARY_OVERRIDES']

const deny = reason => ({ ok: false, reason })
const OK = Object.freeze({ ok: true })

/**
 * Owner: everything in his business. Consultant (plan 631): the owner's rights minus `CONSULTANT_DENIED`.
 * Staff: the narrower rules below. The document checks (`MASTER_ONLY`, `OTHER_BUSINESS`) run first for every role.
 * @param {{ userId?: string, businessId?: string, businessRole?: 'owner' | 'staff' | 'consultant', isPlatformAdmin?: boolean }} user
 * @param {string} action one of ACTIONS
 * @param {{ type?: string, doc?: object, patch?: object }} [ctx]
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function can(user, action, ctx = {}) {
  if (!ACTIONS.includes(action)) return deny('UNKNOWN_ACTION')
  const { type, doc } = ctx
  if (doc) {
    if (doc.businessId === MASTER_BUSINESS_ID) return user?.isPlatformAdmin === true ? OK : deny('MASTER_ONLY')
    if (!user?.businessId || doc.businessId !== user.businessId) return deny('OTHER_BUSINESS')
  }
  if (user?.businessRole === 'owner') return OK
  if (user?.businessRole === 'consultant') return CONSULTANT_DENIED.has(action) ? deny('CONSULTANT_DENIED') : OK
  if (user?.businessRole !== 'staff') return deny('NO_ROLE')

  if (OWNER_ONLY_ACTIONS.has(action)) return deny('OWNER_ONLY')
  // Plan 549: any member of the business works the request queue and the bookings.
  if (action === 'manageRequests') return OK
  // Plan 662 (C-REGISTRY-R): any member answers the guests' conversations.
  if (action === 'manageConversations') return OK
  if (OWNER_ONLY_TYPES.has(type) && (action === 'create' || action === 'edit' || action === 'delete')) return deny('OWNER_ONLY_TYPE')
  if (action === 'create') return OK
  const isCreator = !!doc && !!user.userId && doc.createdBy === user.userId
  if (action === 'edit' || action === 'delete') return isCreator ? OK : deny('NOT_CREATOR')
  // Event actions: only on events.
  if (type !== undefined && type !== EVENTS) return deny('NOT_AN_EVENT')
  if (action === 'changeStage') return isCreator ? OK : deny('NOT_CREATOR')
  return OK // addNote, markArrival: any event of his business
}

/**
 * Plan 512: Mongo projection that hides, from a staff read of `type`, every top-level schema field not listed in
 * STAFF_READ_FIELDS[type] (base fields stay). `null` when the type has no entry: nothing is trimmed.
 */
function staffProjection(type) {
  const allowed = STAFF_READ_FIELDS[type]
  const schema = SCHEMA_BY_COLLECTION[type]
  if (!allowed || !schema) return null
  const keep = new Set([...allowed, ...BASE_FIELDS])
  const projection = {}
  for (const key of Object.keys(schema.shape)) if (!keep.has(key)) projection[key] = 0
  return projection
}

/** Sends the 403 and logs when `can` says no. Returns true when the caller may go on. */
function assertCan(req, res, action, ctx = {}) {
  const result = can(req.user, action, ctx)
  if (result.ok) return true
  req.log?.warn({ event: 'permission.denied', action, type: ctx.type, reason: result.reason })
  res.status(403).json({ error: 'FORBIDDEN', messageKey: 'no_permission' })
  return false
}

/** Parses `a.b[].c` into [{ key, list }]. */
const parsePath = path => path.split('.').map(seg => ({ key: seg.replace(/\[\]$/, ''), list: seg.endsWith('[]') }))

/** The nodes reached by walking `steps` from `root` (arrays of `[]` steps are flattened). */
function walk(root, steps) {
  let nodes = [root]
  for (const { key, list } of steps) {
    const next = []
    for (const node of nodes) {
      if (node === null || typeof node !== 'object') continue
      const value = node[key]
      if (value === undefined) continue
      if (list) {
        if (Array.isArray(value)) next.push(...value)
      } else {
        next.push(value)
      }
    }
    nodes = next
  }
  return nodes
}

/** Every defined value at `path` in `doc` (arrays are walked), in document order. */
function valuesAt(doc, path) {
  return walk(doc, parsePath(path))
}

/** Deep copy of `body` without the type's money fields. */
function stripMoneyFields(type, body) {
  const copy = structuredClone(body)
  for (const path of MONEY_FIELDS[type] || []) {
    const steps = parsePath(path)
    const last = steps.pop()
    for (const node of walk(copy, steps)) {
      if (node !== null && typeof node === 'object' && !Array.isArray(node)) delete node[last.key]
    }
  }
  return copy
}

/** Field that identifies a row of a money-bearing list, so a price is compared with the SAME row's price. */
const ROW_KEY_FIELDS = { sources: 'supplierId', purchaseOptions: 'unitSymbol', suppliers: 'supplierId', ingredients: '_id' }

/** [{ id, value }] for every value at `path`; `id` joins the stable key of each list row on the way down. */
function keyedValuesAt(doc, path) {
  let nodes = [{ id: '', node: doc }]
  for (const { key, list } of parsePath(path)) {
    const next = []
    for (const { id, node } of nodes) {
      if (node === null || typeof node !== 'object') continue
      const value = node[key]
      if (value === undefined) continue
      if (!list) { next.push({ id, node: value }); continue }
      if (!Array.isArray(value)) continue
      value.forEach((row, index) => {
        const rowKey = row && typeof row === 'object' ? row[ROW_KEY_FIELDS[key] || 'supplierId'] : undefined
        next.push({ id: `${id}/${key}:${rowKey ?? '#' + index}`, node: row })
      })
    }
    nodes = next
  }
  return nodes.map(({ id, node }) => ({ id, value: node }))
}

/**
 * Money values at `path` for comparison, keyed by the row they belong to (supplier / purchase unit), so moving
 * a price to another row changes the signature. Absent, null and 0 all mean "no price" and are dropped.
 */
const moneySignature = (doc, path) =>
  JSON.stringify(
    keyedValuesAt(doc || {}, path)
      .filter(({ value }) => value != null && value !== 0)
      .map(({ id, value }) => [id, value])
      .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : JSON.stringify(x[1]) < JSON.stringify(y[1]) ? -1 : 1)),
  )

/** Plan 1030: the types whose `ingredients` lines carry a chosen supplier. */
const SUPPLIER_LINE_TYPES = new Set(['recipes', 'dishes'])

/** True when the two lines are one line (by `_id`) still holding the same product (by `referenceId`). */
const isSameLine = (line, row) =>
  isPlainObject(line) && isPlainObject(row) && line._id != null && line._id === row._id && line.referenceId === row.referenceId

/**
 * Plan 1030: a line's supplier goes away with its ingredient, so a stored line that `after` deleted or put another
 * product on loses its supplier before the comparison. A line without `_id` is compared as stored.
 */
function withoutGoneLineSuppliers(before, after) {
  if (!Array.isArray(before?.ingredients)) return before
  const rows = Array.isArray(after?.ingredients) ? after.ingredients : []
  const ingredients = before.ingredients.map(line => {
    if (line?._id == null || rows.some(row => isSameLine(line, row))) return line
    const { supplierId: _supplierId, ...rest } = line
    return rest
  })
  return { ...before, ingredients }
}

/** True when any money field of `type` differs between the two documents (absent, null and 0 are the same). */
function moneyFieldsChanged(type, before, after) {
  const from = SUPPLIER_LINE_TYPES.has(type) ? withoutGoneLineSuppliers(before, after) : before
  return (MONEY_FIELDS[type] || []).some(path => moneySignature(from, path) !== moneySignature(after, path))
}

const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Copy of `node` without the value at `steps`; only the objects on the way are copied, the rest is shared. */
function omitPath(node, steps) {
  if (!isPlainObject(node) || !steps.length) return node
  const [{ key, list }, ...rest] = steps
  if (!(key in node)) return node
  const copy = { ...node }
  if (!rest.length) {
    delete copy[key]
    return copy
  }
  const value = node[key]
  if (list) copy[key] = Array.isArray(value) ? value.map(row => omitPath(row, rest)) : value
  else copy[key] = omitPath(value, rest)
  return copy
}

/**
 * Plan 1028: a copy of a product with the suppliers that have a price first, cheapest first (equals keep their
 * order), then the others as stored. Staff clients take the first named source as the one to order from.
 */
function cheapestFirst(doc) {
  if (!Array.isArray(doc?.sources)) return doc
  const priced = doc.sources.filter(s => s?.price > 0).sort((a, b) => a.price - b.price)
  return { ...doc, sources: [...priced, ...doc.sources.filter(s => !(s?.price > 0))] }
}

/**
 * Plan 917 (ADR 0038): what a caller may read of `docOrDocs` (one document or an array). The owner, a consultant and
 * anyone who is not staff get the same value back; staff get a copy without the type's STAFF_HIDDEN_MONEY_FIELDS.
 */
function hideMoneyFromStaff(user, type, docOrDocs) {
  const paths = STAFF_HIDDEN_MONEY_FIELDS[type]
  if (user?.businessRole !== 'staff' || !paths?.length || docOrDocs == null) return docOrDocs
  const stepsList = paths.map(parsePath)
  // Plan 1028: the order of a product's suppliers is all staff learn of its prices (set before they are removed).
  const prepare = type === 'products' ? cheapestFirst : doc => doc
  const hideOne = doc => stepsList.reduce((acc, steps) => omitPath(acc, steps), prepare(doc))
  return Array.isArray(docOrDocs) ? docOrDocs.map(hideOne) : hideOne(docOrDocs)
}

/** The field that names the same row in the stored and the incoming list; a list not named here matches by `_id`. */
const RESTORE_ROW_KEYS = { sources: 'supplierId', purchaseOptions: 'unitSymbol', pendingUnits: 'unitSymbol', labour: 'roleKey', suppliers: 'supplierId', ingredients: '_id' }

/** The stored row that matches `row` (index `index` of the incoming list): by the list's key field, else by position. */
function matchStoredRow(listKey, storedList, row, index) {
  const field = RESTORE_ROW_KEYS[listKey] || '_id'
  const id = isPlainObject(row) ? row[field] : undefined
  if (id !== undefined && id !== null) return storedList.find(s => isPlainObject(s) && s[field] === id)
  return storedList[index]
}

/** True when `path` is, or lies inside, a MONEY_FIELDS path of `type`: a change there needs `editMoney`. */
const isMoneyWritePath = (type, path) =>
  (MONEY_FIELDS[type] || []).some(m => path === m || path.startsWith(`${m}.`) || path.startsWith(`${m}[]`))

/**
 * Puts the stored value at `steps` into `incoming` (mutates `incoming`), only where the stored document has one.
 * A money field (`guarded`) is put back where the form sent nothing, null or 0 (absent, null and 0 are the same to the
 * money check): any other value stays and the money check refuses it, as before. A cache the form computes without
 * prices (`pricing`, `planSnapshot`, line costs) is not informed, so the stored value always wins.
 */
function restorePath(stored, incoming, steps, guarded) {
  if (!isPlainObject(stored) || !isPlainObject(incoming) || !steps.length) return
  const [{ key, list }, ...rest] = steps
  if (!rest.length) {
    const sent = incoming[key]
    const notSent = sent === undefined || sent === null || sent === 0
    if (stored[key] !== undefined && stored[key] !== null && (!guarded || notSent)) incoming[key] = structuredClone(stored[key])
    return
  }
  const storedChild = stored[key]
  const incomingChild = incoming[key]
  if (!list) return restorePath(storedChild, incomingChild, rest, guarded)
  if (!Array.isArray(storedChild) || !Array.isArray(incomingChild)) return
  incomingChild.forEach((row, index) => {
    const storedRow = matchStoredRow(key, storedChild, row, index)
    restorePath(storedRow, row, rest, guarded)
    // A whole row is compared as JSON (`labour`, `crew`): keep the stored key order so a restored row reads the same.
    if (isPlainObject(storedRow) && isPlainObject(row)) incomingChild[index] = inKeyOrder(storedRow, row)
  })
}

/** `row` with its keys in `model`'s order first, then its own extra keys. */
function inKeyOrder(model, row) {
  const ordered = {}
  for (const k of Object.keys(model)) if (k in row) ordered[k] = row[k]
  for (const k of Object.keys(row)) if (!(k in ordered)) ordered[k] = row[k]
  return ordered
}

/**
 * Plan 917: a staff save of a document read without its money (`hideMoneyFromStaff`) gets the hidden values back from
 * the stored document, so the save keeps the money (and the caches built from it) and is not refused as a money
 * change. Rows are matched by supplier, unit, role or `_id`, else by position; a value is only copied where the
 * stored row had one. Plan 1030: a recipe or dish line that still holds the same product and was sent without a
 * supplier keeps the stored one (the staff form cannot tell it apart from a hidden value).
 * Returns a deep copy of `incoming`.
 */
function restoreHiddenMoney(type, stored, incoming) {
  const copy = structuredClone(incoming)
  if (!isPlainObject(stored) || !isPlainObject(copy)) return copy
  for (const path of STAFF_HIDDEN_MONEY_FIELDS[type] || []) restorePath(stored, copy, parsePath(path), isMoneyWritePath(type, path))
  if (type === 'products') restoreSourceOrder(stored, copy)
  if (SUPPLIER_LINE_TYPES.has(type)) restoreLineSuppliers(stored, copy)
  return copy
}

/** Plan 1030: puts the chosen supplier back on each incoming line that still holds the same product (mutates). */
function restoreLineSuppliers(stored, copy) {
  if (!Array.isArray(stored.ingredients) || !Array.isArray(copy.ingredients)) return
  for (const row of copy.ingredients) {
    if (!isPlainObject(row) || row.supplierId != null) continue
    const line = stored.ingredients.find(s => isSameLine(s, row))
    if (line?.supplierId != null) row.supplierId = line.supplierId
  }
}

/** Plan 1028: puts the suppliers staff read cheapest first back in the stored order (mutates); new rows stay last. */
function restoreSourceOrder(stored, copy) {
  if (!Array.isArray(stored.sources) || !Array.isArray(copy.sources)) return
  const place = row => {
    const index = stored.sources.findIndex(s => s?.supplierId === row?.supplierId)
    return index === -1 ? stored.sources.length : index
  }
  copy.sources.sort((a, b) => place(a) - place(b))
}

module.exports = { can, assertCan, staffProjection, OWNER_ONLY_TYPES, stripMoneyFields, moneyFieldsChanged, valuesAt, hideMoneyFromStaff, restoreHiddenMoney, LOCKED_TAXONOMY_KINDS, SYSTEM_TYPES, ACTIONS, CONSULTANT_DENIED }
