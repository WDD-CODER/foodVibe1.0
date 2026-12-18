import { exportDateStr } from './export.util'

describe('exportDateStr (plan 922)', () => {
  it('is the Israel day, not the UTC day', () => {
    expect(exportDateStr(new Date('2026-12-16T22:30:00Z'))).toBe('2026-12-17')
  })
})
