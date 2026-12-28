import type { DietaryNeed } from '@schemas/entities/event-dietary'
import type { MenuEvent, MenuItemSelection } from '@models/menu-event.model'

type Translate = (key: string) => string

export interface AllergenConflict {
  allergenKey: string
  label: string
  guests: number
  dishes: string[]
}

/** "אלרגיה: גלוטן" for an allergy, the label otherwise. */
export function dietaryNeedText(need: DietaryNeed, t: Translate): string {
  return need.kind === 'allergy' ? `${t('event_dietary_kind_allergy')}: ${need.label}` : need.label
}

/** "גלוטן ×2 · טבעוני ×1": needs of the same kind and label are summed; empty string for none. */
export function dietarySummaryLine(needs: readonly DietaryNeed[] | undefined, _t?: Translate): string {
  const sums = new Map<string, { label: string; guests: number }>()
  for (const n of needs ?? []) {
    const key = `${n.kind}|${n.allergenKey ?? ''}|${n.label}`
    const row = sums.get(key)
    if (row) row.guests += n.guests
    else sums.set(key, { label: n.label, guests: n.guests })
  }
  return [...sums.values()].map((r) => `${r.label} ×${r.guests}`).join(' · ')
}

/**
 * For each allergy need (same `allergenKey` summed): the dishes of the menu, in menu order and without repeats,
 * whose allergens contain the key. A dish not built yet (empty recipeId) is skipped.
 */
export function findAllergenConflicts(
  event: Pick<MenuEvent, 'sections'> & { dietaryNeeds?: readonly DietaryNeed[] },
  allergensOfRecipe: (recipeId: string) => readonly string[],
  nameOfItem: (item: MenuItemSelection) => string
): AllergenConflict[] {
  const byKey = new Map<string, AllergenConflict>()
  for (const n of event.dietaryNeeds ?? []) {
    if (n.kind !== 'allergy' || !n.allergenKey) continue
    const row = byKey.get(n.allergenKey)
    if (row) row.guests += n.guests
    else byKey.set(n.allergenKey, { allergenKey: n.allergenKey, label: n.label, guests: n.guests, dishes: [] })
  }
  if (!byKey.size) return []
  for (const section of event.sections ?? []) {
    for (const item of section.items ?? []) {
      if (!item.recipeId) continue
      const allergens = allergensOfRecipe(item.recipeId)
      const name = nameOfItem(item)
      for (const row of byKey.values()) {
        if (allergens.includes(row.allergenKey) && !row.dishes.includes(name)) row.dishes.push(name)
      }
    }
  }
  return [...byKey.values()].filter((r) => r.dishes.length > 0)
}

/**
 * ADR 0041: when a guest has an allergy, the dishes of the menu whose allergens nobody checked yet, in menu order and
 * without repeats. No conflict is known for them, and none can be ruled out. Empty when no guest has an allergy.
 */
export function uncheckedAllergenDishes(
  event: Pick<MenuEvent, 'sections'> & { dietaryNeeds?: readonly DietaryNeed[] },
  isUnchecked: (recipeId: string) => boolean,
  nameOfItem: (item: MenuItemSelection) => string
): string[] {
  if (!(event.dietaryNeeds ?? []).some((n) => n.kind === 'allergy')) return []
  const items = (event.sections ?? []).flatMap((section) => section.items ?? [])
  return [...new Set(items.filter((item) => item.recipeId && isUnchecked(item.recipeId)).map(nameOfItem))]
}

/** The needs naming more guests than the event has. */
export function guestsOverCount(needs: readonly DietaryNeed[] | undefined, guestCount: number): DietaryNeed[] {
  return (needs ?? []).filter((n) => n.guests > guestCount)
}

/** One printed/shown warning line: "אזהרת אלרגן: פסטה — גלוטן". */
export function conflictLine(c: AllergenConflict): string {
  return `${c.dishes.join(', ')} — ${c.label}`
}
