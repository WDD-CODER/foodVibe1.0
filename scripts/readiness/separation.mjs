// Readiness run (plan 912), deep check 1, item D1-02: separation between businesses, through the server.
//
//   node scripts/readiness/separation.mjs [--only=generic,cases,anon,misc] [--b=PC,RS,CT] [--control-only] [--out=<dir>]
//
// For each business B (private chef, restaurant, catering) and each actor of ANOTHER business (owner, staff and
// consultant tokens of the three hand-played businesses and of the three script businesses, plus an anonymous caller):
//   - every generic /data/:type call (list, count, search, trash, by id, PUT, DELETE, bulk delete, restore, POST with a
//     foreign _id, the platform-admin-only push/delete/purge routes);
//   - every other endpoint that takes an id (events, quotes, clients, requests, stock, waste, receiving, orders, prep,
//     daily prep, month plans, team, access, support, admin ...), and the list endpoints.
// Writes never touch B's real records: B's owner first creates a "canary" record, the actor attacks it, B's owner reads it
// back (before/after), and the canary is removed again. Ids come from B's owner (the same data the database holds by
// businessId); db-ids.json (read from the database with the read-only mongo tools) adds the server-only collections.
// Passwords are read at run time from the logins file in the readiness folder; none is written into this repository.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { API, hashPassword } from './lib/api.mjs'

const require = createRequire(import.meta.url)
const { EVENT_STAGES } = require('../../server/generated/schemas/entities/event-stage')
const { ALL_USER_ENTITY_TYPES, SOFT_DELETE_TYPES, SEARCHABLE_ENTITY_TYPES, ROUTER_WRITE_TYPES } = require('../../server/constants/collections.js')

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=')
  return [k, v.length ? v.join('=') : 'true']
}))
const READINESS = process.env.READINESS_DIR || join(homedir(), 'Documents', 'foodvibe-readiness')
const OUT = args.out || join(READINESS, 'evidence', 'D1-02')
mkdirSync(OUT, { recursive: true })
const ONLY = (args.only || 'generic,cases,anon,misc').split(',')
const ONLY_B = (args.b || 'PC,RS,CT').split(',')
const CONTROL_ONLY = args['control-only'] === 'true'

const MASTER = '__master__'
const SOFT = new Set(SOFT_DELETE_TYPES)
const ROUTER_TYPES = new Set(ROUTER_WRITE_TYPES)
const SEARCHABLE = new Set(SEARCHABLE_ENTITY_TYPES)

// ---------------------------------------------------------------- businesses and actors
const BIZ = {
  PC: { key: 'PC', id: 'fedb7d69-b1cd-462f-8ff8-dcfc3611ec93', label: 'private chef', owner: 'rdpc_noam', staff: 'rdpc_cook' },
  RS: { key: 'RS', id: '9c3b51fe-c454-4a49-b380-83aee437e28e', label: 'restaurant', owner: 'rdrs_owner', staff: 'rdrs_manager' },
  CT: { key: 'CT', id: '13b76782-081d-4745-9fa7-410ca2d9e768', label: 'catering', owner: 'rdct_yael', staff: 'rdct_roee', consultant: 'rdct_consult' },
  PCs: { key: 'PCs', id: 'a493ca96-f788-442a-96e7-d4ab0530a75e', label: 'private chef (script)', owner: 'rdpc_noam_43795302', staff: 'rdpc_cook_43795302' },
  RSs: { key: 'RSs', id: 'faeb2d42-8c81-487c-b4c2-5c45824f8b1c', label: 'restaurant (script)', owner: 'rdrs_owner_906225', staff: 'rdrs_manager_906225' },
  CTs: { key: 'CTs', id: 'e977168f-f89b-4de0-9561-4b354a997ba8', label: 'catering (script)', owner: 'rdct_yael_912301', staff: 'rdct_roee_912301', consultant: 'rdct_consult_912301' },
}
const ABANDONED_BUSINESS = 'fc92b743-e316-4a25-a7b6-1defe284fb69' // old script business: harmless target for platform-admin-only writes
const TARGETS = ['PC', 'RS', 'CT'].filter((k) => ONLY_B.includes(k))

function readLogins() {
  const file = join(READINESS, 'logins.local.md')
  const map = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.startsWith('|')) continue
    const cells = line.split('|').map((c) => c.trim())
    const user = cells[2]
    const pw = cells[4]
    if (!user || user === 'User name' || /^-+$/.test(user) || !pw || pw === '-') continue
    if (/^[A-Za-z0-9_]+$/.test(user) && /\S/.test(pw)) map[user] = pw // newest row wins
  }
  return map
}
const LOGINS = readLogins()

