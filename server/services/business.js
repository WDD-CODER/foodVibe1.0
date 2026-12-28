'use strict'
/** Plan 424: creates a user's business — the only place a `businesses` document is written at runtime. */

const mongoose = require('mongoose')
const { newId } = require('../utils/id')
const User = require('../models/user.model')
const { businessSchema, EVENT_STAGES } = require('../generated/schemas/entities')
const { getMasterVersion } = require('./master-version')
const { modulesForKind } = require('../generated/schemas/modules-pure')
const { MASTER_BUSINESS_ID } = require('../utils/business-scope')
const { deleteStoredFile } = require('./file-store')
const { LIVE } = require('../jobs/purge-deleted')
const { ALL_USER_ENTITY_TYPES } = require('../constants/all-user-entity-types')

const col = () => mongoose.connection.db.collection('businesses')

/** The default name of a user's business. */
const defaultBusinessName = name => `העסק של ${name}`

/** Creates the business for `user` and makes them its owner. Returns the business document. */
async function createBusinessFor(user, { name, businessKind, now = Date.now(), masterVersion } = {}) {
  const doc = businessSchema.parse({
    _id: newId(),
    name: name ?? defaultBusinessName(user.name),
    ownerId: String(user._id),
    createdAt: now,
    internal: false,
    ...(businessKind ? { businessKind, modules: modulesForKind(businessKind) } : {}),
    lastSyncedMasterVersion: masterVersion ?? await getMasterVersion()
  })
  await col().insertOne(doc)
  const set = { businessId: doc._id, businessRole: 'owner' }
  if (!user.createdAt) set.createdAt = now
  await User.updateOne({ _id: user._id }, { $set: set })
  Object.assign(user, set)
  return doc
}

/** Returns the user's business id, creating the business first when they have none. */
async function ensureBusinessForUser(user) {
  if (user.businessId) return user.businessId
  // A business already owned by this user (a crashed or concurrent earlier call): adopt it, never add a second.
  // A kitchen a platform admin prepared (ADR 0041) carries their id until handover and is never their own business.
  const owned = await col().findOne({ ownerId: String(user._id), prepared: { $exists: false } })
  if (owned) {
    const set = { businessId: owned._id, businessRole: 'owner' }
    if (!user.createdAt) set.createdAt = Date.now()
    await User.updateOne({ _id: user._id }, { $set: set })
    Object.assign(user, set)
    return owned._id
  }
  return (await createBusinessFor(user))._id
}

/** The `businesses` document, or null. */
async function getBusiness(id) {
  return id ? col().findOne({ _id: String(id) }) : null
}

/** Records the master version a business has been synced to (the refresh sync gate). */
async function setBusinessSyncedVersion(id, version) {
  await col().updateOne({ _id: String(id) }, { $set: { lastSyncedMasterVersion: version } })
}

/** Plan 429: replaces the business's settings (already validated by the route). Returns the update result. */
async function setBusinessSettings(id, settings) {
  return col().updateOne({ _id: String(id) }, { $set: { settings } })
}

/**
 * Plan 921: before the VAT rate changes, writes the old rate onto the business's live invoices that have none.
 * Running it twice is harmless.
 */
async function freezeInvoiceVatRate(businessId, vatRatePct) {
  return mongoose.connection.db.collection('invoices').updateMany(
    { businessId: String(businessId), ...LIVE, vatRatePct: { $exists: false } },
    { $set: { vatRatePct } },
  )
}

/** Plan 472: renames the business (already validated by the route). Returns the update result. */
async function setBusinessName(id, name) {
  return col().updateOne({ _id: String(id) }, { $set: { name } })
}

/** Plan 798: stores the business kind (already validated by the route); never touches `modules`. Returns the business after the write, or null. */
async function setBusinessKind(id, kind) {
  return col().findOneAndUpdate({ _id: String(id) }, { $set: { businessKind: kind } }, { returnDocument: 'after' })
}

/** Plan 431: replaces the business's opening baseline (already validated by the route). */
async function setBusinessBaseline(id, baseline) {
  return col().updateOne({ _id: String(id) }, { $set: { baseline } })
}

