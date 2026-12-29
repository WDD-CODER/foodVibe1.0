import { exportDateStr, roundExportAmount } from './export.util'

describe('exportDateStr (plan 922)', () => {
  it('is the Israel day, not the UTC day', () => {
    expect(exportDateStr(new Date('2026-12-16T22:30:00Z'))).toBe('2026-12-17')
  })
})

describe('roundExportAmount', () => {
  it('keeps the digits of a small amount instead of writing 0', () => {
    expect(roundExportAmount(0.004)).toBe(0.004)
    expect(roundExportAmount(0.0366666)).toBe(0.0367)
    expect(roundExportAmount(1.236)).toBe(1.24)
    expect(roundExportAmount(0)).toBe(0)
  })
})
