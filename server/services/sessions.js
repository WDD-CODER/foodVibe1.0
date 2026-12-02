'use strict'
/** Plan 789 (server-auth): ends a user's sessions. Refresh cookies are stateless, so a cut-off time on the user is the revocation. */

const User = require('../models/user.model')

/** The cut-off value to put into a larger update. */
function sessionsCutoff() {
  return Date.now()
}

/** Every refresh cookie signed before now stops working. */
async function revokeAllSessions(userId) {
  await User.updateOne({ _id: userId }, { $set: { sessionsValidFrom: sessionsCutoff() } })
}

/** True when the refresh token (payload.iat, seconds) was signed before the user's cut-off. */
function isSessionEnded(user, payload) {
  if (!user || user.sessionsValidFrom == null) return false
  return Number(payload && payload.iat) < Math.floor(user.sessionsValidFrom / 1000)
}

module.exports = { sessionsCutoff, revokeAllSessions, isSessionEnded }
