import {
  hasOwnPar,
  hasOwnParAny,
  makeAmount,
  missing,
  parFor,
  parForDays,
  useBy,
  withPar,
  withParDays
} from './par-level.util'

describe('par-level.util', () => {
  describe('parFor', () => {
    it('returns the base on all days and when a weekday has no own value', () => {
      const par = { base: 3, byWeekday: [null, null, null, null, null, 5, null] }
      expect(parFor(par, 'all')).toBe(3)
      expect(parFor(par, 1)).toBe(3)
      expect(parFor(par, 5)).toBe(5)
    })
    it('treats an own 0 as a value and a missing par as 0', () => {
      expect(parFor({ base: 3, byWeekday: [0, null, null, null, null, null, null] }, 0)).toBe(0)
      expect(parFor(undefined, 2)).toBe(0)
    })
  })

  describe('withPar', () => {
    it('sets the base without touching weekdays', () => {
      expect(withPar({ base: 1, byWeekday: [null, null, null, null, null, 4, null] }, 'all', 7)).toEqual({
        base: 7,
        byWeekday: [null, null, null, null, null, 4, null]
      })
    })
    it('creates seven nulls when the list is missing, then sets the day', () => {
      const out = withPar({ base: 2 }, 5, 9)
      expect(out.byWeekday).toEqual([null, null, null, null, null, 9, null])
      expect(out.base).toBe(2)
    })
    it('clears an override with null and does not mutate the input', () => {
      const input = { base: 2, byWeekday: [null, null, null, null, null, 9, null] }
      const out = withPar(input, 5, null)
      expect(out.byWeekday?.[5]).toBeNull()
      expect(input.byWeekday[5]).toBe(9)
      expect(hasOwnPar(out, 5)).toBe(false)
      expect(hasOwnPar(input, 5)).toBe(true)
    })
  })

  describe('plan 941 (F-076): a target typed for one weekday', () => {
    const wedOnly = { byWeekday: [null, null, null, 4, null, null, null] }
    it('counts on that weekday only', () => {
      expect(parFor(wedOnly, 3)).toBe(4)
      for (const d of [0, 1, 2, 4, 5, 6] as const) expect(parFor(wedOnly, d)).toBe(0)
      expect(parFor(wedOnly, 'all')).toBe(0)
    })
    it('keeps the weekday number when the base is typed later', () => {
      expect(withPar(wedOnly, 'all', 4)).toEqual({ byWeekday: [null, null, null, 4, null, null, null], base: 4 })
    })
    it('keeps a base typed again', () => {
      expect(withPar({ base: 6 }, 'all', 6)).toEqual({ base: 6 })
    })
  })

  describe('plan 967: several weekdays at once', () => {
    it('writes one value into each given weekday', () => {
      expect(withParDays({ base: 3 }, [1, 2, 3], 40)).toEqual({
        base: 3,
        byWeekday: [null, 40, 40, 40, null, null, null]
      })
    })
    it('clears exactly the given weekdays with null and does not mutate the input', () => {
      const input = { base: 3, byWeekday: [1, 40, 40, 40, null, 9, null] }
      expect(withParDays(input, [1, 2, 3], null).byWeekday).toEqual([1, null, null, null, null, 9, null])
      expect(input.byWeekday[1]).toBe(40)
    })
    it('gives the common target, or null when the days differ', () => {
      const par = { base: 3, byWeekday: [null, 40, 40, 40, null, null, null] }
      expect(parForDays(par, [1, 2, 3])).toBe(40)
      expect(parForDays(par, [1, 2, 4])).toBeNull()
      expect(parForDays(undefined, [1, 2])).toBe(0)
    })
    it('knows when any of the days has its own number', () => {
      const par = { base: 3, byWeekday: [null, null, null, null, null, 9, null] }
      expect(hasOwnParAny(par, [1, 5])).toBeTrue()
      expect(hasOwnParAny(par, [1, 2])).toBeFalse()
    })
  })

  it('missing is never negative', () => {
    expect(missing(5, 1)).toBe(4)
    expect(missing(5, 8)).toBe(0)
  })

  describe('makeAmount', () => {
    it('rounds up to whole batches (5 kg target, 1 kg on hand, 2 kg batch)', () => {
      expect(makeAmount(missing(5, 1), 2)).toEqual({ amount: 4, batches: 2 })
    })
    it('rounds up with a batch of 2.5', () => {
      expect(makeAmount(missing(5, 1), 2.5)).toEqual({ amount: 5, batches: 2 })
    })
    it('returns the missing amount when the batch is not positive', () => {
      expect(makeAmount(4, 0)).toEqual({ amount: 4, batches: null })
      expect(makeAmount(4, undefined)).toEqual({ amount: 4, batches: null })
    })
    it('makes nothing when nothing is missing', () => {
      expect(makeAmount(0, 2)).toEqual({ amount: 0, batches: 0 })
    })
  })

  describe('useBy', () => {
    it('adds the shelf life, crossing a month end', () => {
      expect(useBy('2026-12-30', 3)).toBe('2027-01-02')
      expect(useBy('2026-02-27', 3)).toBe('2026-03-02')
    })
    it('returns null for 0 or absent', () => {
      expect(useBy('2026-12-05', 0)).toBeNull()
      expect(useBy('2026-12-05', undefined)).toBeNull()
    })
  })
})
