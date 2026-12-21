'use strict'
/**
 * Plan 549 (contract C-REQUEST): the one door for customer requests. The generic data API only reads `requests`
 * (writes answer 405 USE_ROUTER); every write, and every status, is made here with the actor from `actorOf`.
 * Plan 550 adds approve, decline and the decision log (approve / decline / ask) to this router.
 */
const { Router } = require('express')
const { publishAfterWrite } = require('../services/live-bus')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { requireModule, businessModules } = require('../middleware/require-module')
const { checkStoredDoc } = require('../middleware/validate')
const { dataWriteLimiter } = require('../middleware/write-limit')
const { scopeFilter } = require('../utils/business-scope')
const { assertCan } = require('../utils/permissions')
const { actorOf } = require('../utils/actor')
const { newId } = require('../utils/id')
const { newPublicToken } = require('../utils/public-token')
const { createRequest, runQualify } = require('../utils/request-create')
const { LIVE } = require('../jobs/purge-deleted')
const { expireDue } = require('../utils/request-expiry')
const { buildNewEventDoc } = require('../utils/event-create')
const { newNote } = require('../utils/event-stage')
const tb = require('../services/table-bookings')
const holds = require('../services/table-holds')
const { jerusalemEpoch } = require('../generated/schemas/front-desk/local-time')
const { textOrKey } = require('../utils/fixed-text')
const {
  REQUEST_STATUSES, DECLINE_REASONS, manualRequestInputSchema, wantedSchema, requestAnswersSchema,
} = require('../generated/schemas/entities/request.schema')

const TYPE = 'requests'
const router = Router()

// Plan 872: a notice after each write; an approve also creates a booking or an event and updates the client.
router.use(publishAfterWrite((path, req, body) => {
  const id = path.split('/').filter(Boolean)[0]
  const own = { entity: 'requests', ids: id ? [id] : [body?._id], kind: id ? 'update' : 'create' }
  return path.endsWith('/approve')
    ? [own, { entity: 'bookings', ids: [], kind: 'create' }, { entity: 'menuEvents', ids: [], kind: 'create' }, { entity: 'clients', ids: [], kind: 'update' }]
    : [own]
}))
const NOT_FOUND = { error: 'Request not found' }
/** Statuses a member may still change what the customer wants in. */
const OPEN = ['new', 'qualified', 'needs_info']
/** Legal member moves (plan 549 P0). Anything else, including every move out of a decided status, is BAD_STATUS. */
const MOVES = {
  new: ['qualified', 'needs_info', 'cancelled'],
  qualified: ['needs_info', 'cancelled'],
  needs_info: ['qualified', 'cancelled'],
}
const NOTE_MAX = 2000
const DEFAULT_DURATION_MINUTES = 60
const NEEDS_PARTY = ['table', 'tasting']
const isKey = v => typeof v === 'string' && /^[a-z0-9]{6,12}$/.test(v)
const NEW_KIND = { event: 'event_client', tasting: 'event_client', consultation: 'event_client', table: 'diner' }

router.use(dataWriteLimiter)

const db = () => mongoose.connection.db
const scopeOf = req => ({ _id: req.params.id, ...scopeFilter(req), ...LIVE })

async function loadRequest(req, res) {
  const found = await db().collection(TYPE).findOne(scopeOf(req))
  if (!found) res.status(404).json(NOT_FOUND)
  return found
}

/** Zod check of the document as it will be stored; sends the 400 and returns false when invalid. */
function validMerged(res, merged) {
  const check = checkStoredDoc(TYPE, merged)
  if (check.ok) return true
  res.status(400).json({ error: 'Validation failed', issues: check.issues })
  return false
}

function fail(req, res, name, err) {
  req.log.error({ err, event: `requests.${name}.failed` })
  res.status(500).json({ error: 'Server error' })
}

/**
 * Conditional on the status that was read, so two concurrent writes cannot both land (409 STATUS_CHANGED).
 * Sends the response and returns null when the request is gone or has moved.
 */
async function writeConditional(req, res, read, set, push) {
  const result = await db().collection(TYPE).findOneAndUpdate(
    { ...scopeOf(req), status: read.status },
    { $set: set, ...(push && { $push: { statusHistory: push } }) },
    { returnDocument: 'after' },
  )
  if (result) return result
  const still = await db().collection(TYPE).findOne(scopeOf(req), { projection: { _id: 1 } })
  if (still) res.status(409).json({ error: 'STATUS_CHANGED' })
  else res.status(404).json(NOT_FOUND)
  return null
}

