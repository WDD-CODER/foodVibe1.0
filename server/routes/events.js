'use strict'
/**
 * Plan 442 (contract C-STAGES): the one door for an event's stage moves and notes.
 * Stage history, `closedAt` and notes are written only here, with the actor taken from the token, so a
 * client can never rewrite them (the generic data API strips them). Plan 446 adds closing / finish / reopen.
 * Plan 519: PUT /:id/logistics saves the owner's site-logistics answers (stamped by the server, `editLogistics`).
 * Plan 624: PUT /:id/loading keeps the loading-list ticks (`siteLogistics.loaded`, any member, stamped by the server).
 * Plan 853: PUT /:id/returns keeps what came back per loading-sheet row (`siteLogistics.returns`, any member; a cost needs editMoney).
 * Plan 836: PUT /:id/shopping keeps the shopping-trip ticks and manual items (`shopping`, any member, stamped by the server).
 * Plan 838: PUT /:id/dietary saves the guests' dietary needs (`dietaryNeeds`, edit right on the event).
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { requireModule } = require('../middleware/require-module')
const { checkStoredDoc } = require('../middleware/validate')
const { dataWriteLimiter } = require('../middleware/write-limit')
const { publishAfterWrite } = require('../services/live-bus')
const { scopeFilter } = require('../utils/business-scope')
const { assertCan, can, hideMoneyFromStaff } = require('../utils/permissions')
const { isEventVisible, visibleStagesFor } = require('../utils/event-visibility')
const { applyStageChange, newNote } = require('../utils/event-stage')
const {
  initClosing, finishRefusal, applySnapshotOnStage, refreshedSnapshot, syncClosingPlanned, diffClosing, mergeClosing, arrivalOnly, finishPatch,
} = require('../utils/closing-rules')
const { newId } = require('../utils/id')
const { dietaryNeedSchema, DIETARY_NEEDS_MAX } = require('../generated/schemas/entities/event-dietary')
const { actorOf } = require('../utils/actor')
const { LIVE } = require('../jobs/purge-deleted')

const TYPE = 'menuEvents'
const FORBIDDEN = { error: 'FORBIDDEN', messageKey: 'no_permission' }
const router = Router()

// Same write budget as the data router: the one shared limiter instance (server/middleware/write-limit.js).
router.use(dataWriteLimiter)

// Plan 1048: a notice after each write (ids only). Always `update`: a deleted note is still a change of the event.
router.use(publishAfterWrite(path => {
  const id = path.split('/').filter(Boolean)[0]
  return id ? { entity: TYPE, ids: [id], kind: 'update' } : null
}))

const events = () => mongoose.connection.db.collection(TYPE)
const scopeOf = req => ({ _id: req.params.id, ...scopeFilter(req), ...LIVE })
/** Plan 917 (ADR 0038): the event as this caller may read it; staff never get its money fields. */
const forReader = (req, event) => hideMoneyFromStaff(req.user, TYPE, event)

/** Loads the caller's event or sends 404. Plan 477: an event in a stage hidden from this staff member is "not found" too. */
async function loadEvent(req, res) {
  const found = await events().findOne(scopeOf(req))
  const event = found && isEventVisible(await visibleStagesFor(req), req.user.userId, found) ? found : null
  if (!event) res.status(404).json({ error: 'Event not found' })
  return event
}

/** Zod check of the document as it will be stored; sends the 400 and returns false when invalid. */
function validMerged(res, merged) {
  const check = checkStoredDoc(TYPE, merged)
  if (check.ok) return true
  res.status(400).json({ error: 'Validation failed', issues: check.issues })
  return false
}

function fail(req, res, name, err) {
  req.log.error({ err, event: `events.${name}.failed` })
  res.status(500).json({ error: 'Server error' })
}

