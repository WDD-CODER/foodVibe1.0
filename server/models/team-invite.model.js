'use strict'
/** Plan 791 (server-auth): a pending staff invitation. Server-only; only the SHA-256 of the emailed token is stored. */
const { Schema, model } = require('mongoose')

const teamInviteSchema = new Schema(
  {
    _id: { type: String },
    businessId: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    tokenHash: { type: String, required: true },
    invitedBy: { type: String, required: true },
    createdAt: { type: Number, required: true },
    expiresAt: { type: Number, required: true },
    lastSentAt: { type: Number, default: null },
    usedAt: { type: Number, default: null },
    canceledAt: { type: Number, default: null },
  },
  { versionKey: false },
)

teamInviteSchema.index({ tokenHash: 1 }, { unique: true })
teamInviteSchema.index({ businessId: 1, email: 1 })

module.exports = model('TeamInvite', teamInviteSchema, 'teamInvites')
