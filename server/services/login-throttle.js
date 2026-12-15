'use strict'

// Plan 873: failed-sign-in counter for names that have no user document, so an unknown name
// locks after the same 5 tries / 15 minutes as a known one and a stranger cannot tell them apart.
// In memory, one server process; a restart forgets it (known names keep their counts in the database).

const MAX_FAILED_LOGINS = 5
const LOCK_MS = 15 * 60 * 1000
const MAX_NAMES = 10_000

/** @type {Map<string, { failedAttempts: number, lockedUntil: number | null, expiresAt: number }>} */
const entries = new Map()

function keyOf(name) {
  return String(name ?? '').trim().toLowerCase()
}

function live(key, now) {
  const e = entries.get(key)
  if (!e) return null
  if (e.expiresAt <= now) {
    entries.delete(key)
    return null
  }
  return e
}

/** The lock end (ms) when the name is locked, else null. */
function lockedUntil(name, now = Date.now()) {
  const e = live(keyOf(name), now)
  return e && e.lockedUntil && e.lockedUntil > now ? e.lockedUntil : null
}

/** Counts one failed try; returns { failedAttempts, lockedUntil } (lockedUntil null until the 5th). */
function recordFailure(name, now = Date.now()) {
  const key = keyOf(name)
  let e = live(key, now)
  if (!e || (e.lockedUntil && e.lockedUntil <= now)) {
    e = { failedAttempts: 0, lockedUntil: null, expiresAt: now + LOCK_MS }
  }
  e.failedAttempts += 1
  if (e.failedAttempts >= MAX_FAILED_LOGINS) {
    e.lockedUntil = now + LOCK_MS
    e.expiresAt = e.lockedUntil
  }
  entries.delete(key)
  entries.set(key, e)
  while (entries.size > MAX_NAMES) entries.delete(entries.keys().next().value)
  return { failedAttempts: e.failedAttempts, lockedUntil: e.lockedUntil }
}

function clear(name) {
  entries.delete(keyOf(name))
}

function reset() {
  entries.clear()
}

module.exports = { MAX_FAILED_LOGINS, LOCK_MS, MAX_NAMES, lockedUntil, recordFailure, clear, reset }
