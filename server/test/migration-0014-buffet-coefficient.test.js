'use strict'
/** Plan 915 - migration 0014: the shipped buffet style term gets 1.1; look-alikes and saved events stay. */

const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')
const { plan, write, verify } = require('../migrations/0014-buffet-coefficient')

beforeAll(async () => {
  await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const terms = () => testDb().collection('taxonomyTerms')
const events = () => testDb().collection('menuEvents')
const term = (_id, userId, key, coefficient) => ({
  _id, schemaVersion: 2, kind: 'menuType', key, userId, businessId: userId === '__master__' ? '__master__' : 'b_' + userId,
  createdBy: userId, fields: [], sortOrder: 0, coefficient, createdAt: 1, updatedAt: 1,
})

beforeEach(async () => {
  await terms().deleteMany({})
  await events().deleteMany({})
  await terms().insertMany([
    term('m1', '__master__', 'buffet_familycc', 1),
    term('m2', '__master__', 'buffet_family', 1.1),
    term('m3', '__master__', 'plated', 1),
    term('o1', 'own1', 'buffet_familycc', 1.3),
  ])
  await events().insertMany([
    { _id: 'e1', servingTypeSnapshot: { key: 'buffet_familycc', coefficient: 1 } },
    { _id: 'e2', servingTypeSnapshot: { key: 'buffet_familycc', coefficient: 1.1 } },
  ])
})

const run = async () => write(testDb(), { db: 'scratch' }, await plan(testDb()))

describe('migration 0014', () => {
  it('sets 1.1 on the master term and leaves every look-alike alone', async () => {
    expect(await run()).toEqual({ changed: 1 })
    expect((await terms().findOne({ _id: 'm1' })).coefficient).toBe(1.1)
    expect((await terms().findOne({ _id: 'o1' })).coefficient).toBe(1.3)
    expect((await terms().findOne({ _id: 'm2' })).coefficient).toBe(1.1)
    expect((await terms().findOne({ _id: 'm3' })).coefficient).toBe(1)
  })

  it('a second run changes 0 and verify passes', async () => {
    await run()
    expect(await run()).toEqual({ changed: 0 })
    expect(await verify(testDb())).toEqual({ ok: true, failing: 0 })
  })

  it('the dry run writes nothing and counts what it would change', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const result = await plan(testDb())
    require('../migrations/0014-buffet-coefficient').printPlan(result)
    expect(log).toHaveBeenCalledWith('terms to change: 1')
    log.mockRestore()
    expect((await terms().findOne({ _id: 'm1' })).coefficient).toBe(1)
  })

  it('lists saved events that hold the old 1 and never rewrites them', async () => {
    expect((await plan(testDb())).staleEvents).toEqual(['e1'])
    await run()
    expect((await events().findOne({ _id: 'e1' })).servingTypeSnapshot.coefficient).toBe(1)
  })
})