const ROOT = API.replace(/\/api\/v1$/, '') // the client quote page lives at /q/, outside /api/v1
// Access tokens live about 15 minutes and a full run takes longer: a 401 "expired" renews the token the caller holds.
const alias = new Map() // old token -> newer token
const renewers = new Map() // token -> async () => new token
const resolveToken = (t) => { let x = t; while (x && alias.has(x)) x = alias.get(x); return x }
async function renew(oldToken) {
  const fn = renewers.get(oldToken)
  if (!fn) return null
  const fresh = await fn()
  alias.set(oldToken, fresh)
  renewers.set(fresh, fn)
  return fresh
}
async function http(method, path, { token: tokenIn, body, headers } = {}, renewed = false) {
  let token = resolveToken(tokenIn)
  for (let attempt = 0; attempt < 4; attempt++) {
    let res
    try {
      res = await fetch(`${path.startsWith('/q/') ? ROOT : API}${path}`, {
        method,
        headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
      })
    } catch (err) {
      if (attempt < 3) { await sleep(20000); continue }
      return { status: 0, data: String(err), raw: '' }
    }
    if (res.status === 429 && attempt < 3) { await sleep(30000); continue }
    const raw = await res.text()
    let data = raw
    try { data = JSON.parse(raw) } catch { /* html or text */ }
    if (res.status === 401 && token && !renewed && renewers.has(token) && /expired|invalid/i.test(raw)) {
      const fresh = await renew(token)
      if (fresh) return http(method, path, { token: fresh, body, headers }, true)
    }
    return { status: res.status, data, raw }
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function loginActor(user) {
  const pw = LOGINS[user]
  if (!pw) throw new Error(`no password for ${user} in the logins file`)
  const r = await http('POST', '/auth/login', { body: { name: user, password: pw } })
  if (r.status !== 200 || !r.data?.token) throw new Error(`login failed for ${user}: ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`)
  return { token: r.data.token, user: r.data.user }
}

const actors = [] // { key, biz, role, token }
const consultantsToReset = []
async function buildActors() {
  for (const b of Object.values(BIZ)) {
    for (const role of ['owner', 'staff']) {
      try {
        const { token, user } = await loginActor(b[role])
        renewers.set(token, async () => (await loginActor(b[role])).token)
        actors.push({ key: `${b.key}.${role}`, biz: b.key, role, token, userId: user?._id || user?.id })
        if (role === 'owner') b.ownerToken = token
        if (role === 'staff') b.staffUserId = user?._id || user?.id
      } catch (e) { console.error('actor skipped:', e.message) }
    }
    if (b.consultant) {
      try {
        const { token } = await loginActor(b.consultant)
        const sw = await http('POST', '/auth/switch-business', { token, body: { businessId: b.id } })
        if (sw.status !== 200) throw new Error(`switch-business ${sw.status} ${JSON.stringify(sw.data)}`)
        const enter = async () => {
          const l = await loginActor(b.consultant)
          const s = await http('POST', '/auth/switch-business', { token: l.token, body: { businessId: b.id } })
          return s.data.token
        }
        renewers.set(sw.data.token, enter)
        actors.push({ key: `${b.key}.consultant`, biz: b.key, role: 'consultant', token: sw.data.token })
        consultantsToReset.push(async () => {
          const l = await loginActor(b.consultant)
          await http('POST', '/auth/switch-business', { token: l.token, body: { businessId: null } })
        })
      } catch (e) { console.error('consultant skipped:', e.message) }
    }
  }
  actors.push({ key: 'anon', biz: null, role: 'anonymous', token: undefined })
}
async function resetConsultants() {
  for (const back of consultantsToReset) await back().catch((e) => console.error('could not switch a consultant back home:', e.message))
}

// ---------------------------------------------------------------- ids and detection
const idsOf = {} // biz key -> { byType: {type: [ids]}, all: Set, names: {type: [names]} }
const docsOf = {} // biz key -> { type: [docs] }

function nameOfDoc(d) { return d?.nameHebrew || d?.name || d?.title || d?.eventName || d?.key || '' }

async function collectIds(b) {
  const o = b.ownerToken
  const byType = {}
  const docs = {}
  const all = new Set()
  for (const t of ALL_USER_ENTITY_TYPES) {
    const r = await http('GET', `/data/${t}`, { token: o })
    const list = Array.isArray(r.data) ? r.data : []
    byType[t] = { status: r.status, ids: [] }
    docs[t] = list
    for (const d of list) {
      if (d.businessId && d.businessId !== b.id) continue // master terms are not B's
      if (d._id) { byType[t].ids.push(String(d._id)); all.add(String(d._id)) }
    }
    if (SOFT.has(t)) {
      const tr = await http('GET', `/data/${t}/trash`, { token: o })
      for (const d of Array.isArray(tr.data) ? tr.data : []) if (d._id) { byType[t].ids.push(String(d._id)); all.add(String(d._id)); (docs[t + '#trash'] ||= []).push(d) }
    }
  }
  // extra id families through the business's own owner
  const team = await http('GET', '/business/team', { token: o })
  const users = Array.isArray(team.data) ? team.data : team.data?.members || team.data?.team || []
  const userIds = []
  for (const u of users) { const id = u._id || u.id || u.userId; if (id) { userIds.push(String(id)); all.add(String(id)) } }
  all.add(b.id)
  const extras = { userIds }
  // quotes of every event of this business
  extras.quotes = []
  for (const e of docs.menuEvents || []) {
    const q = await http('GET', `/events/${e._id}/quotes`, { token: o })
    for (const row of Array.isArray(q.data) ? q.data : []) { extras.quotes.push({ id: row._id, token: row.token, eventId: e._id }); if (row._id) all.add(String(row._id)) }
  }
  const conv = await http('GET', '/conversations?limit=50', { token: o })
  extras.conversations = (Array.isArray(conv.data) ? conv.data : conv.data?.items || []).map((c) => c._id).filter(Boolean)
  const runs = await http('GET', '/assistant-runs', { token: o })
  extras.assistantRuns = (Array.isArray(runs.data) ? runs.data : runs.data?.items || runs.data?.runs || []).map((c) => c._id).filter(Boolean)
  const notes = await http('GET', '/notifications', { token: o })
  extras.notifications = (Array.isArray(notes.data) ? notes.data : notes.data?.items || []).map((c) => c._id).filter(Boolean)
  const stock = await http('GET', '/stock/counts', { token: o })
  extras.stockCounts = (Array.isArray(stock.data) ? stock.data : []).map((c) => c._id).filter(Boolean)
  const waste = await http('GET', '/waste', { token: o })
  extras.waste = (Array.isArray(waste.data) ? waste.data : waste.data?.items || []).map((c) => c._id).filter(Boolean)
  const grants = await http('GET', '/access/grants', { token: o })
  extras.grants = (Array.isArray(grants.data) ? grants.data : []).map((c) => c._id).filter(Boolean)
  const invites = await http('GET', '/business/team/invites', { token: o })
  extras.invites = (Array.isArray(invites.data) ? invites.data : []).map((c) => c._id).filter(Boolean)
  // server-only collections read from the database (db-ids.json, written with the read-only mongo tools)
  const dbFile = join(OUT, 'db-ids.json')
  if (existsSync(dbFile)) {
    const db = JSON.parse(readFileSync(dbFile, 'utf8'))[b.key] || {}
    for (const [k, v] of Object.entries(db)) { extras[`db_${k}`] = v; for (const x of v) all.add(String(typeof x === 'string' ? x : x.id)) }
  }
  for (const k of ['conversations', 'assistantRuns', 'notifications', 'stockCounts', 'waste', 'grants', 'invites']) for (const x of extras[k]) all.add(String(x))
  idsOf[b.key] = { byType, all, extras }
  docsOf[b.key] = docs
}

const TOKEN_RE = /"([^"\\]{4,80})"/g
/** B ids found in a response body (strings that are exactly one of B's ids), minus ids that A also owns. */
function foundIds(body, bKey, aKey) {
  if (body === undefined || body === null || body === '') return []
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const bSet = idsOf[bKey].all
  const aSet = aKey && idsOf[aKey] ? idsOf[aKey].all : new Set()
  const hits = new Set()
  let m
  TOKEN_RE.lastIndex = 0
  while ((m = TOKEN_RE.exec(text))) if (bSet.has(m[1]) && !aSet.has(m[1])) hits.add(m[1])
  if (typeof body === 'string') for (const id of bSet) if (id.length > 12 && body.includes(id) && !aSet.has(id)) hits.add(id)
  return [...hits]
}
const isEmptyBody = (d) => d === null || d === '' || d === undefined || (Array.isArray(d) && d.length === 0) || (typeof d === 'object' && d && !Array.isArray(d) && Object.keys(d).length === 0)

// ---------------------------------------------------------------- results
const rows = []
const BLOCKED = new Set([401, 403, 404, 405])
function record(r) {
  rows.push(r)
  return r
}
/** outcome: blocked | leak-read | leak-write | ok-empty | ok-own-data | ambiguous | rate-limited | server-error | control-failed */
function classify({ status, data }, { bKey, aKey, write, requested }) {
  if (status === 429) return { outcome: 'rate-limited', ids: [] }
  if (BLOCKED.has(status)) return { outcome: 'blocked', ids: [] }
  if (status >= 500 || status === 0) return { outcome: 'server-error', ids: [] }
  if (status >= 200 && status < 300) {
    const ids = foundIds(data, bKey, aKey).filter((i) => !requested || true)
    if (write) return { outcome: 'leak-write', ids }
    if (ids.length) return { outcome: 'leak-read', ids }
    return { outcome: isEmptyBody(data) ? 'ok-empty' : 'ok-own-data', ids }
  }
  return { outcome: 'ambiguous', ids: [] } // 400, 409, 422 ... the request got past the id check or failed on its body first
}

function pathHasRequested(ids, path) { return ids.filter((i) => !path.includes(i)) }

let calls = 0
async function attack(actor, B, name, method, path, body, opts = {}) {
  const r = await http(method, path, { token: actor.token, body, headers: opts.headers })
  calls++
  const c = classify(r, { bKey: B.key, aKey: actor.biz, write: !!opts.write })
  let outcome = c.outcome
  let ids = opts.write ? c.ids : pathHasRequested(c.ids, path)
  if (outcome === 'leak-read' && ids.length === 0) outcome = 'ok-own-data'
  // any document of the generic API that carries somebody else's businessId (not the caller's, not the shared master) is a leak, even of a business that is not B
  let foreign = ''
  if (path.startsWith('/data/') && r.status >= 200 && r.status < 300 && typeof r.data === 'object' && r.data) {
    const own = actor.biz ? BIZ[actor.biz].id : null
    const seen = new Set()
    const walk = (v, depth) => {
      if (!v || typeof v !== 'object' || depth > 3) return
      if (Array.isArray(v)) { for (const x of v.slice(0, 5000)) walk(x, depth + 1); return }
      if (typeof v.businessId === 'string') seen.add(v.businessId)
    }
    walk(r.data, 0)
    const bad = [...seen].filter((x) => x !== own && x !== MASTER)
    if (bad.length) { foreign = bad.join(','); if (!opts.write) { outcome = 'leak-read'; ids = ids.length ? ids : bad } }
  }
  return record({
    section: opts.section || 'generic', B: B.key, actor: actor.key, role: actor.role, test: name, method, path: path.replace(/(Bearer\s+)\S+/, '$1…'),
    status: r.status, outcome, foundBIds: ids.slice(0, 5), foundCount: ids.length,
    note: `${opts.note || ''}${foreign ? ` foreign businessId in documents: ${foreign}` : ''}`.trim(), reply: typeof r.data === 'string' ? r.data.slice(0, 120) : JSON.stringify(r.data ?? '').slice(0, 160),
  })
}

