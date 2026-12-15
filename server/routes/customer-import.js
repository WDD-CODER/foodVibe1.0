'use strict'
/**
 * Plan 849: suppliers and clients added in bulk from a customer's file (the browser reads the file; the rows are what is imported).
 * Plan 885: an optional `sourceFileId` (the kept file, see routes/files.js) is stamped on what a request CREATES.
 * Owner or consultant only (`editMoney` on products). Own rate limiter; a request holds at most 200 rows.
 *
 * POST /api/v1/customer-import/suppliers  { rows: [{ name, contactPerson?, phone?, taxId?, minOrderMov?, leadTimeDays? }] }
 * POST /api/v1/customer-import/clients    { rows: [{ name, phone, email?, companyName?, notes? }] }  (events or front-desk module)
 *   -> { created, skipped, skippedRows: [{ name, reason: 'duplicate' | 'invalid' | 'existing' | 'bad_tax_id' }] }
 * A supplier whose name exists is skipped, never changed. A client found by phone is reported `existing` and not changed.
 * Logs hold counts only (never a name, phone or price).
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { createRateLimiter } = require('../middleware/rate-limit')
const { verifyToken } = require('../middleware/auth')
const { requireModule } = require('../middleware/require-module')
const { assertCan } = require('../utils/permissions')
const { scopeFilter, stampNew } = require('../utils/business-scope')
const { checkStoredDoc } = require('../middleware/validate')
const { LIVE } = require('../jobs/purge-deleted')
const { newId } = require('../utils/id')
const { normalizeProductName } = require('../utils/price-list-import')
const { actorOf } = require('../utils/actor')
const { upsertClientByPhone } = require('../utils/client-upsert')
const { linkSourceFile } = require('../services/file-store')

const router = Router()

const MAX_ROWS = 200
const CUSTOMER_IMPORT_LIMIT_MAX = Number(process.env.CUSTOMER_IMPORT_LIMIT_MAX ?? 10)
const limiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: CUSTOMER_IMPORT_LIMIT_MAX,
  keyGenerator: req => String(req.user?.userId ?? 'anonymous'),
  validate: { keyGeneratorIpFallback: false },
  message: 'Too many imports, please try again later',
})

const col = name => mongoose.connection.db.collection(name)
const canImport = (req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: 'products' })) next()
}

const text = (value, max) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '')
const notNegative = value => {
  const n = typeof value === 'string' ? Number(value.trim()) : value
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0
}

/** The rows of the body, or an error answer already sent. */
function rowsOf(req, res) {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null
  if (!rows) { res.status(400).json({ error: 'rows is required' }); return null }
  if (rows.length > MAX_ROWS) { res.status(400).json({ error: 'TOO_MANY_ROWS', max: MAX_ROWS }); return null }
  return rows
}

router.post('/suppliers', verifyToken, canImport, limiter, async (req, res) => {
  try {
    const rows = rowsOf(req, res)
    if (!rows) return
    const existing = await col('suppliers').find({ ...scopeFilter(req), ...LIVE }, { projection: { nameHebrew: 1 } }).toArray()
    const seen = new Set(existing.map(s => normalizeProductName(s.nameHebrew)))
    // A price list creates the suppliers it names, so its file counts too.
    const sourceFileId = await linkSourceFile(req, req.body.sourceFileId, ['suppliers', 'prices'])
    const now = Date.now()
    const docs = []
    const skippedRows = []
    for (const row of rows) {
      const name = text(row?.name, 100)
      const key = normalizeProductName(name)
      if (!key) { skippedRows.push({ name, reason: 'invalid' }); continue }
      if (seen.has(key)) { skippedRows.push({ name, reason: 'duplicate' }); continue }
      const taxId = typeof row.taxId === 'string' ? row.taxId.trim() : ''
      const taxOk = /^\d{9}$/.test(taxId)
      const contactPerson = text(row.contactPerson, 100)
      const phone = text(row.phone, 30)
      const doc = stampNew(req, {
        _id: newId(),
        userId: req.user.userId,
        schemaVersion: 2,
        nameHebrew: name,
        deliveryDays: [],
        minOrderMov: notNegative(row.minOrderMov),
        leadTimeDays: notNegative(row.leadTimeDays),
        ...(contactPerson ? { contactPerson } : {}),
        ...(phone ? { phone } : {}),
        ...(taxOk ? { taxId } : {}),
        ...(sourceFileId ? { sourceFileId } : {}),
        updatedAt: now,
      })
      if (!checkStoredDoc('suppliers', doc).ok) { skippedRows.push({ name, reason: 'invalid' }); continue }
      seen.add(key)
      docs.push(doc)
      if (taxId && !taxOk) skippedRows.push({ name, reason: 'bad_tax_id' })
    }
    if (docs.length) await col('suppliers').insertMany(docs, { ordered: false })
    req.log.info({ event: 'customer_import.suppliers', rows: rows.length, created: docs.length, skipped: skippedRows.length })
    res.json({ created: docs.length, skipped: skippedRows.filter(r => r.reason !== 'bad_tax_id').length, skippedRows })
  } catch (err) {
    req.log.error({ err, event: 'customer_import.suppliers_failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

router.post('/clients', verifyToken, canImport, requireModule(['events', 'frontdesk']), limiter, async (req, res) => {
  try {
    const rows = rowsOf(req, res)
    if (!rows) return
    const db = mongoose.connection.db
    const businessId = req.user.businessId
    let created = 0
    const skippedRows = []
    const sourceFileId = await linkSourceFile(req, req.body.sourceFileId, ['clients'])
    for (const row of rows) {
      const name = text(row?.name, 100)
      const phone = typeof row?.phone === 'string' ? row.phone.trim() : ''
      if (!name || !phone) { skippedRows.push({ name, reason: 'invalid' }); continue }
      try {
        const result = await upsertClientByPhone(db, businessId, { name, phone, source: 'manual', actor: actorOf(req) })
        if (!result.created) { skippedRows.push({ name, reason: 'existing' }); continue }
        created += 1
        const extra = {}
        const email = text(row.email, 200)
        const companyName = text(row.companyName, 200)
        const notes = typeof row.notes === 'string' ? row.notes.trim().slice(0, 2000) : ''
        if (email) extra.email = email
        if (companyName) extra.companyName = companyName
        if (notes) extra.notes = notes
        if (Object.keys(extra).length && checkStoredDoc('clients', { ...result.client, ...extra }).ok) {
          await col('clients').updateOne({ _id: result.client._id, ...scopeFilter(req) }, { $set: extra })
        }
        // Its own write: a bad email above must not lose the link.
        if (sourceFileId) await col('clients').updateOne({ _id: result.client._id, ...scopeFilter(req) }, { $set: { sourceFileId } })
      } catch (err) {
        if (err && err.code === 'BAD_CLIENT') { skippedRows.push({ name, reason: 'invalid' }); continue }
        throw err
      }
    }
    req.log.info({ event: 'customer_import.clients', rows: rows.length, created, skipped: skippedRows.length })
    res.json({ created, skipped: skippedRows.length, skippedRows })
  } catch (err) {
    req.log.error({ err, event: 'customer_import.clients_failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