/** Plan 477: stores the stages staff may see (already validated by the route), de-duplicated, in pipeline order. */
async function setStaffVisibleStages(id, stages) {
  const staffVisibleStages = EVENT_STAGES.filter(stage => stages.includes(stage))
  const result = await col().updateOne({ _id: String(id) }, { $set: { staffVisibleStages } })
  return { matchedCount: result.matchedCount, staffVisibleStages }
}

/**
 * Plan 764 (C-SETTINGS): stores the business's default menu design (the route checked that it is a live design of this
 * business) in one write; `hidePoweredBy` keeps its stored value and starts false.
 */
async function setMenuDesignDefault(id, designId) {
  const business = await col().findOneAndUpdate(
    { _id: String(id) },
    [{ $set: { menuDesign: { $mergeObjects: [{ hidePoweredBy: false }, '$menuDesign', { defaultDesignId: { $literal: String(designId) } }] } } }],
    { returnDocument: 'after', projection: { menuDesign: 1 } }
  )
  return { matchedCount: business ? 1 : 0, menuDesign: business?.menuDesign }
}

/**
 * Plan 618/639 (C-LEARN): the platform admin marks a business private (or shared again). Private only stops learning
 * from that moment (`mayLearnFrom`); nothing already learned is erased - `eraseLearnedData` does that, on request.
 */
async function setAiPrivate(id, value) {
  const aiPrivate = value === true
  const result = await col().updateOne({ _id: String(id) }, { $set: { aiPrivate } })
  return { matchedCount: result.matchedCount, aiPrivate }
}

/**
 * Plan 639 (C-LEARN): erases what the platform learned from one business - its promoted examples, its drafts and its
 * share of the shared name memory. Only the platform admin's explicit action calls it. Returns counts; never content.
 */
async function eraseLearnedData(db, businessId) {
  const id = String(businessId)
  const promoted = (await db.collection('GEMINI_SHOTS')
    .deleteMany({ businessId: MASTER_BUSINESS_ID, 'promotedFrom.businessId': id })).deletedCount
  const drafts = (await db.collection('aiDrafts').deleteMany({ businessId: id })).deletedCount
  const forgotten = await require('./invoice-memory').forgetBusiness(db, id)
  return { promoted, drafts, ...forgotten }
}

/**
 * Plan 619/639 (C-LEARN): removes the server-only records of a business that is being deleted. `business` is the
 * `businesses` document read before the delete. Always: its stored files, price history, own name memory, access
 * grants, table holds, conversations and messages (plan 662), assistant runs (plan 752), the assistant's action log (plan 1012). Every business alike: the shared supplier brain and promoted examples stay, drafts are reduced to numbers.
 * To erase what was learned, call `eraseLearnedData` first. Returns counts; never logs content.
 */
async function deleteBusinessServerData(db, business, log) {
  const businessId = String(business._id)
  const files = await db.collection('storedFiles').find({ businessId }).toArray()
  let filesLeft = 0
  for (const file of files) {
    if (!(await deleteStoredFile(file))) filesLeft += 1
  }
  const counts = { files: files.length, filesLeft }
  // Plan 662 (C-REGISTRY-R): the Restaurant program's server-only collections. Its two readable types are in
  // ALL_USER_ENTITY_TYPES, which the admin delete route clears.
  const serverOnly = [
    'storedFiles', 'priceHistory', 'invoiceAliases', 'businessAccess', 'tableHolds', 'conversations', 'messages', 'assistantRuns', 'monthPlans', 'eventQuotes', 'prepSheets', 'dailyPrepSheets', 'assistantActions',
    'teamInvites',
  ]
  for (const name of serverOnly) {
    counts[name] = (await db.collection(name).deleteMany({ businessId })).deletedCount
  }
  if (filesLeft > 0) log?.warn?.({ event: 'business.delete.files_left', businessId, count: filesLeft })
  const stripped = await db.collection('aiDrafts')
    .updateMany({ businessId }, { $unset: { input: '', aiDraft: '', saved: '', userId: '', subject: '' } })
  counts.draftsStripped = stripped.modifiedCount
  return counts
}

