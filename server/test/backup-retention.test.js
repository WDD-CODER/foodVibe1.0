'use strict'
/** Plan 793 — which old backup releases to delete; no GitHub. */
const { selectReleasesToDelete } = require('../scripts/lib/backup-retention')

const day = (prefix, n) => `${prefix}-2026-${String(Math.floor((n - 1) / 28) + 1).padStart(2, '0')}-${String(((n - 1) % 28) + 1).padStart(2, '0')}`
const lim = { daily: 14, weekly: 8 }

describe('selectReleasesToDelete', () => {
  it('keeps the newest 14 daily and 8 weekly, handles an unordered list', () => {
    const daily = Array.from({ length: 20 }, (_, i) => day('daily', i + 1))
    const weekly = Array.from({ length: 12 }, (_, i) => day('weekly', i + 1))
    const shuffled = [...daily, ...weekly].sort(() => 0.5 - Math.random())
    const del = selectReleasesToDelete(shuffled, lim)
    expect(del.filter(t => t.startsWith('daily-')).sort()).toEqual(daily.slice(0, 6))
    expect(del.filter(t => t.startsWith('weekly-')).sort()).toEqual(weekly.slice(0, 4))
  })

  it('never selects another tag shape', () => {
    const tags = ['v1.0.0', 'daily-latest', 'monthly-2026-01-01', 'daily-2026-01-01x']
    expect(selectReleasesToDelete(tags, { daily: 0, weekly: 0 })).toEqual([])
  })

  it('selects nothing for an empty list or one under the limits', () => {
    expect(selectReleasesToDelete([], lim)).toEqual([])
    expect(selectReleasesToDelete(['daily-2026-01-01', 'weekly-2026-01-04'], lim)).toEqual([])
  })
})
