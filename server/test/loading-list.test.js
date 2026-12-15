'use strict'
/** Plan 624 (C-LOAD) - buildLoadingList: the pure rule of the loading list. */
const { buildLoadingList } = require('../generated/schemas/logistics/loading-list')

const eq = (id, rule, extra = {}) => ({ _id: id, nameHebrew: 'צ' + id, ownedQuantity: 3, ...(rule && { scalingRule: rule }), ...extra })
const RULE = { perGuests: 50, minQuantity: 2, maxQuantity: 4 }
const build = (equipment, guestCount, answers = []) => buildLoadingList({ equipment, guestCount, answers })
const ans = (itemKey, extra = {}) => ({ itemKey, section: 's1', status: 'needed', payer: 'ours', ...extra })

describe('buildLoadingList - equipment rows', () => {
  it('150 guests: quantity 3, no shortage; 220 guests: quantity 4 (max), shortage 1', () => {
    expect(build([eq('a', RULE)], 150)[0]).toEqual({ key: 'eq:a', label: 'צa', source: 'equipment', quantity: 3, owned: 3, shortage: 0 })
    const r = build([eq('a', RULE)], 220)[0]
    expect(r.quantity).toBe(4)
    expect(r.shortage).toBe(1)
  })
  it('minQuantity holds at 10 guests; no max gives 10 at 500 guests', () => {
    expect(build([eq('a', RULE)], 10)[0].quantity).toBe(2)
    expect(build([eq('a', { perGuests: 50, minQuantity: 2 })], 500)[0].quantity).toBe(10)
  })
  it('no rule, perGuests 0, deleted record: no row', () => {
    expect(build([eq('a'), eq('b', { perGuests: 0, minQuantity: 0 }), eq('c', RULE, { deletedAt: 5 })], 100)).toEqual([])
  })
  it('a computed quantity of 0 gives no row; a bad guest count counts as 0', () => {
    expect(build([eq('a', { perGuests: 10, minQuantity: 0 })], NaN)).toEqual([])
    expect(build([eq('a', RULE)], -5)[0].quantity).toBe(2)
  })
  it('keeps the order given', () => {
    expect(build([eq('b', RULE), eq('a', RULE)], 100).map(r => r.key)).toEqual(['eq:b', 'eq:a'])
  })
})

describe('buildLoadingList - logistics rows', () => {
  it('ours and chef give a row; client, quoted, not_needed, unchecked give none', () => {
    const rows = build([], 10, [
      ans('o'), ans('c', { payer: 'chef' }), ans('cl', { payer: 'client' }), ans('q', { payer: 'quoted' }),
      ans('n', { status: 'not_needed' }), ans('u', { status: 'unchecked' }), ans('np', { payer: undefined }),
    ])
    expect(rows.map(r => r.key)).toEqual(['o', 'c'])
    expect(rows[0]).toEqual({ key: 'o', label: 'o', source: 'logistics', quantity: 1, section: 's1' })
  })
  it('quantity is the answer quantity when above 0, else 1; ad-hoc label is used', () => {
    const rows = build([], 10, [ans('a', { quantity: 4 }), ans('b', { quantity: 0 }), ans('adhoc:1', { label: 'מנגל פחמים' })])
    expect(rows.map(r => r.quantity)).toEqual([4, 1, 1])
    expect(rows[2].label).toBe('מנגל פחמים')
  })
  it('equipment rows come before logistics rows', () => {
    expect(build([eq('a', RULE)], 100, [ans('x')]).map(r => r.source)).toEqual(['equipment', 'logistics'])
  })
})

// Plan 853 - equipment named by the menu's dishes, and the returns summary.
const { servingStyleOf, summarizeReturns } = require('../generated/schemas/logistics/loading-list')

const ent = (equipmentId, quantity, isCritical = false) => ({ equipmentId, quantity, isCritical })
const dish = (name, baseline, serviceOverrides) => ({ name, baseline, ...(serviceOverrides && { serviceOverrides }) })
const withDishes = (equipment, dishes, servingStyle = null, guestCount = 100) => buildLoadingList({ equipment, guestCount, answers: [], dishes, servingStyle })

