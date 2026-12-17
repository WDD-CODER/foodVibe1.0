import { defaultRowUnit, rowUnitsFor } from './recipe-row-units.util'

const named = (k: string) => k === 'crate'

describe('recipe-row-units.util (plan 927)', () => {
  it('starts in the base unit, gram when empty', () => {
    expect(defaultRowUnit({ baseUnit: 'kg' })).toBe('kg')
    expect(defaultRowUnit({})).toBe('gram')
  })

  it('tomatoes in kg with a crate: kg, gram, crate', () => {
    const p = { baseUnit: 'kg', purchaseOptions: [{ unitSymbol: 'crate' }] }
    expect(rowUnitsFor(p, named)).toEqual(['kg', 'gram', 'crate'])
  })

  it('brown sugar hides the unnamed jarjar unless it is the row unit', () => {
    const p = { baseUnit: 'kg', purchaseOptions: [{ unitSymbol: 'jarjar' }] }
    expect(rowUnitsFor(p, named)).toEqual(['kg', 'gram'])
    expect(rowUnitsFor(p, named, 'jarjar')).toEqual(['kg', 'gram', 'jarjar'])
  })

  it('eggs in unit keep unit and the tray', () => {
    const p = { baseUnit: 'unit', purchaseOptions: [{ unitSymbol: 'מגש' }] }
    expect(rowUnitsFor(p, () => false)).toEqual(['unit', 'מגש'])
  })

  it('volume products offer ml and liter', () => {
    expect(rowUnitsFor({ baseUnit: 'liter' }, named)).toEqual(['liter', 'ml'])
    expect(rowUnitsFor({ baseUnit: 'ml' }, named)).toEqual(['ml', 'liter'])
  })
})
