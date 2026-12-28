'use strict'
/** Plan 425: the caller's business. Plan 428: the owner's team (list, add, remove). Plan 429: owner-only settings. Plan 431: owner-only opening baseline and setup status. Plan 477: owner-only stages staff may see. Plan 764: owner-only default menu design. */
const { Router } = require('express')
const { publishAfterWrite } = require('../services/live-bus')
const { createRateLimiter } = require('../middleware/rate-limit')
const { verifyToken } = require('../middleware/auth')
const { requireModule } = require('../middleware/require-module')
const { getBusiness, setHiddenLogisticsKeys, setStaffVisibleStages, setBusinessName, setBusinessKind, setBusinessSettings, freezeInvoiceVatRate, setBusinessBaseline, setMenuDesignDefault } = require('../services/business')
const { assertCan, can } = require('../utils/permissions')
const { checkStoredDoc } = require('../middleware/validate')
const { actorOf } = require('../utils/actor')
const { frontDeskSetup } = require('../services/front-desk-setup')
const { BASE_DESIGN_ID } = require('../generated/schemas/menu-design')
const { frontDeskIntakeSchema } = require('../generated/schemas/front-desk-intake.schema')
const { templateFor } = require('../generated/schemas/front-desk-templates')
const { isValidUsername, isValidPasswordHash, releasedUsername, cleanDisplayName, DISPLAY_NAME_MAX } = require('../utils/username')
const { newId } = require('../utils/id')
const User = require('../models/user.model')
const { STAFF_EMAIL_DOMAIN } = require('../utils/user-email')
const { revokeAllSessions } = require('../services/sessions')
const loginThrottle = require('../services/login-throttle')
const invites = require('../services/team-invites')
const { modulesOf, modulesForKind } = require('../generated/schemas/modules')
const { businessSettingsSchema, businessNameInputSchema, businessKindInputSchema, staffVisibleStagesInputSchema, logisticsHiddenInputSchema, baselineInputSchema, menuDesignDefaultInputSchema,BUSINESS_SETTINGS_DEFAULTS } = require('../generated/schemas/entities')
const mongoose = require('mongoose')
const { buildUsageReport, resolveRange, BadRangeError } = require('../services/usage-report')
const { lastActiveByUser } = require('../utils/usage-stats')
const { scopeFilter } = require('../utils/business-scope')
const { LIVE, NOT_MASTER_CLONE } = require('../jobs/purge-deleted')

const router = Router()

// Plan 872: a notice after each settings or team write (the entity name only; the reads decide what each person sees).
router.use(publishAfterWrite(path => ({ entity: path.startsWith('/team') ? 'team' : 'business', ids: [], kind: 'update' })))


// Team routes are not under the /api/v1/data write limiter, and POST creates accounts, so POST is rate limited.
const teamLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: req => String(req.user?.userId ?? 'anonymous'),
  validate: { keyGeneratorIpFallback: false },
  message: 'Too many team requests, please try again later',
})

/** Plan 723: settings keys older forms do not send; a PUT without one keeps the stored value. */
const OPTIONAL_SETTINGS_KEYS = ['priceRiseAlertPct', 'vatRatePct', 'dealerType', 'monthTargets', 'labourRates', 'deliveryCommission']