// PUT /api/v1/events/:id/stage  { stage, reason?, reasonText?, planSnapshot? }
router.put('/:id/stage', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (!assertCan(req, res, 'changeStage', { type: TYPE, doc: event })) return
    const now = Date.now()
    const change = applyStageChange(event, req.body ?? {}, actorOf(req), now)
    if (!change.ok) return res.status(change.status).json({ error: change.error })
    if (!change.push) return res.json(forReader(req, event))

    // Plan 446: the planning snapshot is stored / frozen by the stage it enters (same rule as the client's).
    const snapshot = applySnapshotOnStage(event, change.set.stage, req.body?.planSnapshot, now)
    if (snapshot) change.set.planSnapshot = snapshot
    const merged = { ...event, ...change.set, updatedAt: now, stageHistory: [...(event.stageHistory ?? []), change.push] }
    if (!validMerged(res, merged)) return
    // Conditional on the stage that was read, so two concurrent moves cannot both write (closedAt stays the first one).
    const result = await events().findOneAndUpdate(
      { ...scopeOf(req), stage: event.stage ?? { $exists: false } },
      { $set: { ...change.set, updatedAt: now }, $push: { stageHistory: change.push } },
      { returnDocument: 'after' },
    )
    if (!result) {
      const still = await events().findOne(scopeOf(req), { projection: { _id: 1 } })
      return still ? res.status(409).json({ error: 'STAGE_CHANGED' }) : res.status(404).json({ error: 'Event not found' })
    }
    req.log.info({ event: 'events.stage.changed', from: event.stage ?? 'inquiry', to: change.set.stage })
    res.json(forReader(req, result))
  } catch (err) {
    fail(req, res, 'stage', err)
  }
})

// POST /api/v1/events/:id/notes  { text }
router.post('/:id/notes', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (!assertCan(req, res, 'addNote', { type: TYPE, doc: event })) return
    const now = Date.now()
    const made = newNote(req.body?.text, actorOf(req), now, newId())
    if (!made.ok) return res.status(made.status).json({ error: made.error })
    if (!validMerged(res, { ...event, notes: [...(event.notes ?? []), made.note] })) return
    const result = await events().findOneAndUpdate(
      scopeOf(req),
      { $push: { notes: made.note }, $set: { updatedAt: now } },
      { returnDocument: 'after' },
    )
    if (!result) return res.status(404).json({ error: 'Event not found' })
    req.log.info({ event: 'events.note.added' })
    res.status(201).json(forReader(req, result))
  } catch (err) {
    fail(req, res, 'note.add', err)
  }
})

/** Loads the event and the note; sends 404 / 403 and returns null unless the caller is the note's author. */
async function loadOwnNote(req, res, action) {
  const event = await loadEvent(req, res)
  if (!event) return null
  if (!assertCan(req, res, action, { type: TYPE, doc: event })) return null
  const note = (event.notes ?? []).find(n => n._id === req.params.noteId)
  if (!note) {
    res.status(404).json({ error: 'Note not found' })
    return null
  }
  if (note.by !== req.user.userId) {
    res.status(403).json(FORBIDDEN)
    return null
  }
  return { event, note }
}

// PUT /api/v1/events/:id/notes/:noteId  { text }  (author only)
router.put('/:id/notes/:noteId', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const found = await loadOwnNote(req, res, 'addNote')
    if (!found) return
    const now = Date.now()
    const made = newNote(req.body?.text, actorOf(req), now, found.note._id)
    if (!made.ok) return res.status(made.status).json({ error: made.error })
    const edited = { ...found.note, text: made.note.text, editedAt: now }
    const notes = found.event.notes.map(n => (n._id === edited._id ? edited : n))
    if (!validMerged(res, { ...found.event, notes })) return
    const result = await events().findOneAndUpdate(
      scopeOf(req),
      { $set: { 'notes.$[n].text': edited.text, 'notes.$[n].editedAt': now, updatedAt: now } },
      { arrayFilters: [{ 'n._id': req.params.noteId, 'n.by': req.user.userId }], returnDocument: 'after' },
    )
    if (!result) return res.status(404).json({ error: 'Event not found' })
    req.log.info({ event: 'events.note.edited' })
    res.json(forReader(req, result))
  } catch (err) {
    fail(req, res, 'note.edit', err)
  }
})

