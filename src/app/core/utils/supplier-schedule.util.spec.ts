import { addDays, checkMinimum, earliestDeadline, planSchedule, weekdayOf } from './supplier-schedule.util'

// 2026-12-06 is a Sunday.
const at = (iso: string, hh = 9, mm = 0): Date => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, hh, mm)
}

describe('supplier-schedule.util', () => {
  it('weekdayOf and addDays use whole days', () => {
    expect(weekdayOf('2026-12-06')).toBe(0)
    expect(weekdayOf('nope')).toBe(-1)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
  })

  it('finds the next delivery weekday after the lead time', () => {
    // Sunday + 2 days lead = Tuesday earliest; delivers Thursday (4) only
    const s = planSchedule({ deliveryDays: [4], leadTimeDays: 2 }, undefined, at('2026-12-06'))
    expect(s.kind).toBe('ok')
    expect(s.nextDelivery).toBe('2026-12-10')
    expect(s.orderBy).toBeNull()
  })

  it('a supplier with no delivery days delivers any day', () => {
    const s = planSchedule({ deliveryDays: [], leadTimeDays: 3 }, undefined, at('2026-12-06'))
    expect(s.nextDelivery).toBe('2026-12-09')
  })

  it('computes the order-by date for an event date', () => {
    // Event Sunday 2026-12-20; next Thursday delivery = 10; lead 2 → order by 8 for that delivery
    const s = planSchedule({ deliveryDays: [4], leadTimeDays: 2 }, '2026-12-20', at('2026-12-06'))
    expect(s.kind).toBe('ok')
    expect(s.eventDelivery).toBe('2026-12-17')
    expect(s.nextDelivery).toBe('2026-12-10')
    expect(s.orderBy).toBe('2026-12-08')
  })

  it('plan 878: next delivery 08.12 gives an order-by on or before it, counted from that delivery', () => {
    // Tuesdays and Sundays; the event is 14.12, so a later delivery (13.12) also serves it
    const s = planSchedule({ deliveryDays: [0, 2], leadTimeDays: 1 }, '2026-12-14', at('2026-12-07'))
    expect(s.nextDelivery).toBe('2026-12-08')
    expect(s.orderBy).toBe('2026-12-07')
    expect(s.orderBy! <= s.nextDelivery).toBeTrue()
  })

  it('is late when the lead time cannot be met', () => {
    const s = planSchedule({ deliveryDays: [], leadTimeDays: 4 }, '2026-12-07', at('2026-12-06'))
    expect(s.kind).toBe('late')
    expect(s.orderBy).toBeNull()
    expect(s.nextDelivery).toBe('2026-12-10')
  })

  it('is late for an event today or in the past', () => {
    expect(planSchedule({ deliveryDays: [], leadTimeDays: 1 }, '2026-12-06', at('2026-12-06')).kind).toBe('late')
    expect(planSchedule({ deliveryDays: [], leadTimeDays: 1 }, '2026-12-01', at('2026-12-06')).kind).toBe('late')
  })

  it('event tomorrow with a longer lead time is late', () => {
    expect(planSchedule({ deliveryDays: [], leadTimeDays: 2 }, '2026-12-07', at('2026-12-06')).kind).toBe('late')
  })

  it('a passed cutoff pushes today out', () => {
    const terms = { deliveryDays: [], leadTimeDays: 1, orderCutoffTime: '10:00' }
    expect(planSchedule(terms, undefined, at('2026-12-06', 9)).nextDelivery).toBe('2026-12-07')
    const s = planSchedule(terms, undefined, at('2026-12-06', 11))
    expect(s.nextDelivery).toBe('2026-12-08')
    expect(s.cutoff).toBe('10:00')
  })

  it('ignores a malformed cutoff', () => {
    const s = planSchedule(
      { deliveryDays: [1], leadTimeDays: 0, orderCutoffTime: '25:99' },
      undefined,
      at('2026-12-06')
    )
    expect(s.cutoff).toBeNull()
    expect(s.nextDelivery).toBe('2026-12-07')
    expect(
      planSchedule({ deliveryDays: [], leadTimeDays: 0, orderCutoffTime: 'abc' }, undefined, at('2026-12-06')).kind
    ).toBe('none')
  })

  it('a supplier with no terms gives none', () => {
    expect(
      planSchedule({ deliveryDays: [], leadTimeDays: 0, minOrderMov: 100 }, '2026-12-20', at('2026-12-06')).kind
    ).toBe('none')
  })

  it('a bad event date gives the next delivery only', () => {
    const s = planSchedule({ deliveryDays: [1], leadTimeDays: 0 }, 'garbage', at('2026-12-06'))
    expect(s.kind).toBe('ok')
    expect(s.eventDelivery).toBeNull()
  })

  it('checkMinimum says ok, below with the gap, or unknown', () => {
    expect(checkMinimum({ minOrderMov: 0 }, 5, false)).toEqual({ kind: 'ok' })
    expect(checkMinimum({ minOrderMov: -3 }, 5, false)).toEqual({ kind: 'ok' })
    expect(checkMinimum({ minOrderMov: 300 }, 300, false)).toEqual({ kind: 'ok' })
    expect(checkMinimum({ minOrderMov: 300 }, 260, false)).toEqual({ kind: 'below', gap: 40 })
    expect(checkMinimum({ minOrderMov: 300 }, 260, true)).toEqual({ kind: 'unknown' })
    expect(checkMinimum({ minOrderMov: 300 }, 320, true)).toEqual({ kind: 'ok' })
  })

  it('earliestDeadline picks the earliest order-by among suppliers that can still make it', () => {
    const base = { nextDelivery: '', eventDelivery: null, cutoff: null }
    const r = earliestDeadline([
      { item: 'a', schedule: { ...base, kind: 'ok', orderBy: '2026-12-15' } },
      { item: 'b', schedule: { ...base, kind: 'ok', orderBy: '2026-12-12' } },
      { item: 'c', schedule: { ...base, kind: 'late', orderBy: null } },
      { item: 'd', schedule: null }
    ])
    expect(r).toEqual({ item: 'b', orderBy: '2026-12-12' })
    expect(earliestDeadline([])).toBeNull()
  })
})
