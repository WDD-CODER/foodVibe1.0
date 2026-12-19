// Plan 873 / 952: failed-sign-in counter per (name, address): 5 wrong tries lock that name for that address for
// 15 minutes, for a known and an unknown name alike. A stranger's guesses never lock the owner's own address.
// No account-wide ceiling. In memory, one server process; a restart forgets it.

const MAX_FAILED_LOGINS = 5
const LOCK_MS = 15 * 60 * 1000
const MAX_NAMES = 10_000

/** @type {Map<string, { name: string, failedAttempts: number, lockedUntil: number | null, expiresAt: number }>} */
const entries = new Map()

function nameOf(name) {
  return String(name ?? '').trim().toLowerCase()
}

/** A JSON pair, so no typed name can collide with another name's address. */
const keyOf = (name, ip) => JSON.stringify([nameOf(name), String(ip ?? '')])

function live(key, now) {
  const e = entries.get(key)
  if (!e) return null
  if (e.expiresAt <= now) {
    entries.delete(key)
    return null
  }
  return e
}

/** The lock end (ms) when the name is locked for this address, else null. */
function lockedUntil(name, ip, now = Date.now()) {
  const e = live(keyOf(name, ip), now)
  return e && e.lockedUntil && e.lockedUntil > now ? e.lockedUntil : null
}

/** Counts one failed try; returns { failedAttempts, lockedUntil } (lockedUntil null until the 5th). */
function recordFailure(name, ip, now = Date.now()) {
  const key = keyOf(name, ip)
  let e = live(key, now)
  if (!e || (e.lockedUntil && e.lockedUntil <= now)) {
    e = { name: nameOf(name), failedAttempts: 0, lockedUntil: null, expiresAt: now + LOCK_MS }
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

function clear(name, ip) {
  entries.delete(keyOf(name, ip))
}

/** Forgets the name for every address (a password reset). */
function clearName(name) {
  const wanted = nameOf(name)
  for (const [key, e] of entries) if (e.name === wanted) entries.delete(key)
}

function reset() {
  entries.clear()
}

module.exports = { MAX_FAILED_LOGINS, LOCK_MS, MAX_NAMES, lockedUntil, recordFailure, clear, clearName, reset }