// DELETE /api/v1/events/:id/notes/:noteId  (author only)
router.delete('/:id/notes/:noteId', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const found = await loadOwnNote(req, res, 'addNote')
    if (!found) return
    const result = await events().findOneAndUpdate(
      scopeOf(req),
      { $pull: { notes: { _id: req.params.noteId, by: req.user.userId } }, $set: { updatedAt: Date.now() } },
      { returnDocument: 'after' },
    )
    if (!result) return res.status(404).json({ error: 'Event not found' })
    req.log.info({ event: 'events.note.deleted' })
    res.json(forReader(req, result))
  } catch (err) {
    fail(req, res, 'note.delete', err)
  }
})

const finishedLocked = res => res.status(409).json({ error: 'EVENT_FINISHED', messageKey: 'event_finished_locked' })

/** Writes `$set` / `$unset` / `$push` on an event read at `stage`; sends the result, 404 or the 409 of a concurrent move. */
async function writeConditional(req, res, event, update, logEvent, status = 200) {
  const result = await events().findOneAndUpdate(
    { ...scopeOf(req), stage: event.stage ?? { $exists: false } },
    update,
    { returnDocument: 'after' },
  )
  if (!result) {
    const still = await events().findOne(scopeOf(req), { projection: { _id: 1 } })
    return still ? res.status(409).json({ error: 'STAGE_CHANGED' }) : res.status(404).json({ error: 'Event not found' })
  }
  req.log.info({ event: logEvent })
  return res.status(status).json(forReader(req, result))
}

// PUT /api/v1/events/:id/closing  { closing }  amounts: owner (editMoney); arrived, invoice, photos: staff too (markArrival).
// Plan 488: a caller without editMoney whose (older) copy also carries a tick gets an arrival-only merge — the stored
// money and row set are kept, only new ticks and new photos of shared rows are added (nothing stored is cleared) —
// instead of a 403 that drops the tick.
router.put('/:id/closing', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (event.stage === 'finished') return finishedLocked(res)
    const incoming = req.body?.closing
    if (!incoming || typeof incoming !== 'object') return res.status(400).json({ error: 'BAD_CLOSING' })
    const base = event.closing ?? (event.planSnapshot ? initClosing(event.planSnapshot) : null)
    if (!base) return res.status(400).json({ error: 'NO_PLAN' })
    const diff = diffClosing(base, incoming)
    if (!diff.ok) return res.status(400).json({ error: diff.error })
    const ctx = { type: TYPE, doc: event }
    const arrivalOnlyWrite = diff.money && diff.arrival && !can(req.user, 'editMoney', ctx).ok
    if (diff.money && !arrivalOnlyWrite && !assertCan(req, res, 'editMoney', ctx)) return
    if (diff.arrival && !assertCan(req, res, 'markArrival', ctx)) return
    if (arrivalOnlyWrite) req.log.warn({ event: 'events.closing.money_ignored', eventId: event._id })
    const now = Date.now()
    const closing = arrivalOnlyWrite ? arrivalOnly(base, incoming) : mergeClosing(base, incoming)
    if (!validMerged(res, { ...event, closing })) return
    await writeConditional(req, res, event, { $set: { closing, updatedAt: now } }, 'events.closing.saved')
  } catch (err) {
    fail(req, res, 'closing', err)
  }
})

// POST /api/v1/events/:id/finish  { planSnapshot? }  (owner, from any live stage; plan 493)
// An event with no frozen plan gets the client's snapshot stored and frozen here, so the closing has its supplier rows
// and the dashboard keeps its planned revenue. A frozen snapshot is never replaced.
router.post('/:id/finish', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (!assertCan(req, res, 'editMoney', { type: TYPE, doc: event })) return
    if (event.stage === 'finished') return finishedLocked(res)
    const refusal = finishRefusal(event)
    if (refusal) return res.status(400).json({ error: refusal })
    const now = Date.now()
    const snapshot = applySnapshotOnStage(event, 'post_production', req.body?.planSnapshot, now)
    const { set, push } = finishPatch(snapshot ? { ...event, planSnapshot: snapshot } : event, actorOf(req), now)
    if (snapshot) set.planSnapshot = snapshot
    const merged = { ...event, ...set, updatedAt: now, stageHistory: [...(event.stageHistory ?? []), push] }
    if (!validMerged(res, merged)) return
    await writeConditional(
      req, res, event, { $set: { ...set, updatedAt: now }, $push: { stageHistory: push } }, 'events.finished',
    )
  } catch (err) {
    fail(req, res, 'finish', err)
  }
})

