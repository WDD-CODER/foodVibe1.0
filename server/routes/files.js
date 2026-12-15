'use strict';
// Plan 619 (C-FILES): a link (300 s) to a stored file of the caller's business. Plan 615 mounts this router.
// Plan 885: POST keeps the file something was made from. A money file (price list, sales, ...) needs `editMoney` both
// to store and to open; a photo of a product or a recipe is any member's. The business always comes from the token.
// POST /api/v1/files { purpose, name, mimeType, base64 } -> { fileId } | { fileId: null, reason } (200: never blocks)
// GET  /api/v1/files/:id/access -> { openable, name? } (so a screen can leave out a button the viewer may not use)
// Logs hold the purpose, the byte count and the file type only: never the file name or content.
const { Router } = require('express');
const mongoose = require('mongoose');
const { verifyToken } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rate-limit');
const { assertCan, can } = require('../utils/permissions');
const { signedFileUrl, putPrivateFile, readUploadedFile, isFileStoreConfigured } = require('../services/file-store');
const { purgeRetained } = require('../jobs/retention');
const { SOURCE_FILE_PURPOSES, MONEY_SOURCE_PURPOSES } = require('../generated/schemas/entities');

const router = Router();
const LINK_SECONDS = 300;
const SOURCE_UPLOAD_LIMIT_MAX = Number(process.env.SOURCE_UPLOAD_LIMIT_MAX ?? 30);
const uploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: SOURCE_UPLOAD_LIMIT_MAX,
  keyGenerator: req => String(req.user?.userId ?? 'anonymous'),
  validate: { keyGeneratorIpFallback: false },
  message: 'Too many uploads, please try again later',
});

const isMoneyFile = file => file.kind === 'invoice' || (file.kind === 'source' && MONEY_SOURCE_PURPOSES.includes(file.purpose));
const findOwn = req => mongoose.connection.db.collection('storedFiles').findOne({ _id: req.params.id, businessId: req.user.businessId });

router.post('/', verifyToken, uploadLimiter, async (req, res) => {
  try {
    const { purpose, name, mimeType, base64 } = req.body ?? {};
    if (!SOURCE_FILE_PURPOSES.includes(purpose)) return res.status(400).json({ error: 'BAD_PURPOSE' });
    const [action, type] = MONEY_SOURCE_PURPOSES.includes(purpose)
      ? ['editMoney', 'products']
      : ['create', purpose === 'product-photo' ? 'products' : 'recipes'];
    if (!assertCan(req, res, action, { type })) return;
    const refuse = reason => {
      req.log.info({ event: 'files.upload_refused', purpose, reason });
      res.json({ fileId: null, reason });
    };
    const read = readUploadedFile({ kind: 'source', base64, mimeType });
    if (read.error) return refuse(read.error);
    if (!isFileStoreConfigured()) return refuse('FILE_STORE_OFF');
    const fileId = await putPrivateFile(req, { kind: 'source', purpose, name, mimeType: read.mimeType, buffer: read.buffer });
    if (!fileId) return refuse('UPLOAD_FAILED');
    req.log.info({ event: 'files.uploaded', purpose, bytes: read.buffer.length, mimeType: read.mimeType });
    res.json({ fileId });
  } catch (err) {
    req.log.error({ err, event: 'files.upload_failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id/access', verifyToken, async (req, res) => {
  try {
    const file = await findOwn(req);
    const openable = !!file && (!isMoneyFile(file) || can(req.user, 'editMoney', { type: 'products' }).ok);
    res.json({ openable, ...(openable && file.name && { name: file.name }) });
  } catch (err) {
    req.log.error({ err, event: 'files.access_failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', verifyToken, async (req, res) => {
  try {
    const db = mongoose.connection.db;
    try {
      await purgeRetained(db, req.user.businessId, Date.now());
    } catch (err) {
      req.log.warn({ err, event: 'files.sweep_failed' });
    }
    const file = await findOwn(req);
    if (!file) return res.status(404).json({ error: 'Not found' });
    if (isMoneyFile(file) && !assertCan(req, res, 'editMoney', { type: 'products' })) return;
    const url = signedFileUrl(file, LINK_SECONDS);
    if (url === null) return res.status(503).json({ error: 'FILE_STORE_OFF' });
    req.log.info({ event: 'files.url_issued', kind: file.kind });
    res.json({ url });
  } catch (err) {
    req.log.error({ err, event: 'files.url_failed' });
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
