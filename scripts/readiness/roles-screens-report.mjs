// Readiness run (plan 912), D2-01: turns evidence/D2-01/raw/<kind>-<role>.json into roles-<kind>.md (one table per business).
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from './lib/roles-kit.mjs'

const RAW = join(OUT, 'evidence', 'D2-01', 'raw')
const KINDS = { pc: 'private chef (rdpc_*: owner rdpc_noam, staff rdpc_serve; consultant = rdd2_consult acting in repeat business rdrep_1, the diary one has none)',
  rs: 'restaurant (rdrs_*: owner rdrs_owner, staff rdrs_manager; consultant = rdd2_consult acting in repeat business rdrep_2, the diary one has none)',
  ct: 'catering (rdct_*: owner rdct_yael, staff rdct_roee, consultant rdct_consult)' }
const ROLES = ['owner', 'staff', 'consultant']
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

function cell(p) {
  if (!p) return 'not visited'
  if (p.error) return `error: ${cut(p.error, 50)}`
  const state = (p.url || '').startsWith('/welcome') ? 'SIGNED OUT (sign-in lost)' : p.blocked ? `BLOCKED "${p.blocked}"` : p.redirectedTo ? `opens, redirected to ${p.redirectedTo}` : 'opens'
  const money = []
  if (p.money?.length) money.push(`₪ x${p.money.length}: ${p.money.slice(0, 3).map((m) => m.replace(/\s+/g, ' ')).join(', ')}`)
  if (p.moneyInputs?.length) money.push(`boxes: ${p.moneyInputs.slice(0, 3).map((i) => `${cut(i.label, 18)}=${i.value}`).join(', ')}`)
  const btn = p.enabledChangeButtons?.length ? `enabled: ${[...new Set(p.enabledChangeButtons)].slice(0, 6).join(' / ')}` : ''
  return [state, money.length ? `MONEY ${money.join('; ')}` : '', btn].filter(Boolean).join(' · ').replace(/\|/g, '/')
}

const flat = (r, extra) => {
  const m = new Map()
  for (const p of r.pages) {
    m.set(p.page, p)
    for (const t of p.tabs || []) m.set(t.page, t)
  }
  // a short re-check of named pages (raw-recheck/<combo>.json) replaces the same pages of the long run
  for (const p of extra?.pages || []) m.set(p.page, p)
  return m
}
const recheck = (k, role) => {
  const f = join(OUT, 'evidence', 'D2-01', 'raw-recheck', `${k}-${role}.json`)
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
}

for (const [k, title] of Object.entries(KINDS)) {
  const data = {}
  for (const role of ROLES) {
    const f = join(RAW, `${k}-${role}.json`)
    if (existsSync(f)) data[role] = flat(JSON.parse(readFileSync(f, 'utf8')), recheck(k, role))
  }
  const meta = {}
  for (const role of ROLES) {
    const f = join(RAW, `${k}-${role}.json`)
    if (existsSync(f)) { const j = JSON.parse(readFileSync(f, 'utf8')); meta[role] = j }
  }
  const keys = [...new Set(ROLES.flatMap((r) => (data[r] ? [...data[r].keys()] : [])))]
  const lines = [`# D2-01 — roles on the screens: ${title}`, '',
    `Read only: pages were opened and read, nothing was pressed except page tabs. "enabled" lists buttons whose text looks like a change (add, save, delete, import, send, close, reopen ...) and that are not disabled; it is a list to look at, not a verdict. Screenshots: shots/<kind>-<role>--NN-<page>.png (raw data: raw/${k}-<role>.json).`, '',
    ...ROLES.map((r) => `- ${r}: ${meta[r] ? `${meta[r].pages.length} pages, first screen: ${meta[r].overlay ?? 'no dialog'}` : 'not run'}`), '',
    '| page | owner | staff | consultant |', '|---|---|---|---|']
  for (const key of keys) lines.push(`| ${key} | ${ROLES.map((r) => cell(data[r]?.get(key))).join(' | ')} |`)
  // staff summary
  const sm = data.staff
  if (sm) {
    const money = [...sm.values()].filter((p) => !p.error && !(p.url || '').startsWith('/welcome') && (p.money?.length || p.moneyInputs?.length))
    lines.push('', '## Staff: pages that show money', '')
    for (const p of money) lines.push(`- ${p.page}: ${p.money.slice(0, 4).map((m) => m.replace(/\s+/g, ' ')).join(', ')} ${p.moneyInputs?.slice(0, 3).map((i) => `[${i.label}=${i.value}]`).join(' ') ?? ''} (${p.shot})`)
    const blocked = [...sm.values()].filter((p) => p.blocked)
    lines.push('', '## Staff: pages closed instead of read-only', '')
    for (const p of blocked) lines.push(`- ${p.page}: "${p.blocked}" (${p.shot})`)
    const change = [...sm.values()].filter((p) => p.enabledChangeButtons?.length && !p.blocked)
    lines.push('', '## Staff: enabled change buttons per page', '')
    for (const p of change) lines.push(`- ${p.page}: ${[...new Set(p.enabledChangeButtons)].slice(0, 10).join(' / ')}`)
  }
  writeFileSync(join(OUT, 'evidence', 'D2-01', `roles-${k === 'pc' ? 'private_chef' : k === 'rs' ? 'restaurant' : 'catering'}.md`), lines.join('\n'))
}
console.log('written')
