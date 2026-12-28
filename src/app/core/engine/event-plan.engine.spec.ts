import { computeEventPlan } from './event-plan.engine'
import type { EventPlanInput, RawLine } from './event-plan.types'
import { formatQty } from './rounding'
import {
  FIXTURE_IDS as ID,
  buildFixtureInput,
  makeEvent,
  makeInput,
  makeProduct,
  makeRecipe,
  productIng,
  recipeIng
} from './testing/event-plan.fixture'

const line = (lines: RawLine[], productId: string): RawLine[] => lines.filter((l) => l.productId === productId)

describe('computeEventPlan', () => {
  describe('04.1 fixture', () => {
    const plan = computeEventPlan(buildFixtureInput())

    it('merges tomato from both dishes into one line with waste applied', () => {
      const tomato = line(plan.rawLines, ID.tomato)
      expect(tomato.length).toBe(1)
      expect(tomato[0].status).toBe('ok')
      expect(tomato[0].unit).toBe('kg')
      expect(tomato[0].netQty).toBeCloseTo(15, 9)
      expect(tomato[0].buyQty).toBeCloseTo(18.75, 9)
      expect(tomato[0].dishIds.sort()).toEqual([ID.pasta, ID.salad].sort())
    })

    it('expands the prep into oil and lemon, with no raw line for the prep itself', () => {
      expect(line(plan.rawLines, ID.oliveOil)[0].netQty).toBeCloseTo(1.6, 9)
      expect(line(plan.rawLines, ID.lemon)[0].netQty).toBeCloseTo(0.4, 9)
      expect(plan.rawLines.some((l) => l.name === 'רוטב')).toBeFalse()
      expect(plan.rawLines.length).toBe(3)
    })

    it('returns one prep line for the sauce, owned by the salad', () => {
      expect(plan.prepLines.length).toBe(1)
      const p = plan.prepLines[0]
      expect(p.prepId).toBe(ID.sauce)
      expect(p.name).toBe('רוטב')
      expect(p.qty).toBeCloseTo(2, 9)
      expect(p.unit).toBe('kg')
      expect(p.dishId).toBe(ID.salad)
      expect(p.source).toBe('prep')
      expect(p.station).toBe('')
    })

    it('chooses the cheaper supplier and prices each line', () => {
      const tomato = line(plan.rawLines, ID.tomato)[0]
      expect(tomato.supplierId).toBe(ID.supplierB)
      expect(tomato.lineCost).toBeCloseTo(93.75, 9)
      const oil = line(plan.rawLines, ID.oliveOil)[0]
      expect(oil.supplierId).toBe(ID.supplierB)
      expect(oil.lineCost).toBeCloseTo(64, 9)
    })

    it('leaves the unpriced lemon without a cost and marks the plan partial', () => {
      const lemon = line(plan.rawLines, ID.lemon)[0]
      expect(lemon.lineCost).toBeNull()
      expect(lemon.supplierId).toBeNull()
      expect(plan.partial).toBeTrue()
      expect(plan.missing.length).toBe(1)
      expect(plan.missing[0]).toEqual(
        jasmine.objectContaining({ kind: 'unpriced', name: 'לימון', recipeIds: [ID.sauce] })
      )
      expect(plan.missing[0].productId).toBe(ID.lemon)
      expect(plan.errors).toEqual([])
    })

    it('costs each dish and the event', () => {
      const salad = plan.dishCosts.find((d) => d.recipeId === ID.salad)
      const pasta = plan.dishCosts.find((d) => d.recipeId === ID.pasta)
      expect(salad?.cost).toBeCloseTo(95.25, 9)
      expect(salad?.partial).toBeTrue()
      expect(pasta?.cost).toBeCloseTo(62.5, 9)
      expect(pasta?.partial).toBeFalse()
      expect(plan.eventFoodCost).toBeCloseTo(157.75, 9)
      expect(plan.eventFoodCost).toBe(plan.dishCosts.reduce((s, d) => s + d.cost, 0))
      const lineSum = plan.rawLines.reduce((s, l) => s + (l.lineCost ?? 0), 0)
      expect(lineSum).toBeCloseTo(plan.eventFoodCost, 9)
    })

    it('does not mutate its input', () => {
      const input = buildFixtureInput()
      const before = JSON.stringify([input.event, input.products, input.recipes])
      computeEventPlan(input)
      expect(JSON.stringify([input.event, input.products, input.recipes])).toBe(before)
    })
  })

  it('stops on a cycle between two preps and flags the plan', () => {
    const x = makeRecipe({ _id: 'x', nameHebrew: 'X', ingredients: [recipeIng('y', 100, 'gram', 'Y')] })
    const y = makeRecipe({ _id: 'y', nameHebrew: 'Y', ingredients: [recipeIng('x', 100, 'gram', 'X')] })
    const event = makeEvent([{ recipeId: 'x', derivedPortions: 1, recipeType: 'preparation' }])
    const plan = computeEventPlan(makeInput(event, [], [x, y]))
    expect(plan.errors.some((e) => e.kind === 'cycle' && (e.name === 'X' || e.name === 'Y'))).toBeTrue()
    expect(plan.partial).toBeTrue()
  })

  it('puts a unit it cannot convert on its own no_conversion line', () => {
    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    pasta?.ingredients.push(productIng(ID.tomato, 3, 'unit', 'עגבנייה'))
    const plan = computeEventPlan(input)
    const tomato = line(plan.rawLines, ID.tomato)
    expect(tomato.length).toBe(2)
    const ok = tomato.find((l) => l.status === 'ok')
    const bad = tomato.find((l) => l.status === 'no_conversion')
    expect(ok?.unit).toBe('kg')
    expect(bad?.unit).toBe('unit')
    expect(bad?.lineCost).toBeNull()
    expect(plan.partial).toBeTrue()
  })

  it('flags an ingredient whose product was deleted', () => {
    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    pasta?.ingredients.push(productIng('gone', 1, 'kg', 'פלפל'))
    const plan = computeEventPlan(input)
    const deleted = plan.rawLines.find((l) => l.status === 'deleted')
    expect(deleted?.name).toBe('פלפל')
    expect(deleted?.lineCost).toBeNull()
    expect(plan.missing.some((m) => m.kind === 'deleted' && m.name === 'פלפל')).toBeTrue()
    expect(plan.dishCosts.find((d) => d.recipeId === ID.pasta)?.partial).toBeTrue()
  })

  it('an unlinked menu item adds no cost and no deleted entry (plan 614)', () => {
    const base = computeEventPlan(buildFixtureInput())
    const input = buildFixtureInput()
    input.event.sections[0].items.push({
      recipeId: '',
      recipeType: 'dish',
      derivedPortions: 0,
      unlinkedName: 'קרפצ׳יו'
    })
    const plan = computeEventPlan(input)
    expect(plan.missing.some((m) => m.kind === 'deleted')).toBeFalse()
    expect(plan.dishCosts.length).toBe(base.dishCosts.length)
    expect(plan.rawLines.length).toBe(base.rawLines.length)
  })

  it('keeps a free-text row apart from the linked product of the same name', () => {
    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    pasta?.ingredients.push({ _id: 'free', amount: 2, unit: 'kg', nameSnapshot: 'עגבנייה' })
    const plan = computeEventPlan(input)
    const tomatoNamed = plan.rawLines.filter((l) => l.name === 'עגבנייה')
    expect(tomatoNamed.length).toBe(2)
    const free = tomatoNamed.find((l) => l.status === 'unlinked')
    expect(free?.productId).toBeNull()
    expect(free?.unit).toBe('kg')
    expect(free?.lineCost).toBeNull()
    expect(plan.missing.some((m) => m.kind === 'unlinked' && m.name === 'עגבנייה')).toBeTrue()
  })

  it('buys exactly the net quantity when the waste factor is 0 or missing', () => {
    for (const yieldFactor of [0, undefined]) {
      const input = buildFixtureInput()
      const tomato = input.products.find((p) => p._id === ID.tomato)
      if (tomato) tomato.yieldFactor = yieldFactor as number
      const l = line(computeEventPlan(input).rawLines, ID.tomato)[0]
      expect(l.buyQty).toBe(l.netQty)
    }
  })

  it('reports crates for a product with a purchase unit and counts a crate as 10 kg', () => {
    const plan = computeEventPlan(buildFixtureInput())
    const tomato = line(plan.rawLines, ID.tomato)[0]
    expect(tomato.purchase?.unit).toBe('ארגז')
    expect(tomato.purchase?.count).toBeCloseTo(1.875, 9)
    expect(formatQty(tomato.purchase?.count ?? 0, 'ארגז')).toEqual({ qty: 2, unit: 'ארגז' })

    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    if (pasta) pasta.ingredients = [{ ...productIng(ID.tomato, 1, 'ארגז', 'עגבנייה'), supplierId: ID.supplierB }]
    const crate = computeEventPlan(input)
    // 50 portions / 5 = factor 10 → 10 crates = 100 kg; plus 5 kg from the salad
    expect(line(crate.rawLines, ID.tomato)[0].netQty).toBeCloseTo(105, 9)
  })

  it('reports no_yield for a prep with yield 0 and adds none of its ingredients', () => {
    const input = buildFixtureInput()
    const sauce = input.recipes.find((r) => r._id === ID.sauce)
    if (sauce) sauce.yieldAmount = 0
    const plan = computeEventPlan(input)
    expect(plan.errors).toContain({ kind: 'no_yield', name: 'רוטב' })
    expect(line(plan.rawLines, ID.oliveOil).length).toBe(0)
    expect(line(plan.rawLines, ID.lemon).length).toBe(0)
    expect(plan.prepLines.length).toBe(0)
    expect(plan.partial).toBeTrue()
  })

  it('reports no_yield for a dish with yield 0 instead of dividing by 1', () => {
    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    if (pasta) pasta.yieldAmount = 0
    const plan = computeEventPlan(input)
    expect(plan.errors).toContain({ kind: 'no_yield', name: 'פסטה' })
    expect(line(plan.rawLines, ID.tomato)[0].netQty).toBeCloseTo(5, 9)
    expect(plan.dishCosts.find((d) => d.recipeId === ID.pasta)?.partial).toBeTrue()
  })

  it('reports no_ingredients for a dish without ingredients and adds nothing for it', () => {
    const input = buildFixtureInput()
    const pasta = input.recipes.find((r) => r._id === ID.pasta)
    if (pasta) pasta.ingredients = []
    const plan = computeEventPlan(input)
    expect(plan.errors).toContain({ kind: 'no_ingredients', name: 'פסטה' })
    expect(line(plan.rawLines, ID.tomato)[0].netQty).toBeCloseTo(5, 9)
    expect(plan.dishCosts.find((d) => d.recipeId === ID.pasta)?.cost).toBe(0)
  })

  it('falls back to a purchase-option price converted to the base unit, with no supplier', () => {
    const input = buildFixtureInput()
    const lemon = input.products.find((p) => p._id === ID.lemon)
    if (lemon) lemon.purchaseOptions = [{ unitSymbol: 'ארגז', conversionRate: 10, uom: 'kg', priceOverride: 50 }]
    const plan = computeEventPlan(input)
    const l = line(plan.rawLines, ID.lemon)[0]
    expect(l.supplierId).toBeNull()
    expect(l.lineCost).toBeCloseTo(0.4 * 5, 9)
    expect(plan.partial).toBeFalse()
    expect(plan.missing).toEqual([])
  })

  it('scales a dish item by whole portions but a prep item by its own quantity', () => {
    const tomato = makeProduct({ _id: 't', nameHebrew: 'עגבנייה', baseUnit: 'kg' })
    const dish = makeRecipe({
      _id: 'd',
      nameHebrew: 'מנה',
      recipeType: 'dish',
      yieldAmount: 1,
      yieldUnit: 'portion',
      ingredients: [productIng('t', 1, 'kg')]
    })
    const prep = makeRecipe({
      _id: 'p',
      nameHebrew: 'הכנה',
      yieldAmount: 1,
      yieldUnit: 'kg',
      ingredients: [productIng('t', 1, 'kg')]
    })
    const net = (portions: number, recipeId: string, recipeType: 'dish' | 'preparation'): number =>
      line(
        computeEventPlan(
          makeInput(makeEvent([{ recipeId, derivedPortions: portions, recipeType }]), [tomato], [dish, prep])
        ).rawLines,
        't'
      )[0].netQty
    expect(net(126.0000001, 'd', 'dish')).toBe(126)
    expect(net(126.4, 'd', 'dish')).toBe(127)
    expect(net(5.5, 'p', 'preparation')).toBe(5.5)
  })

  it('lists a prep menu item once for itself and a dish mise row with its category and station', () => {
    const tomato = makeProduct({ _id: 't', nameHebrew: 'עגבנייה', baseUnit: 'kg' })
    const dish = makeRecipe({
      _id: 'd',
      nameHebrew: 'מנה',
      recipeType: 'dish',
      yieldAmount: 10,
      yieldUnit: 'portion',
      defaultStation: ' גריל ',
      ingredients: [productIng('t', 1, 'kg')],
      prepItems: [{ preparationName: 'חיתוך', categoryName: 'ירקות', quantity: 2, unit: 'kg' }],
      prepCategories: [
        {
          categoryName: 'ירקות',
          items: [
            { itemName: 'חיתוך', unit: 'kg', quantity: 2 },
            { itemName: 'קילוף', unit: 'unit', quantity: 1 }
          ]
        }
      ]
    })
    const plan = computeEventPlan(makeInput(makeEvent([{ recipeId: 'd', derivedPortions: 100 }]), [tomato], [dish]))
    expect(plan.prepLines.map((p) => p.prepId)).toEqual(['mise:חיתוך', 'mise:קילוף'])
    expect(plan.prepLines[0]).toEqual(
      jasmine.objectContaining({ qty: 20, unit: 'kg', category: 'ירקות', source: 'mise', station: 'גריל', dishId: 'd' })
    )
  })

  it('reports a deleted menu item instead of throwing', () => {
    const input: EventPlanInput = makeInput(makeEvent([{ recipeId: 'nope', derivedPortions: 5 }]), [], [])
    const plan = computeEventPlan(input)
    expect(plan.missing[0]).toEqual(jasmine.objectContaining({ kind: 'deleted', recipeIds: ['nope'] }))
    expect(plan.dishCosts.length).toBe(1)
    expect(plan.partial).toBeTrue()
  })
})