// POST /api/v1/events/:id/reopen  (owner, only a finished event)
router.post('/:id/reopen', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (!assertCan(req, res, 'editMoney', { type: TYPE, doc: event })) return
    if (event.stage !== 'finished') return res.status(400).json({ error: 'REOPEN_FROM_STAGE' })
    const now = Date.now()
    const actor = actorOf(req)
    const push = { stage: 'post_production', at: now, by: actor.userId, byName: actor.name }
    const { finishedAt: _a, finishedBy: _b, ...closing } = event.closing ?? {}
    const merged = { ...event, stage: 'post_production', closing, updatedAt: now, stageHistory: [...(event.stageHistory ?? []), push] }
    if (!event.closing) delete merged.closing
    if (!validMerged(res, merged)) return
    await writeConditional(
      req, res, event,
      {
        $set: { stage: 'post_production', updatedAt: now },
        $unset: { 'closing.finishedAt': '', 'closing.finishedBy': '' },
        $push: { stageHistory: push },
      },
      'events.reopened',
    )
  } catch (err) {
    fail(req, res, 'reopen', err)
  }
})

// POST /api/v1/events/:id/refresh-plan  { planSnapshot }  (owner): replaces the snapshot, `frozenAt` kept
router.post('/:id/refresh-plan', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (!assertCan(req, res, 'editMoney', { type: TYPE, doc: event })) return
    if (event.stage === 'finished') return finishedLocked(res)
    const incoming = req.body?.planSnapshot
    if (!incoming || typeof incoming !== 'object') return res.status(400).json({ error: 'BAD_SNAPSHOT' })
    const now = Date.now()
    const planSnapshot = refreshedSnapshot(event, incoming, now)
    const set = { planSnapshot, updatedAt: now }
    if (event.closing) set.closing = syncClosingPlanned(event.closing, planSnapshot)
    if (!validMerged(res, { ...event, ...set })) return
    await writeConditional(req, res, event, { $set: set }, 'events.plan.refreshed')
  } catch (err) {
    fail(req, res, 'refresh', err)
  }
})

const LOGISTICS_DIFF_KEYS = ['status', 'quantity', 'text', 'payer', 'showToClient', 'label']
const isStr = v => typeof v === 'string'
const validAnswer = a => a && typeof a === 'object' && isStr(a.itemKey) && isStr(a.phase) && isStr(a.section) && isStr(a.status)