const loadProfile = businessId => db().collection('frontDeskProfiles').findOne({ businessId, ...LIVE })

/**
 * Plan 550: one decision-log row. Ids, enums and numbers only: never the guest's name, phone or any free text.
 * `editedFields` are `wanted` keys. Written after the decision is stored.
 */
async function writeDecision(req, request, action, editedFields, now) {
  const actor = actorOf(req)
  const doc = {
    _id: newId(),
    schemaVersion: 2,
    businessId: request.businessId,
    createdBy: actor.userId,
    createdAt: now,
    updatedAt: now,
    requestId: request._id,
    ...(request.suggested?.action && { suggestion: request.suggested.action }),
    ...(request.qualification?.verdict && { verdict: request.qualification.verdict }),
    decidedAction: action,
    decidedBy: actor.userId,
    editedFields,
    secondsToDecision: Math.max(0, Math.round((now - request.createdAt) / 1000)),
    at: now,
  }
  const check = checkStoredDoc('decisionLog', doc)
  if (!check.ok) throw new Error('decisionLog row failed validation')
  await db().collection('decisionLog').insertOne(doc)
}

/** One line `label: value` per stored answer, in the dictionary's words, cut to the note limit; '' when there are none. */
const answersSummary = answers => (answers ?? []).map(a => `${textOrKey(a.label)}: ${textOrKey(a.value)}`).join('\n').slice(0, NOTE_MAX)

/** The event a request becomes (map delta 6): the shared builder plus the answers as the first note. */
function eventOutcome(request, wanted, ctx) {
  const name = [request.guestName, wanted.eventTypeKey, wanted.date].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
  const doc = buildNewEventDoc({
    name,
    clientId: request.clientId,
    clientName: request.guestName,
    clientPhone: request.guestPhone,
    ...(wanted.date && { eventDate: wanted.date }),
    ...(wanted.time && { startTime: wanted.time }),
    guestCount: wanted.partySize ?? 0,
    eventType: wanted.eventTypeKey ?? '',
    servingType: '',
    sections: [],
  }, ctx)
  const summary = answersSummary(request.answers)
  if (summary) {
    const made = newNote(summary, ctx.actor, ctx.now, newId())
    if (made.ok) doc.notes = [made.note]
  }
  return doc
}

/** The booking a request becomes, or `{ missing: [...] }` when the date, time or party size is not there. */
function bookingOutcome(request, wanted, profile, ctx) {
  const partySize = wanted.partySize ?? (request.kind === 'consultation' ? 1 : undefined)
  const missing = [
    ...(wanted.date ? [] : ['date']),
    ...(wanted.time ? [] : ['time']),
    ...(partySize || !NEEDS_PARTY.includes(request.kind) ? [] : ['partySize']),
  ]
  if (missing.length) return { missing }
  const durationMinutes = profile?.requestKinds?.[request.kind]?.defaultDurationMinutes ?? DEFAULT_DURATION_MINUTES
  const startAt = jerusalemEpoch(wanted.date, wanted.time)
  return {
    doc: {
      _id: ctx._id,
      schemaVersion: 2,
      userId: ctx.actor.userId,
      businessId: ctx.businessId,
      createdBy: ctx.actor.userId,
      createdAt: ctx.now,
      updatedAt: ctx.now,
      kind: request.kind,
      status: 'confirmed',
      source: 'request',
      date: wanted.date,
      time: wanted.time,
      startAt,
      endAt: startAt + durationMinutes * 60000,
      durationMinutes,
      partySize: partySize ?? 1,
      clientId: request.clientId,
      guestName: request.guestName,
      guestPhone: request.guestPhone,
      requestId: request._id,
      statusHistory: [{ status: 'confirmed', at: ctx.now, by: ctx.actor.userId, byName: ctx.actor.name, via: 'member' }],
      publicToken: newPublicToken(),
    },
  }
}

/** Plan 556 (R-19): a test request touches no client: `clientId` is the placeholder `__test__`, no counter moves. */
const TEST_CLIENT_ID = '__test__'