describe('buildLoadingList - menu dishes (plan 853)', () => {
  it('a dish alone gives a row with its quantity and its name', () => {
    const rows = withDishes([eq('a')], [dish('אורז', [ent('a', 2)])])
    expect(rows).toEqual([{ key: 'eq:a', label: 'צa', source: 'equipment', quantity: 2, owned: 3, shortage: 0, dishes: ['אורז'] }])
  })
  it('two dishes on the same equipment give the larger quantity and both names, not the sum', () => {
    const rows = withDishes([eq('a')], [dish('אורז', [ent('a', 2)]), dish('סלט', [ent('a', 4)]), dish('אורז', [ent('a', 1)])])
    expect(rows[0].quantity).toBe(4)
    expect(rows[0].dishes).toEqual(['אורז', 'סלט'])
    expect(rows[0].shortage).toBe(1)
  })
  it('the larger of the guest rule and the dish wins both ways', () => {
    expect(withDishes([eq('a', RULE)], [dish('d', [ent('a', 1)])], null, 150)[0].quantity).toBe(3)
    expect(withDishes([eq('a', RULE)], [dish('d', [ent('a', 9)])], null, 150)[0].quantity).toBe(9)
  })
  it('a service-style override replaces the same equipment baseline and adds a new one', () => {
    const d = dish('d', [ent('a', 2)], [{ serviceStyle: 'buffet', equipment: [ent('a', 5), ent('b', 1)] }])
    const rows = withDishes([eq('a'), eq('b')], [d], 'buffet')
    expect(rows.map(r => [r.key, r.quantity])).toEqual([['eq:a', 5], ['eq:b', 1]])
    const other = withDishes([eq('a'), eq('b')], [d], 'plated')
    expect(other.map(r => [r.key, r.quantity])).toEqual([['eq:a', 2]])
  })
  it('a null serving style ignores overrides', () => {
    const d = dish('d', [ent('a', 2)], [{ serviceStyle: 'buffet', equipment: [ent('a', 5)] }])
    expect(withDishes([eq('a')], [d], null)[0].quantity).toBe(2)
  })
  it('a critical entry sets critical', () => {
    const rows = withDishes([eq('a'), eq('b')], [dish('d', [ent('a', 1, true), ent('b', 1)])])
    expect(rows[0].critical).toBe(true)
    expect(rows[1].critical).toBeUndefined()
  })
  it('an unknown or deleted equipment id and a quantity 0 give no row', () => {
    expect(withDishes([eq('a', null, { deletedAt: 5 }), eq('b')], [dish('d', [ent('a', 2), ent('zz', 2), ent('b', 0)])])).toEqual([])
  })
  it('without dishes the old result is unchanged', () => {
    expect(build([eq('a', RULE)], 150)[0]).toEqual({ key: 'eq:a', label: 'צa', source: 'equipment', quantity: 3, owned: 3, shortage: 0 })
  })
})

describe('servingStyleOf', () => {
  it('maps keys that contain plated, buffet or takeaway; anything else is null', () => {
    expect(servingStyleOf('plated_course')).toBe('plated')
    expect(servingStyleOf('buffet_family')).toBe('buffet')
    expect(servingStyleOf('my_takeaway')).toBe('takeaway')
    expect(servingStyleOf('cocktail_passed')).toBeNull()
    expect(servingStyleOf('')).toBeNull()
  })
})

describe('summarizeReturns', () => {
  const rows = [{ key: 'k1', quantity: 4 }, { key: 'k2', quantity: 2 }]
  it('a row without a record counts all its quantity as uncounted', () => {
    expect(summarizeReturns(rows, [])).toEqual({ missing: 0, broken: 0, lossCost: 0, uncountedByKey: { k1: 4, k2: 2 } })
  })
  it('a partial record sums missing, broken and cost; a record whose row left the sheet is ignored', () => {
    const returns = [
      { key: 'k1', label: 'a', planned: 4, returned: 1, missing: 1, broken: 1, lossCost: 30 },
      { key: 'gone', label: 'g', planned: 3, returned: 0, missing: 3, broken: 0, lossCost: 99 },
    ]
    expect(summarizeReturns(rows, returns)).toEqual({ missing: 1, broken: 1, lossCost: 30, uncountedByKey: { k1: 1, k2: 2 } })
  })
  it('uncounted never goes below 0 when the planned quantity shrank', () => {
    const r = summarizeReturns([{ key: 'k1', quantity: 1 }], [{ key: 'k1', label: 'a', planned: 4, returned: 4, missing: 0, broken: 0 }])
    expect(r.uncountedByKey.k1).toBe(0)
  })
})