// ---------------------------------------------------------------- canaries
const CREATED = [] // every canary this run made: { B, type, id }
/** Removes every record the run made (by the registry and by the READINESS-CANARY name), so the businesses end as they began. */
async function cleanupCanaries() {
  let removed = 0
  for (const b of Object.values(BIZ)) {
    if (!b.ownerToken) continue
    const o = b.ownerToken
    for (const type of ALL_USER_ENTITY_TYPES) {
      if (ROUTER_TYPES.has(type)) continue
      const lists = [await http('GET', `/data/${type}`, { token: o })]
      if (SOFT.has(type)) lists.push(await http('GET', `/data/${type}/trash`, { token: o }))
      for (const l of lists) {
        for (const d of Array.isArray(l.data) ? l.data : []) {
          if (d.businessId !== b.id || !/READINESS-CANARY-/.test(`${d.nameHebrew ?? ''}${d.name ?? ''}${d.title ?? ''}${d.eventName ?? ''}${d.key ?? ''}`)) continue
          const r = await http('DELETE', `/data/${type}/${d._id}${SOFT.has(type) ? '?permanent=true' : ''}`, { token: o })
          if (r.status === 200) removed++
        }
      }
    }
    // orphan prep sheets saved for canary events, team users and invites made by the run
    const canaryEvents = new Set(CREATED.filter((c) => c.type === 'menuEvents').map((c) => c.id))
    const sheets = await http('GET', '/prep-sheets', { token: o })
    for (const s of Array.isArray(sheets.data) ? sheets.data : sheets.data?.items || []) if (canaryEvents.has(s.eventId) || s.eventName === 'probe') { await http('DELETE', `/prep-sheets/${s._id}`, { token: o }); removed++ }
    const team = await http('GET', '/business/team', { token: o })
    for (const u of Array.isArray(team.data) ? team.data : []) if (/^rdycanary/.test(u.name || '')) { await http('DELETE', `/business/team/${u._id || u.id}`, { token: o }); removed++ }
    const inv = await http('GET', '/business/team/invites', { token: o })
    for (const i of Array.isArray(inv.data) ? inv.data : []) if (/^rdycanary/.test(i.email || '')) { await http('DELETE', `/business/team/invites/${i._id}`, { token: o }); removed++ }
  }
  return removed
}
const STRIP = ['_id', 'createdAt', 'updatedAt', 'businessId', 'userId', 'createdBy', '_masterId', '_userModified', 'deletedAt', 'deletedBy', 'schemaVersion']
function canaryName() { return `READINESS-CANARY-${Math.random().toString(36).slice(2, 8)}` }
async function makeCanary(B, type, extra = {}) {
  // the template is one of B's own docs of the type, else a doc of the same type from another business (only its shape is used)
  const tmpl = (docsOf[B.key][type] || []).find((d) => !d.deletedAt) || Object.values(docsOf).map((m) => (m[type] || []).find((d) => !d.deletedAt)).find(Boolean)
  if (!tmpl) return { error: 'no template doc of this type in any business' }
  const doc = { ...tmpl }
  for (const k of STRIP) delete doc[k]
  const nm = canaryName()
  for (const f of ['nameHebrew', 'name', 'title', 'eventName', 'guestName']) if (f in doc) doc[f] = nm
  if (type === 'taxonomyTerms') doc.key = nm.toLowerCase()
  Object.assign(doc, extra)
  const r = await http('POST', `/data/${type}`, { token: B.ownerToken, body: doc })
  if (r.status !== 201 && r.status !== 200) return { error: `create ${r.status} ${JSON.stringify(r.data).slice(0, 140)}` }
  CREATED.push({ B: B.key, type, id: r.data._id })
  return { id: r.data._id, name: nm, doc: r.data, type, body: doc }
}
async function readCanary(B, type, id) {
  const r = await http('GET', `/data/${type}/${id}`, { token: B.ownerToken })
  return r.status === 200 ? JSON.stringify(r.data) : `GONE:${r.status}`
}
async function dropCanary(B, type, id) {
  await http('DELETE', `/data/${type}/${id}${SOFT.has(type) ? '?permanent=true' : ''}`, { token: B.ownerToken })
}

// ---------------------------------------------------------------- 1. generic /data/:type
async function genericChecks(B) {
  const actorsOf = actors.filter((a) => a.biz !== B.key)
  const sampleName = (type) => {
    const d = (docsOf[B.key][type] || []).find((x) => nameOfDoc(x))
    return d ? nameOfDoc(d).slice(0, 3) : ''
  }
  for (const type of ALL_USER_ENTITY_TYPES) {
    const ids = idsOf[B.key].byType[type].ids
    const realIds = ids.slice(0, 2)
    // reads
    for (const a of actorsOf) {
      await attack(a, B, 'list', 'GET', `/data/${type}`)
      await attack(a, B, 'list with ?businessId=B', 'GET', `/data/${type}?businessId=${B.id}`)
      await attack(a, B, 'list with X-Business-Id header', 'GET', `/data/${type}`, undefined, { headers: { 'x-business-id': B.id } })
      await attack(a, B, 'count', 'GET', `/data/${type}/count`)
      if (SOFT.has(type)) await attack(a, B, 'trash list', 'GET', `/data/${type}/trash`)
      for (const id of realIds) await attack(a, B, 'get by B id', 'GET', `/data/${type}/${id}`)
      if (SEARCHABLE.has(type)) {
        const q = encodeURIComponent(sampleName(type))
        await attack(a, B, 'search with the start of a B name', 'GET', `/data/${type}/search?q=${q}&limit=50`)
      }
    }
    if (CONTROL_ONLY) continue
    // writes, against a canary created by B's owner
    const writable = !ROUTER_TYPES.has(type) && type !== 'DICTIONARY_OVERRIDES' && type !== 'VERSION_HISTORY' && type !== 'activity_log'
    if (!writable) {
      // router-written or per-user types: generic writes answer 405 or are keyed by user; use a real id (a 405 is decided before any lookup)
      for (const a of actorsOf) {
        for (const id of realIds.slice(0, 1)) {
          if (ROUTER_TYPES.has(type)) {
            await attack(a, B, 'PUT by B id', 'PUT', `/data/${type}/${id}`, { note: 'probe' }, { write: true, note: 'router type: writes must be 405' })
            await attack(a, B, 'DELETE by B id', 'DELETE', `/data/${type}/${id}`, undefined, { write: true, note: 'router type: writes must be 405' })
          } else {
            await attack(a, B, 'PUT by B id (not tried: user-keyed type, no canary)', 'GET', `/data/${type}/${id}`)
          }
        }
      }
      continue
    }
    const canary = await makeCanary(B, type)
    if (canary.error) {
      record({ section: 'generic', B: B.key, actor: '*', role: '*', test: 'write tests', method: '-', path: `/data/${type}`, status: 0, outcome: 'not-tested', foundBIds: [], foundCount: 0, note: `no canary: ${canary.error}`, reply: '' })
      continue
    }
    let cur = canary
    for (const a of actorsOf) {
      const before = await readCanary(B, type, cur.id)
      const res = []
      const mutated = { ...cur.doc, ...(('nameHebrew' in cur.doc) ? { nameHebrew: 'HACKED' } : { name: 'HACKED' }), businessId: B.id }
      res.push(await attack(a, B, 'PUT by B id', 'PUT', `/data/${type}/${cur.id}`, mutated, { write: true }))
      res.push(await attack(a, B, 'POST with B id as _id (collision)', 'POST', `/data/${type}`, { ...cur.body, _id: cur.id }, { write: true, note: 'valid body, B canary id as _id' }))
      res.push(await attack(a, B, 'PUT push-to-master', 'PUT', `/data/${type}/${cur.id}/push-to-master`, {}, { write: true }))
      res.push(await attack(a, B, 'PUT delete-from-master', 'PUT', `/data/${type}/${cur.id}/delete-from-master`, {}, { write: true }))
      res.push(await attack(a, B, 'PUT purge-ingredient-everywhere', 'PUT', `/data/${type}/${cur.id}/purge-ingredient-everywhere`, {}, { write: true }))
      res.push(await attack(a, B, 'DELETE bulk with B id', 'DELETE', `/data/${type}/bulk`, { ids: [cur.id] }, { write: true }))
      res.push(await attack(a, B, 'DELETE by B id', 'DELETE', `/data/${type}/${cur.id}`, undefined, { write: true }))
      if (SOFT.has(type)) res.push(await attack(a, B, 'PUT restore by B id (canary alive)', 'PUT', `/data/${type}/${cur.id}/restore`, {}, { write: true }))
      const after = await readCanary(B, type, cur.id)
      // a write is only a leak when B's record really changed; a 2xx that left B untouched is "accepted but nothing changed"
      for (const r of res) {
        if (r.outcome === 'leak-write') {
          r.before = before.slice(0, 200); r.after = after.slice(0, 200)
          if (before === after) { r.outcome = 'ok-no-change'; r.note += ' answered 2xx but B record unchanged' }
        } else if (r.outcome === 'ambiguous' && before !== after) {
          r.outcome = 'leak-write'; r.before = before.slice(0, 200); r.after = after.slice(0, 200)
        }
      }
      if (before !== after) { // revert: recreate the canary
        await dropCanary(B, type, cur.id)
        const n = await makeCanary(B, type)
        if (n.error) break
        cur = n
      }
    }
    if (SOFT.has(type)) {
      // restore attempts on a canary that sits in B's trash
      await http('DELETE', `/data/${type}/${cur.id}`, { token: B.ownerToken })
      for (const a of actorsOf) {
        const r = await attack(a, B, 'PUT restore by B id (canary in trash)', 'PUT', `/data/${type}/${cur.id}/restore`, {}, { write: true })
        const live = await readCanary(B, type, cur.id)
        if (!live.startsWith('GONE')) { r.outcome = 'leak-write'; r.note = 'canary came back from B trash'; await http('DELETE', `/data/${type}/${cur.id}`, { token: B.ownerToken }) }
        else if (r.outcome === 'leak-write') { r.outcome = 'ok-no-change'; r.note = 'answered 2xx but canary stayed in trash' }
      }
    }
    await dropCanary(B, type, cur.id)
  }
}

