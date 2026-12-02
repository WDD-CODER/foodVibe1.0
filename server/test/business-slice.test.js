'use strict'
/** Plan 793 — which rows belong to one business; no database. */
const { sliceBusiness } = require('../scripts/lib/business-slice')

const data = () => ({
  businesses: [{ _id: 'A', name: 'a' }, { _id: 'B', name: 'b' }],
  users: [{ _id: 'u1', businessId: 'A' }, { _id: 'u2', businessId: 'B' }, { _id: 'adm', businessId: 'B' }],
  products: [{ _id: 'p1', businessId: 'A' }, { _id: 'p2', businessId: 'B' }, { _id: 'p3', businessId: '__master__' }],
  recipes: [{ _id: 'r1', businessId: 'A' }, { _id: 'r2', businessId: 'B' }],
  taxonomyTerms: [{ _id: 't1', businessId: 'A' }, { _id: 't2', businessId: '__master__' }],
  notifications: [{ _id: 'n1', userId: 'u1' }, { _id: 'n2', userId: 'u2' }],
  DICTIONARY_OVERRIDES: [{ _id: 'd1', userId: 'u1' }, { _id: 'd2', userId: '__global__' }],
  businessAccess: [{ _id: 'g1', businessId: 'A', userId: 'adm' }, { _id: 'g2', businessId: 'B', userId: 'adm' }],
  migrations: [{ _id: 'm1', name: 'x' }],
  mystery: [{ _id: 'x1', foo: 1 }],
  emptyOne: []
})
const ids = list => list.map(d => d._id)

describe('sliceBusiness', () => {
  it('keeps only the business rows', () => {
    const { rows } = sliceBusiness(data(), 'A')
    expect(ids(rows.businesses)).toEqual(['A'])
    expect(ids(rows.users)).toEqual(['u1'])
    expect(ids(rows.products)).toEqual(['p1'])
    expect(ids(rows.recipes)).toEqual(['r1'])
    expect(ids(rows.taxonomyTerms)).toEqual(['t1'])
    expect(ids(rows.businessAccess)).toEqual(['g1'])
  })

  it('notifications and dictionary overrides follow the users', () => {
    const { rows } = sliceBusiness(data(), 'A')
    expect(ids(rows.notifications)).toEqual(['n1'])
    expect(ids(rows.DICTIONARY_OVERRIDES)).toEqual(['d1'])
  })

  it('reports global and unknown collections as skipped', () => {
    const { rows, skipped } = sliceBusiness(data(), 'A')
    expect(skipped).toContainEqual({ name: 'migrations', reason: 'global, not per business' })
    expect(skipped).toContainEqual({ name: 'mystery', reason: 'not business-scoped (unknown collection)' })
    expect(rows.migrations).toBeUndefined()
    expect(rows.mystery).toBeUndefined()
    expect(skipped.some(s => s.name === 'emptyOne')).toBe(false)
  })

  it('throws on an empty, non-string or __master__ id', () => {
    expect(() => sliceBusiness(data(), '')).toThrow()
    expect(() => sliceBusiness(data(), '  ')).toThrow()
    expect(() => sliceBusiness(data(), null)).toThrow()
    expect(() => sliceBusiness(data(), '__master__')).toThrow()
  })

  it('a business not in the rows gives an empty businesses slice', () => {
    const { rows } = sliceBusiness(data(), 'Z')
    expect(rows.businesses).toEqual([])
    expect(rows.products).toEqual([])
  })
})
