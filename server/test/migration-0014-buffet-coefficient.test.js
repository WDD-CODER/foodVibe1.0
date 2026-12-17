'use strict'
/** Plan 915 - migration 0014: the buffet_familycc style gets 1.1 where it holds 1; events are listed, not rewritten. */

const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')
const { plan, printPlan, write, verify } = require('../migrations/0014-buffet-coefficient')

beforeAll(async () => {
  await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const terms = () => testDb().collection('taxonomyTerms')
const events = () => testDb().collection('menuEvents')
const term = (userId, key, coefficient) => ({
  _id: `menuType:${userId}:${key}`,
  schemaVersion: 2,
  userId,
  businessId: userId === '__master__' ? '__master__' : `b-${userId}`,
  createdBy: userId,
  createdAt: 1,
  updatedAt: 1,
  kind: 'menuType',
  key,
  sortOrder: 0,
  fields: ['sell_price'],
  coefficient,
})
const coeff = async id => (await terms().findOne({ _id: id })).coefficient

beforeEach(async () => {
  await terms().deleteMany({})
  await events().deleteMany({})
  await terms().insertMany([
    term('__master__', 'buffet_familycc', 1),
    term('__master__', 'buffet_family', 1.1),
    term('__master__', 'plated_course', 1),
    term('u1', 'buffet_familycc', 1.3),
  ])
  await events().insertMany([
    { _id: 'e1', servingTypeSnapshot: { key: 'buffet_familycc', name: 'x', coefficient: 1 } },
    { _id: 'e2', servingTypeSnapshot: { key: 'buffet_familycc', name: 'x', coefficient: 1.1 } },
  ])
})

const run = async () => write(testDb(), { db: 'scratch' }, await plan(testDb()))

describe('migration 0014', () => {
  it('sets 1.1 on the stored 1 and leaves every look-alike alone', async () => {
    expect(await run()).toEqual({ patched: 1 })
    expect(await coeff('menuType:__master__:buffet_familycc')).toBe(1.1)
    expect(await coeff('menuType:u1:buffet_familycc')).toBe(1.3)
    expect(await coeff('menuType:__master__:buffet_family')).toBe(1.1)
    expect(await coeff('menuType:__master__:plated_course')).toBe(1)
  })

  it('a second run changes 0 and verify passes', async () => {
    await run()
    expect(await run()).toEqual({ patched: 0 })
    expect(await verify(testDb())).toEqual({ ok: true, failing: 0 })
  })

  it('the dry run writes nothing and prints the count; stale events are listed, never rewritten', async () => {
    const lines = []
    const log = console.log
    console.log = (...a) => lines.push(a.join(' '))
    let result
    try {
      result = await plan(testDb())
      printPlan(result)
    } finally {
      console.log = log
    }
    expect(await coeff('menuType:__master__:buffet_familycc')).toBe(1)
    expect(lines[0]).toBe('terms to change: 1')
    expect(result.staleEventIds).toEqual(['e1'])
    expect(lines[1]).toContain('ids: e1')
    await run()
    expect((await events().findOne({ _id: 'e1' })).servingTypeSnapshot.coefficient).toBe(1)
  })
})