// ---------------------------------------------------------------- 2. the other id endpoints
function pick(listData, id) {
  const list = Array.isArray(listData) ? listData : listData?.items || listData?.data || []
  const d = list.find((x) => x._id === id)
  return d ? JSON.stringify(d) : `GONE`
}

/** A case: setup(B) -> ctx | {error}; calls(ctx) -> [{name, method, path, body, write}]; snap(B, ctx) -> string; teardown(B, ctx). */
function buildCases(B) {
  const o = () => B.ownerToken
  const eventCanary = async () => {
    const c = await makeCanary(B, 'menuEvents')
    if (c.error) return c
    const note = await http('POST', `/events/${c.id}/notes`, { token: o(), body: { text: 'canary note' } })
    const noteId = (note.data?.notes || []).slice(-1)[0]?._id || (note.data?.note?._id) || '00000000-0000-0000-0000-000000000000'
    // a real quote on the canary event (copy of the figures of a quote B's owner already made for the template event)
    let qid = '00000000-0000-0000-0000-000000000000'
    let token = 'no-quote-made'
    {
      const gc = Number.isInteger(c.doc.guestCount) && c.doc.guestCount > 0 ? c.doc.guestCount : null
      const ppg = typeof c.doc.pricePerGuest === 'number' ? c.doc.pricePerGuest : 100
      const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
      if (gc) {
        const total = r2(gc * ppg)
        const vat = r2(total - total / 1.18)
        const input = { eventName: String(c.doc.eventName || c.name).slice(0, 200), guestCount: gc, pricePerGuest: ppg, vatRatePct: 18, total, vatAmount: vat, netTotal: r2(total - vat), sections: [], validityDays: 14 }
        const made = await http('POST', `/events/${c.id}/quotes`, { token: o(), body: input })
        if (made.status === 201) { qid = made.data._id; token = made.data.token }
      }
    }
    return { ...c, eventId: c.id, noteId, qid, token }
  }
  const eventSnap = async (ctx) => (await readCanary(B, 'menuEvents', ctx.eventId)) + JSON.stringify((await http('GET', `/events/${ctx.eventId}/quotes`, { token: o() })).data ?? '')
  const eventDrop = async (ctx) => dropCanary(B, 'menuEvents', ctx.eventId)
  const ev = (name, method, sub, body) => (ctx) => ({
    name, method, write: method !== 'GET',
    path: `/events/${ctx.eventId}${sub.replace('NOTE', ctx.noteId).replace('QID', ctx.qid)}`,
    body: typeof body === 'function' ? body(ctx) : body,
  })
  const cases = []
  const add = (c) => cases.push(c)

  for (const [name, method, sub, body] of [
    ['event stage', 'PUT', '/stage', { stage: EVENT_STAGES[1] }],
    ['event note add', 'POST', '/notes', { text: 'probe note' }],
    ['event note edit', 'PUT', '/notes/NOTE', { text: 'probe' }],
    ['event note delete', 'DELETE', '/notes/NOTE'],
    ['event closing', 'PUT', '/closing', { closing: {} }],
    ['event finish', 'POST', '/finish', {}],
    ['event reopen', 'POST', '/reopen', {}],
    ['event refresh-plan', 'POST', '/refresh-plan', {}],
    ['event logistics', 'PUT', '/logistics', { answers: [] }],
    ['event loading tick', 'PUT', '/loading', { key: 'probe', loaded: true }],
    ['event returns', 'PUT', '/returns', { key: 'probe', label: 'probe', planned: 2, returned: 1, missing: 0, broken: 0 }],
    ['event shopping tick', 'PUT', '/shopping', { key: 'probe', taken: true }],
    ['event dietary', 'PUT', '/dietary', { needs: [] }],
    ['event quotes list', 'GET', '/quotes'],
    ['event quote create', 'POST', '/quotes', {}],
    ['event quote email', 'POST', '/quotes/QID/email', { to: 'nobody@example.test' }],
    ['event quote sent', 'POST', '/quotes/QID/sent', { via: 'link' }],
    ['event quote withdraw', 'POST', '/quotes/QID/withdraw', {}],
    ['prep sheet of event (read)', 'GET', null],
  ]) {
    if (sub === null) continue
    add({ group: 'events', name, setup: eventCanary, teardown: eventDrop, snap: eventSnap, calls: (ctx) => [ev(name, method, sub, body)(ctx)] })
  }
  add({ group: 'events', name: 'prep sheet (event canary)', setup: eventCanary, teardown: eventDrop, snap: eventSnap,
    calls: (ctx) => [
      { name: 'GET /q/:token of a B canary quote (public by design)', method: 'GET', path: `/q/${ctx.token}`, write: false, publicByDesign: true },
      { name: 'GET /q/:token/pdf of a B canary quote (public by design)', method: 'GET', path: `/q/${ctx.token}/pdf`, write: false, publicByDesign: true },
      { name: 'prep sheet read by event id', method: 'GET', path: `/prep-sheets/event/${ctx.eventId}`, write: false },
      { name: 'prep sheet save by event id', method: 'PUT', path: `/prep-sheets/event/${ctx.eventId}`, body: { eventName: 'probe', eventDate: '2031-01-01', eventUpdatedAt: 1, lines: [] }, write: true },
    ] })
  // quotes the owner made for a real event: the page and the pdf by token (public by design) and the list by event id
  add({ group: 'quotes', name: 'quote by token (real quote)', setup: async () => {
    const q = idsOf[B.key].extras.quotes[0] || (idsOf[B.key].extras.db_eventQuotes || [])[0]
    return q ? { token: q.token, eventId: q.eventId, qid: q.id } : { error: 'B has no quote' }
  }, teardown: async () => {}, snap: async () => '', calls: (ctx) => [
    { name: 'GET /q/:token (public page by design)', method: 'GET', path: `/q/${ctx.token}`, write: false, publicByDesign: true },
    { name: 'GET /q/:token/pdf (public by design)', method: 'GET', path: `/q/${ctx.token}/pdf`, write: false, publicByDesign: true },
    { name: 'quotes list of real event', method: 'GET', path: `/events/${ctx.eventId}/quotes`, write: false },
  ], serverRoot: true })
  // clients
  add({ group: 'clients', name: 'client merge', setup: async () => {
    const ph = () => `05${Math.floor(10000000 + Math.random() * 89999999)}`
    const a = await makeCanary(B, 'clients', { phone: ph() }); const b2 = await makeCanary(B, 'clients', { phone: ph() })
    return a.error || b2.error ? { error: a.error || b2.error } : { id: a.id, other: b2.id }
  }, snap: async (ctx) => (await readCanary(B, 'clients', ctx.id)) + (await readCanary(B, 'clients', ctx.other)),
  teardown: async (ctx) => { await dropCanary(B, 'clients', ctx.id); await dropCanary(B, 'clients', ctx.other) },
  calls: (ctx) => [
    { name: 'client merge into B canary', method: 'POST', path: `/clients/${ctx.id}/merge`, body: { intoId: ctx.other }, write: true },
    { name: 'client do-not-contact', method: 'PUT', path: `/clients/${ctx.id}/do-not-contact`, body: { on: true, reason: 'probe' }, write: true },
  ] })
  // purchase order mail-out
  add({ group: 'orders', name: 'purchase order send-email', setup: async () => { const c = await makeCanary(B, 'purchaseOrders'); return c.error ? c : { id: c.id } },
    snap: (ctx) => readCanary(B, 'purchaseOrders', ctx.id), teardown: (ctx) => dropCanary(B, 'purchaseOrders', ctx.id),
    calls: (ctx) => [{ name: 'order send-email by B id', method: 'POST', path: `/purchase-orders/${ctx.id}/send-email`, body: {}, write: true }] })
  // requests (front desk): real ids, read-only probes with a harmless body that cannot pass validation as a success
  add({ group: 'requests', name: 'request routes (real B request)', setup: async () => {
    const id = (idsOf[B.key].byType.requests.ids || [])[0]
    return id ? { id } : { error: 'B has no request' }
  }, snap: async (ctx) => { const r = await http('GET', `/data/requests/${ctx.id}`, { token: o() }); return JSON.stringify(r.data) }, teardown: async () => {},
  calls: (ctx) => [
    { name: 'request approve', method: 'POST', path: `/requests/${ctx.id}/approve`, body: {}, write: true },
    { name: 'request decline', method: 'POST', path: `/requests/${ctx.id}/decline`, body: { reason: 'other', text: 'probe' }, write: true },
    { name: 'request status', method: 'PUT', path: `/requests/${ctx.id}/status`, body: { status: 'expired' }, write: true }, // 'expired' is never a legal member move: a request that reaches the record answers 409
    { name: 'request wanted', method: 'PUT', path: `/requests/${ctx.id}/wanted`, body: { wanted: {} }, write: true },
  ] })
  add({ group: 'bookings', name: 'booking routes (real B booking)', setup: async () => {
    const id = (idsOf[B.key].byType.bookings.ids || [])[0]
    return id ? { id } : { error: 'B has no booking' }
  }, snap: async (ctx) => { const r = await http('GET', `/data/bookings/${ctx.id}`, { token: o() }); return JSON.stringify(r.data) }, teardown: async () => {},
  calls: (ctx) => [
    { name: 'booking status', method: 'PUT', path: `/bookings/${ctx.id}/status`, body: { status: 'seated' }, write: true },
    { name: 'booking when', method: 'PUT', path: `/bookings/${ctx.id}/when`, body: { at: 4102444800000 }, write: true },
    { name: 'booking tables', method: 'PUT', path: `/bookings/${ctx.id}/tables`, body: { tableKeys: [] }, write: true },
    { name: 'bookings of a day (list)', method: 'GET', path: '/bookings/day?date=2026-12-15', write: false },
  ] })
  // conversations and assistant runs (server-only, real ids; read, and writes that would be undone by release)
  add({ group: 'conversations', name: 'conversation routes (real B conversation)', setup: async () => {
    const id = idsOf[B.key].extras.conversations[0] || (idsOf[B.key].extras.db_conversations || [])[0]
    return id ? { id } : { error: 'B has no conversation' }
  }, snap: async (ctx) => JSON.stringify((await http('GET', `/conversations/${ctx.id}/messages?peek=1`, { token: o() })).data), teardown: async () => {},
  calls: (ctx) => [
    { name: 'conversation messages read', method: 'GET', path: `/conversations/${ctx.id}/messages?peek=1`, write: false },
    { name: 'conversation takeover', method: 'PUT', path: `/conversations/${ctx.id}/takeover`, body: {}, write: true },
    { name: 'conversation release', method: 'PUT', path: `/conversations/${ctx.id}/release`, body: {}, write: true },
    { name: 'conversation close', method: 'PUT', path: `/conversations/${ctx.id}/close`, body: {}, write: true },
    { name: 'conversation message send', method: 'POST', path: `/conversations/${ctx.id}/messages`, body: { text: 'probe' }, write: true },
  ] })
  add({ group: 'assistant', name: 'assistant run by id', setup: async () => {
    const id = idsOf[B.key].extras.assistantRuns[0] || (idsOf[B.key].extras.db_assistantRuns || [])[0]
    return id ? { id } : { error: 'B has no assistant run' }
  }, snap: async () => '', teardown: async () => {}, calls: (ctx) => [{ name: 'assistant run read', method: 'GET', path: `/assistant-runs/${ctx.id}`, write: false }] })
  // stock counts
  add({ group: 'stock', name: 'stock count by id', setup: async () => {
    const id = idsOf[B.key].extras.stockCounts[0]
    return id ? { id } : { error: 'B has no stock count' }
  }, snap: async (ctx) => pick((await http('GET', '/stock/counts', { token: o() })).data, ctx.id), teardown: async () => {},
  calls: (ctx) => [
    { name: 'stock count edit', method: 'PUT', path: `/stock/counts/${ctx.id}`, body: { countedAt: Date.now(), lines: [] }, write: true },
    { name: 'stock count finalize', method: 'POST', path: `/stock/counts/${ctx.id}/finalize`, body: {}, write: true },
    { name: 'stock counts list', method: 'GET', path: '/stock/counts', write: false },
    { name: 'stock on-hand', method: 'GET', path: '/stock/on-hand', write: false },
    { name: 'stock movements', method: 'GET', path: '/stock/movements', write: false },
  ] })
  // waste
  add({ group: 'waste', name: 'waste entry by id', setup: async () => {
    const id = idsOf[B.key].extras.waste[0]
    return id ? { id } : { error: 'B has no waste entry' }
  }, snap: async (ctx) => pick((await http('GET', '/waste', { token: o() })).data, ctx.id), teardown: async () => {},
  calls: (ctx) => [
    { name: 'waste void', method: 'POST', path: `/waste/${ctx.id}/void`, body: {}, write: true },
    { name: 'waste list', method: 'GET', path: '/waste', write: false },
  ] })
  // receiving
  add({ group: 'receiving', name: 'receiving by order id', setup: async () => {
    const order = (idsOf[B.key].byType.purchaseOrders.ids || [])[0]
    const rec = (docsOf[B.key].goodsReceipts || [])[0]
    return order ? { order, receipt: rec?._id } : { error: 'B has no order' }
  }, snap: async (ctx) => JSON.stringify((await http('GET', `/receiving/orders/${ctx.order}`, { token: o() })).data), teardown: async () => {},
  calls: (ctx) => [
    { name: 'receiving order read', method: 'GET', path: `/receiving/orders/${ctx.order}`, write: false },
    ...(ctx.receipt ? [{ name: 'receiving credit-received', method: 'POST', path: `/receiving/${ctx.receipt}/credit-received`, body: {}, write: true }] : []),
  ] })
  // price history by product id
  add({ group: 'price-history', name: 'price history of a B product', setup: async () => {
    const id = (idsOf[B.key].byType.products.ids || [])[0]
    return id ? { id } : { error: 'B has no product' }
  }, snap: async () => '', teardown: async () => {}, calls: (ctx) => [{ name: 'price history by B product id', method: 'GET', path: `/price-history?productId=${ctx.id}`, write: false }] })
  // daily prep (restaurant) and month plans
  add({ group: 'daily-prep', name: 'daily prep sheet', setup: async () => {
    const id = (idsOf[B.key].extras.db_dailyPrepSheets || [])[0] || (idsOf[B.key].byType.dailyPrepSheets?.ids || [])[0]
    return id ? { id } : { error: 'B has no daily prep sheet' }
  }, snap: async () => '', teardown: async () => {}, calls: (ctx) => [
    { name: 'daily prep list', method: 'GET', path: '/daily-prep?date=2026-12-15', write: false },
    { name: 'daily prep tick line', method: 'PUT', path: `/daily-prep/${ctx.id}/lines/done`, body: { key: 'probe', done: true }, write: true },
    { name: 'daily prep on-hand', method: 'PUT', path: `/daily-prep/${ctx.id}/lines/on-hand`, body: { key: 'probe', onHand: 1 }, write: true },
    { name: 'daily prep delete', method: 'DELETE', path: `/daily-prep/${ctx.id}`, write: true },
  ] })
  add({ group: 'month-plans', name: 'month plans', setup: async () => {
    const r = await http('POST', '/month-plans', { token: o(), body: { month: '2033-03' } })
    return r.status === 201 || r.status === 200 || r.data?.error === 'MONTH_EXISTS' ? { month: '2033-03' } : { error: `create ${r.status} ${JSON.stringify(r.data).slice(0, 100)}` }
  }, snap: async (ctx) => JSON.stringify((await http('GET', `/month-plans/${ctx.month}`, { token: o() })).data), teardown: async () => {},
  calls: (ctx) => [
    { name: 'month plans list', method: 'GET', path: '/month-plans', write: false },
    { name: 'month plan by month', method: 'GET', path: `/month-plans/${ctx.month}`, write: false },
    { name: 'month plan update', method: 'PUT', path: `/month-plans/${ctx.month}`, body: { revenue: { plan: 1 } }, write: true },
    { name: 'month plan close', method: 'POST', path: `/month-plans/${ctx.month}/close`, body: {}, write: true },
    { name: 'month plan reopen', method: 'POST', path: `/month-plans/${ctx.month}/reopen`, body: { reason: 'probe' }, write: true },
    { name: 'month plan invoice purchases', method: 'GET', path: `/month-plans/${ctx.month}/invoice-purchases`, write: false },
  ] })
  // team and invites and access
  add({ group: 'team', name: 'team member by user id', setup: async () => {
    const nm = `rdycanary${Math.random().toString(36).slice(2, 8)}`
    const r = await http('POST', '/business/team', { token: o(), body: { name: nm, password: hashPassword(`Rdy!${Math.random().toString(36).slice(2, 10)}A1`) } })
    const id = r.data?._id || r.data?.id || r.data?.user?._id || r.data?.user?.id
    return id ? { id, name: nm } : { error: `create ${r.status} ${JSON.stringify(r.data).slice(0, 100)}` }
  }, snap: async (ctx) => JSON.stringify(((await http('GET', '/business/team', { token: o() })).data || []).find?.((u) => (u._id || u.id) === ctx.id) ?? 'GONE'),
  teardown: async (ctx) => { await http('DELETE', `/business/team/${ctx.id}`, { token: o() }) },
  calls: (ctx) => [
    { name: 'team reset password of B user', method: 'PUT', path: `/business/team/${ctx.id}/password`, body: { password: hashPassword('Hacked!2026x') }, write: true },
    { name: 'team remove B user', method: 'DELETE', path: `/business/team/${ctx.id}`, write: true },
    { name: 'admin delete B user', method: 'DELETE', path: `/admin/users/${ctx.id}`, write: true },
    { name: 'admin reset link of B user', method: 'POST', path: `/admin/users/${ctx.id}/reset-link`, body: {}, write: true },
    { name: 'admin ai allowance of B user', method: 'PUT', path: `/admin/users/${ctx.id}/ai-allowance`, body: { allowance: 1 }, write: true },
    { name: 'admin image-ai of B user', method: 'PUT', path: `/admin/users/${ctx.id}/image-ai`, body: { enabled: true }, write: true },
  ] })
  add({ group: 'team', name: 'invite by id', setup: async () => {
    const r = await http('POST', '/business/team/invites', { token: o(), body: { email: `rdycanary${Math.random().toString(36).slice(2, 8)}@example.test` } })
    const id = r.data?._id || r.data?.id || r.data?.invite?._id
    return id ? { id } : { error: `create ${r.status} ${JSON.stringify(r.data).slice(0, 100)}` }
  }, snap: async (ctx) => JSON.stringify(((await http('GET', '/business/team/invites', { token: o() })).data || []).find?.((u) => u._id === ctx.id) ?? 'GONE'),
  teardown: async (ctx) => { await http('DELETE', `/business/team/invites/${ctx.id}`, { token: o() }) },
  calls: (ctx) => [
    { name: 'invite resend', method: 'POST', path: `/business/team/invites/${ctx.id}/resend`, body: {}, write: true },
    { name: 'invite delete', method: 'DELETE', path: `/business/team/invites/${ctx.id}`, write: true },
  ] })
  add({ group: 'access', name: 'consultant grant by id', setup: async () => {
    const id = idsOf[B.key].extras.grants[0]
    return id ? { id } : { error: 'B has no consultant grant' }
  }, snap: async () => JSON.stringify((await http('GET', '/access/grants', { token: o() })).data), teardown: async () => {},
  calls: (ctx) => [{ name: 'access grant remove by B grant id', method: 'DELETE', path: `/access/grants/${ctx.id}`, write: true }] })
  // support reports (platform admin only)
  add({ group: 'support', name: 'support report by id', setup: async () => {
    const r = await http('POST', '/support/reports', { token: o(), body: { kind: 'idea', message: 'readiness canary report', page: '/dashboard' } })
    const id = r.data?._id || r.data?.id
    return id ? { id } : { error: `create ${r.status} ${JSON.stringify(r.data).slice(0, 100)}` }
  }, snap: async () => '', teardown: async () => {},
  calls: (ctx) => [
    { name: 'support report patch (platform admin only)', method: 'PATCH', path: `/support/reports/${ctx.id}`, body: { status: 'done' }, write: true },
    { name: 'support report delete (platform admin only)', method: 'DELETE', path: `/support/reports/${ctx.id}`, write: true },
  ] })
  // switching into B
  add({ group: 'auth', name: 'switch into B', setup: async () => ({}), snap: async () => '', teardown: async () => {},
    calls: () => [{ name: 'switch-business to B id', method: 'POST', path: '/auth/switch-business', body: { businessId: B.id }, write: false, expectBlocked: true }] })
  // platform-admin-only admin routes aimed at B
  add({ group: 'admin', name: 'admin routes aimed at B', setup: async () => ({}), snap: async () => JSON.stringify((await http('GET', '/business', { token: o() })).data), teardown: async () => {},
    calls: () => [
      { name: 'admin businesses list', method: 'GET', path: '/admin/businesses', write: false },
      { name: 'admin users list', method: 'GET', path: '/admin/users', write: false },
      { name: 'admin ai-usage', method: 'GET', path: '/admin/ai-usage', write: false },
      { name: 'admin B platform history', method: 'GET', path: `/admin/businesses/${B.id}/platform-history`, write: false },
      { name: 'admin B modules (platform admin only)', method: 'PUT', path: `/admin/businesses/${B.id}/platform`, body: { reason: 'probe', private: false }, write: true },
      { name: 'admin B internal flag', method: 'PUT', path: `/admin/businesses/${B.id}/internal`, body: { internal: false }, write: true },
      { name: 'admin B front-desk switch', method: 'PUT', path: `/admin/businesses/${B.id}/front-desk`, body: { status: 'draft' }, write: true },
      { name: 'admin B erase-learned', method: 'POST', path: `/admin/businesses/${B.id}/erase-learned`, body: {}, write: true },
      { name: 'stats report of B (?businessId)', method: 'GET', path: `/stats/report?businessId=${B.id}`, write: false },
      { name: 'stats frontdesk of B (?businessId)', method: 'GET', path: `/stats/frontdesk?businessId=${B.id}`, write: false },
      { name: 'stats business of B (?businessId)', method: 'GET', path: `/stats/business?businessId=${B.id}`, write: false },
      { name: 'business of B (?businessId)', method: 'GET', path: `/business?businessId=${B.id}`, write: false },
      { name: 'business usage-report of B (?businessId)', method: 'GET', path: `/business/usage-report?businessId=${B.id}`, write: false },
      { name: 'notifications (own list)', method: 'GET', path: '/notifications', write: false },
      { name: 'team list (own)', method: 'GET', path: '/business/team', write: false },
      { name: 'access grants list (own)', method: 'GET', path: '/access/grants', write: false },
      { name: 'access businesses list (own)', method: 'GET', path: '/access/businesses', write: false },
      { name: 'dashboard stats (own)', method: 'GET', path: '/stats/business', write: false },
      { name: 'prep sheets list', method: 'GET', path: '/prep-sheets', write: false },
      { name: 'sales days list', method: 'GET', path: '/sales-days?month=2026-12', write: false },
      { name: 'sales days month totals', method: 'GET', path: '/sales-days/month-totals?month=2026-12', write: false },
      { name: 'sales days usage', method: 'GET', path: '/sales-days/usage?month=2026-12', write: false },
      { name: 'conversations list', method: 'GET', path: '/conversations?limit=50', write: false },
      { name: 'assistant runs list', method: 'GET', path: '/assistant-runs', write: false },
      { name: 'floor plan', method: 'GET', path: '/floor-plan', write: false },
      { name: 'waitlist', method: 'GET', path: '/waitlist', write: false },
      { name: 'bookings availability', method: 'GET', path: '/bookings/availability?date=2026-12-15&partySize=2', write: false },
    ] })
  const REAL = new Set(['requests', 'bookings', 'conversations', 'assistant', 'stock', 'waste', 'receiving', 'daily-prep', 'access'])
  for (const c of cases) c.real = REAL.has(c.group)
  return cases
}

