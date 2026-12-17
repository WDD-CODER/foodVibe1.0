import { deriveUnitKey } from './unit-key.util'

describe('deriveUnitKey (plan 930)', () => {
  for (const name of ['ארגז', 'קרטון', 'מגש', 'שק', 'פח']) {
    it(`gives a valid key for ${name}`, () => {
      expect(deriveUnitKey(name)).toMatch(/^[a-z][a-z0-9_]*$/)
    })
  }

  it('gives the same key for the same name', () => {
    expect(deriveUnitKey('ארגז')).toBe(deriveUnitKey('ארגז'))
  })

  it('adds _2 then _3 when the key is taken', () => {
    const first = deriveUnitKey('ארגז') as string
    expect(deriveUnitKey('ארגז', [first])).toBe(`${first}_2`)
    expect(deriveUnitKey('ארגז', [first, `${first}_2`])).toBe(`${first}_3`)
  })

  it('keeps the letters of a Latin name', () => {
    expect(deriveUnitKey('crate')).toBe('crate')
    expect(deriveUnitKey('Big Crate')).toBe('big_crate')
  })

  it('gives null for an empty name', () => {
    expect(deriveUnitKey('')).toBeNull()
    expect(deriveUnitKey('   ')).toBeNull()
  })
})