async function createTestRequest(businessId, profile, input, actor) {
  const now = Date.now()
  const { status, qualification } = runQualify(profile, input.kind, input.wanted, input.answers, now)
  const doc = {
    _id: newId(), schemaVersion: 2, userId: actor.userId, businessId, createdBy: actor.userId, createdAt: now, updatedAt: now,
    kind: input.kind, status, channel: 'manual', clientId: TEST_CLIENT_ID, guestName: input.guestName, guestPhone: input.guestPhone,
    wanted: input.wanted, answers: input.answers, qualification,
    statusHistory: [{ status, at: now, by: actor.userId, byName: actor.name, via: 'member' }],
    publicToken: newPublicToken(), test: true,
  }
  const check = checkStoredDoc(TYPE, doc)
  if (!check.ok) throw Object.assign(new Error('INVALID_DOC'), { code: 'INVALID_DOC', issues: check.issues })
  await db().collection(TYPE).insertOne(doc)
  return doc
}

// POST /api/v1/requests/:id/approve  { wanted?, note? }  - one call: claim, create the event or booking, update the client, log
router.post('/:id/approve', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const { note, tableKeys } = req.body ?? {}
    const overrides = wantedSchema.safeParse(req.body?.wanted ?? {})
    if (!overrides.success || (note !== undefined && (typeof note !== 'string' || note.length > 500))) {
      return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    }
    if (tableKeys !== undefined && !(Array.isArray(tableKeys) && tableKeys.length >= 1 && tableKeys.length <= 4 && tableKeys.every(isKey))) {
      return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    }
    if (!assertCan(req, res, 'manageRequests', { type: TYPE })) return
    const { businessId } = scopeFilter(req)
    const now = Date.now()
    await expireDue(db(), businessId, now)
    const current = await loadRequest(req, res)
    if (!current) return
    if (!assertCan(req, res, 'manageRequests', { type: TYPE, doc: current })) return
    if (!OPEN.includes(current.status)) return res.status(409).json({ error: 'ALREADY_DECIDED' })

    // Plan 685 (C-BOOK2): a table request of a business with `tables` takes a held table; every other case is as before.
    const tablePath = current.kind === 'table' && current.test !== true
      && (await businessModules(current.businessId)).includes('tables')
    if (tableKeys !== undefined && !tablePath) return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    if (tableKeys !== undefined && !assertCan(req, res, 'editFrontDesk', { type: TYPE })) return

    if (current.test === true) {
      // Plan 556 (R-19): a test request is only marked approved; no event, booking, client change or decision row.
      const actor = actorOf(req)
      const entry = { status: 'approved', at: now, by: actor.userId, byName: actor.name, via: 'member', ...(note && { note }) }
      const after = { ...current, status: 'approved', updatedAt: now, statusHistory: [...current.statusHistory, entry] }
      if (!validMerged(res, after)) return
      const result = await writeConditional(req, res, current, { status: 'approved', updatedAt: now }, entry)
      if (!result) return
      req.log.info({ event: 'requests.approved', kind: current.kind, test: true })
      return res.json({ ok: true, request: result, test: true })
    }

    const wanted = { ...current.wanted, ...overrides.data }
    const editedFields = Object.keys(overrides.data).filter(k => JSON.stringify(overrides.data[k]) !== JSON.stringify(current.wanted?.[k]))
    const actor = actorOf(req)
    const outcomeId = newId()
    const ctx = { actor, businessId: current.businessId, _id: outcomeId, now }
    const isEvent = current.kind === 'event'
    const outcomeType = isEvent ? 'menuEvent' : 'booking'
    const outcomeCollection = isEvent ? 'menuEvents' : 'bookings'

    // The outcome is built and checked before the claim, so a bad one never touches the request.
    let outcome
    if (isEvent) {
      outcome = eventOutcome(current, wanted, ctx)
    } else {
      const built = bookingOutcome(current, wanted, await loadProfile(current.businessId), ctx)
      if (built.missing) return res.status(400).json({ error: 'MISSING_BOOKING_FIELDS', fields: built.missing })
      outcome = built.doc
    }
    let tableCount
    if (tablePath) {
      const tctx = await tb.loadTableContext(db(), current.businessId)
      if (tableKeys !== undefined && !tb.checkTables(tctx.plan, tableKeys)) return res.status(400).json({ error: 'BAD_TABLES' })
      const r = await tb.reserveTable(db(), {
        booking: { _id: outcomeId, businessId: current.businessId }, ctx: tctx, date: wanted.date, time: wanted.time,
        partySize: outcome.partySize, onlineOnly: false, tableKeys, now,
      })
      if (!r.ok) {
        req.log.info({ event: 'requests.approve.no_table', reason: r.reason })
        return res.status(409).json({ error: 'NO_TABLE', reason: r.reason, alternatives: r.alternatives })
      }
      outcome = {
        ...outcome, startAt: r.startAt, endAt: r.endAt, durationMinutes: r.durationMinutes, tableKeys: r.tableKeys,
        ...(r.areaKey && { areaKey: r.areaKey }), ...(r.override && { override: true }),
      }
      tableCount = r.tableKeys.length
    }
    const releaseHold = () => (tablePath ? holds.release(db(), current.businessId, outcomeId) : undefined)

    const check = checkStoredDoc(outcomeCollection, outcome)
    if (!check.ok) {
      await releaseHold()
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }

    const entry = { status: 'approved', at: now, by: actor.userId, byName: actor.name, via: 'member', ...(note && { note }) }
    const requestOutcome = { type: outcomeType, id: outcomeId }
    const after = { ...current, status: 'approved', wanted, updatedAt: now, outcome: requestOutcome, statusHistory: [...current.statusHistory, entry] }
    if (!validMerged(res, after)) {
      await releaseHold()
      return
    }

    // Claim: only one concurrent approve (or decline) can move the request out of the status that was read.
    const claimed = await db().collection(TYPE).findOneAndUpdate(
      { ...scopeOf(req), status: current.status },
      { $set: { status: 'approved', wanted, updatedAt: now, outcome: requestOutcome }, $push: { statusHistory: entry } },
      { returnDocument: 'after' },
    )
    if (!claimed) {
      await releaseHold()
      return res.status(409).json({ error: 'ALREADY_DECIDED' })
    }

    try {
      await db().collection(outcomeCollection).insertOne(outcome)
    } catch (err) {
      // No transactions: undo the claim (only while it is still ours), then answer the error.
      await db().collection(TYPE).updateOne(
        { ...scopeOf(req), status: 'approved', 'outcome.id': outcomeId },
        { $set: { status: current.status, wanted: current.wanted, updatedAt: current.updatedAt }, $unset: { outcome: '' }, $pop: { statusHistory: 1 } },
      )
      await releaseHold()
      return fail(req, res, 'approve', err)
    }

    const clients = db().collection('clients')
    const client = await clients.findOne({ _id: current.clientId, businessId: current.businessId })
    if (client) {
      const kinds = [...new Set([...(client.kinds ?? []).filter(k => k !== 'lead'), NEW_KIND[current.kind]])].slice(-3)
      await clients.updateOne(
        { _id: client._id, businessId: current.businessId },
        { $set: { kinds, lastContactAt: now, updatedAt: now }, $inc: { [isEvent ? 'counters.events' : 'counters.bookings']: 1 } },
      )
    }
    await writeDecision(req, current, 'approve', editedFields, now)
    req.log.info({ event: 'requests.approved', kind: current.kind, outcomeType, ...(tablePath && { tables: tableCount }) })
    res.json({ request: claimed, outcome })
  } catch (err) {
    fail(req, res, 'approve', err)
  }
})