describe('computeEventPlan supplier choice and moves (plan 536)', () => {
  const onion = () =>
    makeProduct({
      _id: 'onion',
      nameHebrew: 'בצל',
      baseUnit: 'kg',
      sources: [
        { supplierId: 'david', price: 4, addedAt: 0 },
        { supplierId: 'grocery', price: 5, addedAt: 0 },
        { supplierId: 'shuk', price: 6, addedAt: 0 }
      ]
    })
  const soup = makeRecipe({
    _id: 'soup',
    nameHebrew: 'מרק',
    recipeType: 'dish',
    ingredients: [{ ...productIng('onion', 2, 'kg', 'בצל'), supplierId: 'shuk' }]
  })
  const salad = makeRecipe({
    _id: 'salad',
    nameHebrew: 'סלט',
    recipeType: 'dish',
    ingredients: [productIng('onion', 1, 'kg', 'בצל')]
  })
  const plan = (
    event = makeEvent([
      { recipeId: 'soup', derivedPortions: 1 },
      { recipeId: 'salad', derivedPortions: 1 }
    ])
  ) => computeEventPlan(makeInput(event, [onion()], [soup, salad]))

  it('two recipes on two suppliers give two lines', () => {
    const lines = plan().rawLines
    expect(lines.length).toBe(2)
    expect(lines.find((l) => l.supplierId === 'shuk')?.buyQty).toBe(2)
    expect(lines.find((l) => l.supplierId === 'david')?.buyQty).toBe(1)
    expect(lines.every((l) => l.movedFrom === null)).toBeTrue()
  })

  it('a move puts the item on the target supplier and costs its price', () => {
    const event = {
      ...makeEvent([{ recipeId: 'soup', derivedPortions: 1 }]),
      supplierMoves: [{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }]
    }
    const p = computeEventPlan(makeInput(event, [onion()], [soup]))
    expect(p.rawLines.length).toBe(1)
    expect(p.rawLines[0]).toEqual(
      jasmine.objectContaining({ supplierId: 'david', recipeSupplierId: 'shuk', movedFrom: 'shuk', lineCost: 8 })
    )
    expect(p.eventFoodCost).toBe(8)
    expect(p.dishCosts[0].cost).toBe(8)
  })

  it('a move whose target lost its price is ignored', () => {
    const product = onion()
    product.sources = product.sources.map((s) => (s.supplierId === 'david' ? { ...s, price: 0 } : s))
    const event = {
      ...makeEvent([{ recipeId: 'soup', derivedPortions: 1 }]),
      supplierMoves: [{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }]
    }
    const p = computeEventPlan(makeInput(event, [product], [soup]))
    expect(p.rawLines[0]).toEqual(jasmine.objectContaining({ supplierId: 'shuk', movedFrom: null, lineCost: 12 }))
  })

  it('a move whose from-supplier no longer matches the recipe is ignored', () => {
    const event = {
      ...makeEvent([{ recipeId: 'soup', derivedPortions: 1 }]),
      supplierMoves: [{ productId: 'onion', fromSupplierId: 'grocery', toSupplierId: 'david' }]
    }
    const p = computeEventPlan(makeInput(event, [onion()], [soup]))
    expect(p.rawLines[0].supplierId).toBe('shuk')
  })

  describe('the plan price choice (plan 805)', () => {
    const saladOnly = (supplierMoves?: { productId: string; fromSupplierId: string; toSupplierId: string }[]) =>
      computeEventPlan(
        makeInput(
          { ...makeEvent([{ recipeId: 'salad', derivedPortions: 1 }]), ...(supplierMoves ? { supplierMoves } : {}) },
          [onion()],
          [salad]
        )
      )

    it('no supplier chosen: costed at the average (5), ordered from the cheapest', () => {
      const line = saladOnly().rawLines[0]
      expect(line.lineCost).toBe(5)
      expect(line.supplierId).toBe('david')
    })

    it('a supplier chosen in the recipe is costed at its price', () => {
      expect(plan(makeEvent([{ recipeId: 'soup', derivedPortions: 1 }])).rawLines[0].lineCost).toBe(12)
    })

    it('an event choice of a supplier costs that supplier price', () => {
      const p = saladOnly([{ productId: 'onion', fromSupplierId: 'average', toSupplierId: 'shuk' }])
      expect(p.rawLines[0]).toEqual(jasmine.objectContaining({ supplierId: 'shuk', lineCost: 6, movedFrom: null }))
      expect(p.eventFoodCost).toBe(6)
    })

    it('a stored average choice from 811 now orders at the cheapest supplier price (plan 815)', () => {
      const event = {
        ...makeEvent([{ recipeId: 'soup', derivedPortions: 1 }]),
        supplierMoves: [{ productId: 'onion', fromSupplierId: 'average', toSupplierId: 'average' }]
      }
      const line = computeEventPlan(makeInput(event, [onion()], [soup])).rawLines[0]
      expect(line.lineCost).toBe(8)
      expect(line.supplierId).toBe('david')
    })

    it('an event choice whose supplier lost its price is ignored (back to the average)', () => {
      const product = onion()
      product.sources = product.sources.map((s) => (s.supplierId === 'shuk' ? { ...s, price: 0 } : s))
      const event = {
        ...makeEvent([{ recipeId: 'salad', derivedPortions: 1 }]),
        supplierMoves: [{ productId: 'onion', fromSupplierId: 'average', toSupplierId: 'shuk' }]
      }
      expect(computeEventPlan(makeInput(event, [product], [salad])).rawLines[0].lineCost).toBe(4.5)
    })
  })

  it('a price choice wins over a move that no longer fits, and a chosen supplier is not marked automatic', () => {
    const event = {
      ...makeEvent([{ recipeId: 'salad', derivedPortions: 1 }]),
      supplierMoves: [
        { productId: 'onion', fromSupplierId: 'gone', toSupplierId: 'grocery' },
        { productId: 'onion', fromSupplierId: 'average', toSupplierId: 'shuk' }
      ]
    }
    const [line] = computeEventPlan(makeInput(event, [onion()], [salad])).rawLines
    expect(line.supplierId).toBe('shuk')
    expect(line.isAutoSupplier).toBeUndefined()
    expect(plan(makeEvent([{ recipeId: 'salad', derivedPortions: 1 }])).rawLines[0].isAutoSupplier).toBeTrue()
  })

  it('an unpicked item keeps a move saved from the supplier that is cheapest per kg, and only that one', () => {
    const at = (fromSupplierId: string, dishes: string[]) => ({
      ...makeEvent(dishes.map((recipeId) => ({ recipeId, derivedPortions: 1 }))),
      supplierMoves: [{ productId: 'onion', fromSupplierId, toSupplierId: 'grocery' }]
    })
    // Saved before moves of unpicked items had their own key: david was the automatic supplier
    const saved = plan(at('david', ['salad']))
    expect(saved.rawLines[0]).toEqual(
      jasmine.objectContaining({ supplierId: 'grocery', movedFrom: 'david', moveKeys: ['david'], lineCost: 5 })
    )
    expect(saved.eventFoodCost).toBe(5)
    // Left by a dish that picked shuk: never the automatic supplier
    expect(plan(at('shuk', ['salad'])).rawLines[0]).toEqual(
      jasmine.objectContaining({ supplierId: 'david', movedFrom: null })
    )
    // A dish picks david now, so the move is that dish's
    const pickDavid = { ...soup, ingredients: [{ ...productIng('onion', 2, 'kg', 'בצל'), supplierId: 'david' }] }
    const both = computeEventPlan(makeInput(at('david', ['soup', 'salad']), [onion()], [pickDavid, salad]))
    expect(both.rawLines.map((l) => [l.supplierId, l.buyQty])).toEqual([
      ['grocery', 2],
      ['david', 1]
    ])
  })

  it('joining a picked and an unpicked line of one supplier keeps each dish cost', () => {
    const pickDavid = { ...soup, ingredients: [{ ...productIng('onion', 2, 'kg', 'בצל'), supplierId: 'david' }] }
    const p = computeEventPlan(
      makeInput(
        makeEvent([
          { recipeId: 'soup', derivedPortions: 1 },
          { recipeId: 'salad', derivedPortions: 1 }
        ]),
        [onion()],
        [pickDavid, salad]
      )
    )
    expect(p.rawLines.length).toBe(1)
    // 2 kg at david's 4 + 1 kg at the average 5
    expect(p.dishCosts.map((d) => d.cost)).toEqual([8, 5])
    expect(p.rawLines[0]).toEqual(jasmine.objectContaining({ supplierId: 'david', buyQty: 3, lineCost: 13 }))
  })

  it('a prep sub-recipe line keeps its own supplier', () => {
    const prep = makeRecipe({
      _id: 'prep',
      nameHebrew: 'בסיס',
      yieldAmount: 1,
      yieldUnit: 'kg',
      ingredients: [{ ...productIng('onion', 3, 'kg', 'בצל'), supplierId: 'grocery' }]
    })
    const dish = makeRecipe({
      _id: 'd',
      nameHebrew: 'מנה',
      recipeType: 'dish',
      ingredients: [recipeIng('prep', 1, 'kg', 'בסיס')]
    })
    const p = computeEventPlan(makeInput(makeEvent([{ recipeId: 'd', derivedPortions: 1 }]), [onion()], [prep, dish]))
    expect(p.rawLines[0]).toEqual(jasmine.objectContaining({ supplierId: 'grocery', lineCost: 15 }))
  })
})

