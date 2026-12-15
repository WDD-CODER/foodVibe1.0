'use strict'
/** Plan 789: staff have no real email; the server stores a placeholder on this reserved domain. */

const STAFF_EMAIL_DOMAIN = '@staff.foodvibe.invalid'

/** True when the user has an email that can receive mail (not empty, not the staff placeholder). */
function hasRealEmail(user) {
  const email = user && user.email
  return typeof email === 'string' && email.trim() !== '' && !email.toLowerCase().endsWith(STAFF_EMAIL_DOMAIN)
}

module.exports = { STAFF_EMAIL_DOMAIN, hasRealEmail }
