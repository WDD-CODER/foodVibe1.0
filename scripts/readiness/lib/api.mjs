// Readiness run (plan 912): small client for the slot's server, used by the run's scripts.
// Signs up and logs in the same way the app does (signup sends the PBKDF2 "salt:hash", login sends the plain password).
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const API = process.env.READINESS_API || 'http://localhost:3002/api/v1'

export function termsVersion() {
  return JSON.parse(readFileSync(join(root, 'public', 'assets', 'legal', 'terms.he.json'), 'utf8')).version
}

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16)
  const hash = crypto.pbkdf2Sync(plain, salt, 100000, 32, 'sha256')
  return `${salt.toString('hex')}:${hash.toString('hex')}`
}

export async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { status: res.status, data }
}

export async function signup({ name, email, password, businessName, businessKind }) {
  return call('POST', '/auth/signup', {
    body: { name, email, password: hashPassword(password), businessName, businessKind, termsVersion: termsVersion() },
  })
}

export async function login(name, password) {
  return call('POST', '/auth/login', { body: { name, password } })
}

// CLI: node scripts/readiness/lib/api.mjs signup <name> <email> <password> [businessName] [kind]
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, ...a] = process.argv.slice(2)
  const run = cmd === 'signup'
    ? signup({ name: a[0], email: a[1], password: a[2], businessName: a[3], businessKind: a[4] })
    : cmd === 'login' ? login(a[0], a[1]) : Promise.resolve({ status: 0, data: 'usage: signup|login ...' })
  run.then((r) => {
    const safe = { status: r.status, user: r.data?.user ? { id: r.data.user._id || r.data.user.id, name: r.data.user.name, businessId: r.data.user.businessId } : undefined, error: r.data?.error }
    console.log(JSON.stringify(safe))
  })
}
