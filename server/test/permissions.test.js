'use strict'
/** Plan 427 - unit tests for the one permission checker (contract C-PERM). */

const { can, stripMoneyFields, moneyFieldsChanged, valuesAt } = require('../utils/permissions')

const OWNER = { userId: 'o1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 's1', businessId: 'b1', businessRole: 'staff' }
const ADMIN = { userId: 'a1', businessId: 'b0', businessRole: 'owner', isPlatformAdmin: true }
const ACTIONS = ['create', 'edit', 'delete', 'editMoney', 'changeStage', 'addNote', 'markArrival', 'manageTeam', 'editSettings', 'editTaxonomy', 'editLogistics', 'editFrontDesk']
const own = { businessId: 'b1', createdBy: 'o1' }
const mine = { businessId: 'b1', createdBy: 's1' }

describe('can', () => {
  it('owner may do all 12 actions on a doc of his business', () => {
    for (const a of ACTIONS) expect(can(OWNER, a, { type: 'menuEvents', doc: own })).toEqual({ ok: true })
  })
  it('any role on another business doc is OTHER_BUSINESS', () => {
    for (const u of [OWNER, STAFF]) expect(can(u, 'edit', { doc: { businessId: 'b2' } })).toEqual({ ok: false, reason: 'OTHER_BUSINESS' })
  })
  it('master docs are for the platform admin only', () => {
    const doc = { businessId: '__master__' }
    expect(can(ADMIN, 'edit', { doc })).toEqual({ ok: true })
    expect(can(OWNER, 'edit', { doc })).toEqual({ ok: false, reason: 'MASTER_ONLY' })
    expect(can(STAFF, 'delete', { doc })).toEqual({ ok: false, reason: 'MASTER_ONLY' })
  })
  it('staff create; edit and delete only what they created', () => {
    expect(can(STAFF, 'create', { type: 'recipes' })).toEqual({ ok: true })
    for (const a of ['edit', 'delete']) {
      expect(can(STAFF, a, { doc: mine })).toEqual({ ok: true })
      expect(can(STAFF, a, { doc: own })).toEqual({ ok: false, reason: 'NOT_CREATOR' })
    }
  })
  it('staff never get owner-only actions', () => {
    for (const a of ['editMoney', 'manageTeam', 'editSettings', 'editTaxonomy', 'editLogistics', 'editFrontDesk']) {
      expect(can(STAFF, a, { doc: mine })).toEqual({ ok: false, reason: 'OWNER_ONLY' })
    }
  })
  it('changeStage only on an event staff created; addNote / markArrival on any event of the business', () => {
    expect(can(STAFF, 'changeStage', { type: 'menuEvents', doc: mine })).toEqual({ ok: true })
    expect(can(STAFF, 'changeStage', { type: 'menuEvents', doc: own })).toEqual({ ok: false, reason: 'NOT_CREATOR' })
    expect(can(STAFF, 'changeStage', { type: 'recipes', doc: mine }).ok).toBe(false)
    for (const a of ['addNote', 'markArrival']) {
      expect(can(STAFF, a, { type: 'menuEvents', doc: own })).toEqual({ ok: true })
      expect(can(STAFF, a, { type: 'recipes', doc: own }).ok).toBe(false)
    }
  })
  it('no role, unknown action', () => {
    expect(can({ userId: 'x', businessId: 'b1' }, 'create', {})).toEqual({ ok: false, reason: 'NO_ROLE' })
    expect(can(undefined, 'create', {})).toEqual({ ok: false, reason: 'NO_ROLE' })
    expect(can({ ...OWNER, businessRole: 'boss' }, 'create', {})).toEqual({ ok: false, reason: 'NO_ROLE' })
    expect(can(OWNER, 'fly', {})).toEqual({ ok: false, reason: 'UNKNOWN_ACTION' })
  })
  it('without a doc only the role rules run', () => {
    for (const a of ['manageTeam', 'editSettings']) {
      expect(can(OWNER, a, {})).toEqual({ ok: true })
      expect(can(STAFF, a, {})).toEqual({ ok: false, reason: 'OWNER_ONLY' })
    }
  })
})

describe('plan 631: consultant', () => {
  const CONSULTANT = { userId: 'c1', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'b9', acting: 'consultant' }
  const { ACTIONS: ALL, CONSULTANT_DENIED } = require('../utils/permissions')

  it('may do 12 actions on a doc of the business he acts in, including someone else\'s and money (plan 662: manageConversations)', () => {
    const allowed = ALL.filter(a => a !== 'manageTeam' && a !== 'editSettings')
    expect(allowed).toHaveLength(12)
    for (const a of allowed) {
      expect(can(CONSULTANT, a, { type: 'menuEvents', doc: own })).toEqual({ ok: true })
      expect(can(CONSULTANT, a, { type: 'clients' })).toEqual({ ok: true })
    }
  })
  it('is refused manageTeam and editSettings with CONSULTANT_DENIED, with or without a doc', () => {
    expect([...CONSULTANT_DENIED].sort()).toEqual(['editSettings', 'manageTeam'])
    for (const a of ['manageTeam', 'editSettings']) {
      expect(can(CONSULTANT, a, {})).toEqual({ ok: false, reason: 'CONSULTANT_DENIED' })
      expect(can(CONSULTANT, a, { type: 'businesses', doc: own })).toEqual({ ok: false, reason: 'CONSULTANT_DENIED' })
    }
  })
  it('is refused a document of another business and a master document', () => {
    expect(can(CONSULTANT, 'edit', { doc: { businessId: 'b9' } })).toEqual({ ok: false, reason: 'OTHER_BUSINESS' })
    expect(can(CONSULTANT, 'edit', { doc: { businessId: 'b2' } })).toEqual({ ok: false, reason: 'OTHER_BUSINESS' })
    expect(can(CONSULTANT, 'edit', { doc: { businessId: '__master__' } })).toEqual({ ok: false, reason: 'MASTER_ONLY' })
  })
})

describe('plan 724: dish analysis types', () => {
  const { staffProjection, LOCKED_TAXONOMY_KINDS } = require('../utils/permissions')
  const TYPES = ['menuDishes', 'dishSalesMonths', 'dishSalesAliases']

  it('staff may not create, edit or delete them; owner and consultant may', () => {
    const CONSULTANT = { userId: 'c1', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'b9', acting: 'consultant' }
    for (const type of TYPES) {
      for (const a of ['create', 'edit', 'delete']) {
        expect(can(STAFF, a, { type, doc: mine })).toEqual({ ok: false, reason: 'OWNER_ONLY_TYPE' })
        expect(can(OWNER, a, { type, doc: own })).toEqual({ ok: true })
        expect(can(CONSULTANT, a, { type, doc: own })).toEqual({ ok: true })
      }
    }
  })
  it('a staff read hides every non-base field', () => {
    const dish = staffProjection('menuDishes')
    expect(dish).toMatchObject({ priceWithVat: 0, typedCost: 0, costSource: 0, recipeId: 0, productId: 0, productAmount: 0, productUnit: 0, components: 0, costSnapshot: 0 })
    for (const f of ['name', 'course', 'active', 'note']) expect(dish[f]).toBeUndefined()
    expect(staffProjection('dishSalesMonths')).toMatchObject({ rows: 0, month: 0, frozen: 0 })
    expect(staffProjection('dishSalesAliases')).toMatchObject({ name: 0, nameKey: 0 })
    expect(staffProjection('menuDishes')._id).toBeUndefined()
  })
  it('the own return reasons are an owner-only taxonomy kind', () => {
    expect(LOCKED_TAXONOMY_KINDS).toContain('dishReturnReason')
    expect(can(STAFF, 'editTaxonomy', { type: 'taxonomyTerms' })).toEqual({ ok: false, reason: 'OWNER_ONLY' })
  })
})

describe('plan 918: suppliers and venues are owner-only', () => {
  const CONSULTANT = { userId: 'c1', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'b9', acting: 'consultant' }

  it('staff may not create, edit or delete one, even their own', () => {
    for (const type of ['suppliers', 'venues']) {
      expect(can(STAFF, 'create', { type })).toEqual({ ok: false, reason: 'OWNER_ONLY_TYPE' })
      for (const a of ['edit', 'delete']) expect(can(STAFF, a, { type, doc: mine })).toEqual({ ok: false, reason: 'OWNER_ONLY_TYPE' })
    }
  })
  it('owner and consultant may', () => {
    for (const type of ['suppliers', 'venues']) {
      expect(can(CONSULTANT, 'create', { type })).toEqual({ ok: true })
      expect(can(OWNER, 'create', { type })).toEqual({ ok: true })
    }
  })
  it('editTaxonomy stays OWNER_ONLY for staff; products, recipes and supplier orders stay open', () => {
    expect(can(STAFF, 'editTaxonomy', { type: 'taxonomyTerms', doc: mine })).toEqual({ ok: false, reason: 'OWNER_ONLY' })
    for (const type of ['products', 'recipes', 'purchaseOrders']) expect(can(STAFF, 'create', { type })).toEqual({ ok: true })
  })
})

describe('plan 549: manageRequests', () => {
  it('any member of the business may, with or without a doc; another business and no role may not', () => {
    for (const u of [OWNER, STAFF]) {
      expect(can(u, 'manageRequests', { type: 'requests' })).toEqual({ ok: true })
      expect(can(u, 'manageRequests', { type: 'bookings', doc: { businessId: 'b1', createdBy: 'someone-else' } })).toEqual({ ok: true })
    }
    expect(can(STAFF, 'manageRequests', { type: 'requests', doc: { businessId: 'b2' } })).toEqual({ ok: false, reason: 'OTHER_BUSINESS' })
    expect(can({ userId: 'x', businessId: 'b1' }, 'manageRequests', { type: 'requests' })).toEqual({ ok: false, reason: 'NO_ROLE' })
  })
})

describe('plan 548: front desk profiles', () => {
  it('editFrontDesk is owner-only', () => {
    expect(can(OWNER, 'editFrontDesk', { type: 'frontDeskProfiles', doc: own })).toEqual({ ok: true })
    expect(can(STAFF, 'editFrontDesk', { type: 'frontDeskProfiles', doc: mine })).toEqual({ ok: false, reason: 'OWNER_ONLY' })
  })
  it('staff may not create, edit or delete a profile, even their own', () => {
    for (const a of ['create', 'edit', 'delete']) {
      expect(can(STAFF, a, { type: 'frontDeskProfiles', doc: mine })).toEqual({ ok: false, reason: 'OWNER_ONLY_TYPE' })
    }
  })
})

describe('plan 519: editLogistics', () => {
  const ctx = { type: 'menuEvents', doc: own }
  it('owner ok, staff denied, other business denied, platform admin ok on a master doc', () => {
    expect(can(OWNER, 'editLogistics', ctx)).toEqual({ ok: true })
    expect(can(STAFF, 'editLogistics', ctx)).toEqual({ ok: false, reason: 'OWNER_ONLY' })
    expect(can(OWNER, 'editLogistics', { type: 'menuEvents', doc: { businessId: 'b2' } })).toEqual({ ok: false, reason: 'OTHER_BUSINESS' })
    expect(can(ADMIN, 'editLogistics', { type: 'menuEvents', doc: { businessId: '__master__' } })).toEqual({ ok: true })
  })
})

describe('money fields', () => {
  it('valuesAt walks arrays and nested paths', () => {
    expect(valuesAt({ a: { b: [{ c: 1 }, {}, { c: 2 }] } }, 'a.b[].c')).toEqual([1, 2])
    expect(valuesAt({ a: 1 }, 'a')).toEqual([1])
    expect(valuesAt({}, 'a[].b')).toEqual([])
  })
  it('stripMoneyFields removes prices and keeps the rest', () => {
    const body = { sources: [{ supplierId: 's1', price: 5 }], purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10, priceOverride: 30 }] }
    expect(stripMoneyFields('products', body)).toEqual({ sources: [{ supplierId: 's1' }], purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10 }] })
    expect(body.sources[0].price).toBe(5)
    expect(stripMoneyFields('recipes', { a: 1 })).toEqual({ a: 1 })
    expect(stripMoneyFields('menuEvents', { pricePerGuest: 1, closing: { actualRevenue: 2, notes: 'x' } })).toEqual({ closing: { notes: 'x' } })
  })
  it('moneyFieldsChanged', () => {
    const before = { nameHebrew: 'a', sources: [{ supplierId: 's1', price: 5 }] }
    expect(moneyFieldsChanged('products', before, { ...before, sources: [{ supplierId: 's1', price: 6 }] })).toBe(true)
    expect(moneyFieldsChanged('products', before, { ...before, sources: [] })).toBe(true)
    expect(moneyFieldsChanged('products', { sources: [{ supplierId: 's1' }] }, { sources: [{ supplierId: 's1', price: 1 }] })).toBe(true)
    expect(moneyFieldsChanged('products', before, { ...before, nameHebrew: 'b' })).toBe(false)
    expect(moneyFieldsChanged('products', before, { ...before, sources: [...before.sources, { supplierId: 's2' }] })).toBe(false)
    expect(moneyFieldsChanged('menuEvents', { pricePerGuest: 200 }, { pricePerGuest: 210 })).toBe(true)
  })
})

