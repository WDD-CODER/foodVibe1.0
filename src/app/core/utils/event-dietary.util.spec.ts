import type { DietaryNeed } from '@schemas/entities/event-dietary'
import type { MenuItemSelection } from '@models/menu-event.model'
import {
  conflictLine,
  dietaryNeedText,
  dietarySummaryLine,
  findAllergenConflicts,
  guestsOverCount,
  uncheckedAllergenDishes
} from './event-dietary.util'

const t = (k: string) => (k === 'event_dietary_kind_allergy' ? 'אלרגיה' : k)
const gluten: DietaryNeed = { _id: '1', kind: 'allergy', allergenKey: 'gluten', label: 'גלוטן', guests: 2 }
const vegan: DietaryNeed = { _id: '2', kind: 'vegan', label: 'טבעוני', guests: 1 }
const item = (recipeId: string): MenuItemSelection => ({ recipeId, recipeType: 'dish', derivedPortions: 1 })
const names: Record<string, string> = { r1: 'פסטה', r2: 'סלט', r3: 'מרק' }
const nameOf = (i: MenuItemSelection) => names[i.recipeId] ?? '?'
const section = (...ids: string[]) => ({ _id: 's', name: 's', sortOrder: 0, items: ids.map(item) })

describe('event-dietary.util', () => {
  it('dietaryNeedText prefixes an allergy only', () => {
    expect(dietaryNeedText(gluten, t)).toBe('אלרגיה: גלוטן')
    expect(dietaryNeedText(vegan, t)).toBe('טבעוני')
  })

  it('dietarySummaryLine sums equal needs and is empty for none', () => {
    expect(dietarySummaryLine([], t)).toBe('')
    expect(dietarySummaryLine(undefined, t)).toBe('')
    expect(dietarySummaryLine([gluten, vegan, { ...gluten, _id: '3', guests: 1 }], t)).toBe('גלוטן ×3 · טבעוני ×1')
  })

  it('finds a dish with the flagged allergen, in menu order without repeats', () => {
    const event = { sections: [section('r1', 'r2'), section('r1')], dietaryNeeds: [gluten] }
    const out = findAllergenConflicts(event, (id) => (id === 'r1' ? ['gluten'] : []), nameOf)
    expect(out).toEqual([{ allergenKey: 'gluten', label: 'גלוטן', guests: 2, dishes: ['פסטה'] }])
    expect(conflictLine(out[0])).toBe('פסטה — גלוטן')
  })

  it('a dish with two flagged allergens appears under both', () => {
    const nuts: DietaryNeed = { _id: '4', kind: 'allergy', allergenKey: 'nuts', label: 'אגוזים', guests: 1 }
    const event = { sections: [section('r1')], dietaryNeeds: [gluten, nuts] }
    const out = findAllergenConflicts(event, () => ['gluten', 'nuts'], nameOf)
    expect(out.map((c) => c.allergenKey)).toEqual(['gluten', 'nuts'])
  })

  it('uses the allergens the passed function gives (a sub-recipe rolled up)', () => {
    const event = { sections: [section('r3')], dietaryNeeds: [gluten] }
    expect(findAllergenConflicts(event, (id) => (id === 'r3' ? ['gluten'] : []), nameOf)[0].dishes).toEqual(['מרק'])
  })

  it('skips a dish that is not built yet', () => {
    const event = { sections: [section('')], dietaryNeeds: [gluten] }
    const spy = jasmine.createSpy('allergens').and.returnValue(['gluten'])
    expect(findAllergenConflicts(event, spy, nameOf)).toEqual([])
    expect(spy).not.toHaveBeenCalled()
  })

  it('sums two needs with the same allergen', () => {
    const event = { sections: [section('r1')], dietaryNeeds: [gluten, { ...gluten, _id: '5', guests: 3 }] }
    const out = findAllergenConflicts(event, () => ['gluten'], nameOf)
    expect(out.length).toBe(1)
    expect(out[0].guests).toBe(5)
  })

  it('guestsOverCount returns the needs above the guest count', () => {
    expect(guestsOverCount([gluten, { ...vegan, guests: 20 }], 10).map((n) => n._id)).toEqual(['2'])
  })

  it('ADR 0041: with an allergy, the dishes nobody checked are named once; without one, none', () => {
    const sections = [section('r1', 'r2'), section('r1')]
    const isUnchecked = (id: string) => id === 'r1'
    expect(uncheckedAllergenDishes({ sections, dietaryNeeds: [gluten] }, isUnchecked, nameOf)).toEqual(['פסטה'])
    expect(uncheckedAllergenDishes({ sections, dietaryNeeds: [vegan] }, isUnchecked, nameOf)).toEqual([])
  })
})