// GET /api/v1/business — the business document of the signed-in user; `settings` always has the defaults filled in (nothing is written on read). Any member may read it.
router.get('/', verifyToken, async (req, res) => {
  try {
    const business = await getBusiness(req.user.businessId)
    if (!business) return res.status(404).json({ error: 'Business not found' })
    const { platformHistory: _platformHistory, prepared, ...visible } = business // the platform admin's own notes stay off the member's copy
    // ADR 0041: only the platform admin learns that a kitchen was loaded from a file (the app then never offers to publish from it).
    if (prepared && req.user.isPlatformAdmin === true) visible.prepared = prepared
    // Plan 917 (ADR 0038): staff get the default settings (no pay rates, no month targets) and no baseline.
    if (req.user.businessRole === 'staff') {
      const { baseline: _baseline, ...rest } = visible
      const { monthTargets: _targets, ...defaults } = BUSINESS_SETTINGS_DEFAULTS
      return res.json({ ...rest, settings: { ...defaults } })
    }
    res.json({ ...visible, settings: { ...BUSINESS_SETTINGS_DEFAULTS, ...(business.settings ?? {}) } })
  } catch (err) {
    req.log.error({ err, event: 'business.get.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/settings — the owner sets the three business numbers. Only ever writes the caller's own business.
router.put('/settings', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const parsed = businessSettingsSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.settings.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    // A body without an optional key keeps the stored value (an older form must not wipe it).
    let settings = parsed.data
    const storedSettings = (await getBusiness(req.user.businessId))?.settings ?? {}
    if (OPTIONAL_SETTINGS_KEYS.some(key => settings[key] === undefined)) {
      for (const key of OPTIONAL_SETTINGS_KEYS) {
        if (settings[key] === undefined && storedSettings[key] !== undefined) settings = { ...settings, [key]: storedSettings[key] }
      }
    }
    // Plan 921: the invoices made so far keep the old rate; this is the last moment it is known.
    const oldVatRatePct = storedSettings.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct
    if (settings.vatRatePct !== undefined && settings.vatRatePct !== oldVatRatePct) {
      await freezeInvoiceVatRate(req.user.businessId, oldVatRatePct)
    }
    const result = await setBusinessSettings(req.user.businessId, settings)
    if (!result.matchedCount) return res.status(404).json({ error: 'Business not found' })
    req.log.info({ event: 'business.settings.saved' })
    res.json({ settings })
  } catch (err) {
    req.log.error({ err, event: 'business.settings.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/name — the owner renames the business (plan 472). Only ever writes the caller's own business.
router.put('/name', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const parsed = businessNameInputSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.name.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const result = await setBusinessName(req.user.businessId, parsed.data.name)
    if (!result.matchedCount) return res.status(404).json({ error: 'Business not found' })
    req.log.info({ event: 'business.name.saved' })
    res.json({ name: parsed.data.name })
  } catch (err) {
    req.log.error({ err, event: 'business.name.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/kind — the owner sets the kind of business (plan 798). Stores only the kind; never writes `modules`.
router.put('/kind', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const parsed = businessKindInputSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.kind.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const business = await setBusinessKind(req.user.businessId, parsed.data.kind)
    if (!business) return res.status(404).json({ error: 'Business not found' })
    const have = modulesOf(business)
    req.log.info({ event: 'business.kind.saved' })
    res.json({ businessKind: parsed.data.kind, missingModules: modulesForKind(parsed.data.kind).filter(key => !have.includes(key)) })
  } catch (err) {
    req.log.error({ err, event: 'business.kind.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/staff-visible-stages — the owner picks the event stages staff may see (plan 477). Only the caller's own business.
router.put('/staff-visible-stages', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const parsed = staffVisibleStagesInputSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.staff_stages.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const result = await setStaffVisibleStages(req.user.businessId, parsed.data.stages)
    if (!result.matchedCount) return res.status(404).json({ error: 'Business not found' })
    req.log.info({ event: 'business.staff_stages.saved', count: result.staffVisibleStages.length })
    res.json({ staffVisibleStages: result.staffVisibleStages })
  } catch (err) {
    req.log.error({ err, event: 'business.staff_stages.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/logistics-hidden — the owner's whole list of hidden logistics questions (plan 579). Only the caller's own business.
router.put('/logistics-hidden', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const parsed = logisticsHiddenInputSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.logistics_hidden.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const result = await setHiddenLogisticsKeys(req.user.businessId, parsed.data.keys)
    if (!result.matchedCount) return res.status(404).json({ error: 'Business not found' })
    req.log.info({ event: 'business.logistics_hidden.saved', count: result.hiddenLogisticsKeys.length })
    res.json({ hiddenLogisticsKeys: result.hiddenLogisticsKeys })
  } catch (err) {
    req.log.error({ err, event: 'business.logistics_hidden.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/menu-design-default — the owner picks the design menus wear by default (plan 764). Only the caller's own business.
router.put('/menu-design-default', verifyToken, requireModule('menu_design'), async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const parsed = menuDesignDefaultInputSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.menu_design_default.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const { designId } = parsed.data
    // Plan 777: the built-in plain look is no stored design, so there is nothing to look up.
    if (designId !== BASE_DESIGN_ID) {
      const design = await mongoose.connection.db.collection('menuDesigns')
        .findOne({ _id: designId, ...scopeFilter(req), ...LIVE }, { projection: { _id: 1 } })
      if (!design) return res.status(404).json({ error: 'Design not found' })
    }
    const result = await setMenuDesignDefault(req.user.businessId, designId)
    if (!result.matchedCount) return res.status(404).json({ error: 'Business not found' })
    req.log.info({ event: 'business.menu_design_default.saved', designId })
    res.json({ menuDesign: result.menuDesign })
  } catch (err) {
    req.log.error({ err, event: 'business.menu_design_default.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/baseline —the owner stores how the business ran before FoodVibe. Whole replace; `filledAt` is always server-set.
router.put('/baseline', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const { filledAt: _ignored, ...body } = req.body && typeof req.body === 'object' ? req.body : {}
    const parsed = baselineInputSchema.safeParse(body)
    if (!parsed.success) {
      req.log.info({ event: 'business.baseline.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const baseline = { ...parsed.data, filledAt: Date.now() }
    const result = await setBusinessBaseline(req.user.businessId, baseline)
    if (!result.matchedCount) return res.status(404).json({ error: 'Business not found' })
    req.log.info({ event: 'business.baseline.saved' })
    res.json({ baseline })
  } catch (err) {
    req.log.error({ err, event: 'business.baseline.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

/** Plan 556: the kind config the intake starts from: the stored one, else the type's template, else a switched-off shell. */
function intakeKindBase(existing, template) {
  return JSON.parse(JSON.stringify(existing ?? template ?? { enabled: false, questions: [], rules: {}, expireAfterHours: 24 }))
}

/** Plan 556: the intake `requestKinds` merged over the stored kinds (enabled, rules, sitting length, event types only). */
function mergeIntakeKinds(stored, template, incoming) {
  const kinds = { ...stored }
  for (const kind of Object.keys(template)) if (!kinds[kind]) kinds[kind] = intakeKindBase(null, template[kind])
  for (const [kind, change] of Object.entries(incoming ?? {})) {
    const cfg = intakeKindBase(kinds[kind], template[kind])
    if (change.enabled !== undefined) cfg.enabled = change.enabled
    if (change.rules) cfg.rules = { ...cfg.rules, ...change.rules }
    if (change.defaultDurationMinutes !== undefined) cfg.defaultDurationMinutes = change.defaultDurationMinutes
    if (change.eventTypeOptions) {
      cfg.questions = cfg.questions.map(q => (q.key === 'event_type' ? { ...q, options: change.eventTypeOptions } : q))
    }
    kinds[kind] = cfg
  }
  return kinds
}

const hasBaselineValue = baseline => !!baseline && Object.values(baseline).some(v => v !== undefined)

// PUT /api/v1/business/front-desk/assistant-level  { level: 0 | 1 } -> { level }  (plan 734: the owner's one-switch of the assistant level)
router.put('/front-desk/assistant-level', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const body = req.body
    const keys = body && typeof body === 'object' ? Object.keys(body) : []
    if (keys.length !== 1 || keys[0] !== 'level' || (body.level !== 0 && body.level !== 1)) return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    const level = body.level
    const profile = await mongoose.connection.db.collection('frontDeskProfiles').findOne({ ...scopeFilter(req), ...LIVE })
    if (!profile) return res.status(404).json({ error: 'NO_PROFILE' })
    if (!assertCan(req, res, 'editFrontDesk', { type: 'frontDeskProfiles', doc: profile })) return
    const refuse = (reason, error) => {
      req.log.info({ event: 'business.assistant_level.refused', reason })
      return res.status(409).json({ error })
    }
    const from = profile.assistant?.level ?? 0
    if (from === 2) return refuse('reserved', 'LEVEL_RESERVED')
    if (level === 1 && profile.status !== 'pilot' && profile.status !== 'active') return refuse('locked', 'LEVEL_LOCKED')
    if (from === level) return res.json({ level })
    const now = Date.now()
    const actor = actorOf(req)
    const entry = { at: now, by: actor.userId, byName: String(actor.name ?? '').slice(0, 80), from, to: level }
    const merged = { ...profile, assistant: { ...profile.assistant, level }, levelHistory: [...(profile.levelHistory ?? []), entry].slice(-50), updatedAt: now }
    const check = checkStoredDoc('frontDeskProfiles', merged)
    if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    await mongoose.connection.db.collection('frontDeskProfiles').updateOne(
      { _id: profile._id, businessId: profile.businessId },
      { $set: { 'assistant.level': level, updatedAt: now }, $push: { levelHistory: { $each: [entry], $slice: -50 } } }
    )
    req.log.info({ event: 'business.assistant_level.changed', from, to: level })
    res.json({ level })
  } catch (err) {
    req.log.error({ err, event: 'business.assistant_level.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/front-desk/status  { status: 'active' | 'draft' } -> { status }  (plan 932: the owner switches her page on and off)
router.put('/front-desk/status', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    const body = req.body
    const keys = body && typeof body === 'object' ? Object.keys(body) : []
    if (keys.length !== 1 || keys[0] !== 'status' || (body.status !== 'active' && body.status !== 'draft')) return res.status(400).json({ error: 'BAD_REQUEST_INPUT' })
    const profile = await mongoose.connection.db.collection('frontDeskProfiles').findOne({ ...scopeFilter(req), ...LIVE })
    if (!profile) return res.status(404).json({ error: 'NO_PROFILE' })
    if (!assertCan(req, res, 'editFrontDesk', { type: 'frontDeskProfiles', doc: profile })) return
    const from = profile.status ?? 'draft'
    if (from === 'suspended') {
      req.log.info({ event: 'business.front_desk_status.refused', reason: 'suspended' })
      return res.status(409).json({ error: 'STATUS_SUSPENDED' })
    }
    const to = body.status
    if ((from === 'draft') === (to === 'draft')) return res.json({ status: from })
    const now = Date.now()
    const actor = actorOf(req)
    const entry = { at: now, by: actor.userId, byName: String(actor.name ?? '').slice(0, 80), from, to }
    const merged = { ...profile, status: to, statusHistory: [...(profile.statusHistory ?? []), entry].slice(-50), updatedAt: now }
    const check = checkStoredDoc('frontDeskProfiles', merged)
    if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    await mongoose.connection.db.collection('frontDeskProfiles').updateOne(
      { _id: profile._id, businessId: profile.businessId },
      { $set: { status: to, updatedAt: now }, $push: { statusHistory: { $each: [entry], $slice: -50 } } }
    )
    req.log.info({ event: 'business.front_desk_status.changed', from, to })
    res.json({ status: to })
  } catch (err) {
    req.log.error({ err, event: 'business.front_desk_status.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/v1/business/front-desk-intake — the owner's whole onboarding form in one save (plan 556): profile, draft knowledge items, optional baseline.
router.post('/front-desk-intake', verifyToken, requireModule('frontdesk'), async (req, res) => {
  try {
    if (!assertCan(req, res, 'editFrontDesk', { type: 'frontDeskProfiles' })) return
    const parsed = frontDeskIntakeSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'business.front_desk_intake.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const { businessType, profile: input, knowledge, baseline } = parsed.data
    const { businessId } = scopeFilter(req)
    const db = mongoose.connection.db
    const actor = actorOf(req)
    const now = Date.now()
    const template = templateFor(businessType)
    const stored = await db.collection('frontDeskProfiles').findOne({ businessId, ...LIVE })
    if (!stored && !input.slug) return res.status(400).json({ error: 'SLUG_REQUIRED' })

    // 1. Profile: build the stored document, check it, write it later.
    const { requestKinds: incomingKinds, assistant: incomingAssistant, ...plain } = input
    const set = {}
    for (const [key, value] of Object.entries(plain)) if (value !== undefined) set[key] = value
    const base = stored ?? { _id: newId(), schemaVersion: 2, userId: actor.userId, businessId, createdBy: actor.userId, createdAt: now, ...template }
    const merged = {
      ...base,
      ...set,
      businessType,
      requestKinds: mergeIntakeKinds(stored?.requestKinds ?? {}, template.requestKinds, incomingKinds),
      assistant: { ...base.assistant, ...(incomingAssistant && Object.fromEntries(Object.entries(incomingAssistant).filter(([, v]) => v !== undefined))) },
      updatedAt: now,
    }
    const profileCheck = checkStoredDoc('frontDeskProfiles', merged)
    if (!profileCheck.ok) return res.status(400).json({ error: 'Validation failed', issues: profileCheck.issues })

    // 2. Knowledge: new items are drafts, a draft match is updated, an approved match is left alone.
    const items = db.collection('knowledgeItems')
    const existing = await items.find({ businessId, ...LIVE }, { projection: { _id: 1, question: 1, status: 1 } }).toArray()
    const byQuestion = new Map(existing.map(i => [i.question, i]))
    const writes = { create: [], update: [], skipped: 0 }
    for (const item of knowledge) {
      const match = byQuestion.get(item.question)
      if (!match) {
        const doc = { _id: newId(), schemaVersion: 2, userId: actor.userId, businessId, createdBy: actor.userId, createdAt: now, updatedAt: now, ...item, status: 'draft', source: 'manual' }
        const check = checkStoredDoc('knowledgeItems', doc)
        if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues })
        writes.create.push(doc)
        byQuestion.set(item.question, { _id: doc._id, question: item.question, status: 'draft' })
      } else if (match.status === 'draft') {
        writes.update.push({ _id: match._id, $set: { answer: item.answer, topic: item.topic, visibility: item.visibility, updatedAt: now } })
      } else {
        writes.skipped += 1
      }
    }

    try {
      if (stored) {
        const { _id, ...fields } = merged
        await db.collection('frontDeskProfiles').updateOne({ _id, businessId }, { $set: fields })
      } else {
        await db.collection('frontDeskProfiles').insertOne(merged)
      }
    } catch (err) {
      if (err.code === 11000) return res.status(409).json({ error: 'SLUG_TAKEN', messageKey: 'fd_slug_taken' })
      throw err
    }
    if (writes.create.length) await items.insertMany(writes.create)
    for (const u of writes.update) await items.updateOne({ _id: u._id, businessId }, { $set: u.$set })

    // 3. Baseline only when the owner filled at least one number (D15); otherwise it stays as it is.
    // Plan 631: only a caller who may editSettings writes it (a consultant gets 'skipped'; PUT /baseline is the door).
    let baselineResult = 'skipped'
    if (hasBaselineValue(baseline) && can(req.user, 'editSettings', { type: 'businesses' }).ok) {
      const clean = Object.fromEntries(Object.entries(baseline).filter(([, v]) => v !== undefined))
      await setBusinessBaseline(businessId, { ...clean, filledAt: now })
      baselineResult = 'saved'
    }
    const knowledgeCounts = { created: writes.create.length, updated: writes.update.length, skipped: writes.skipped }
    req.log.info({ event: 'business.front_desk_intake.saved', ...knowledgeCounts, baseline: baselineResult })
    res.json({ profileId: merged._id, knowledge: knowledgeCounts, baseline: baselineResult })
  } catch (err) {
    req.log.error({ err, event: 'business.front_desk_intake.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

/** The card shows at most "5 of 5" (priced-products goal, plan 469), so no count goes past this. */
const SETUP_COUNT_CAP = 5

// GET /api/v1/business/setup-status — what the owner has set up so far, counting only items made in this business.
router.get('/setup-status', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const db = mongoose.connection.db
    const base = { $and: [scopeFilter(req), LIVE, NOT_MASTER_CLONE] }
    const count = (name, extra) =>
      db.collection(name).countDocuments(extra ? { $and: [...base.$and, extra] } : base, { limit: SETUP_COUNT_CAP })
    const [pricedProducts, suppliers, recipes, dishes, events, staff] = await Promise.all([
      count('products', { $or: [{ 'sources.price': { $gt: 0 } }, { 'purchaseOptions.priceOverride': { $gt: 0 } }] }),
      count('suppliers'),
      count('recipes'),
      count('dishes'),
      count('menuEvents'),
      User.countDocuments({ businessId: req.user.businessId, businessRole: 'staff', removedAt: null }).limit(SETUP_COUNT_CAP)
    ])
    const frontDesk = await frontDeskSetup(db, req.user.businessId)
    res.json({ pricedProducts, suppliers, recipes: recipes + dishes, events, staff, frontDesk })
  } catch (err) {
    req.log.error({ err, event: 'business.setup_status.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

/** Owner only: sends the 403 itself. Runs before the limiter so refused requests never use up the owner's quota. */
function ownerOnly(req, res, next) {
  if (assertCan(req, res, 'manageTeam', { type: 'businesses' })) next()
}

/** The row shape every team response uses. `lastActiveAt` is filled from usageDays by plan 430. */
const toTeamRow = (user, lastActive = null) => ({
  _id: user._id,
  name: user.name,
  // Plan 948: the real name, only when the person has one.
  ...(user.displayName && { displayName: user.displayName }),
  businessRole: user.businessRole,
  createdAt: user.createdAt ?? null,
  lastActiveAt: lastActive,
})

// GET /api/v1/business/team — the owner and the active staff of the caller's business.
router.get('/team', verifyToken, ownerOnly, async (req, res) => {
  try {
    const users = await User.find({ businessId: req.user.businessId, removedAt: null })
      .select('_id name displayName businessRole createdAt').lean()
    const rank = user => (user.businessRole === 'owner' ? 0 : 1)
    users.sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)))
    const lastActive = await lastActiveByUser(mongoose.connection.db, req.user.businessId)
    res.json(users.map(u => toTeamRow(u, lastActive.get(u._id) ?? null)))
  } catch (err) {
    req.log.error({ err, event: 'business.team.failed', action: 'list' })
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/v1/business/team — add a staff member with a username and an initial (client-hashed) password.
router.post('/team', verifyToken, ownerOnly, teamLimiter, async (req, res) => {
  try {
    const { name, password } = req.body || {}
    if (!isValidUsername(name)) return res.status(400).json({ error: 'INVALID_USERNAME' })
    if (!isValidPasswordHash(password)) {
      return res.status(400).json({ error: 'INVALID_PASSWORD_FORMAT' })
    }
    // Plan 948: the real name is optional; one longer than DISPLAY_NAME_MAX is refused before any write.
    const displayName = cleanDisplayName(req.body.displayName)
    if (displayName && displayName.length > DISPLAY_NAME_MAX) return res.status(400).json({ error: 'INVALID_DISPLAY_NAME' })
    const trimmed = name.trim()
    if (await User.findOne({ name: trimmed }).lean()) return res.status(409).json({ error: 'USERNAME_TAKEN' })

    const business = await getBusiness(req.user.businessId)
    if (!business) return res.status(404).json({ error: 'NOT_FOUND' })

    const _id = newId()
    // No clone: staff share the business's own copy of the data. The email is a reserved placeholder
    // (`users.email` is required + unique); the .invalid domain never receives mail and the UI never shows it.
    const created = await User.create({
      _id,
      name: trimmed,
      ...(displayName && { displayName }),
      email: `${_id}${STAFF_EMAIL_DOMAIN}`,
      imgUrl: '',
      role: 'user',
      passwordHash: password,
      mustChangePassword: true,
      businessId: req.user.businessId,
      businessRole: 'staff',
      isPlatformAdmin: false,
      createdAt: Date.now(),
      lastSyncedMasterVersion: business.lastSyncedMasterVersion ?? 0,
    })
    req.log.info({ event: 'business.team.added', staffId: _id })
    res.status(201).json(toTeamRow(created.toObject()))
  } catch (err) {
    if (err.code === 11000) {
      req.log.info({ event: 'business.team.failed', action: 'add', reason: 'username_taken' })
      return res.status(409).json({ error: 'USERNAME_TAKEN' })
    }
    req.log.error({ err, event: 'business.team.failed', action: 'add' })
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/v1/business/team/:userId/password (plan 789) — the owner sets a staff member's password (client-hashed, as in add).
// The target is looked up inside the token's business only; the person must then choose their own (plan 886).
router.put('/team/:userId/password', verifyToken, ownerOnly, teamLimiter, async (req, res) => {
  try {
    const { password } = req.body || {}
    if (!isValidPasswordHash(password)) return res.status(400).json({ error: 'INVALID_PASSWORD_FORMAT' })
    const targetId = String(req.params.userId)
    const target = await User.findOne({ _id: targetId, businessId: req.user.businessId }).lean()
    if (!target || target.removedAt) return res.status(404).json({ error: 'NOT_FOUND' })
    if (target.businessRole === 'owner') return res.status(403).json({ error: 'CANNOT_RESET_OWNER' })
    await User.updateOne({ _id: targetId }, { $set: { passwordHash: password, mustChangePassword: true, failedAttempts: 0, lockedUntil: null } })
    await revokeAllSessions(targetId, 'password-changed')
    loginThrottle.clearName(target.name)
    req.log.info({ event: 'business.team.password_reset', staffId: targetId })
    res.json({ ok: true })
  } catch (err) {
    req.log.error({ err, event: 'business.team.failed', action: 'password' })
    res.status(500).json({ error: 'Server error' })
  }
})

// Plan 791: invite staff by email. The business always comes from the owner's token; the link's token is never logged or returned.
const INVITE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const sendInviteError = (req, res, err, action) => {
  if (err && err.code && err.status) return res.status(err.status).json({ error: err.code })
  req.log.error({ err, event: 'business.team.failed', action })
  return res.status(500).json({ error: 'Server error' })
}

// GET /api/v1/business/team/invites — open invites (pending and expired), newest first.
router.get('/team/invites', verifyToken, ownerOnly, async (req, res) => {
  try {
    res.json(await invites.listOpenInvites(req.user.businessId))
  } catch (err) {
    sendInviteError(req, res, err, 'invites_list')
  }
})

// POST /api/v1/business/team/invites { email } — creates the invite and mails a single-use link (valid 7 days).
router.post('/team/invites', verifyToken, ownerOnly, teamLimiter, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : ''
    if (!INVITE_EMAIL.test(email)) return res.status(400).json({ error: 'INVALID_EMAIL' })
    const business = await getBusiness(req.user.businessId)
    if (!business) return res.status(404).json({ error: 'NOT_FOUND' })
    const { invite, token } = await invites.createInvite(business, req.user.userId, email)
    const emailSent = await invites.sendInviteEmail(invite, token, business.name)
    req.log.info({ event: 'business.team.invited', inviteId: invite._id, emailSent })
    res.status(201).json({ ...invites.toInviteRow(invite, emailSent), link: invites.inviteLink(token) })
  } catch (err) {
    sendInviteError(req, res, err, 'invite')
  }
})

// POST /api/v1/business/team/invites/:id/resend — a new token (the old link stops working), mailed again.
router.post('/team/invites/:id/resend', verifyToken, ownerOnly, teamLimiter, async (req, res) => {
  try {
    const business = await getBusiness(req.user.businessId)
    if (!business) return res.status(404).json({ error: 'NOT_FOUND' })
    const { invite, token } = await invites.resendInvite(req.user.businessId, req.params.id)
    const emailSent = await invites.sendInviteEmail(invite, token, business.name)
    req.log.info({ event: 'business.team.invite_resent', inviteId: invite._id, emailSent })
    res.json({ ...invites.toInviteRow(invite, emailSent), link: invites.inviteLink(token) })
  } catch (err) {
    sendInviteError(req, res, err, 'invite_resend')
  }
})

// DELETE /api/v1/business/team/invites/:id — cancels; the emailed link stops working.
router.delete('/team/invites/:id', verifyToken, ownerOnly, async (req, res) => {
  try {
    if (!(await invites.cancelInvite(req.user.businessId, req.params.id))) return res.status(404).json({ error: 'NOT_FOUND' })
    req.log.info({ event: 'business.team.invite_canceled', inviteId: String(req.params.id) })
    res.json({ ok: true })
  } catch (err) {
    sendInviteError(req, res, err, 'invite_cancel')
  }
})

// DELETE /api/v1/business/team/:userId — block a staff member's login and free his username (plan 492:
// the name moves to `removedName`, `name` becomes a tombstone). Never deletes the user or their items.
router.delete('/team/:userId', verifyToken, ownerOnly, async (req, res) => {
  try {
    const targetId = String(req.params.userId)
    const target = await User.findOne({ _id: targetId, businessId: req.user.businessId }).lean()
    if (!target) return res.status(404).json({ error: 'NOT_FOUND' })
    if (targetId === String(req.user.userId)) return res.status(403).json({ error: 'CANNOT_REMOVE_SELF' })
    if (target.businessRole === 'owner') return res.status(403).json({ error: 'CANNOT_REMOVE_OWNER' })
    if (!target.removedAt || !target.removedName) {
      const $set = { removedName: target.name, name: releasedUsername(target.name, targetId) }
      if (!target.removedAt) $set.removedAt = Date.now()
      await User.updateOne({ _id: targetId }, { $set })
      await revokeAllSessions(targetId, 'removed')
      req.log.info({ event: 'business.team.removed', staffId: targetId })
      req.log.info({ event: 'business.team.sessions_revoked', staffId: targetId })
    }
    res.json({ ok: true })
  } catch (err) {
    req.log.error({ err, event: 'business.team.failed', action: 'remove' })
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/v1/business/usage-report?from&to — plan 842: the owner's totals for a period (counts only, never cost).
router.get('/usage-report', verifyToken, async (req, res) => {
  try {
    if (!assertCan(req, res, 'editSettings', { type: 'businesses' })) return
    const businessId = req.user.businessId
    if (!businessId) return res.status(400).json({ error: 'BAD_RANGE' })
    let range
    try {
      range = resolveRange(req.query.from, req.query.to)
    } catch (err) {
      if (err instanceof BadRangeError) return res.status(400).json({ error: 'BAD_RANGE' })
      throw err
    }
    res.json(await buildUsageReport(mongoose.connection.db, { businessId, from: range.from, to: range.to }))
  } catch (err) {
    req.log.error({ err, event: 'business.usage_report.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
