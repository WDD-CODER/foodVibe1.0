const { Router } = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { ipKeyGenerator } = require('express-rate-limit');
const { createRateLimiter, userOrIpKey } = require('../middleware/rate-limit');
const User = require('../models/user.model');
const { cloneMasterDataToBusiness } = require('../services/clone-master');
const { syncMasterToBusiness } = require('../services/sync-master');
const { getMasterVersion } = require('../services/master-version');
const { newId } = require('../utils/id');
const { isValidUsername, isValidPasswordHash, isValidPlainPassword, cleanDisplayName, DISPLAY_NAME_MAX } = require('../utils/username');
const { NAME_MAX_LENGTH } = require('../generated/schemas/base.schema');
const { currentTermsVersion } = require('../utils/terms-version');
const { verifyToken } = require('../middleware/auth');
const { BUSINESS_KINDS } = require('../generated/schemas/modules');
const { createBusinessFor, ensureBusinessForUser, getBusiness, setBusinessSyncedVersion, handOverBusiness, isHandedOverTo } = require('../services/business');
const { resolveSession, canEnter } = require('../services/access');
const { modulesOf } = require('../generated/schemas/modules');
const { isSessionEnded, revokeAllSessions, newSessionId, endSession } = require('../services/sessions');
const teamInvites = require('../services/team-invites');
const { isPublicTokenShape } = require('../utils/public-token');
const { issueResetToken, consumeResetToken, sendResetMail, isTooSoon, verifyPbkdf2, derivePasswordHash } = require('../services/password-reset');
const { hasRealEmail } = require('../utils/user-email');
const loginThrottle = require('../services/login-throttle');

const router = Router();
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '30d';
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
// Browsers share cookies across ports, so local backends (main 3000, slots 3001-3003) would
// overwrite each other's session — a guest auto-login in one tab signed every other tab in as
// the guest admin. In development each port gets its own cookie; deployed stays `fv_refresh`.
const REFRESH_COOKIE = process.env.NODE_ENV === 'development'
  ? `fv_refresh_${process.env.PORT || 3000}`
  : 'fv_refresh';

// ---------------------------------------------------------------------------
// Rate limiters
// ---------------------------------------------------------------------------

// Development only: the live site runs NODE_ENV=production and keeps these per-IP limits. Local
// servers share one IP (the Human, Playwright, QA), so they skip them. The account lockout
// (5 wrong passwords per name and address -> 15 minutes, services/login-throttle.js) still applies in development.
const skipInDevelopment = () => process.env.NODE_ENV === 'development';

// Plan 873: a fixed hash checked for a name that does not exist, so that path takes as long as a wrong password.
const DUMMY_SALT = crypto.randomBytes(16);
const DUMMY_HASH = `${DUMMY_SALT.toString('hex')}:${crypto.pbkdf2Sync(crypto.randomBytes(16), DUMMY_SALT, 100_000, 32, 'sha256').toString('hex')}`;

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  skip: skipInDevelopment,
  message: 'RATE_LIMITED',
});

const signupLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  skip: skipInDevelopment,
  message: 'RATE_LIMITED',
});

// Plan 789: password reset.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const forgotLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  skip: skipInDevelopment,
  message: 'RATE_LIMITED',
});

const resetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  skip: skipInDevelopment,
  message: 'RATE_LIMITED',
});

const refreshLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  skip: skipInDevelopment,
  message: 'RATE_LIMITED',
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * True for Mongo/Mongoose connectivity failures (unreachable cluster, IP not allow-listed,
 * serverSelectionTimeoutMS expiry, buffering timeout) as opposed to application-level errors.
 * Routes use this to report DB_UNAVAILABLE instead of a misleading business-rule rejection.
 */
function isDbUnavailableError(err) {
  return (
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoServerSelectionError' ||
    /buffering timed out/i.test(err.message || '')
  );
}

