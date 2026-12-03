'use strict'
/**
 * Plan 808: no request reaches a paid picture model unless the platform admin turned pictures on for this user.
 * Runs after verifyToken. Reads the user record on every request (not the token), so a change works at once.
 * Only `imageAiEnabled === true` allows; a missing field is off.
 */
const mongoose = require('mongoose')

async function requireImageAi(req, res, next) {
  try {
    const user = await mongoose.connection.db
      .collection('users')
      .findOne({ _id: req.user.userId }, { projection: { imageAiEnabled: 1 } })
    if (user?.imageAiEnabled === true) {
      req.imageAiAllowed = true
      return next()
    }
    req.log?.info({ event: 'ai.image_off.refused', userId: req.user.userId })
    return res.status(403).json({ error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' })
  } catch (err) {
    req.log?.error({ err, event: 'ai.image_off.check_failed' })
    return res.status(500).json({ error: 'Server error' })
  }
}

module.exports = { requireImageAi }
