'use strict'
/**
 * Plan 432: the supplier price-list import, applied in ONE request (INV-3). Owner only (prices are money).
 * A dedicated router because one 200-row import must not eat the generic write limiter (300 writes / 15 min).
 *
 * POST /api/v1/product-import/apply  { supplierId: string | null, rows: ApplyRow[], invoice?: InvoiceApplyInput, sourceFileId? }
 *   ApplyRow = { name, baseUnit, price: number | null, category: string | null, purchaseUnit: string | null, purchaseQty: number | null,
 *     vatZeroRated?: boolean, targetSupplierId?: string }  (plan 641: update this supplier's existing source of the product instead of adding the
 *     chosen supplier's; not a source of the product or not a supplier of the business -> 400 BAD_TARGET_SUPPLIER, nothing written)
 *   -> { created, updated, skipped, skippedRows: [{ name, reason: 'same_price' | 'no_price' | 'invalid' | 'duplicate'
 *        | 'unit_mismatch' | 'unit_pending' }], invoiceId? }
 * Plan 881: a row may carry `asPurchaseUnit: { unitSymbol, amount? }` for a unit that does not fit the product. Without
 * an amount the product gets a `pendingUnits` entry ('unit_pending', no price changes); with one it gets a purchase unit
 * and the supplier's price per base unit becomes price / amount. `invoice.isCreditNote` writes no price and no product.
 * A matching product (same normalized name, same business) only gets its price/supplier updated; a new name is created.
 *
 * Saving a pasted price list takes four calls, in this order:
 *   1. POST /ai/parse-price-list     text to rows
 *   2. POST /ai/match-product-names  names to products
 *   3. POST /files                   keep the pasted text (its id is `sourceFileId`)
 *   4. POST /product-import/apply    this route
 * Plan 950: send row prices as printed. With `invoice.vatIncluded: true` the server takes the VAT off every row price
 * (the business's vatRatePct, 6 decimals, before any unit conversion; an exempt dealer, `patur`, keeps the gross);
 * `false`, missing, or no `invoice` stores the price as sent. A caller must not take the VAT off itself as well.
 * A row bought with no VAT (`vatZeroRated`, else the product or its category) keeps its printed price, and its invoice
 * line is stored with `vatZeroRated: true`. A `vatZeroRated` that differs from the existing product is kept on it, but
 * not from an invoice that prints a VAT of 0 or from a credit note.
 * The line-total rule (a unit price far from line total / quantity) is applied by the read step, not here.
 *
 * Plan 843: a matched row whose unit family differs from the product's base unit and cannot be converted ("unit" against kg)
 * writes nothing: skippedRows reason 'unit_mismatch', invoice line result 'unit_mismatch'. gram/kg and ml/liter rows are converted
 * to the product's unit first. An updated source with a packSize gets packPrice = price x packSize (2 decimals) in the same write.
 *
 * Plan 625: the body may carry `invoice` (header + lines, each line's `row` = index into `rows`; shape:
 * `invoiceApplyInputSchema` in shared/schemas/entities/invoice.schema.ts). A bad header, a line pointing at no row, or a
 * fileId / draftId of another business answers 400 INVALID_INVOICE / UNKNOWN_FILE / UNKNOWN_DRAFT before any write.
 * The answer then also has `invoiceId`: the invoice's id when the price history and the invoice were both written,
 * else null. Without `invoice` the key is absent.
 * Write order (no transaction): products, priceHistory (one row per created or changed price), invoices, the AI draft
 * confirm. A failure after the product write is logged (`product_import.apply.trail_failed`, ids and counts only) and
 * the answer is still 200: a failed trail NEVER rolls back or hides the prices the owner approved.
 *
 * Plan 627: after the supplier step a 'memory' trail step teaches the invoice-name memory (own aliases always, shared
 * aliases + supplier profile only for a business that may teach; see services/invoice-memory.js). Same failure rule.
 * POST /api/v1/product-import/resolve  { supplierKey, names: string[] (<= 200) } -> { matches: [{ i, productId, source: 'own' | 'shared' }] }
 *   Owner or consultant (editMoney on products). Answers printed names from memory: no model call, no write, no limiter.
 * No printed name, product name or supplier key value is logged.
 */