describe('computeEventPlan with hidden prices (plan 1028)', () => {
  const onion = makeProduct({
    _id: 'onion',
    nameHebrew: 'בצל',
    baseUnit: 'kg',
    // Cheapest first: the order in which the server sends them to staff.
    sources: [
      { supplierId: 'david', price: 4, addedAt: 0 },
      { supplierId: 'grocery', price: 5, addedAt: 0 },
      { supplierId: 'shuk', price: 6, addedAt: 0 }
    ]
  })
  const hidden = {
    ...onion,
    sources: onion.sources.map(({ price: _price, ...rest }) => rest as (typeof onion.sources)[number])
  }
  const soup = makeRecipe({
    _id: 'soup',
    nameHebrew: 'מרק',
    recipeType: 'dish',
    ingredients: [{ ...productIng('onion', 2, 'kg', 'בצל'), supplierId: 'shuk' }]
  })
  const salad = makeRecipe({
    _id: 'salad',
    nameHebrew: 'סלט',
    recipeType: 'dish',
    ingredients: [productIng('onion', 1, 'kg', 'בצל')]
  })
  type Moves = { productId: string; fromSupplierId: string; toSupplierId: string }[]
  const linesOf = (product: typeof onion, supplierMoves: Moves) =>
    computeEventPlan(
      makeInput(
        {
          ...makeEvent([
            { recipeId: 'soup', derivedPortions: 1 },
            { recipeId: 'salad', derivedPortions: 1 }
          ]),
          supplierMoves
        },
        [product],
        [soup, salad]
      )
    ).rawLines.map((l) => ({ supplierId: l.supplierId, movedFrom: l.movedFrom, buyQty: l.buyQty, cost: l.lineCost }))

  const cases: [string, Moves][] = [
    ['no move', []],
    ['a move', [{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'grocery' }]],
    ['a price choice', [{ productId: 'onion', fromSupplierId: 'average', toSupplierId: 'grocery' }]],
    ['a stored average choice', [{ productId: 'onion', fromSupplierId: 'average', toSupplierId: 'average' }]]
  ]

  for (const [name, moves] of cases) {
    it(`sends each line to the same supplier as the plan with prices: ${name}`, () => {
      const priced = linesOf(onion, moves)
      const staff = linesOf(hidden, moves)
      expect(staff).toEqual(priced.map((l) => ({ ...l, cost: null })))
    })
  }
})

