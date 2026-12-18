'use strict'
/** Plan 428: the one username rule (sign-up and team management): trimmed, 3-20 chars, letters, digits, `_` and `-`. */

const USERNAME_REGEX = /^[a-zA-Z0-9_-]+$/

/** True when `name` is a string that passes the username rule. */
function isValidUsername(name) {
  if (typeof name !== 'string') return false
  const trimmed = name.trim()
  return trimmed.length >= 3 && trimmed.length <= 20 && USERNAME_REGEX.test(trimmed)
}

const PBKDF2_FORMAT = /^[0-9a-f]{32}:[0-9a-f]{64}$/

/** True when `value` is a client-hashed password in `salt:hash` hex form. */
function isValidPasswordHash(value) {
  return typeof value === 'string' && PBKDF2_FORMAT.test(value)
}

/** Plan 875: a plain password the reset accepts: 8–128 characters with at least one letter and one digit. */
function isValidPlainPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128 && /\p{L}/u.test(value) && /\d/.test(value)
}

/**
 * Plan 492: the placeholder name a removed staff member gets so his username can be reused.
 * `~` never passes isValidUsername and the id keeps it unique, so it can never collide with a real name.
 */
function releasedUsername(name, id) {
  return `${name}~removed~${id}`
}

/** Plan 948: the longest real name a person may type (sign-up and "add team member"). */
const DISPLAY_NAME_MAX_LENGTH = 60

/**
 * Plan 948: the one display-name rule. Returns the trimmed string, or `null` for a non-string or a blank value.
 * Throws nothing; the caller refuses a result longer than DISPLAY_NAME_MAX_LENGTH.
 */
function cleanDisplayName(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length ? trimmed : null
}

module.exports = { isValidUsername, isValidPasswordHash, isValidPlainPassword, releasedUsername, cleanDisplayName, DISPLAY_NAME_MAX_LENGTH }