// POST /api/v1/requests/:id/decline  { reason, text? }
router.post('/:id/decline', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const { reason, text } = req.body ?? {}
    if (!DECLINE_REASONS.includes(reason)) return res.status(400).json({ error: 'BAD_REASON' })
    if (text !== undefined && (typeof text !== 'string' || text.length > 500)) return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    if (!assertCan(req, res, 'manageRequests', { type: TYPE })) return
    const now = Date.now()
    await expireDue(db(), scopeFilter(req).businessId, now)
    const current = await loadRequest(req, res)
    if (!current) return
    if (!assertCan(req, res, 'manageRequests', { type: TYPE, doc: current })) return
    if (!OPEN.includes(current.status)) return res.status(409).json({ error: 'ALREADY_DECIDED' })
    const actor = actorOf(req)
    const entry = { status: 'declined', at: now, by: actor.userId, byName: actor.name, via: 'member', ...(text && { note: text }) }
    const decline = { reason, ...(text && { text }), at: now, by: actor.userId }
    if (!validMerged(res, { ...current, status: 'declined', decline, updatedAt: now, statusHistory: [...current.statusHistory, entry] })) return
    const result = await db().collection(TYPE).findOneAndUpdate(
      { ...scopeOf(req), status: current.status },
      { $set: { status: 'declined', decline, updatedAt: now }, $push: { statusHistory: entry } },
      { returnDocument: 'after' },
    )
    if (!result) return res.status(409).json({ error: 'ALREADY_DECIDED' })
    if (current.test !== true) await writeDecision(req, current, 'decline', [], now)
    req.log.info({ event: 'requests.declined', kind: current.kind, reason })
    res.json(result)
  } catch (err) {
    fail(req, res, 'decline', err)
  }
})