describe('computeEventPlan purchase unit choice (plan 930)', () => {
  type Options = NonNullable<ReturnType<typeof makeProduct>['purchaseOptions']>
  const planFor = (options: Options, base: string, amount: number, unit: string) => {
    const product = makeProduct({ _id: 'x', nameHebrew: 'מוצר', baseUnit: base, purchaseOptions: options })
    const dish = makeRecipe({
      _id: 'd',
      nameHebrew: 'מנה',
      recipeType: 'dish',
      yieldAmount: 1,
      yieldUnit: 'portion',
      ingredients: [productIng('x', amount, unit)]
    })
    return computeEventPlan(makeInput(makeEvent([{ recipeId: 'd', derivedPortions: 1 }]), [product], [dish]))
  }

  it('skips a tablespoon and takes the 16-liter tin as the purchase unit', () => {
    const plan = planFor(
      [
        { unitSymbol: 'tablespoon', conversionRate: 0.015, uom: 'liter' },
        { unitSymbol: 'פח', conversionRate: 16, uom: 'liter' }
      ],
      'liter',
      8,
      'liter'
    )
    expect(plan.rawLines[0].purchase?.unit).toBe('פח')
    expect(plan.rawLines[0].purchase?.count).toBeCloseTo(0.5, 9)
  })

  it('has no purchase unit when the only option is a tablespoon', () => {
    const plan = planFor([{ unitSymbol: 'tablespoon', conversionRate: 0.015, uom: 'liter' }], 'liter', 8, 'liter')
    expect(plan.rawLines[0].purchase).toBeUndefined()
  })

  it('gives eggs the tray, not a starter gram option', () => {
    const plan = planFor(
      [
        { unitSymbol: 'gram', conversionRate: 60, uom: 'unit' },
        { unitSymbol: 'מגש', conversionRate: 30, uom: 'unit' }
      ],
      'unit',
      60,
      'unit'
    )
    expect(plan.rawLines[0].purchase?.unit).toBe('מגש')
    expect(plan.rawLines[0].purchase?.count).toBeCloseTo(2, 9)
  })
})