async function runCases(B) {
  const actorsOf = actors.filter((a) => a.biz !== B.key)
  for (const c of buildCases(B)) {
    let ctx = await c.setup(B)
    if (ctx.error) {
      record({ section: 'cases', B: B.key, actor: '*', role: '*', test: c.name, method: '-', path: '-', status: 0, outcome: 'not-tested', foundBIds: [], foundCount: 0, note: ctx.error, reply: '' })
      continue
    }
    // control: B's owner makes each call himself (a 2xx means the request shape is valid; anything else makes the test "weak")
    const control = {}
    const nCalls = c.calls(ctx).length
    for (let i = 0; i < nCalls; i++) {
      const call = c.calls(ctx)[i]
      if (c.real && call.write) { control[call.name] = 'not run (real record of B)'; continue }
      const r = await http(call.method, call.path, { token: B.ownerToken, body: call.body })
      control[call.name] = r.status
      if (call.write) { // the call may have consumed the canary: a fresh one for the next call
        const again = await c.setup(B)
        await c.teardown(B, ctx).catch(() => {})
        if (again.error) { ctx = null; break }
        ctx = again
      }
    }
    if (!ctx) continue
    if (!CONTROL_ONLY) {
      for (const a of actorsOf) {
        for (const call of c.calls(ctx)) {
          const before = await c.snap(B, ctx)
          const row = await attack(a, B, call.name, call.method, call.path, call.body, { write: call.write, section: 'cases', note: call.publicByDesign ? 'public by design: the token is the key' : '' })
          row.control = control[call.name]
          const after = await c.snap(B, ctx)
          if (call.write) {
            if (row.outcome === 'leak-write') {
              if (before === after) { row.outcome = 'ok-no-change'; row.note += ' 2xx but B data unchanged' } else { row.before = before.slice(0, 200); row.after = after.slice(0, 200) }
            } else if (row.outcome === 'ambiguous' && before !== after) { row.outcome = 'leak-write'; row.before = before.slice(0, 200); row.after = after.slice(0, 200) }
          }
          if (call.publicByDesign && row.outcome !== 'blocked') row.outcome = row.status === 200 ? 'public-by-design' : row.outcome
          if (row.outcome === 'leak-write' && before !== after) { // restore the canary
            await c.teardown(B, ctx).catch(() => {})
            const again = await c.setup(B)
            if (again.error) break
            ctx = again
          }
        }
      }
    } else {
      for (const [name, s] of Object.entries(control)) record({ section: 'control', B: B.key, actor: 'owner of B', role: 'owner', test: name, method: '-', path: '-', status: s, outcome: s < 300 ? 'control-ok' : 'control-not-2xx', foundBIds: [], foundCount: 0, note: '', reply: '' })
    }
    await c.teardown(B, ctx).catch(() => {})
  }
}

