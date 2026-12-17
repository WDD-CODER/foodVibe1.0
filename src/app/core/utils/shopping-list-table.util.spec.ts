import { computeEventPlan } from '../engine/event-plan.engine'
import {
  FIXTURE_IDS as ID,
  buildFixtureInput,
  makeEvent,
  makeInput,
  makeRecipe,
  recipeIng
} from '../engine/testing/event-plan.fixture'
import { buildShoppingListTable, buildShoppingTrip, shoppingGroupOf } from './shopping-list-table.util'
import type { EventPlan, RawLine } from '../engine/event-plan.types'
import type { EventShopping } from '@models/menu-event.model'
import type { Supplier } from '@models/supplier.model'

/** Stub translator: a key is its own text, so the specs assert the key that would be shown. */
const t = (key: string): string => key

describe('buildShoppingListTable', () => {
  describe('04.1 fixture', () => {
    const input = buildFixtureInput()
    const table = buildShoppingListTable(computeEventPlan(input), input.products, t)

    it('has one tomato row with the waste-adjusted quantity, crates and line total', () => {
      const tomato = table.rows.filter((r) => r[1] === 'עגבנייה')
      expect(tomato.length).toBe(1)
      expect(tomato[0]).toEqual(['general_group', 'עגבנייה', 18.75, 'ק"ג', '2 ארגז', 93.75, ''])
    })

    it('lists the prep products and leaves the unpriced line total empty', () => {
      const oil = table.rows.find((r) => r[1] === 'שמן זית')
      const lemon = table.rows.find((r) => r[1] === 'לימון')
      expect(oil).toEqual(['general_group', 'שמן זית', 1.6, 'ק"ג', '', 64, ''])
      expect(lemon).toEqual(['general_group', 'לימון', 0.4, 'ק"ג', '', '', ''])
    })

    it('has no row named after the prep', () => {
      expect(table.rows.some((r) => r[1] === 'רוטב')).toBeFalse()
      expect(table.rows.length).toBe(3)
    })

    it('ends with the event food cost, labelled partial', () => {
      expect(table.totalRow?.[1]).toBe('shopping_total')
      expect(table.totalRow?.[5]).toBe(157.75)
      expect(table.totalRow?.[6]).toBe('partial_total')
      expect(table.notes).toEqual([])
    })

    it('has 7 header cells matching the row width', () => {
      expect(table.headerRow.length).toBe(7)
      expect(table.rows.every((r) => r.length === 7)).toBeTrue()
    })
  })

  it('puts an unlinked row in its own group, never merged with the linked product of the same name', () => {
    const input = buildFixtureInput()
    input.recipes
      .find((r) => r._id === ID.pasta)
      ?.ingredients.push({ _id: 'free', amount: 2, unit: 'kg', nameSnapshot: 'עגבנייה' })
    const table = buildShoppingListTable(computeEventPlan(input), input.products, t)
    const named = table.rows.filter((r) => r[1] === 'עגבנייה')
    expect(named.length).toBe(2)
    expect(named.map((r) => r[0])).toEqual(['general_group', 'line_status_unlinked'])
    expect(table.rows[table.rows.length - 1][0]).toBe('line_status_unlinked')
  })

  it('puts a deleted product in the deleted group after the unlinked one', () => {
    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    pasta?.ingredients.push({
      _id: 'gone',
      referenceId: 'gone',
      type: 'product',
      amount: 1,
      unit: 'kg',
      nameSnapshot: 'פלפל'
    })
    const table = buildShoppingListTable(computeEventPlan(input), input.products, t)
    expect(table.rows[table.rows.length - 1][0]).toBe('line_status_deleted')
  })

  it('notes a row that could not be converted', () => {
    const input = buildFixtureInput()
    input.recipes
      .find((r) => r._id === ID.pasta)
      ?.ingredients.push({
        _id: 'u',
        referenceId: ID.tomato,
        type: 'product',
        amount: 3,
        unit: 'unit',
        nameSnapshot: 'עגבנייה'
      })
    const table = buildShoppingListTable(computeEventPlan(input), input.products, t)
    const bad = table.rows.find((r) => r[6] === 'line_status_no_conversion')
    expect(bad?.[1]).toBe('עגבנייה')
    expect(bad?.[5]).toBe('')
  })

  it('names the prep of a cycle in the notes and still returns a table', () => {
    const x = makeRecipe({ _id: 'x', nameHebrew: 'X', ingredients: [recipeIng('y', 100, 'gram', 'Y')] })
    const y = makeRecipe({ _id: 'y', nameHebrew: 'Y', ingredients: [recipeIng('x', 100, 'gram', 'X')] })
    const event = makeEvent([{ recipeId: 'x', derivedPortions: 1, recipeType: 'preparation' }])
    const table = buildShoppingListTable(computeEventPlan(makeInput(event, [], [x, y])), [], (k) =>
      k === 'engine_error_cycle' ? 'הכנה מעגלית: {name}' : k
    )
    expect(table.notes.some((n) => n === 'הכנה מעגלית: X' || n === 'הכנה מעגלית: Y')).toBeTrue()
    expect(table.totalRow?.[6]).toBe('partial_total')
  })
})

