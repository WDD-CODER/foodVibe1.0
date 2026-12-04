'use strict'
/** Plan 835 - payments on an event: schema, staff stripping and the money-change check. */

const { menuEventSchema } = require('../generated/schemas/entities')
const { stripMoneyFields, moneyFieldsChanged } = require('../utils/permissions')
const { menuEventBody, stored } = require('./helpers/v2-docs')

const base = () => stored(menuEventBody(), { _id: 'e1', userId: 'u1' })
const pay = (extra = {}) => ({ _id: 'p1', amount: 500, ...extra })
const ok = payments => menuEventSchema.safeParse({ ...base(), payments }).success

describe('event payments (schema)', () => {
  it('accepts an event with payments and one without', () => {
    expect(menuEventSchema.safeParse(base()).success).toBe(true)
    expect(ok([pay({ dueDate: '2026-12-10', paidDate: '2026-12-11', method: 'bit', note: 'x' })])).toBe(true)
  })

  it('refuses a zero or negative amount', () => {
    expect(ok([pay({ amount: 0 })])).toBe(false)
    expect(ok([pay({ amount: -5 })])).toBe(false)
  })

  it('refuses an unknown method, a long note and an unknown key', () => {
    expect(ok([pay({ method: 'crypto' })])).toBe(false)
    expect(ok([pay({ note: 'x'.repeat(201) })])).toBe(false)
    expect(ok([pay({ extra: 1 })])).toBe(false)
  })

  it('refuses more than 100 payments', () => {
    const many = n => Array.from({ length: n }, (_, i) => pay({ _id: `p${i}` }))
    expect(ok(many(100))).toBe(true)
    expect(ok(many(101))).toBe(false)
  })
})

describe('event payments (money field)', () => {
  it('stripMoneyFields removes payments', () => {
    const out = stripMoneyFields('menuEvents', { name: 'a', payments: [pay()] })
    expect(out.payments).toBeUndefined()
    expect(out.name).toBe('a')
  })

  it('moneyFieldsChanged sees an added, removed or changed payment', () => {
    const before = { name: 'a', payments: [pay()] }
    expect(moneyFieldsChanged('menuEvents', before, { ...before, payments: [pay(), pay({ _id: 'p2' })] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', before, { ...before, payments: [] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', before, { ...before, payments: [pay({ amount: 600 })] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', before, { ...before, name: 'b', payments: [pay()] })).toBe(false)
  })
})