/**
 * ADR 0041: gives a prepared kitchen to its first owner. False when it is not prepared, was handed over already or is
 * gone, so of two people only the first can get it.
 */
async function handOverBusiness(id, ownerId, now = Date.now()) {
  const result = await col().updateOne(
    { _id: String(id), prepared: { $exists: true }, 'prepared.handedOverAt': { $exists: false } },
    { $set: { ownerId: String(ownerId), 'prepared.handedOverAt': now } },
  )
  return result.modifiedCount === 1
}

/** ADR 0041: did the kitchen already pass to this person? For when the answer of `handOverBusiness` was lost. */
async function isHandedOverTo(id, ownerId) {
  return Boolean(await col().findOne({ _id: String(id), ownerId: String(ownerId), 'prepared.handedOverAt': { $exists: true } }, { projection: { _id: 1 } }))
}

/**
 * ADR 0041: deletes a prepared kitchen nobody took yet. The business goes first and only while it still waits, so a
 * handover at the same moment either wins (false here) or finds nothing. A real owner's business is never touched,
 * also when the server stopped between making the owner and marking the handover.
 */
async function deletePreparedBusiness(db, id, log) {
  if (await User.exists({ businessId: String(id), businessRole: 'owner' })) return false
  const business = await col().findOneAndDelete({
    _id: String(id), prepared: { $exists: true }, 'prepared.handedOverAt': { $exists: false },
  })
  if (!business) return false
  await deleteWholeBusiness(db, business._id, { log, business })
  return true
}

/** Removes every document of a business in the data collections (its items, terms, history); not its users or the business itself. */
async function purgeBusinessDocs(db, businessId) {
  await Promise.all(ALL_USER_ENTITY_TYPES.map(type => db.collection(type).deleteMany({ businessId: String(businessId) })))
}

/**
 * The one way a whole business is deleted: server-only records, every item, its users, then the business. A failed
 * extra (a file at the provider) is logged and never stops the rest. Returns { usersDeleted, eraseCounts? }.
 */
async function deleteWholeBusiness(db, businessId, { log, eraseLearned = false, business: known } = {}) {
  let eraseCounts
  try {
    const business = known ?? await db.collection('businesses').findOne({ _id: businessId })
    if (business) {
      if (eraseLearned) eraseCounts = await eraseLearnedData(db, businessId)
      await deleteBusinessServerData(db, business, log)
    }
  } catch (err) {
    log?.error?.({ err, event: 'admin.users_delete.extras_failed', businessId })
  }
  await purgeBusinessDocs(db, businessId)
  const usersDeleted = (await User.deleteMany({ businessId })).deletedCount
  await db.collection('businesses').deleteOne({ _id: businessId })
  return { usersDeleted, ...(eraseCounts && { eraseCounts }) }
}

/** Plan 579: replaces the business's hidden logistics keys; a key already listed keeps its `at`, a new one gets now. */
async function setHiddenLogisticsKeys(id, keys, now = Date.now()) {
  const business = await col().findOne({ _id: String(id) }, { projection: { hiddenLogisticsKeys: 1 } })
  if (!business) return { matchedCount: 0, hiddenLogisticsKeys: [] }
  const old = new Map((business.hiddenLogisticsKeys ?? []).map(e => [e.key, e.at]))
  const hiddenLogisticsKeys = [...new Set(keys.map(k => k.trim()).filter(Boolean))].map(key => ({ key, at: old.get(key) ?? now }))
  const result = await col().updateOne({ _id: String(id) }, { $set: { hiddenLogisticsKeys } })
  return { matchedCount: result.matchedCount, hiddenLogisticsKeys }
}

module.exports = { handOverBusiness, isHandedOverTo, deletePreparedBusiness, purgeBusinessDocs, deleteWholeBusiness, setMenuDesignDefault, deleteBusinessServerData,eraseLearnedData, setAiPrivate,setHiddenLogisticsKeys, setStaffVisibleStages, setBusinessName, setBusinessKind, setBusinessSettings, freezeInvoiceVatRate, setBusinessBaseline,createBusinessFor, ensureBusinessForUser, defaultBusinessName, getBusiness, setBusinessSyncedVersion }
