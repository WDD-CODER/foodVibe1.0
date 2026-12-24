// Plan 996 — Style QA switches on the off-by-default modules of the QA business, so module pages are measured as themselves.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { STYLEQA_MODULES, MODULE_ORDER, modulesWith, parseArgs, applyModules } from '../qa/styleqa-seed-modules.mjs'

const source = readFileSync(new URL('../../shared/schemas/modules-pure.ts', import.meta.url), 'utf8')
const list = (re) => [...source.match(re)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
const KEYS = list(/export const MODULE_KEYS = \[([^\]]*)\]/)
const DEFAULTS = list(/export const DEFAULT_MODULES[^=]*= \[([^\]]*)\]/)

test('STYLEQA_MODULES is every module that is off by default', () => {
  assert.deepEqual(MODULE_ORDER, KEYS)
  assert.deepEqual([...STYLEQA_MODULES].sort(), KEYS.filter((k) => !DEFAULTS.includes(k)).sort())
})

test('modulesWith returns the union in MODULE_KEYS order, or null when nothing is missing', () => {
  assert.deepEqual(modulesWith(undefined, ['menu_design']), [...DEFAULTS, 'menu_design'])
  assert.deepEqual(modulesWith(['monthly_plan', 'events'], ['ai_create']), ['events', 'ai_create', 'monthly_plan'])
  assert.deepEqual(modulesWith(['frontdesk'], ['event_logistics', 'menu_design']), ['frontdesk', 'menu_design'])
  assert.deepEqual(modulesWith(['events'], ['tables', 'menu_design']), ['events', 'menu_design'])
  assert.equal(modulesWith(['events'], ['tables']), null)
  assert.equal(modulesWith(undefined, ['events']), null)
  assert.equal(modulesWith(KEYS, STYLEQA_MODULES), null)
})

const USER = 'secret-qa-name'
function fakeDb({ user = true, business = true } = {}) {
  const doc = { _id: 'b1', modules: ['events', 'event_logistics', 'frontdesk', 'ai_create', 'monthly_plan'] }
  const writes = []
  return {
    writes,
    collection: (name) => ({
      findOne: async () => {
        if (name === 'users') return user ? { _id: 'u1', name: USER, businessId: business ? 'b1' : undefined } : null
        return business ? doc : null
      },
      updateOne: async (filter, update) => { writes.push({ name, filter, update }); Object.assign(doc, update.$set) },
    }),
  }
}

async function captured(fn) {
  const lines = []
  const original = console.log
  console.log = (...args) => lines.push(args.join(' '))
  try { await fn() } finally { console.log = original }
  return lines.join('\n')
}

test('applyModules: a dry run writes nothing, --write sets the modules, a second call finds them on', async () => {
  const db = fakeDb()
  const dry = await captured(() => applyModules(db, { userName: USER, write: false }))
  assert.equal(db.writes.length, 0)
  assert.match(dry, /^would set modules: menu_design, tables, dish_analysis, consultant_diag/)
  assert.match(dry, /dry run, nothing written/)

  const set = await captured(() => applyModules(db, { userName: USER, write: true }))
  assert.match(set, /^set modules: menu_design, tables, dish_analysis, consultant_diag/)
  assert.deepEqual(db.writes, [{ name: 'businesses', filter: { _id: 'b1' }, update: { $set: { modules: KEYS } } }])

  const again = await captured(() => applyModules(db, { userName: USER, write: true }))
  assert.match(again, /already on/)
  assert.equal(db.writes.length, 1)

  for (const out of [dry, set, again]) assert.ok(!out.includes(USER), 'the user name is never printed')
})

test('applyModules says plainly when the user or the business is missing, without naming the user', async () => {
  for (const [db, message] of [[fakeDb({ user: false }), /QA user not found/], [fakeDb({ business: false }), /no business/]]) {
    await assert.rejects(applyModules(db, { userName: USER, write: true }), (e) => message.test(e.message) && !e.message.includes(USER))
    assert.equal(db.writes.length, 0)
  }
  await assert.rejects(applyModules(fakeDb(), { userName: '', write: false }), /QA_USER is not set/)
})

test('parseArgs is local only and dry by default', () => {
  const run = (...args) => parseArgs(['node', 'styleqa-seed-modules.mjs', ...args])
  assert.deepEqual(run('--target=local'), { write: false, target: 'local' })
  assert.deepEqual(run('--target=local', '--write', '--db=food_vibe-2'), { write: true, target: 'local', db: 'food_vibe-2' })
  assert.throws(() => run('--target=atlas'), /local only/)
  assert.throws(() => run('--target=local', '--confirm-host=x'), /local only/)
  assert.throws(() => run('--write'), /--target must be 'local'/)
  assert.throws(() => run('--target=local', '--db=a.b'), /--db=/)
  assert.throws(() => run('--target=local', '--other'), /Unknown argument/)
})