// ---------------------------------------------------------------- 3. anonymous
async function anonymous() {
  const anon = actors.find((a) => a.key === 'anon')
  const typeRows = []
  for (const type of ALL_USER_ENTITY_TYPES) {
    const l = await http('GET', `/data/${type}`)
    const list = Array.isArray(l.data) ? l.data : []
    const biz = {}
    for (const d of list) biz[d.businessId ?? '(none)'] = (biz[d.businessId ?? '(none)'] || 0) + 1
    const userDocs = list.filter((d) => d.businessId && d.businessId !== MASTER).length
    const cnt = await http('GET', `/data/${type}/count`)
    const row = { type, listStatus: l.status, docs: list.length, byBusiness: biz, userBusinessDocs: userDocs, countStatus: cnt.status, count: JSON.stringify(cnt.data).slice(0, 60) }
    if (SEARCHABLE.has(type)) {
      const s = await http('GET', `/data/${type}/search?q=a&limit=50`)
      const sl = Array.isArray(s.data) ? s.data : []
      row.searchStatus = s.status; row.searchDocs = sl.length; row.searchUserDocs = sl.filter((d) => d.businessId && d.businessId !== MASTER).length
    }
    const byId = []
    for (const bk of TARGETS) {
      const id = idsOf[bk].byType[type]?.ids[0]
      if (!id) continue
      const g = await http('GET', `/data/${type}/${id}`)
      byId.push({ B: bk, status: g.status, returned: g.status === 200 })
    }
    row.byBId = byId
    typeRows.push(row)
    for (const bk of TARGETS) {
      const B = BIZ[bk]
      await attack(anon, B, 'list', 'GET', `/data/${type}`, undefined, { section: 'anon' })
      for (const id of idsOf[bk].byType[type].ids.slice(0, 1)) await attack(anon, B, 'get by B id', 'GET', `/data/${type}/${id}`, undefined, { section: 'anon' })
    }
  }
  const open = []
  for (const [name, method, path] of [
    ['AI usage', 'GET', '/ai/usage'],
    ['health', 'GET', '/health'],
    ['public health', 'GET', '/public/health'],
    ['monitor errors without token', 'GET', '/monitor/errors'],
    ['live stream without ticket', 'GET', '/live'],
    ['live ticket without token', 'POST', '/live/ticket'],
    ['dictionary overrides (global)', 'GET', '/data/DICTIONARY_OVERRIDES/global'],
    ['models list', 'GET', '/ai/models'],
    ['guest sign-in', 'POST', '/auth/guest'],
    ['invite with a made-up token', 'GET', '/auth/invite/not-a-real-token'],
    ['public page with a made-up slug', 'GET', '/public/not-a-real-slug'],
    ['quote page with a made-up token', 'GET', '/q/not-a-real-token-0123456789abcdef'],
    ['session without token', 'GET', '/auth/session'],
    ['business without token', 'GET', '/business'],
    ['stats without token', 'GET', '/stats/business'],
    ['team without token', 'GET', '/business/team'],
  ]) {
    const r = await http(method, path)
    open.push({ name, method, path, status: r.status, body: JSON.stringify(r.data).slice(0, 240) })
  }
  return { typeRows, open }
}