const { Router } = require('express')
const { createRateLimiter } = require('../middleware/rate-limit')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { assertCan } = require('../utils/permissions')
const { scopeFilter, readScope, stampNew } = require('../utils/business-scope')
const { checkStoredDoc } = require('../middleware/validate')
const { LIVE } = require('../jobs/purge-deleted')
const { newId } = require('../utils/id')
const { MAX_IMPORT_ROWS, BASE_UNITS, normalizeProductName } = require('../utils/price-list-import')
const { actorOf } = require('../utils/actor')
const { changePct, buildInvoiceLines, invoiceKeptRatio } = require('../utils/invoice-trail')
const { confirmAiDraft } = require('../services/ai-drafts')
const { keepStoredFile, linkSourceFile } = require('../services/file-store')
const { invoiceApplyInputSchema } = require('../generated/schemas/entities/invoice.schema')
const { invoiceResolveRequestSchema } = require('../generated/schemas/entities/invoice-alias.schema')
const { learnFromApply, resolveNames } = require('../services/invoice-memory')
const { getBusiness } = require('../services/business')
const { createPriceChangeAlerts } = require('../services/notifications')
const { BUSINESS_SETTINGS_DEFAULTS } = require('../generated/schemas/entities')
const { priceInProductUnit } = require('../generated/schemas/units/price-unit')
const { netCostOfVat } = require('../generated/schemas/dish-analysis/net-price')
const { hasVatInPrices, isFreshProduce, isZeroRatedProduct } = require('../generated/schemas/dish-analysis/purchase-vat')

const router = Router()

// IMPORT_LIMIT_MAX: tests raise or lower the budget; production keeps the plan's 10 per 15 minutes.
const IMPORT_LIMIT_MAX = Number(process.env.IMPORT_LIMIT_MAX ?? 10)
const importLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: IMPORT_LIMIT_MAX,
  keyGenerator: req => String(req.user?.userId ?? 'anonymous'),
  validate: { keyGeneratorIpFallback: false },
  message: 'Too many imports, please try again later',
})

const col = name => mongoose.connection.db.collection(name)
const positive = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null)

/** Plan 881: how many base units a complete purchase unit holds, or null when that cannot be told. */
function amountInBase(option, baseUnit) {
  const amount = positive(option?.conversionRate)
  return amount === null ? null : priceInProductUnit(amount, baseUnit, option.uom ?? baseUnit)
}

