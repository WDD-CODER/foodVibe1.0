import { FormBuilder } from '@angular/forms'
import { createMoneyGroup, moneyFieldsFromForm, moneyFormFromEvent } from './menu-money-form.util'

describe('menu money form', () => {
  const group = () => createMoneyGroup(new FormBuilder())

  it('a target of 100 gets the error targetTooHigh, 99.9 does not', () => {
    const form = group()
    form.controls.profitTargetPct.setValue(100)
    expect(form.controls.profitTargetPct.errors).toEqual({ targetTooHigh: true })
    form.controls.safetyMarginPct.setValue(100)
    expect(form.controls.safetyMarginPct.errors).toEqual({ targetTooHigh: true })
    form.controls.profitTargetPct.setValue(99.9)
    expect(form.controls.profitTargetPct.valid).toBe(true)
    expect(form.valid).toBe(false)
  })

  it('a negative extra cost gets the error min', () => {
    const form = group()
    form.controls.extraCostAmount.setValue(-1)
    expect(form.controls.extraCostAmount.errors?.['min']).toBeTruthy()
  })

  it('an empty form saves no money keys (an empty price is not 0)', () => {
    expect(moneyFieldsFromForm(group().getRawValue())).toEqual({ labour: [], crew: [] })
  })

  it('a price of 0 is kept', () => {
    expect(moneyFieldsFromForm({ ...group().getRawValue(), pricePerGuest: 0 })).toEqual({
      labour: [],
      crew: [],
      pricePerGuest: 0
    })
  })

  it('builds the event fields and reads them back', () => {
    const fields = moneyFieldsFromForm({
      pricePerGuest: 200,
      extraCostAmount: 1000,
      extraCostNote: ' הובלה ',
      profitTargetPct: 15,
      safetyMarginPct: null,
      labour: [],
      crew: []
    })
    expect(fields).toEqual({
      labour: [],
      crew: [],
      pricePerGuest: 200,
      extraCosts: { amount: 1000, note: 'הובלה' },
      targetsOverride: { profitTargetPct: 15 }
    })
    expect(moneyFormFromEvent(fields)).toEqual({
      pricePerGuest: 200,
      extraCostAmount: 1000,
      extraCostNote: 'הובלה',
      profitTargetPct: 15,
      safetyMarginPct: null,
      labour: [],
      crew: []
    })
  })

  it('a note without an amount saves amount 0', () => {
    expect(moneyFieldsFromForm({ extraCostNote: 'x' })).toEqual({
      labour: [],
      crew: [],
      extraCosts: { amount: 0, note: 'x' }
    })
  })

  it('plan 830: labour lines are kept when valid, hours only for hour lines, an emptied list is sent as []', () => {
    const cook = { roleKey: 'c', roleName: 'טבח', count: 2, hours: 5, rate: 80, unit: 'hour' as const }
    const waiter = { roleKey: 'w', roleName: 'מלצר', count: 3, hours: 9, rate: 300, unit: 'event' as const }
    const bad = { roleKey: '', roleName: 'x', count: 1, rate: 1, unit: 'event' as const }
    const fields = moneyFieldsFromForm({ labour: [cook, waiter, bad] })
    expect(fields.labour).toEqual([cook, { roleKey: 'w', roleName: 'מלצר', count: 3, rate: 300, unit: 'event' }])
    expect(moneyFormFromEvent({ labour: [cook] }).labour).toEqual([cook])
    expect(moneyFormFromEvent({}).labour).toEqual([])
    expect(moneyFieldsFromForm({ labour: [] }).labour).toEqual([])
  })

  it('plan 852: an event with no crew reads as an empty list', () => {
    expect(moneyFormFromEvent({}).crew).toEqual([])
    const crew = [{ id: 'm1', name: 'דני', roleKey: 'w', roleName: 'מלצר' }]
    expect(moneyFormFromEvent({ crew }).crew).toEqual(crew)
  })

  it('plan 852: crew is always written, an empty array when the list is empty', () => {
    expect(moneyFieldsFromForm({}).crew).toEqual([])
    expect(moneyFieldsFromForm({ crew: [] }).crew).toEqual([])
  })

  it('plan 852: a row with an empty name is dropped, empty optional fields are omitted, a cleared time stays', () => {
    const fields = moneyFieldsFromForm({
      crew: [
        { id: 'a', name: '  ', roleKey: 'w', roleName: 'מלצר' },
        { id: 'b', name: ' דני ', roleKey: 'w', roleName: 'מלצר', phone: ' ', callTime: '', note: '' },
        { id: 'c', name: 'רון', roleKey: '', roleName: '', phone: '0501234567', callTime: '17:30', note: ' בר ' }
      ]
    })
    expect(fields.crew).toEqual([
      { id: 'b', name: 'דני', roleKey: 'w', roleName: 'מלצר', callTime: '' },
      { id: 'c', name: 'רון', phone: '0501234567', callTime: '17:30', note: 'בר' }
    ])
  })
})
