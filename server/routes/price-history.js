'use strict'
/**
 * Plan 856: the price history of one product, read only.
 * GET /api/v1/price-history?productId=<id> -> [{ supplierId, price, prevPrice, changePct, at, source, invoiceId }]
 *   newest first, at most 200 rows. Owner or consultant (editMoney on products); staff get 403.
 *   A missing, empty or longer than 64 characters productId answers 400 BAD_PRODUCT.
 * Rows are filtered by the caller's business. No price, product or supplier text is logged.
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { assertCan } = require('../utils/permissions')
const { scopeFilter } = require('../utils/business-scope')

const router = Router()
const MAX_ROWS = 200
const MAX_ID_LENGTH = 64

router.get('/', verifyToken, (req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: 'products' })) next()
}, async (req, res) => {
  const productId = req.query.productId
  if (typeof productId !== 'string' || productId.length === 0 || productId.length > MAX_ID_LENGTH) {
    return res.status(400).json({ error: 'BAD_PRODUCT' })
  }
  try {
    const rows = await mongoose.connection.db.collection('priceHistory')
      .find({ ...scopeFilter(req), productId }, { projection: { _id: 0, businessId: 0, productId: 0, by: 0 } })
      .sort({ at: -1 })
      .limit(MAX_ROWS)
      .toArray()
    res.json(rows)
  } catch (err) {
    req.log.error({ err, event: 'price_history.read_failed' })
    res.status(500).json({ error: 'PRICE_HISTORY_READ_FAILED' })
  }
})

module.exports = router