describe('computeEventPlan ingredientLines (plan 942, the wedding of F-086)', () => {
  const gram = (id: string) => makeProduct({ _id: id, nameHebrew: id, baseUnit: 'gram' })
  const products = [
    gram('tomato'),
    gram('onion'),
    makeProduct({ _id: 'oil', nameHebrew: 'oil', baseUnit: 'ml' }),
    gram('salt')
  ]
  const salad = makeRecipe({
    _id: 'salad',
    nameHebrew: 'salad',
    recipeType: 'dish',
    yieldAmount: 4,
    yieldUnit: 'unit',
    ingredients: [
      productIng('tomato', 800, 'gram'),
      productIng('onion', 160, 'gram'),
      productIng('oil', 60, 'ml'),
      productIng('salt', 10, 'gram')
    ]
  })
  const sauce = makeRecipe({
    _id: 'sauce',
    nameHebrew: 'sauce',
    yieldAmount: 5,
    yieldUnit: 'kg',
    ingredients: [
      productIng('tomato', 6400, 'gram'),
      productIng('onion', 800, 'gram'),
      productIng('oil', 400, 'ml'),
      productIng('salt', 100, 'gram')
    ]
  })
  const chicken = makeRecipe({
    _id: 'chicken',
    nameHebrew: 'chicken',
    recipeType: 'dish',
    yieldAmount: 4,
    yieldUnit: 'unit',
    ingredients: [recipeIng('sauce', 0.5, 'kg')]
  })
  const event = makeEvent([
    { recipeId: 'salad', derivedPortions: 330 },
    { recipeId: 'chicken', derivedPortions: 330 }
  ])
  const plan = computeEventPlan(makeInput(event, products, [salad, sauce, chicken]))
  const of = (dishId: string) =>
    (plan.ingredientLines ?? [])
      .filter((l) => l.dishId === dishId)
      .map((l) => [l.productId, Math.round(l.qty * 1000) / 1000, l.unit, l.ownerId])

  it('keeps the salad products at factor 82.5', () => {
    expect(of('salad')).toEqual([
      ['tomato', 66000, 'gram', 'salad'],
      ['onion', 13200, 'gram', 'salad'],
      ['oil', 4950, 'ml', 'salad'],
      ['salt', 825, 'gram', 'salad']
    ])
  })

  it('keeps the sauce products at ×8.25, under the chicken dish and owned by the sauce', () => {
    expect(plan.prepLines.find((l) => l.prepId === 'sauce')?.qty).toBeCloseTo(41.25, 9)
    expect(of('chicken')).toEqual([
      ['tomato', 52800, 'gram', 'sauce'],
      ['onion', 6600, 'gram', 'sauce'],
      ['oil', 3300, 'ml', 'sauce'],
      ['salt', 825, 'gram', 'sauce']
    ])
  })

  it('leaves the order lines summed per product and the prep lines without products', () => {
    expect(line(plan.rawLines, 'tomato')[0].netQty).toBeCloseTo(118800, 6)
    expect(plan.rawLines.length).toBe(4)
    expect(plan.prepLines.length).toBe(1)
  })
})
