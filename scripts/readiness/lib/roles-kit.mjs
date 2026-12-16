// Readiness run (plan 912), deep check D2: shared helpers for scripts/readiness/roles.mjs (reads logins.local.md; never prints a password).
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { API, hashPassword } from './api.mjs'

export const OUT = process.env.READINESS_DIR || join(homedir(), 'Documents', 'foodvibe-readiness')
const LOGINS = process.env.READINESS_LOGINS || join(OUT, 'logins.local.md')

/** Password of a user from logins.local.md (newest row wins) or READINESS_PW_<USER>. */
export function pw(user) {
  const env = process.env[`READINESS_PW_${user.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`]
  if (env) return env
  let found = ''
  if (existsSync(LOGINS)) {
    for (const line of readFileSync(LOGINS, 'utf8').split(/\r?\n/)) {
      if (!line.trim().startsWith('|')) continue
      const c = line.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim())
      if (c[1] === user && c[3]) found = c[3]
    }
  }
  if (!found) throw new Error(`no password for ${user}`)
  return found
}

/** fetch wrapper that also returns the set-cookie header (for the refresh-cookie test). */
export async function raw(method, path, { token, body, cookie } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let data
  try { data = JSON.parse(text) } catch { data = text }
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  return { status: res.status, data, setCookie }
}

export { API, hashPassword }

/** Names of money-like keys that hold a number or a non-empty value somewhere in `value`, with how many times. */
const MONEY_KEY = /^(price|unitPrice|lineTotal|expectedPrice|expectedTotal|paidPrice|creditDue|calculatedCost|totalValue|pricePerGuest|sellPrice|targetRevenuePerGuest|deposit|payments|labour|labourRates|rate|crew|priceWithVat|typedCost|netSales|actualPaid|actualRevenue|actualExtraCosts|actualLabourCosts|lossCost|revenue|targets|monthTargets|fixed|purchases|priceOverride|extraCosts|supplierMoves|vatRatePct|cost|totalCost|dishCost|netPricePerUnit|pricePerUnit|costPerPortion)$/
export function moneyKeys(value, path = '', out = new Map(), depth = 0) {
  if (depth > 12 || value === null || value === undefined) return out
  if (Array.isArray(value)) {
    for (const v of value.slice(0, 400)) moneyKeys(v, `${path}[]`, out, depth + 1)
    return out
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      const p = path ? `${path}.${k}` : k
      const filled = typeof v === 'number' ? v !== 0 : Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : false
      if ((MONEY_KEY.test(k) || (k === 'value' && /lines\[\]$/.test(path))) && filled) out.set(p, (out.get(p) || 0) + 1)
      moneyKeys(v, p, out, depth + 1)
    }
  }
  return out
}

export const short = (m) => [...m.entries()].slice(0, 12).map(([k, n]) => `${k}${n > 1 ? `×${n}` : ''}`).join(', ')