describe('buildShoppingListTable without money (plan 917, F-096)', () => {
  const line = (name: string, buyQty: number, lineCost: number): RawLine => ({
    productId: null,
    name,
    unit: 'kg',
    netQty: buyQty,
    buyQty,
    supplierId: null,
    recipeSupplierId: null,
    movedFrom: null,
    lineCost,
    dishIds: [],
    status: 'unlinked'
  })
  const plan: EventPlan = {
    rawLines: [line('שמנת מתוקה', 45, 742.5), line('חזה עוף', 90, 3960), line('כתף בקר', 110, 6930)],
    prepLines: [],
    dishCosts: [],
    eventFoodCost: 15609,
    partial: true,
    missing: [],
    errors: []
  }
  const MONEY = [742.5, 3960, 6930, 15609]

  it('for staff: no line-total column, no total row and none of the amounts', () => {
    const table = buildShoppingListTable(plan, [], t, { withoutMoney: true })
    expect(table.headerRow).not.toContain('סה״כ שורה')
    expect(table.headerRow.length).toBe(6)
    expect(table.rows.every((r) => r.length === 6)).toBeTrue()
    expect(table.totalRow).toBeNull()
    const cells = table.rows.flat()
    for (const amount of MONEY) expect(cells).not.toContain(amount)
    expect(cells).not.toContain('partial_total')
    expect(table.rows.map((r) => r[1])).toEqual(['חזה עוף', 'כתף בקר', 'שמנת מתוקה'])
    expect(table.rows.map((r) => r[2])).toEqual([90, 110, 45])
  })

  it('for the owner: the line totals and the total row stay', () => {
    const table = buildShoppingListTable(plan, [], t)
    expect(table.headerRow).toContain('סה״כ שורה')
    expect(table.rows.map((r) => r[5])).toEqual([3960, 6930, 742.5])
    expect(table.totalRow?.[5]).toBe(15609)
  })
})