/**
 * The one place an access token is signed. Plan 426: no `role`; platform-admin power comes from the
 * `isPlatformAdmin` flag only. Plan 631 (C-ACCESS, ADR 0032): `businessId` is the ACTIVE business that
 * `resolveSession` decided, `homeBusinessId` the user's own, and `acting` is set only away from home.
 * Returns `{ token, session }`.
 */
async function signAccess(user) {
  const session = await resolveSession(user);
  const payload = {
    userId: String(user._id),
    name: user.name,
    // Plan 948: the real name rides in the token so every stamp (actorOf) can use it without a read.
    ...(user.displayName && { displayName: user.displayName }),
    businessId: session.businessId,
    businessRole: session.businessRole,
    isPlatformAdmin: user.isPlatformAdmin === true,
    homeBusinessId: user.businessId ?? null,
    ...(session.acting && { acting: session.acting }),
  };
  return { token: jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY }), session };
}

/**
 * The user object login/signup/guest/refresh/switch hand to the client. Business fields come from the session.
 * Plan 631: while acting it also carries `homeModules` (the home business's modules; the browser only sees the
 * client's business then).
 */
async function toPublicUser(user, session) {
  const out = {
    _id: user._id,
    name: user.name,
    ...(user.displayName && { displayName: user.displayName }),
    email: user.email,
    imgUrl: user.imgUrl || '',
    businessId: session.businessId ?? null,
    businessRole: session.businessRole ?? null,
    homeBusinessId: user.businessId ?? null,
    isPlatformAdmin: user.isPlatformAdmin === true,
    termsAcceptedVersion: user.termsAcceptedVersion ?? null,
    mustChangePassword: user.mustChangePassword === true,
  };
  if (session.acting) {
    out.acting = session.acting;
    out.homeModules = modulesOf(await getBusiness(user.businessId));
  }
  return out;
}

/** Plan 952: every refresh token names its session (`sid`), made at sign-in and kept when renewed, so sign-out can end it. */
function signRefresh(userId, sid = newSessionId()) {
  return jwt.sign({ userId, sid }, REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRY });
}

/** Why this user may not hold a session, or null: no business yet, or removed from it. */
function blockedReason(user) {
  if (!user.businessId) return 'NO_BUSINESS';
  if (user.removedAt) return 'USER_REMOVED';
  return null;
}

/** Syncs the user's business with the master catalog and records the version on the business. */
async function syncBusinessOf(user, masterVersion) {
  const business = await getBusiness(user.businessId);
  if (!business) return;
  await syncMasterToBusiness(business._id, { createdBy: business.ownerId });
  await setBusinessSyncedVersion(business._id, masterVersion ?? await getMasterVersion());
}

// ---------------------------------------------------------------------------
// POST /signup
// ---------------------------------------------------------------------------