// POST /api/v1/requests  { kind, clientId? | guestName + guestPhone, wanted, answers? }  (a phone request, typed by a member)
router.post('/', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const parsed = manualRequestInputSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: 'BAD_REQUEST_INPUT',
        issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })),
      })
    }
    if (!assertCan(req, res, 'manageRequests', { type: TYPE })) return
    const input = parsed.data
    const { businessId } = scopeFilter(req)
    const profile = await loadProfile(businessId)
    if (!profile) return res.status(409).json({ error: 'NO_PROFILE' })

    let created
    try {
      created = input.test === true
        ? { request: await createTestRequest(businessId, profile, input, actorOf(req)) }
        : await createRequest(db(), businessId, profile, input, { channel: 'manual', actor: actorOf(req), via: 'member' })
    } catch (err) {
      if (err?.code === 'CLIENT_NOT_FOUND') return res.status(404).json({ error: 'CLIENT_NOT_FOUND' })
      if (err?.code === 'BAD_CLIENT') return res.status(400).json({ error: 'BAD_REQUEST_INPUT', issues: err.issues ?? [] })
      if (err?.code === 'INVALID_DOC') return res.status(400).json({ error: 'Validation failed', issues: err.issues })
      throw err
    }
    const doc = created.request
    const { status } = doc
    req.log.info({ event: 'requests.created', kind: doc.kind, status, channel: doc.channel })
    res.status(201).json(doc)
  } catch (err) {
    fail(req, res, 'create', err)
  }
})

// PUT /api/v1/requests/:id/status  { status, note? }
router.put('/:id/status', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const { status, note } = req.body ?? {}
    if (!REQUEST_STATUSES.includes(status) || (note !== undefined && (typeof note !== 'string' || note.length > 500))) {
      return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    }
    const current = await loadRequest(req, res)
    if (!current) return
    if (!assertCan(req, res, 'manageRequests', { type: TYPE, doc: current })) return
    if (!(MOVES[current.status] ?? []).includes(status)) return res.status(409).json({ error: 'BAD_STATUS' })
    const now = Date.now()
    const actor = actorOf(req)
    const entry = { status, at: now, by: actor.userId, byName: actor.name, via: 'member', ...(note && { note }) }
    if (!validMerged(res, { ...current, status, updatedAt: now, statusHistory: [...current.statusHistory, entry] })) return
    const result = await writeConditional(req, res, current, { status, updatedAt: now }, entry)
    if (!result) return
    if (status === 'needs_info' && current.test !== true) await writeDecision(req, current, 'ask', [], now)
    req.log.info({ event: 'requests.status.changed', from: current.status, to: status })
    res.json(result)
  } catch (err) {
    fail(req, res, 'status', err)
  }
})

// PUT /api/v1/requests/:id/wanted  { wanted, answers? }
router.put('/:id/wanted', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const wanted = wantedSchema.safeParse(req.body?.wanted)
    const answers = req.body?.answers === undefined ? { success: true, data: undefined } : requestAnswersSchema.safeParse(req.body.answers)
    if (!wanted.success || !answers.success) return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    const current = await loadRequest(req, res)
    if (!current) return
    if (!assertCan(req, res, 'manageRequests', { type: TYPE, doc: current })) return
    if (!OPEN.includes(current.status)) return res.status(409).json({ error: 'ALREADY_DECIDED' })
    const profile = await loadProfile(current.businessId)
    if (!profile) return res.status(409).json({ error: 'NO_PROFILE' })

    const now = Date.now()
    const nextAnswers = answers.data ?? current.answers
    const { status, qualification } = runQualify(profile, current.kind, wanted.data, nextAnswers, now)
    const changed = status !== current.status
    const actor = actorOf(req)
    const entry = { status, at: now, by: actor.userId, byName: actor.name, via: 'member' }
    const set = { wanted: wanted.data, answers: nextAnswers, qualification, status, updatedAt: now }
    const merged = { ...current, ...set, statusHistory: changed ? [...current.statusHistory, entry] : current.statusHistory }
    if (!validMerged(res, merged)) return
    const result = await writeConditional(req, res, current, set, changed ? entry : undefined)
    if (!result) return
    req.log.info({ event: 'requests.wanted.updated', kind: current.kind, status })
    res.json(result)
  } catch (err) {
    fail(req, res, 'wanted', err)
  }
})

module.exports = router