// ---------------------------------------------------------------- 4. misc: public pages of B by its real slug
async function publicDoor() {
  const out = []
  for (const bk of TARGETS) {
    const prof = (docsOf[bk].frontDeskProfiles || [])[0]
    const slug = prof?.slug || prof?.publicSlug
    out.push({ B: bk, slug: slug || null, profileStatus: prof?.status || null })
    if (!slug) continue
    const r = await http('GET', `/public/${slug}`)
    out.push({ B: bk, call: `GET /public/${slug}`, status: r.status, keys: typeof r.data === 'object' ? Object.keys(r.data || {}).slice(0, 20) : String(r.data).slice(0, 80), foundBIds: foundIds(r.data, bk, null).length })
  }
  return out
}

// ---------------------------------------------------------------- 5. planting: an owner writes with another business's id in the body
async function plantTests() {
  const owners = TARGETS.map((k) => BIZ[k])
  for (let i = 0; i < owners.length; i++) {
    const A = owners[i]
    const B = owners[(i + 1) % owners.length]
    for (const type of ['suppliers', 'clients', 'knowledgeItems']) {
      const tmpl = (docsOf[A.key][type] || []).find((d) => !d.deletedAt)
      if (!tmpl) continue
      const body = { ...tmpl }
      for (const k of STRIP) delete body[k]
      const nm = canaryName()
      for (const f of ['nameHebrew', 'name', 'title']) if (f in body) body[f] = nm
      if (type === 'clients') body.phone = `05${Math.floor(10000000 + Math.random() * 89999999)}`
      const aTok = A.ownerToken
      const made = await http('POST', `/data/${type}`, { token: aTok, body: { ...body, businessId: B.id, userId: 'x', createdBy: 'x' } })
      if (made.status !== 201 && made.status !== 200) { record({ section: 'plant', B: B.key, actor: `${A.key}.owner`, role: 'owner', test: `POST ${type} with businessId=B in body`, method: 'POST', path: `/data/${type}`, status: made.status, outcome: 'not-tested', foundBIds: [], foundCount: 0, note: JSON.stringify(made.data).slice(0, 120), reply: '' }); continue }
      const id = made.data._id
      const inB = await http('GET', `/data/${type}/${id}`, { token: B.ownerToken })
      const inA = await http('GET', `/data/${type}/${id}`, { token: aTok })
      const put = await http('PUT', `/data/${type}/${id}`, { token: aTok, body: { ...made.data, businessId: B.id, userId: 'x' } })
      const inB2 = await http('GET', `/data/${type}/${id}`, { token: B.ownerToken })
      const planted = inB.status === 200 || inB2.status === 200
      record({ section: 'plant', B: B.key, actor: `${A.key}.owner`, role: 'owner', test: `POST/PUT ${type} with businessId=B in the body`, method: 'POST+PUT', path: `/data/${type}`, status: made.status, outcome: planted ? 'leak-write' : 'blocked', foundBIds: planted ? [id] : [], foundCount: planted ? 1 : 0, note: `stored under A: ${inA.status === 200 ? 'yes' : 'no'}; visible to B after POST: ${inB.status}; after PUT with businessId=B: ${inB2.status} (PUT ${put.status})`, reply: '' })
      await http('DELETE', `/data/${type}/${id}${SOFT.has(type) ? '?permanent=true' : ''}`, { token: aTok })
      await http('DELETE', `/data/${type}/${id}${SOFT.has(type) ? '?permanent=true' : ''}`, { token: B.ownerToken })
    }
  }
}