describe('pack words of the shopping sheet and trip (plan 930)', () => {
  const dict: Record<string, string> = { crate: 'ארגז', kg: 'ק"ג' }
  const td = (key: string): string => dict[key] ?? key
  const build = (options: { unitSymbol: string; conversionRate: number; uom: string }[]) => {
    const input = buildFixtureInput()
    const tomato = input.products.find((p) => p._id === ID.tomato)
    if (tomato) tomato.purchaseOptions = options
    return { input, plan: computeEventPlan(input) }
  }

  it('writes the translated Hebrew name of the pack in the sheet and the trip', () => {
    const { input, plan } = build([{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg' }])
    const table = buildShoppingListTable(plan, input.products, td)
    expect(table.rows.find((r) => r[1] === 'עגבנייה')?.[4]).toBe('2 ארגז')
    const trip = buildShoppingTrip(plan, input.products, new Map(), undefined, td)
    const tomatoLine = trip.groups.flatMap((g) => g.lines).find((l) => l.name === 'עגבנייה')
    expect(tomatoLine?.purchaseText).toBe('2 ארגז')
  })

  it('falls back to the fixed word list when the dictionary has no word', () => {
    const { input, plan } = build([{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg' }])
    const table = buildShoppingListTable(plan, input.products, (k) => k)
    expect(table.rows.find((r) => r[1] === 'עגבנייה')?.[3]).toBe('ק"ג')
    expect(table.rows.find((r) => r[1] === 'עגבנייה')?.[4]).toBe('2 crate')
  })

  it('never shows a spoon or a gram option as the pack', () => {
    const { input, plan } = build([{ unitSymbol: 'tablespoon', conversionRate: 0.015, uom: 'kg' }])
    plan.rawLines.forEach((l) => (l.purchase = { unit: 'tablespoon', count: 3 }))
    const table = buildShoppingListTable(plan, input.products, td)
    expect(table.rows.every((r) => r[4] === '')).toBeTrue()
    const trip = buildShoppingTrip(plan, input.products, new Map(), undefined, td)
    expect(trip.groups.flatMap((g) => g.lines).every((l) => l.purchaseText === '')).toBeTrue()
  })
})

describe('buildShoppingTrip', () => {
  const stamp = { at: 1, by: 'u', byName: 'n' }
  const suppliers = new Map<string, Supplier>([
    [ID.supplierA, { _id: ID.supplierA, nameHebrew: 'ספק א', deliveryDays: [], minOrderMov: 0, leadTimeDays: 1 }],
    [ID.supplierB, { _id: ID.supplierB, nameHebrew: 'ירקן', deliveryDays: [], minOrderMov: 0, leadTimeDays: 1 }]
  ])
  const build = (shopping?: EventShopping, mutate?: (i: ReturnType<typeof buildFixtureInput>) => void) => {
    const input = buildFixtureInput()
    mutate?.(input)
    const plan = computeEventPlan(input)
    return { plan, input, trip: buildShoppingTrip(plan, input.products, suppliers, shopping, t) }
  }

  it('groups the lines by the product first category, as the Excel table does', () => {
    const { plan, input, trip } = build(undefined, (i) => {
      const lemon = i.products.find((p) => p._id === ID.lemon)
      if (lemon) lemon.categories = ['vegetables']
    })
    expect(trip.groups.map((g) => g.title)).toEqual(['general_group', 'vegetables'])
    expect(trip.total).toBe(plan.rawLines.length)
    const byId = new Map(input.products.map((p) => [p._id, p]))
    for (const line of plan.rawLines) {
      const label = shoppingGroupOf(line, byId, t).label
      expect(trip.groups.find((g) => g.title === label)?.lines.some((l) => l.name === line.name)).toBeTrue()
    }
  })

  it('lists a product with no supplier with no supplier name', () => {
    const { trip } = build()
    const all = trip.groups.flatMap((g) => g.lines)
    expect(all.some((l) => l.supplierName === null)).toBeTrue()
    expect(all.some((l) => l.supplierName === 'ירקן' || l.supplierName === 'ספק א')).toBeTrue()
  })

  it('lists an unlinked ingredient in the last group, keyed by name and unit', () => {
    const { trip } = build(undefined, (i) => {
      i.recipes
        .find((r) => r._id === ID.pasta)
        ?.ingredients.push({ _id: 'free', amount: 2, unit: 'kg', nameSnapshot: 'חריף' })
    })
    const last = trip.groups[trip.groups.length - 1]
    expect(last.title).toBe('line_status_unlinked')
    expect(last.lines[0].key).toBe('n:חריף|kg')
  })

  it('puts ticked lines at the bottom of their group and counts the progress', () => {
    const { trip: plain } = build()
    const first = plain.groups[0].lines[0]
    const { trip } = build({ taken: [{ key: first.key, ...stamp }] })
    const group = trip.groups[0]
    expect(group.lines[group.lines.length - 1].key).toBe(first.key)
    expect(group.lines[group.lines.length - 1].taken).toBeTrue()
    expect(trip.done).toBe(1)
    expect(group.done).toBe(1)
  })

  it('shows manual items as their own last group, counted in the progress', () => {
    const { plan, trip } = build({
      extras: [{ id: 'a1', name: 'לימונים', qtyText: '2 ק"ג', ...stamp }],
      taken: [{ key: 'x:a1', ...stamp }]
    })
    const last = trip.groups[trip.groups.length - 1]
    expect(last.title).toBe('shopping_trip_extras')
    expect(last.lines).toEqual([
      {
        key: 'x:a1',
        name: 'לימונים',
        qtyText: '2 ק"ג',
        purchaseText: '',
        supplierName: null,
        taken: true,
        extraId: 'a1'
      }
    ])
    expect(trip.total).toBe(plan.rawLines.length + 1)
    expect(trip.done).toBe(1)
  })

  it('uses p:<productId> for a linked line and ignores a tick that matches no line', () => {
    const { trip } = build({ taken: [{ key: 'p:gone', ...stamp }] })
    expect(trip.groups.flatMap((g) => g.lines).some((l) => l.key === `p:${ID.tomato}`)).toBeTrue()
    expect(trip.done).toBe(0)
  })
})