// PUT /api/v1/events/:id/logistics  { answers?, hiddenKeys?, environmentType?, venueProfileId?, meetingAt?, meetingWith?, phaseDone? }
// Owner only (editLogistics). Answers are merged by itemKey; a new or changed one is stamped with the actor and now.
router.put('/:id/logistics', verifyToken, requireModule('event_logistics'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (event.stage === 'finished') return finishedLocked(res)
    if (!assertCan(req, res, 'editLogistics', { type: TYPE, doc: event })) return
    const body = req.body ?? {}
    if ('answers' in body && body.answers !== undefined && (!Array.isArray(body.answers) || !body.answers.every(validAnswer))) {
      return res.status(400).json({ error: 'BAD_LOGISTICS' })
    }
    const now = Date.now()
    const { userId, name } = actorOf(req)
    if ('hiddenKeys' in body && body.hiddenKeys !== undefined && (!Array.isArray(body.hiddenKeys) || !body.hiddenKeys.every(isStr))) {
      return res.status(400).json({ error: 'BAD_LOGISTICS' })
    }
    const base = event.siteLogistics ?? { answers: [] }
    const answers = [...(base.answers ?? [])]
    for (const incoming of body.answers ?? []) {
      const { at: _at, by: _by, byName: _byName, ...clean } = incoming
      const idx = answers.findIndex(a => a.itemKey === clean.itemKey)
      const changed = idx < 0 || LOGISTICS_DIFF_KEYS.some(k => answers[idx][k] !== clean[k])
      if (!changed) continue
      const next = { ...clean, at: now, by: userId, byName: name }
      if (idx < 0) answers.push(next)
      else answers[idx] = next
    }
    const siteLogistics = { ...base, answers }
    if (Array.isArray(body.hiddenKeys)) siteLogistics.hiddenKeys = [...new Set(body.hiddenKeys)]
    if ('meetingAt' in body) siteLogistics.meetingAt = body.meetingAt
    if ('meetingWith' in body) siteLogistics.meetingWith = body.meetingWith
    if (body.phaseDone && typeof body.phaseDone === 'object') {
      const phaseDone = { ...(base.phaseDone ?? {}) }
      for (const [k, v] of Object.entries(body.phaseDone)) {
        if (v === null) delete phaseDone[k]
        else phaseDone[k] = v
      }
      siteLogistics.phaseDone = phaseDone
    }
    let logistics
    if (body.environmentType !== undefined || body.venueProfileId !== undefined) {
      logistics = {
        ...(event.logistics ?? { resolvedItems: [] }),
        environmentType: body.environmentType ?? event.logistics?.environmentType,
        venueProfileId: body.venueProfileId,
      }
      if (body.venueProfileId === null || body.venueProfileId === undefined) delete logistics.venueProfileId
      if (logistics.environmentType === undefined) delete logistics.environmentType
    }
    if (!validMerged(res, { ...event, siteLogistics, ...(logistics && { logistics }) })) return
    await writeConditional(req, res, event, { $set: { siteLogistics, ...(logistics && { logistics }), updatedAt: now } }, 'events.logistics.saved')
  } catch (err) {
    fail(req, res, 'logistics', err)
  }
})

// PUT /api/v1/events/:id/loading  { key, loaded }
// Any member of the business (markArrival), module event_logistics, not on a finished event. Ticking twice keeps the first
// stamp; one atomic pipeline update per key, so two people ticking at once do not overwrite each other.
router.put('/:id/loading', verifyToken, requireModule('event_logistics'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (event.stage === 'finished') return finishedLocked(res)
    if (!assertCan(req, res, 'markArrival', { type: TYPE, doc: event })) return
    const { key, loaded } = req.body ?? {}
    if (typeof key !== 'string' || !key.trim() || typeof loaded !== 'boolean') return res.status(400).json({ error: 'BAD_LOADING' })
    const current = event.siteLogistics?.loaded ?? []
    const has = current.some(r => r.key === key)
    if (loaded === has) return res.json(forReader(req, event))
    const now = Date.now()
    const { userId, name } = actorOf(req)
    const row = { key, at: now, by: userId, byName: name }
    const next = loaded ? [...current, row] : current.filter(r => r.key !== key)
    const base = event.siteLogistics ?? { answers: [] }
    if (!validMerged(res, { ...event, siteLogistics: { ...base, loaded: next } })) return
    const update = [{
      $set: {
        'siteLogistics.answers': { $ifNull: ['$siteLogistics.answers', []] },
        'siteLogistics.loaded': {
          $concatArrays: [
            { $filter: { input: { $ifNull: ['$siteLogistics.loaded', []] }, cond: { $ne: ['$$this.key', { $literal: key }] } } },
            { $literal: loaded ? [row] : [] },
          ],
        },
        updatedAt: now,
      },
    }]
    await writeConditional(req, res, event, update, 'events.loading.saved')
  } catch (err) {
    fail(req, res, 'loading', err)
  }
})