describe('plan 449: money signature is keyed by row', () => {
  const doc = sources => ({ sources, purchaseOptions: [] })
  it('detects a price moved to another supplier or swapped between rows', () => {
    const before = doc([{ supplierId: 'a', price: 5 }, { supplierId: 'b', price: 0 }])
    expect(moneyFieldsChanged('products', before, doc([{ supplierId: 'a' }, { supplierId: 'b', price: 5 }]))).toBe(true)
    const two = doc([{ supplierId: 'a', price: 5 }, { supplierId: 'b', price: 7 }])
    expect(moneyFieldsChanged('products', two, doc([{ supplierId: 'a', price: 7 }, { supplierId: 'b', price: 5 }]))).toBe(true)
  })
  it('treats 0, null and absent as the same, and ignores row order', () => {
    const before = doc([{ supplierId: 'a', price: 5 }, { supplierId: 'b', price: 0 }])
    expect(moneyFieldsChanged('products', before, doc([{ supplierId: 'b', price: null }, { supplierId: 'a', price: 5 }]))).toBe(false)
    expect(moneyFieldsChanged('products', before, doc([{ supplierId: 'a', price: 5 }, { supplierId: 'b' }]))).toBe(false)
  })
})

describe('plan 536 supplier choice is a money field', () => {
  const l = (id, extra = {}) => ({ _id: id, referenceId: 'p' + id, amount: 1, unit: 'kg', ...extra })
  it('setting, changing and clearing a recipe line supplier is a money change', () => {
    const before = { ingredients: [l('a'), l('b', { supplierId: 's1' })] }
    expect(moneyFieldsChanged('recipes', before, { ingredients: [l('a', { supplierId: 's1' }), l('b', { supplierId: 's1' })] })).toBe(true)
    expect(moneyFieldsChanged('recipes', before, { ingredients: [l('a'), l('b', { supplierId: 's2' })] })).toBe(true)
    expect(moneyFieldsChanged('recipes', before, { ingredients: [l('a'), l('b')] })).toBe(true)
    expect(moneyFieldsChanged('dishes', before, { ingredients: [l('a'), l('b')] })).toBe(true)
  })
  it('reordering lines or editing an amount is not a money change', () => {
    const before = { ingredients: [l('a', { supplierId: 's1' }), l('b', { supplierId: 's2' })] }
    expect(moneyFieldsChanged('recipes', before, { ingredients: [l('b', { supplierId: 's2' }), l('a', { supplierId: 's1' })] })).toBe(false)
    expect(moneyFieldsChanged('recipes', before, { ingredients: [l('a', { supplierId: 's1', amount: 9 }), l('b', { supplierId: 's2' })] })).toBe(false)
  })
  it('plan 1030: a supplier that leaves with its ingredient is not a money change', () => {
    const before = { ingredients: [l('a'), l('b', { supplierId: 's1' })] }
    for (const type of ['recipes', 'dishes']) {
      expect(moneyFieldsChanged(type, before, { ingredients: [l('a')] })).toBe(false)
      expect(moneyFieldsChanged(type, before, { ingredients: [l('a'), l('b', { referenceId: 'px' })] })).toBe(false)
      expect(moneyFieldsChanged(type, before, { ingredients: [l('a'), l('b', { referenceId: 'px', supplierId: 's1' })] })).toBe(true)
    }
  })
  it('supplierMoves on an event is a money field', () => {
    const mv = { productId: 'p', fromSupplierId: 'a', toSupplierId: 'b' }
    expect(moneyFieldsChanged('menuEvents', { name: 'x' }, { name: 'x', supplierMoves: [mv] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', { supplierMoves: [mv] }, { supplierMoves: [] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', { supplierMoves: [mv] }, { supplierMoves: [mv] })).toBe(false)
  })
  it('a staff-created recipe or event is stored without them', () => {
    expect(stripMoneyFields('recipes', { ingredients: [l('a', { supplierId: 's1' })] })).toEqual({ ingredients: [l('a')] })
    expect(stripMoneyFields('menuEvents', { name: 'x', supplierMoves: [{ productId: 'p', fromSupplierId: 'a', toSupplierId: 'b' }] })).toEqual({ name: 'x' })
  })
})

describe('plan 917: staff never read money', () => {
  const { hideMoneyFromStaff, restoreHiddenMoney } = require('../utils/permissions')
  const CONSULTANT = { userId: 'c1', businessId: 'b1', businessRole: 'consultant' }
  const product = {
    _id: 'p1',
    nameHebrew: 'עגבניות',
    sources: [{ supplierId: 's1', price: 8.8, packPrice: 30 }, { supplierId: 's2', price: 10 }],
    purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10, priceOverride: 70 }],
    pendingUnits: [{ unitSymbol: 'crate', price: 5, at: 1 }],
  }
  const event = {
    _id: 'e1',
    name: 'חתונה',
    guestCount: 120,
    pricePerGuest: 255,
    extraCosts: { amount: 4000 },
    deposit: { amount: 15000 },
    payments: [{ amount: 1 }],
    labour: [{ roleKey: 'chef', roleName: 'שף', count: 1, rate: 1200, unit: 'event' }, { roleKey: 'cook', roleName: 'עוזר', count: 3, hours: 8, rate: 65, unit: 'hour' }],
    crew: [{ id: 'm1', name: 'דני', roleKey: 'chef' }],
    sections: [{ _id: 'sec', items: [{ _id: 'i1', name: 'סלט', sellPrice: 40, foodCostOverride: 9 }] }],
    closing: { notes: 'x', suppliers: [{ supplierId: 's1', planned: 300, actualPaid: 280, arrived: true }], actualRevenue: 9 },
  }

  it('owner, consultant and a caller without a role get the same object back', () => {
    for (const user of [OWNER, CONSULTANT, undefined, { userId: 'x' }]) {
      expect(hideMoneyFromStaff(user, 'products', product)).toBe(product)
      expect(hideMoneyFromStaff(user, 'menuEvents', event)).toBe(event)
    }
  })

  it('staff lose the money of nested rows and keep everything else; the stored object is untouched', () => {
    const before = structuredClone(product)
    expect(hideMoneyFromStaff(STAFF, 'products', product)).toEqual({
      _id: 'p1',
      nameHebrew: 'עגבניות',
      sources: [{ supplierId: 's1' }, { supplierId: 's2' }],
      purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10 }],
      pendingUnits: [{ unitSymbol: 'crate', at: 1 }],
    })
    expect(product).toEqual(before)
    const seen = hideMoneyFromStaff(STAFF, 'menuEvents', event)
    expect(seen).toEqual({
      _id: 'e1',
      name: 'חתונה',
      guestCount: 120,
      labour: [{ roleKey: 'chef', roleName: 'שף', count: 1, unit: 'event' }, { roleKey: 'cook', roleName: 'עוזר', count: 3, hours: 8, unit: 'hour' }],
      crew: [{ id: 'm1', name: 'דני', roleKey: 'chef' }],
      sections: [{ _id: 'sec', items: [{ _id: 'i1', name: 'סלט' }] }],
      closing: { notes: 'x', suppliers: [{ supplierId: 's1', arrived: true }] },
    })
  })

  it('a list of documents is stripped one by one; a type without money is returned as is', () => {
    const list = [product, { ...product, _id: 'p2' }]
    expect(hideMoneyFromStaff(STAFF, 'products', list).map(p => p.sources)).toEqual([
      [{ supplierId: 's1' }, { supplierId: 's2' }],
      [{ supplierId: 's1' }, { supplierId: 's2' }],
    ])
    const supplier = { _id: 'sup', name: 'ירקות' }
    expect(hideMoneyFromStaff(STAFF, 'suppliers', supplier)).toBe(supplier)
  })

  it('a staff save of a product the owner has since priced keeps the prices and is not a money change', () => {
    const incoming = { nameHebrew: 'עגבניות שרי', sources: [{ supplierId: 's2' }, { supplierId: 's1' }], purchaseOptions: [{ unitSymbol: 'box', conversionRate: 12 }] }
    const restored = restoreHiddenMoney('products', product, incoming)
    // Plan 1028: back in the stored order, whatever order staff sent.
    expect(restored.sources).toEqual([{ supplierId: 's1', price: 8.8, packPrice: 30 }, { supplierId: 's2', price: 10 }])
    expect(restored.purchaseOptions).toEqual([{ unitSymbol: 'box', conversionRate: 12, priceOverride: 70 }])
    expect(moneyFieldsChanged('products', product, { ...product, ...restored })).toBe(false)
    expect(incoming.sources[0].price).toBeUndefined()
  })

  it('plan 1028: staff get the suppliers cheapest first, and a save puts them back with new rows last', () => {
    const stored = { sources: [{ supplierId: 'a', price: 5 }, { supplierId: 'c' }, { supplierId: 'b', price: 3 }, { supplierId: 'd', price: 3 }] }
    const before = structuredClone(stored)
    const seen = hideMoneyFromStaff(STAFF, 'products', stored)
    expect(seen.sources.map(s => s.supplierId)).toEqual(['b', 'd', 'a', 'c'])
    expect(stored).toEqual(before)
    const restored = restoreHiddenMoney('products', stored, { sources: [{ supplierId: 'new' }, ...seen.sources] })
    expect(restored.sources.map(s => s.supplierId)).toEqual(['a', 'c', 'b', 'd', 'new'])
  })

  it('a price the form sends as 0 or null (it never got one) is the stored price again', () => {
    const restored = restoreHiddenMoney('products', product, { sources: [{ supplierId: 's1', price: 0 }, { supplierId: 's2', price: null }] })
    expect(restored.sources).toEqual([{ supplierId: 's1', price: 8.8, packPrice: 30 }, { supplierId: 's2', price: 10 }])
  })

  it('a real new price from staff is left as sent, so the money check still refuses it', () => {
    const incoming = { sources: [{ supplierId: 's1', price: 9.5 }, { supplierId: 's2' }] }
    const restored = restoreHiddenMoney('products', product, incoming)
    expect(restored.sources[0].price).toBe(9.5)
    expect(moneyFieldsChanged('products', product, { ...product, ...restored })).toBe(true)
  })

  it('a cache staff computed without prices never replaces the stored one', () => {
    const stored = { pricing: { foodCost: 9000 }, performanceTags: { foodCostPct: 29.4 }, sections: [{ _id: 's', items: [{ _id: 'i', sellPrice: 40 }] }] }
    const sent = { pricing: { foodCost: 0 }, performanceTags: { foodCostPct: 0 }, sections: [{ _id: 's', items: [{ _id: 'i', sellPrice: 12 }] }] }
    expect(restoreHiddenMoney('menuEvents', stored, sent)).toEqual(stored)
  })

  it('no price is created on a row that never had one', () => {
    const restored = restoreHiddenMoney('products', product, { sources: [{ supplierId: 's1' }, { supplierId: 's9' }] })
    expect(restored.sources).toEqual([{ supplierId: 's1', price: 8.8, packPrice: 30 }, { supplierId: 's9' }])
  })

  it('a staff save of an event keeps the labour rates and the top-level money he never saw', () => {
    const incoming = hideMoneyFromStaff(STAFF, 'menuEvents', event)
    const restored = restoreHiddenMoney('menuEvents', event, { ...incoming, name: 'חתונה גדולה' })
    expect(restored.labour.map(l => l.rate)).toEqual([1200, 65])
    expect(restored.deposit).toEqual({ amount: 15000 })
    expect(restored.closing.suppliers[0]).toEqual({ supplierId: 's1', planned: 300, actualPaid: 280, arrived: true })
    expect(restored.sections[0].items[0].sellPrice).toBe(40)
    expect(moneyFieldsChanged('menuEvents', event, { ...event, ...restored })).toBe(false)
  })
})