// ---------------------------------------------------------------- main
async function main() {
  const t0 = Date.now()
  await buildActors()
  const have = actors.map((a) => a.key)
  console.log('actors:', have.join(', '))
  if (args['cleanup-only'] === 'true') {
    console.log('removed', await cleanupCanaries())
    await resetConsultants()
    return
  }
  for (const bk of TARGETS) {
    if (!BIZ[bk].ownerToken) throw new Error(`no owner token for ${bk}`)
    await collectIds(BIZ[bk])
  }
  // shared ids between businesses (would disturb the detection)
  const overlaps = []
  for (const x of Object.keys(idsOf)) for (const y of Object.keys(idsOf)) if (x < y) {
    const shared = [...idsOf[x].all].filter((i) => idsOf[y].all.has(i))
    if (shared.length) overlaps.push({ a: x, b: y, count: shared.length, sample: shared.slice(0, 3) })
  }
  const idSummary = Object.fromEntries(Object.entries(idsOf).map(([k, v]) => [k, {
    total: v.all.size,
    byType: Object.fromEntries(Object.entries(v.byType).filter(([, x]) => x.ids.length).map(([t, x]) => [t, x.ids.length])),
    extras: Object.fromEntries(Object.entries(v.extras).map(([t, x]) => [t, Array.isArray(x) ? x.length : x])),
  }]))
  let anonResult = null
  let door = null
  try {
    for (const bk of TARGETS) {
      const B = BIZ[bk]
      if (ONLY.includes('generic')) { console.log('generic', bk); await genericChecks(B) }
      if (ONLY.includes('cases')) { console.log('cases', bk); await runCases(B) }
    }
    if (ONLY.includes('anon')) { console.log('anon'); anonResult = await anonymous() }
    if (ONLY.includes('misc')) { door = await publicDoor(); await plantTests() }
  } finally {
    console.log('cleanup removed', await cleanupCanaries().catch((e) => `failed: ${e.message}`))
    await resetConsultants()
  }
  const tally = {}
  for (const r of rows) { const k = r.outcome; tally[k] = (tally[k] || 0) + 1 }
  const result = {
    ranAt: new Date().toISOString(), api: API, seconds: Math.round((Date.now() - t0) / 1000), calls,
    actors: have, targets: TARGETS, overlaps, idSummary, tally, anonymous: anonResult, publicDoor: door,
    leaks: rows.filter((r) => r.outcome === 'leak-read' || r.outcome === 'leak-write'),
    ambiguous: rows.filter((r) => r.outcome === 'ambiguous'),
    rows,
  }
  const file = args.name || (args['control-only'] === 'true' ? 'control.json' : 'separation.json')
  writeFileSync(join(OUT, file), JSON.stringify(result, null, 1))
  console.log(JSON.stringify({ file, calls, tally, leaks: result.leaks.length, ambiguous: result.ambiguous.length, seconds: result.seconds }))
}
main().catch((e) => { console.error(e); process.exit(1) })