// PUT /api/v1/events/:id/returns  { key, label, planned, returned, missing, broken, lossCost? }
// Plan 853. Any member (markArrival) records one row's return; a cost that differs from the stored one needs editMoney.
// All-zero counts remove the row. One atomic pipeline update per key. The log never carries the label or the cost.
const RETURNS_MAX = 300
const RETURN_LIMIT = 100000
const isCount = v => Number.isInteger(v) && v >= 0 && v <= RETURN_LIMIT
router.put('/:id/returns', verifyToken, requireModule('event_logistics'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (event.stage === 'finished') return finishedLocked(res)
    const ctx = { type: TYPE, doc: event }
    if (!assertCan(req, res, 'markArrival', ctx)) return
    const { key, label, planned, returned, missing, broken, lossCost } = req.body ?? {}
    const bad = () => res.status(400).json({ error: 'BAD_RETURN' })
    if (typeof key !== 'string' || !key.trim() || key.length > 200) return bad()
    if (typeof label !== 'string' || !label.trim() || label.length > 120) return bad()
    if (!isCount(planned) || planned < 1 || !isCount(returned) || !isCount(missing) || !isCount(broken)) return bad()
    if (returned + missing + broken > planned) return bad()
    if (lossCost !== undefined && (typeof lossCost !== 'number' || !Number.isFinite(lossCost) || lossCost < 0 || lossCost > 10000000)) return bad()
    const current = event.siteLogistics?.returns ?? []
    const stored = current.find(r => r.key === key)
    if (lossCost !== undefined && lossCost !== (stored?.lossCost ?? 0) && !assertCan(req, res, 'editMoney', ctx)) return
    const remove = returned === 0 && missing === 0 && broken === 0
    if (!remove && !stored && current.length >= RETURNS_MAX) return bad()
    const now = Date.now()
    const { userId, name } = actorOf(req)
    const cost = lossCost !== undefined ? lossCost : stored?.lossCost
    const row = {
      key, label, planned, returned, missing, broken,
      ...(cost !== undefined && missing + broken > 0 && { lossCost: cost }),
      at: now, by: userId, byName: name,
    }
    const next = [...current.filter(r => r.key !== key), ...(remove ? [] : [row])]
    const base = event.siteLogistics ?? { answers: [] }
    if (!validMerged(res, { ...event, siteLogistics: { ...base, returns: next } })) return
    const update = [{
      $set: {
        'siteLogistics.answers': { $ifNull: ['$siteLogistics.answers', []] },
        'siteLogistics.returns': {
          $concatArrays: [
            { $filter: { input: { $ifNull: ['$siteLogistics.returns', []] }, cond: { $ne: ['$$this.key', { $literal: key }] } } },
            { $literal: remove ? [] : [row] },
          ],
        },
        updatedAt: now,
      },
    }]
    await writeConditional(req, res, event, update, 'events.returns.saved')
  } catch (err) {
    fail(req, res, 'returns', err)
  }
})

// PUT /api/v1/events/:id/shopping  { key, taken } | { addExtra: { name, qtyText?, note? } } | { removeExtra: id }
// Any member of the business (markArrival), not on a finished event. One change per call, one atomic pipeline update.
const SHOP_TICKS_MAX = 600
const SHOP_EXTRAS_MAX = 100
const badShopping = res => res.status(400).json({ error: 'BAD_SHOPPING' })
const optText = (v, max) => v === undefined || (typeof v === 'string' && v.trim().length <= max)

