const { Schema, model } = require('mongoose');

const userSchema = new Schema(
  {
    _id: { type: String },
    name: { type: String, required: true, unique: true, trim: true },
    // Plan 948: the person's real name (optional, up to 60 chars); a label only, never used for lookup or permission.
    displayName: { type: String, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    imgUrl: { type: String, default: '' },
    role: { type: String, enum: ['admin', 'user'], default: 'user' },
    passwordHash: { type: String, default: null },
    // Plan 886: the owner typed this password (staff add / reset); the person must choose their own.
    mustChangePassword: { type: Boolean, default: false },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Number, default: null },
    // Plan 789: password reset (only the SHA-256 of the emailed token is kept) and the time before which refresh cookies are dead.
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Number, default: null },
    resetRequestedAt: { type: Number, default: null },
    sessionsValidFrom: { type: Number, default: null },
    // Plan 952: sessions that signed out, { sid, until }, newest last, last 20 kept. Never sent to the client.
    revokedSessions: { type: [{ _id: false, sid: String, until: Number }], default: undefined },
    // Master version (server/services/master-version.js) this user was last synced against.
    // POST /refresh skips syncMasterToUser when this already matches the current version.
    lastSyncedMasterVersion: { type: Number, default: 0 },
    // Plan 424: the business (tenant) the user belongs to and their part in it.
    businessId: { type: String, default: null },
    businessRole: { type: String, enum: ['owner', 'staff'], default: null },
    // Plan 631 (C-ACCESS): the business this user's session is in; null = home. `consultant` is a session role
    // (server/services/access.js), never stored in `businessRole`.
    activeBusinessId: { type: String, default: null },
    isPlatformAdmin: { type: Boolean, default: false },
    removedAt: { type: Number, default: null },
    // Plan 492: the username a removed staff member had; `name` then holds a tombstone (releasedUsername).
    removedName: { type: String },
    createdAt: { type: Number, default: null },
    // Plan 584: proof of the terms the user accepted (version, time, address). Time and address never reach the client.
    termsAcceptedVersion: { type: String, default: null },
    termsAcceptedAt: { type: Number, default: null },
    termsAcceptedIp: { type: String, default: null },
    // Plan 736: lifetime AI requests. No default on purpose: a missing `aiAllowance` reads as AI_DEFAULT_ALLOWANCE
    // (shared/schemas/ai-allowance.schema.ts) and a missing `aiCallsUsed` as 0 (server/services/ai-allowance.js).
    aiAllowance: { type: Number },
    aiCallsUsed: { type: Number },
    // The platform admin's changes to `aiAllowance`, newest last, last 20 kept: { at, by, byName, from, to }.
    aiAllowanceHistory: { type: [Schema.Types.Mixed], default: undefined },
    // Plan 808: paid AI pictures. No default on purpose: missing = off. Only the platform admin sets it.
    imageAiEnabled: { type: Boolean },
    imageAiHistory: { type: [Schema.Types.Mixed], default: undefined },
    // Plan 1031: the ids of the guided page tours this person has seen, so none starts twice on any device.
    toursSeen: { type: [String], default: [] },
  },
  { timestamps: false }
);

module.exports = model('User', userSchema);