router.post('/signup', signupLimiter, async (req, res) => {
  try {
    const { name, email, imgUrl, password, businessName, businessKind, termsVersion, displayName: rawDisplayName } = req.body;

    // Plan 584: no account without accepting the current terms; checked before any write.
    if (termsVersion !== currentTermsVersion()) return res.status(400).json({ error: 'TERMS_NOT_ACCEPTED' });

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'MISSING_FIELDS' });
    }

    // Validate username format: trimmed, 3–20 chars, alphanumeric + _ and -
    if (!isValidUsername(name)) {
      return res.status(400).json({ error: 'INVALID_USERNAME' });
    }

    // Plan 948: the real name is optional; one longer than DISPLAY_NAME_MAX is refused before any write.
    const displayName = cleanDisplayName(rawDisplayName);
    if (displayName && displayName.length > DISPLAY_NAME_MAX) return res.status(400).json({ error: 'INVALID_DISPLAY_NAME' });

    // Validate email format
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ error: 'INVALID_EMAIL' });
    }

    // Plan 426/472: the business name is optional (max 200 chars after trim); empty falls back to the default name.
    const trimmedBusinessName = typeof businessName === 'string' ? businessName.trim() : '';
    if (trimmedBusinessName.length > NAME_MAX_LENGTH) return res.status(400).json({ error: 'BUSINESS_NAME_TOO_LONG' });

    // Plan 798: the business kind is optional and stored only; a value outside the four is refused before any write.
    if (businessKind !== undefined && businessKind !== null && !BUSINESS_KINDS.includes(businessKind)) return res.status(400).json({ error: 'INVALID_BUSINESS_KIND' });

    // Note: password strength (min length, letter+digit, username/email check) is enforced
    // client-side only. The password arrives pre-hashed (saltHex:hashHex) from the Angular
    // client — plaintext strength cannot be validated here. The PBKDF2_FORMAT check below
    // ensures the hash format is correct, preventing raw string bypass attempts.

    // Check username uniqueness
    const nameExists = await User.findOne({ name }).lean();
    if (nameExists) return res.status(409).json({ error: 'USERNAME_TAKEN' });

    // Check email uniqueness
    const emailExists = await User.findOne({ email }).lean();
    if (emailExists) return res.status(409).json({ error: 'EMAIL_TAKEN' });

    // Angular already hashed the password client-side (PBKDF2 saltHex:hashHex).
    // Validate format before storing — reject anything that doesn't match.
    if (!isValidPasswordHash(password)) {
      return res.status(400).json({ error: 'INVALID_PASSWORD_FORMAT' });
    }
    const passwordHash = password;
    const _id = newId();
    const masterVersion = await getMasterVersion();
    const created = await User.create({
      _id, name, email, imgUrl: imgUrl || '', passwordHash,
      ...(displayName && { displayName }),
      termsAcceptedVersion: termsVersion, termsAcceptedAt: Date.now(), termsAcceptedIp: req.ip || null,
    });
    const user = created.toObject();

    // Plan 424: every new user starts as the owner of their own business.
    const business = await createBusinessFor(user, { name: trimmedBusinessName || undefined, businessKind: businessKind || undefined, masterVersion });
    await cloneMasterDataToBusiness(business._id, { createdBy: String(_id) });

    const { token, session } = await signAccess(user);
    const refreshToken = signRefresh(_id);

    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    const publicUser = await toPublicUser(user, session);
    return res.status(201).json({ token, user: publicUser });
  } catch (err) {
    req.log.error({ err, event: 'auth.signup.failed' });
    // True duplicate-key race (the pre-checks above passed but another request won the insert).
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern || err.keyValue || {})[0];
      return res.status(409).json({ error: field === 'email' ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN' });
    }
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /login
// ---------------------------------------------------------------------------

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { name, password } = req.body;

    if (!name || !password) {
      return res.status(400).json({ error: 'MISSING_FIELDS' });
    }

    // Plan 873: a wrong name, a wrong password and an account with no password all answer the same
    // 401 INVALID_CREDENTIALS, count tries the same way and take about the same time.
    // Plan 952: tries are counted per name and address, never on the account.
    const address = ipKeyGenerator(req.ip);
    const locked = (retryAt) => res.status(423).json({ error: 'ACCOUNT_LOCKED', retryAt });
    const lockedAt = loginThrottle.lockedUntil(name, address);
    if (lockedAt) return locked(lockedAt);
    const failTry = () => {
      const { lockedUntil } = loginThrottle.recordFailure(name, address);
      if (lockedUntil) return locked(lockedUntil);
      return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    };
    // A name with no usable password: one dummy hash check (same time as a wrong password).
    const failDummy = async () => {
      await verifyPbkdf2(password, DUMMY_HASH);
      return failTry();
    };
    // A good password forgets this pair's count and any lock values stored on the account before plan 952.
    const passed = async (record) => {
      loginThrottle.clear(name, address);
      if (record.failedAttempts || record.lockedUntil) {
        await User.updateOne({ _id: record._id }, { failedAttempts: 0, lockedUntil: null });
      }
    };

    let user = typeof name === 'string' ? await User.findOne({ name }).lean() : null;
    if (!user && typeof name === 'string') {
      // Plan 492: a removed cook's name is released; keep telling him he was removed (only once the password proves him).
      // Same lockout as a live user, so the removed record can't be used to guess passwords.
      const removed = await User.findOne({ removedName: name, removedAt: { $ne: null } }).sort({ removedAt: -1 }).lean();
      if (!removed || !removed.passwordHash) return failDummy();
      if (await verifyPbkdf2(password, removed.passwordHash)) {
        await passed(removed);
        return res.status(403).json({ error: 'USER_REMOVED' });
      }
      return failTry();
    }
    if (!user || !user.passwordHash) return failDummy();

    // Re-derive using the salt embedded in the stored PBKDF2 hash, then constant-time compare.
    const ok = await verifyPbkdf2(password, user.passwordHash);

    if (!ok) return failTry();

    // Plan 788: a legacy unsalted value is re-stored in the salted format after a verified login.
    if (!user.passwordHash.includes(':')) {
      try {
        const upgraded = await derivePasswordHash(password);
        await User.updateOne({ _id: user._id, passwordHash: user.passwordHash }, { passwordHash: upgraded });
      } catch (upErr) {
        req.log.warn({ err: { message: upErr?.message }, userId: String(user._id), event: 'auth.login.hash_upgrade_failed' });
      }
    }

    await passed(user);

    // Plan 425: no session for a user without a business or removed from it (no token, no cookie).
    const blocked = blockedReason(user);
    if (blocked) return res.status(403).json({ error: blocked });

    const { token, session } = await signAccess(user);
    const refreshToken = signRefresh(user._id);

    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    try {
      await syncBusinessOf(user);
    } catch (syncErr) { req.log.error({ err: syncErr, event: 'auth.login.sync_failed' }); }

    const publicUser = await toPublicUser(user, session);
    return res.json({ token, user: publicUser });
  } catch (err) {
    req.log.error({ err, event: 'auth.login.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /refresh
// Reads the fv_refresh httpOnly cookie, verifies it, issues a new 15m access token.
// ---------------------------------------------------------------------------

router.post('/refresh', refreshLimiter, async (req, res) => {
  try {
    const refreshToken = req.cookies && req.cookies[REFRESH_COOKIE];
    if (!refreshToken) return res.status(401).json({ error: 'NO_REFRESH_TOKEN' });

    let payload;
    try {
      payload = jwt.verify(refreshToken, REFRESH_SECRET);
    } catch {
      return res.status(401).json({ error: 'INVALID_REFRESH_TOKEN' });
    }

    const user = await User.findById(payload.userId).lean();
    if (!user) return res.status(401).json({ error: 'USER_NOT_FOUND' });

    // Plan 425: the existing client interceptor signs the user out on a 401 refresh.
    const blocked = blockedReason(user);
    if (blocked) {
      res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' });
      return res.status(401).json({ error: blocked });
    }

    // Plan 789: a password reset ends every older refresh cookie.
    if (isSessionEnded(user, payload)) {
      res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' });
      return res.status(401).json({ error: 'SESSION_ENDED' });
    }

    // Plan 631: re-resolved on every refresh, so a removed grant lands the session at home.
    const { token, session } = await signAccess(user);

    const newRefreshToken = signRefresh(user._id, payload.sid);
    res.cookie(REFRESH_COOKIE, newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    // Fire-and-forget — do not block the token response on sync.
    // Login awaits sync; refresh runs every 13 min and blocking here adds 3-8s latency.
    // Version-gated (plan 309 M2): master docs are only ever written by seed-master.js or a
    // manually-run fix script (see master-version.js) — never by a live user
    // flow — so most refreshes have nothing to sync. Skip the full multi-collection diff
    // when this user's business was last synced to the current version (plan 425: gate on the business).
    Promise.all([getMasterVersion(), getBusiness(user.businessId)])
      .then(async ([masterVersion, business]) => {
        if (!business) return;
        if ((business.lastSyncedMasterVersion || 0) === masterVersion) {
          req.log.debug({ event: 'auth.refresh.sync_skipped', userId: String(user._id) });
          return;
        }
        await syncMasterToBusiness(business._id, { createdBy: business.ownerId });
        await setBusinessSyncedVersion(business._id, masterVersion);
      })
      .catch(syncErr => req.log.error({ err: syncErr, event: 'auth.refresh.sync_failed' }));

    return res.json({ token, user: await toPublicUser(user, session) });
  } catch (err) {
    req.log.error({ err, event: 'auth.refresh.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /forgot-password (plan 789)
// Always answers the same; the lookup, token and mail happen after the answer, so a known and an unknown
// address look alike. Log lines carry the user id only.
// ---------------------------------------------------------------------------

async function sendResetLinkFor(email, log) {
  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() }).lean();
    if (!user || !hasRealEmail(user) || user.removedAt || !user.businessId || isTooSoon(user)) return;
    await User.updateOne({ _id: user._id }, { $set: { resetRequestedAt: Date.now() } });
    const token = await issueResetToken(user);
    await sendResetMail(user, token);
    log.info({ event: 'auth.forgot.sent', userId: String(user._id) });
  } catch (err) {
    log.error({ err, event: 'auth.forgot.failed' });
  }
}

router.post('/forgot-password', forgotLimiter, (req, res) => {
  const email = req.body && req.body.email;
  res.json({ ok: true });
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_REGEX.test(email.trim())) return;
  void sendResetLinkFor(email, req.log);
});

// ---------------------------------------------------------------------------
// POST /reset-password (plan 789)
// Sets the browser-hashed password from a single-use token. Opens no session.
// ---------------------------------------------------------------------------

router.post('/reset-password', resetLimiter, async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (!isValidPlainPassword(password)) return res.status(400).json({ error: 'INVALID_PASSWORD_FORMAT' });
    if (typeof token !== 'string' || !token) return res.status(400).json({ error: 'RESET_LINK_INVALID' });
    const result = await consumeResetToken(token, password);
    if (result && result.error) return res.status(400).json({ error: result.error });
    const userId = result && result.userId;
    if (!userId) return res.status(400).json({ error: 'RESET_LINK_INVALID' });
    req.log.info({ event: 'auth.reset.done', userId: String(userId) });
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err, event: 'auth.reset.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /accept-terms
// Signed-in user records acceptance of the current terms (existing accounts, and everyone after a terms change).
// ---------------------------------------------------------------------------

router.post('/accept-terms', refreshLimiter, verifyToken, async (req, res) => {
  try {
    if (req.body?.termsVersion !== currentTermsVersion()) return res.status(400).json({ error: 'TERMS_NOT_ACCEPTED' });
    const updated = await User.findByIdAndUpdate(
      req.user.userId,
      { termsAcceptedVersion: currentTermsVersion(), termsAcceptedAt: Date.now(), termsAcceptedIp: req.ip || null },
      { new: true }
    ).lean();
    if (!updated) return res.status(401).json({ error: 'USER_NOT_FOUND' });
    const session = { businessId: req.user.businessId, businessRole: req.user.businessRole, acting: req.user.acting };
    return res.json({ user: await toPublicUser(updated, session) });
  } catch (err) {
    req.log.error({ err, event: 'auth.accept_terms.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /change-own-password (plan 886)
// A person whose password the owner typed chooses their own. The id comes from the token only, and the route works
// only while `mustChangePassword` is set. Other sessions stay.
// ---------------------------------------------------------------------------

router.post('/change-own-password', refreshLimiter, verifyToken, async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!isValidPlainPassword(password)) return res.status(400).json({ error: 'INVALID_PASSWORD_FORMAT' });
    const user = await User.findById(req.user.userId).lean();
    if (!user) return res.status(401).json({ error: 'USER_NOT_FOUND' });
    if (user.mustChangePassword !== true) return res.status(409).json({ error: 'NOT_REQUIRED' });
    if (user.passwordHash && (await verifyPbkdf2(password, user.passwordHash))) {
      return res.status(400).json({ error: 'PASSWORD_SAME_AS_OLD' });
    }
    const passwordHash = await derivePasswordHash(password);
    // The old hash is part of the filter, so an owner reset made meanwhile is never overwritten.
    const updated = await User.findOneAndUpdate(
      { _id: user._id, mustChangePassword: true, passwordHash: user.passwordHash },
      { $set: { passwordHash, mustChangePassword: false, failedAttempts: 0, lockedUntil: null } },
      { new: true }
    ).lean();
    if (!updated) return res.status(409).json({ error: 'NOT_REQUIRED' });
    req.log.info({ event: 'auth.change_own_password.done', userId: String(user._id) });
    const session = { businessId: req.user.businessId, businessRole: req.user.businessRole, acting: req.user.acting };
    return res.json({ user: await toPublicUser(updated, session) });
  } catch (err) {
    req.log.error({ err, event: 'auth.change_own_password.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /switch-business
// Plan 631 (C-ACCESS): body { businessId: string | null } → { token, user }. null or the home id → home;
// anything else needs a live grant or the platform admin flag, else 403 NO_ACCESS and nothing is written.
// The refresh cookie is not touched: it carries only the userId and session id, and /refresh re-resolves the active business.
// ---------------------------------------------------------------------------

router.post('/switch-business', refreshLimiter, verifyToken, async (req, res) => {
  try {
    const target = req.body?.businessId;
    const valid = target === null || (typeof target === 'string' && target.length >= 1 && target.length <= 64);
    if (!valid) return res.status(400).json({ error: 'INVALID_BODY' });

    const user = await User.findById(req.user.userId).lean();
    if (!user) return res.status(401).json({ error: 'USER_NOT_FOUND' });
    const blocked = blockedReason(user);
    if (blocked) return res.status(403).json({ error: blocked });

    let to = 'home';
    let activeBusinessId = null;
    if (target !== null && target !== user.businessId) {
      const how = await canEnter(user, target);
      if (!how) {
        req.log.info({ event: 'auth.switch_business.denied', businessId: target });
        return res.status(403).json({ error: 'NO_ACCESS' });
      }
      to = how;
      activeBusinessId = target;
    }
    await User.updateOne({ _id: user._id }, { $set: { activeBusinessId } });
    user.activeBusinessId = activeBusinessId;

    const { token, session } = await signAccess(user);
    req.log.info({ event: 'auth.switch_business', to, businessId: session.businessId });
    return res.json({ token, user: await toPublicUser(user, session) });
  } catch (err) {
    req.log.error({ err, event: 'auth.switch_business.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// Plan 791: staff invitations. The unguessable token in the link is the credential; only its hash is stored.
// ---------------------------------------------------------------------------

router.get('/invite/:token', refreshLimiter, async (req, res) => {
  try {
    if (!isPublicTokenShape(req.params.token)) return res.status(404).json({ error: 'INVITE_INVALID' });
    let biz = null;
    const preview = await teamInvites.previewInvite(req.params.token, async (id) => (biz = await getBusiness(id)));
    // Plan 873: the welcome page names who invited the person.
    let ownerName = null;
    try {
      // An owner link names nobody: until handover `ownerId` is the platform admin who prepared the kitchen.
      const owner = preview.role !== 'owner' && biz?.ownerId ? await User.findOne({ _id: biz.ownerId }, { name: 1 }).lean() : null;
      ownerName = owner?.name || null;
    } catch { ownerName = null; }
    return res.json({ ...preview, ownerName });
  } catch (err) {
    if (err && err.code && err.status) return res.status(err.status).json({ error: err.code });
    req.log.error({ err, event: 'auth.invite.preview_failed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

router.post('/accept-invite', refreshLimiter, async (req, res) => {
  let claimed = null;
  try {
    const { token, name, password, termsVersion, email } = req.body || {};
    if (termsVersion !== currentTermsVersion()) return res.status(400).json({ error: 'TERMS_NOT_ACCEPTED' });
    if (!isPublicTokenShape(token)) return res.status(404).json({ error: 'INVITE_INVALID' });
    if (!isValidUsername(name)) return res.status(400).json({ error: 'INVALID_USERNAME' });
    if (!isValidPasswordHash(password)) return res.status(400).json({ error: 'INVALID_PASSWORD_FORMAT' });
    const trimmed = name.trim();
    if (await User.findOne({ name: trimmed }).lean()) return res.status(409).json({ error: 'USERNAME_TAKEN' });

    // ADR 0041: an owner link carries no email, the person types their own. Which kind it is comes from the stored
    // invite only; a team invite ignores an email in the body.
    const ownerEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const preview = await teamInvites.previewInvite(token, getBusiness).catch(() => null);
    if (preview?.role === 'owner') {
      if (ownerEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) return res.status(400).json({ error: 'INVALID_EMAIL' });
      if (await User.findOne({ email: ownerEmail }).lean()) return res.status(409).json({ error: 'EMAIL_TAKEN' });
    }

    claimed = await teamInvites.claimInvite(token);
    if (!claimed) {
      // Unknown, used, cancelled and replaced answer the same; a token that was valid but ran out is told apart.
      try {
        await teamInvites.previewInvite(token, getBusiness);
      } catch (previewErr) {
        if (previewErr && previewErr.status) return res.status(previewErr.status).json({ error: previewErr.code });
      }
      return res.status(404).json({ error: 'INVITE_INVALID' });
    }
    const business = await getBusiness(claimed.businessId);
    const isOwnerLink = claimed.role === 'owner';
    if (!business || (isOwnerLink && (preview?.role !== 'owner' || !(await teamInvites.isWaitingForOwner(business))))) {
      await teamInvites.releaseClaim(claimed._id);
      claimed = null;
      return res.status(404).json({ error: 'INVITE_INVALID' });
    }

    const _id = newId();
    let created;
    try {
      created = await User.create({
        _id, name: trimmed, email: isOwnerLink ? ownerEmail : claimed.email, imgUrl: '', role: 'user', passwordHash: password,
        businessId: claimed.businessId, businessRole: isOwnerLink ? 'owner' : 'staff', isPlatformAdmin: false, createdAt: Date.now(),
        lastSyncedMasterVersion: business.lastSyncedMasterVersion ?? 0,
        termsAcceptedVersion: termsVersion, termsAcceptedAt: Date.now(), termsAcceptedIp: req.ip || null,
      });
    } catch (createErr) {
      await teamInvites.releaseClaim(claimed._id);
      claimed = null;
      if (createErr.code === 11000) {
        const field = Object.keys(createErr.keyPattern || createErr.keyValue || {})[0];
        return res.status(409).json({ error: field === 'email' ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN' });
      }
      throw createErr;
    }
    const inviteId = claimed._id;
    claimed = null; // the user exists: the claim stays used
    if (isOwnerLink) {
      // A lost answer is not a refusal: the write may have landed, so the business itself says whose it is. When that
      // cannot be read either, the new owner stays; the kitchen then cannot be deleted or handed to somebody else.
      const isTheirs = await handOverBusiness(business._id, _id).catch(async err => {
        req.log.warn({ err, event: 'auth.handover.unsure', businessId: business._id });
        return (await isHandedOverTo(business._id, _id)) || handOverBusiness(business._id, _id);
      });
      // Deleted, or taken by somebody else a moment ago: an owner without a business must not stay behind.
      if (!isTheirs) await User.deleteOne({ _id });
      if (!isTheirs) return res.status(404).json({ error: 'INVITE_INVALID' });
      await teamInvites.cancelOwnerLinks(business._id);
      req.log.info({ event: 'auth.handover.done', businessId: business._id, userId: String(_id) });
    }
    const user = created.toObject();
    const { token: accessToken, session } = await signAccess(user);
    const refreshToken = signRefresh(user._id);
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    req.log.info({ event: 'auth.invite.accepted', userId: String(user._id), inviteId });
    return res.status(201).json({ token: accessToken, user: await toPublicUser(user, session) });
  } catch (err) {
    req.log.error({ err, event: 'auth.invite.accept_failed' });
    if (claimed) await teamInvites.releaseClaim(claimed._id).catch(() => {});
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// GET /session (plan 871) — answers { ok: true } for a live access token; verifyToken answers 401 SESSION_ENDED otherwise.
// It lets an idle app learn within 30 seconds that its session ended. Counted per user after the token check.
const sessionLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 90,
  skip: skipInDevelopment,
  keyGenerator: userOrIpKey,
  message: 'RATE_LIMITED',
});
router.get('/session', verifyToken, sessionLimiter, (req, res) => res.json({ ok: true }));

// ---------------------------------------------------------------------------
// POST /logout-all (plan 791) — ends every refresh session of the caller and clears this device's cookie.
// ---------------------------------------------------------------------------

router.post('/logout-all', refreshLimiter, verifyToken, async (req, res) => {
  try {
    await revokeAllSessions(req.user.userId, 'signed-out-everywhere');
    res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' });
    req.log.info({ event: 'auth.logout_all', userId: String(req.user.userId) });
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err, event: 'auth.logout_all.failed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

// ---------------------------------------------------------------------------
// POST /logout
// Ends the session of the cookie that signs out (its `sid`, so a copy stops renewing) and clears the cookie.
// The user's other sessions stay. No cookie, a bad one or one with no `sid` only clears.
// ---------------------------------------------------------------------------

router.post('/logout', async (req, res) => {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
  });
  let payload;
  try {
    payload = jwt.verify(req.cookies?.[REFRESH_COOKIE] ?? '', REFRESH_SECRET);
  } catch {
    return res.json({ ok: true });
  }
  try {
    if (payload.sid) await endSession(payload.userId, payload.sid);
  } catch (err) {
    req.log.error({ err, event: 'auth.logout.failed' });
    return res.status(500).json({ error: 'Server error' });
  }
  return res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// POST /guest
// Localhost-only endpoint — issues a JWT for the built-in guest account so the
// frontend can make authenticated backend requests without signing up.
// Answers 404 in production whatever the address (plan 953), and for any non-localhost origin.
// ---------------------------------------------------------------------------

router.post('/guest', async (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).json({ error: 'Not found' })
  const ip = req.ip || req.socket?.remoteAddress || '';
  const isLocalhost = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  if (!isLocalhost) {
    return res.status(404).json({ error: 'Not found' });
  }

  try {
    const guestDoc = await User.findOneAndUpdate(
      { _id: 'dev-guest' },
      { _id: 'dev-guest', name: 'Guest Admin', email: 'guest@dev.local', role: 'admin', isPlatformAdmin: true, passwordHash: null, activeBusinessId: null },
      { upsert: true, new: true }
    );
    const guest = guestDoc.toObject();
    await ensureBusinessForUser(guest);

    const { token, session } = await signAccess(guest);
    const refreshToken = signRefresh('dev-guest');

    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    try {
      await syncBusinessOf(guest);
    } catch (syncErr) { req.log.error({ err: syncErr, event: 'auth.guest.sync_failed' }); }

    return res.json({
      token,
      user: await toPublicUser(guest, session),
    });
  } catch (err) {
    req.log.error({ err, event: 'auth.guest.failed' });
    if (isDbUnavailableError(err)) return res.status(503).json({ error: 'DB_UNAVAILABLE' });
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