router.put('/:id/shopping', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (event.stage === 'finished') return finishedLocked(res)
    if (!assertCan(req, res, 'markArrival', { type: TYPE, doc: event })) return
    const body = req.body
    if (!body || typeof body !== 'object' || Array.isArray(body)) return badShopping(res)
    const keys = Object.keys(body)
    const taken = event.shopping?.taken ?? []
    const extras = event.shopping?.extras ?? []
    const now = Date.now()
    const { userId, name } = actorOf(req)
    let update
    let next
    if (keys.length === 2 && keys.includes('key') && keys.includes('taken')) {
      const { key, taken: on } = body
      if (typeof key !== 'string' || !key.trim() || key.length > 200 || typeof on !== 'boolean') return badShopping(res)
      const has = taken.some(r => r.key === key)
      if (on === has) return res.json(forReader(req, event))
      if (on && taken.length >= SHOP_TICKS_MAX) return badShopping(res)
      const row = { key, at: now, by: userId, byName: name }
      next = { ...event.shopping, taken: on ? [...taken, row] : taken.filter(r => r.key !== key) }
      update = [{
        $set: {
          'shopping.taken': {
            $concatArrays: [
              { $filter: { input: { $ifNull: ['$shopping.taken', []] }, cond: { $ne: ['$$this.key', { $literal: key }] } } },
              { $literal: on ? [row] : [] },
            ],
          },
          updatedAt: now,
        },
      }]
    } else if (keys.length === 1 && keys[0] === 'addExtra') {
      const x = body.addExtra
      if (!x || typeof x !== 'object' || Array.isArray(x)) return badShopping(res)
      if (Object.keys(x).some(k => !['name', 'qtyText', 'note'].includes(k))) return badShopping(res)
      const itemName = typeof x.name === 'string' ? x.name.trim() : ''
      if (!itemName || itemName.length > 80 || !optText(x.qtyText, 40) || !optText(x.note, 200)) return badShopping(res)
      if (extras.length >= SHOP_EXTRAS_MAX) return badShopping(res)
      const row = { id: newId(), name: itemName, at: now, by: userId, byName: name }
      if (x.qtyText?.trim()) row.qtyText = x.qtyText.trim()
      if (x.note?.trim()) row.note = x.note.trim()
      next = { ...event.shopping, extras: [...extras, row] }
      update = [{
        $set: {
          'shopping.extras': { $concatArrays: [{ $ifNull: ['$shopping.extras', []] }, { $literal: [row] }] },
          updatedAt: now,
        },
      }]
    } else if (keys.length === 1 && keys[0] === 'removeExtra') {
      const id = body.removeExtra
      if (typeof id !== 'string' || !id.trim() || id.length > 60) return badShopping(res)
      const tickKey = `x:${id}`
      next = {
        ...event.shopping,
        extras: extras.filter(r => r.id !== id),
        taken: taken.filter(r => r.key !== tickKey),
      }
      update = [{
        $set: {
          'shopping.extras': { $filter: { input: { $ifNull: ['$shopping.extras', []] }, cond: { $ne: ['$$this.id', { $literal: id }] } } },
          'shopping.taken': { $filter: { input: { $ifNull: ['$shopping.taken', []] }, cond: { $ne: ['$$this.key', { $literal: tickKey }] } } },
          updatedAt: now,
        },
      }]
    } else {
      return badShopping(res)
    }
    if (!validMerged(res, { ...event, shopping: next })) return
    await writeConditional(req, res, event, update, 'events.shopping.saved')
  } catch (err) {
    fail(req, res, 'shopping', err)
  }
})

// PUT /api/v1/events/:id/dietary  { needs: [...] }  Plan 838: replaces the guests' dietary needs (edit right on the event).
// The log line holds counts only: allergies are health data.
router.put('/:id/dietary', verifyToken, requireModule('events'), async (req, res) => {
  try {
    const event = await loadEvent(req, res)
    if (!event) return
    if (event.stage === 'finished') return finishedLocked(res)
    if (!assertCan(req, res, 'edit', { type: TYPE, doc: event })) return
    // Plan 838: a consultant reads the guests' health needs, never changes them (the shared 'edit' right allows him).
    if (req.user.businessRole === 'consultant') return res.status(403).json(FORBIDDEN)
    const incoming = req.body?.needs
    if (!Array.isArray(incoming) || incoming.length > DIETARY_NEEDS_MAX) return res.status(400).json({ error: 'BAD_DIETARY' })
    const seen = new Set()
    const dietaryNeeds = []
    for (const item of incoming) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return res.status(400).json({ error: 'BAD_DIETARY' })
      const keepId = typeof item._id === 'string' && item._id.length > 0 && item._id.length <= 60 && !seen.has(item._id)
      const need = { ...item, _id: keepId ? item._id : newId() }
      seen.add(need._id)
      if (!dietaryNeedSchema.safeParse(need).success) return res.status(400).json({ error: 'BAD_DIETARY' })
      dietaryNeeds.push(need)
    }
    if (!validMerged(res, { ...event, dietaryNeeds })) return
    await writeConditional(req, res, event, { $set: { dietaryNeeds, updatedAt: Date.now() } }, 'events.dietary.saved')
  } catch (err) {
    fail(req, res, 'dietary', err)
  }
})

module.exports = router