router.post('/apply', verifyToken, (req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: 'products' })) next()
}, importLimiter, async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : null
    if (!rows) return res.status(400).json({ error: 'rows is required' })
    if (rows.length > MAX_IMPORT_ROWS) return res.status(400).json({ error: 'TOO_MANY_ROWS', max: MAX_IMPORT_ROWS })

    let invoice = null
    if (req.body.invoice !== undefined) {
      const parsed = invoiceApplyInputSchema.safeParse(req.body.invoice)
      if (!parsed.success || parsed.data.lines.some(line => line.row >= rows.length)) {
        return res.status(400).json({ error: 'INVALID_INVOICE' })
      }
      invoice = parsed.data
      if (invoice.fileId) {
        const file = await col('storedFiles').findOne({ _id: invoice.fileId, businessId: req.user.businessId, kind: 'invoice' }, { projection: { _id: 1 } })
        if (!file) return res.status(400).json({ error: 'UNKNOWN_FILE' })
      }
      if (invoice.draftId) {
        const draft = await col('aiDrafts').findOne({ _id: invoice.draftId, businessId: req.user.businessId }, { projection: { _id: 1 } })
        if (!draft) return res.status(400).json({ error: 'UNKNOWN_DRAFT' })
      }
    }

    // Plan 885: stamped on the products this request CREATES; an id that is not the business's own file is ignored.
    // Plan 890: else the invoice photo or PDF, already checked above to be the business's own.
    const sourceFileId = (await linkSourceFile(req, req.body.sourceFileId, ['prices', 'invoice-text'])) ?? invoice?.fileId ?? null

    const supplierId = typeof req.body.supplierId === 'string' && req.body.supplierId ? req.body.supplierId : null
    let chosenSupplier = null
    if (supplierId) {
      // Plan 626: the whole document is loaded only when a tax id may be set on it (it is checked as a whole).
      const projection = invoice?.supplierTaxId ? undefined : { _id: 1, taxId: 1 }
      chosenSupplier = await col('suppliers').findOne({ _id: supplierId, ...scopeFilter(req), ...LIVE }, projection ? { projection } : {})
      if (!chosenSupplier) return res.status(400).json({ error: 'UNKNOWN_SUPPLIER' })
    }
    const sourceKey = supplierId ?? ''

    const existing = await col('products').find({ ...scopeFilter(req), ...LIVE }).toArray()
    const byName = new Map()
    for (const product of existing) {
      const nameKey = normalizeProductName(product.nameHebrew)
      if (!byName.has(nameKey)) byName.set(nameKey, product) // first one wins, same as the client preview
    }

    // Plan 641: a row may name the supplier whose existing price it updates; checked for every row before any write.
    const targetOf = row => (typeof row?.targetSupplierId === 'string' && row.targetSupplierId ? row.targetSupplierId : null)
    const targetIds = [...new Set(rows.map(targetOf).filter(Boolean))]
    if (targetIds.length) {
      const found = await col('suppliers').find({ _id: { $in: targetIds }, ...scopeFilter(req), ...LIVE }, { projection: { _id: 1 } }).toArray()
      const known = new Set(found.map(s => s._id))
      for (const row of rows) {
        const target = targetOf(row)
        if (!target) continue
        const name = typeof row.name === 'string' ? row.name.trim().replace(/\s+/g, ' ') : ''
        const product = byName.get(normalizeProductName(name))
        const isSource = Array.isArray(product?.sources) && product.sources.some(source => source.supplierId === target)
        if (!known.has(target) || !isSource) return res.status(400).json({ error: 'BAD_TARGET_SUPPLIER' })
      }
    }

    const unitTerms = await col('taxonomyTerms').find({ ...readScope(req, 'taxonomyTerms'), kind: 'unit' }, { projection: { key: 1 } }).toArray()
    const knownUnits = new Set([...BASE_UNITS, ...unitTerms.map(term => term.key)])

    const now = Date.now()
    const userId = req.user.userId
    const created = []
    const updates = []
    const pendingWrites = []
    const invoiceId = invoice ? newId() : undefined
    const writeOf = (id, set) => ({ updateOne: { filter: { _id: id, ...scopeFilter(req), ...LIVE }, update: { $set: { ...set, updatedAt: now, _userModified: true } } } })
    const skippedRows = []
    const seen = new Set()
    const outcomes = []
    const historyQueue = []
    const alertQueue = []

    // Goods bought with no VAT (fresh produce): the owner's choice on the row, else the product (or, for a new one, its
    // category). A printed VAT of 0 marks nothing by itself: it may be misread, so the page asks the owner.
    const isPrintedNoVat = invoice?.vatAmount === 0
    const nameOf = row => (typeof row?.name === 'string' ? row.name.trim().replace(/\s+/g, ' ') : '')
    const freshRow = row => isFreshProduce([typeof row?.category === 'string' ? row.category.trim() : ''], nameOf(row))
    const zeroRated = rows.map(row => {
      if (!invoice) return false
      if (typeof row?.vatZeroRated === 'boolean') return row.vatZeroRated
      const product = byName.get(normalizeProductName(nameOf(row)))
      return product ? isZeroRatedProduct(product, nameOf(row)) : freshRow(row)
    })

    /** The mark an invoice line is stored with: none when it carries VAT and the owner did not say so. */
    const vatMarkOf = index => (zeroRated[index] || rows[index]?.vatZeroRated === false ? { vatZeroRated: zeroRated[index] } : {})

    // Plan 950: the price every step below sees is without VAT when the invoice says its prices include it.
    // When it does not say, or its printed totals prove otherwise, the totals decide (`hasVatInPrices`).
    let netOf = row => positive(row?.price)
    if (invoice) {
      const { vatRatePct, dealerType } = { ...BUSINESS_SETTINGS_DEFAULTS, ...((await getBusiness(req.user.businessId))?.settings ?? {}) }
      const marked = invoice.lines.map(printed => ({ ...printed, ...vatMarkOf(printed.row) }))
      if (hasVatInPrices({ ...invoice, lines: marked }, vatRatePct)) {
        netOf = (row, index) => {
          const gross = positive(row?.price)
          if (gross === null || zeroRated[index]) return gross
          return positive(netCostOfVat(gross, vatRatePct, dealerType))
        }
      }
    }

    for (const [index, row] of rows.entries()) {
      const name = nameOf(row)
      const key = normalizeProductName(name)
      if (!key) { outcomes[index] = { result: 'invalid', price: netOf(row, index) }; skippedRows.push({ name, reason: 'invalid' }); continue }
      if (seen.has(key)) { outcomes[index] = { result: 'duplicate', price: netOf(row, index) }; skippedRows.push({ name, reason: 'duplicate' }); continue }
      seen.add(key)
      let price = netOf(row, index)

      const match = byName.get(key)
      // Plan 881: a credit note is read for the record only: no price is set or raised and no product is created.
      if (invoice?.isCreditNote) {
        outcomes[index] = { result: 'no_price', productId: match?._id, price: null }
        skippedRows.push({ name, reason: 'no_price' })
        continue
      }
      if (match) {
        // The owner's choice on the row is kept on the product when it differs from what the product says.
        const { vatZeroRated } = row
        if (invoice && !isPrintedNoVat && typeof vatZeroRated === 'boolean' && vatZeroRated !== isZeroRatedProduct(match)
          && checkStoredDoc('products', { ...match, vatZeroRated, updatedAt: now, _userModified: true }).ok) {
          pendingWrites.push(writeOf(match._id, { vatZeroRated }))
        }
        if (price === null) { outcomes[index] = { result: 'no_price', productId: match._id, price }; skippedRows.push({ name, reason: 'no_price' }); continue }
        const rowSupplierKey = targetOf(row) ?? sourceKey
        const skip = reason => { outcomes[index] = { result: reason, productId: match._id, price }; skippedRows.push({ name, reason }) }
        // Plan 843: a row in another unit family (carton against kg) never overwrites the stored price; gram/kg and ml/liter convert.
        const rowUnit = typeof row.baseUnit === 'string' ? row.baseUnit : match.baseUnit
        const converted = priceInProductUnit(price, rowUnit, match.baseUnit)
        // Plan 881: such a row may become a purchase unit of the product, waiting for its amount or complete.
        let unitFields = null
        if (converted === null) {
          const asUnit = row.asPurchaseUnit
          if (!asUnit || typeof asUnit !== 'object') { skip('unit_mismatch'); continue }
          const unitSymbol = knownUnits.has(asUnit.unitSymbol) ? asUnit.unitSymbol : 'unit'
          const options = (match.purchaseOptions ?? []).map(option => ({ ...option }))
          const sameSymbol = options.filter(option => option.unitSymbol === unitSymbol)
          const existingUnit = sameSymbol.find(option => option.supplierIds?.includes(rowSupplierKey)) ?? sameSymbol[0]
          const typed = positive(asUnit.amount)
          const amount = typed ?? amountInBase(existingUnit, match.baseUnit)
          const pendingUnits = (match.pendingUnits ?? []).filter(unit => unit.unitSymbol !== unitSymbol)
          if (amount === null) {
            if (existingUnit) { skip('unit_mismatch'); continue }
            pendingUnits.push({
              unitSymbol, price, at: now,
              ...(rowSupplierKey ? { supplierId: rowSupplierKey } : {}),
              ...(invoiceId ? { invoiceId } : {}),
            })
            if (!checkStoredDoc('products', { ...match, pendingUnits, updatedAt: now, _userModified: true }).ok) { skip('invalid'); continue }
            pendingWrites.push(writeOf(match._id, { pendingUnits }))
            skip('unit_pending')
            continue
          }
          const unit = existingUnit ?? { unitSymbol, ...(rowSupplierKey ? { supplierIds: [rowSupplierKey] } : {}) }
          if (!existingUnit) options.push(unit)
          else if (rowSupplierKey && unit.supplierIds?.length) unit.supplierIds = [...new Set([...unit.supplierIds, rowSupplierKey])]
          if (typed !== null) Object.assign(unit, { conversionRate: typed, uom: match.baseUnit })
          unit.priceOverride = price
          unitFields = { purchaseOptions: options, pendingUnits }
          price = Math.round((price / amount) * 1e6) / 1e6
        } else {
          price = converted
        }
        const sources = Array.isArray(match.sources) ? match.sources.map(source => ({ ...source })) : []
        const current = sources.find(source => source.supplierId === rowSupplierKey)
        const oldPrice = current?.price
        const isSamePrice = current !== undefined && current.price === price
        if (isSamePrice && !unitFields) { skip('same_price'); continue }
        if (current) {
          current.price = price
          if (positive(current.packSize) !== null) current.packPrice = Math.round(price * current.packSize * 100) / 100
        } else {
          sources.push({ supplierId: rowSupplierKey, price, addedBy: userId, addedAt: now })
        }
        const set = { sources, ...(unitFields ?? {}) }
        if (!checkStoredDoc('products', { ...match, ...set, updatedAt: now, _userModified: true }).ok) { outcomes[index] = { result: 'invalid', price }; skippedRows.push({ name, reason: 'invalid' }); continue }
        const prevPrice = typeof oldPrice === 'number' && oldPrice > 0 ? oldPrice : undefined
        if (!isSamePrice) {
          const entry = { productId: match._id, supplierId: rowSupplierKey, price }
          if (prevPrice !== undefined) { entry.prevPrice = prevPrice; entry.changePct = changePct(prevPrice, price) }
          historyQueue.push(entry)
          if (entry.changePct !== undefined) alertQueue.push({ productId: match._id, productName: name, supplierId: rowSupplierKey, from: prevPrice, to: price, changePct: entry.changePct })
        }
        outcomes[index] = { result: 'updated', productId: match._id, price, ...(rowSupplierKey ? { supplierId: rowSupplierKey } : {}) }
        updates.push(writeOf(match._id, set))
        continue
      }

      const baseUnit = typeof row.baseUnit === 'string' ? row.baseUnit : ''
      if (!BASE_UNITS.includes(baseUnit)) { outcomes[index] = { result: 'invalid', price }; skippedRows.push({ name, reason: 'invalid' }); continue }
      const purchaseUnit = typeof row.purchaseUnit === 'string' ? row.purchaseUnit.trim() : ''
      const purchaseQty = positive(row.purchaseQty)
      const _id = newId()
      const doc = stampNew(req, {
        _id,
        userId,
        schemaVersion: 2,
        nameHebrew: name,
        baseUnit,
        sources: price !== null ? [{ supplierId: sourceKey, price, addedBy: userId, addedAt: now }] : [],
        // Plan 930: the pack the row shows is kept, a known unit or not, linked to the import's supplier when there is one.
        purchaseOptions: purchaseUnit && purchaseQty !== null
          ? [{ unitSymbol: purchaseUnit, conversionRate: purchaseQty, uom: baseUnit, ...(sourceKey ? { supplierIds: [sourceKey] } : {}) }]
          : [],
        categories: typeof row.category === 'string' && row.category.trim() ? [row.category.trim()] : [],
        // The owner's choice is kept when the category says otherwise; an invoice with no VAT at all teaches nothing.
        ...(invoice && !isPrintedNoVat && zeroRated[index] !== freshRow(row) ? { vatZeroRated: zeroRated[index] } : {}),
        yieldFactor: 1,
        allergens: [],
        minStockLevel: 0,
        expiryDaysDefault: 0,
        nameHebrewNormalized: key,
        ...(sourceFileId ? { sourceFileId } : {}),
        _masterId: _id,
        _userModified: false,
        updatedAt: now,
      })
      if (!checkStoredDoc('products', doc).ok) { outcomes[index] = { result: 'invalid', price }; skippedRows.push({ name, reason: 'invalid' }); continue }
      created.push(doc)
      outcomes[index] = { result: 'created', productId: _id, price, ...(price !== null && sourceKey ? { supplierId: sourceKey } : {}) }
      if (price !== null) historyQueue.push({ productId: _id, supplierId: sourceKey, price })
    }

    if (created.length) await col('products').insertMany(created, { ordered: false })
    const writes = [...updates, ...pendingWrites]
    if (writes.length) await col('products').bulkWrite(writes, { ordered: false })

    // The trail: each step in its own try/catch; a failure is logged (ids and counts only) and never changes the answer.
    const trailFailed = (stage, err) => req.log.error({ err, event: 'product_import.apply.trail_failed', stage, historyRows: historyQueue.length, invoiceId })
    let historySkipped = 0
    let historyOk = true
    // Plan 890: a product that points at the invoice file keeps it, whatever happens to the invoice record.
    if (invoice?.fileId && created.some(doc => doc.sourceFileId === invoice.fileId)) {
      try {
        await keepStoredFile(mongoose.connection.db, req.user.businessId, invoice.fileId)
      } catch (err) {
        trailFailed('invoice_file', err)
      }
    }
    try {
      const historyRows = []
      for (const entry of historyQueue) {
        const historyRow = {
          _id: newId(), businessId: req.user.businessId, ...entry, at: now, by: actorOf(req).userId,
          source: invoice ? 'invoice' : 'import',
        }
        if (invoiceId) historyRow.invoiceId = invoiceId
        if (invoice?.invoiceDate) historyRow.invoiceDate = invoice.invoiceDate
        if (checkStoredDoc('priceHistory', historyRow).ok) historyRows.push(historyRow)
        else historySkipped += 1
      }
      if (historyRows.length) await col('priceHistory').insertMany(historyRows, { ordered: false })
    } catch (err) {
      historyOk = false
      trailFailed('history', err)
    }

    // Plan 646: a big price change reaches the owner and the consultants; a failure is logged inside and never changes the answer.
    if (alertQueue.length) {
      try {
        const business = await getBusiness(req.user.businessId)
        const ids = [...new Set(alertQueue.map(a => a.supplierId).filter(Boolean))]
        const found = ids.length ? await col('suppliers').find({ _id: { $in: ids }, ...scopeFilter(req) }, { projection: { nameHebrew: 1 } }).toArray() : []
        const names = new Map(found.map(sup => [sup._id, sup.nameHebrew ?? '']))
        await createPriceChangeAlerts(mongoose.connection.db, business, alertQueue.map(a => ({ ...a, supplierName: names.get(a.supplierId) ?? '' })), req.log)
      } catch (err) {
        req.log.error({ err, event: 'notifications.write_failed', rows: alertQueue.length })
      }
    }

    let invoiceOk = false
    let supplierTaxSet = false
    let aliasesOwn = 0
    let aliasesShared = 0
    if (invoice) {
      // Plan 641: each saved line records the supplier whose price it changed.
      const savedLines = buildInvoiceLines(invoice.lines, outcomes).map((line, i) => {
        const rowIndex = invoice.lines[i].row
        const changedBy = outcomes[rowIndex]?.supplierId
        return {
          ...line,
          ...vatMarkOf(rowIndex),
          ...(changedBy ? { supplierId: changedBy } : {}),
        }
      })
      if (historyOk) {
        try {
          // Plan 921: the invoice keeps the VAT rate of the day it was saved.
          const vatRatePct = (await getBusiness(req.user.businessId))?.settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct
          const doc = stampNew(req, {
            _id: invoiceId,
            userId,
            schemaVersion: 2,
            ...(supplierId ? { supplierId } : {}),
            supplierName: invoice.supplierName,
            ...(invoice.supplierTaxId !== undefined ? { supplierTaxId: invoice.supplierTaxId } : {}),
            ...(invoice.invoiceNumber !== undefined ? { invoiceNumber: invoice.invoiceNumber } : {}),
            ...(invoice.invoiceDate !== undefined ? { invoiceDate: invoice.invoiceDate } : {}),
            ...(invoice.vatIncluded !== undefined ? { vatIncluded: invoice.vatIncluded } : {}),
            ...(invoice.isCreditNote !== undefined ? { isCreditNote: invoice.isCreditNote } : {}),
            ...(invoice.total !== undefined ? { total: invoice.total } : {}),
            ...(invoice.vatAmount !== undefined ? { vatAmount: invoice.vatAmount } : {}),
            vatRatePct,
            source: invoice.source,
            ...(invoice.fileId !== undefined ? { fileId: invoice.fileId } : {}),
            ...(invoice.draftId !== undefined ? { draftId: invoice.draftId } : {}),
            ...(invoice.supplierKey !== undefined ? { supplierKey: invoice.supplierKey } : {}),
            lines: savedLines,
            updatedAt: now,
          })
          if (!checkStoredDoc('invoices', doc).ok) throw new Error('invoice failed the schema')
          await col('invoices').insertOne(doc)
          invoiceOk = true
        } catch (err) {
          trailFailed('invoice', err)
        }
        if (invoiceOk && invoice.fileId) {
          try {
            await keepStoredFile(mongoose.connection.db, req.user.businessId, invoice.fileId)
          } catch (err) {
            trailFailed('invoice_file', err)
          }
        }
      }
      if (invoiceOk && supplierId && invoice.supplierTaxId && chosenSupplier && !chosenSupplier.taxId) {
        try {
          const taxId = invoice.supplierTaxId
          if (!checkStoredDoc('suppliers', { ...chosenSupplier, taxId, updatedAt: now }).ok) throw new Error('supplier failed the schema')
          const result = await col('suppliers').updateOne(
            { _id: supplierId, ...scopeFilter(req), ...LIVE, taxId: { $exists: false } },
            { $set: { taxId, updatedAt: now } },
          )
          supplierTaxSet = result.modifiedCount === 1
        } catch (err) {
          trailFailed('supplier', err)
        }
      }
      if (invoice.supplierKey) {
        try {
          const business = await getBusiness(req.user.businessId)
          const lines = savedLines.filter(line => line.productId).map(line => ({ printedName: line.printedName, productId: line.productId, unit: line.unit }))
          const learned = await learnFromApply(mongoose.connection.db, business ?? { _id: req.user.businessId }, {
            supplierKey: invoice.supplierKey, supplierName: invoice.supplierName, vatIncluded: invoice.vatIncluded, lines,
          })
          aliasesOwn = learned.own
          aliasesShared = learned.shared
        } catch (err) {
          trailFailed('memory', err)
        }
      }
      if (invoice.draftId) {
        try {
          await confirmAiDraft(req, invoice.draftId, savedLines, invoiceKeptRatio)
        } catch (err) {
          trailFailed('draft', err)
        }
      }
    }

    req.log.info({
      event: 'product_import.applied', created: created.length, updated: updates.length, skipped: skippedRows.length,
      historyRows: historyQueue.length - historySkipped, historySkipped, invoice: invoice !== null, supplierTaxSet, aliasesOwn, aliasesShared,
    })
    const answer = { created: created.length, updated: updates.length, skipped: skippedRows.length, skippedRows }
    if (invoice) answer.invoiceId = historyOk && invoiceOk ? invoiceId : null
    res.json(answer)
  } catch (err) {
    req.log.error({ err, event: 'product_import.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

router.post('/resolve', verifyToken, (req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: 'products' })) next()
}, async (req, res) => {
  try {
    const parsed = invoiceResolveRequestSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' })
    const matches = await resolveNames(mongoose.connection.db, req.user.businessId, parsed.data)
    req.log.info({
      event: 'product_import.resolved', names: parsed.data.names.length,
      own: matches.filter(m => m.source === 'own').length, shared: matches.filter(m => m.source === 'shared').length,
    })
    res.json({ matches })
  } catch (err) {
    req.log.error({ err, event: 'product_import.resolve_failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

/**
 * Plan 629: GET /api/v1/product-import/price-rises?days=60 -> [{ productId, supplierId, from, to, changePct, at }]
 * The newest price-history row per product + supplier whose changePct is at or above the business's priceRiseAlertPct,
 * within the last `days` (1-365). Owner or consultant (editMoney on products). No product name or price is logged.
 */
router.get('/price-rises', verifyToken, (req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: 'products' })) next()
}, async (req, res) => {
  try {
    const raw = req.query.days
    const days = raw === undefined ? 60 : (typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN)
    if (!Number.isInteger(days) || days < 1 || days > 365) return res.status(400).json({ error: 'BAD_DAYS' })
    const business = await getBusiness(req.user.businessId)
    if (!business) return res.status(404).json({ error: 'Business not found' })
    const threshold = { ...BUSINESS_SETTINGS_DEFAULTS, ...(business.settings ?? {}) }.priceRiseAlertPct
    const rows = await col('priceHistory')
      .find({ ...scopeFilter(req), at: { $gte: Date.now() - days * 86400000 }, changePct: { $gte: threshold } })
      .sort({ at: -1 }).limit(2000).toArray()
    const seen = new Set()
    const answer = []
    for (const row of rows) {
      const key = `${row.productId} ${row.supplierId}`
      if (seen.has(key)) continue
      seen.add(key)
      answer.push({ productId: row.productId, supplierId: row.supplierId, from: row.prevPrice, to: row.price, changePct: row.changePct, at: row.at })
      if (answer.length >= 200) break
    }
    res.json(answer)
  } catch (err) {
    req.log.error({ err, event: 'product_import.price_rises.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
