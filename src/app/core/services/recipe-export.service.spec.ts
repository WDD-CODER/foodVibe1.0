import { TestBed } from '@angular/core/testing'
import { computed, signal } from '@angular/core'
import type { CellValue, Workbook, Worksheet } from 'exceljs'

import { RecipeExportService } from './recipe-export.service'
import { KitchenStateService } from './kitchen-state.service'
import { ScalingService, type ScaledIngredientRow, type ScaledPrepRow } from './scaling.service'
import { RecipeCostService } from './recipe-cost.service'
import { TranslationService } from './translation.service'
import { UnitRegistryService } from './unit-registry.service'
import { PermissionService } from './permission.service'
import { Recipe } from '../models/recipe.model'
import { Product } from '../models/product.model'

/**
 * The dictionary words these exports read (plan 471); any other key comes back as itself, like the real service.
 * The two fallback categories get test-only words so the plan's "no Hebrew literal" grep stays clean.
 */
const HE: Record<string, string> = {
  recipe: 'מתכון',
  dry: 'יבש',
  general_group: 'קבוצה כללית',
  shopping_total: 'סה״כ',
  export_shopping_list: 'רשימת קניות',
  export_sheet_cooking_steps: 'שלבי הכנה',
  export_sheet_checklist: 'רשימת הכנות',
  export_category_preps: 'הכנות המתכון',
  export_full_recipe: 'המתכון המלא',
  export_total_cost: 'עלות כוללת',
  export_cost_per_portion: 'עלות למנה',
  export_total_prep_time: 'זמן הכנה כולל (דקות)',
  export_labor_time_min: "זמן עבודה (דק')",
  export_cooking_time_sec: "זמן בישול (שנ')"
}

const LATIN = /[A-Za-z]/

/** Gram-equivalent unit rates the supplier split converts a preparation's amount with (plan 897). */
const UNIT_RATES: Record<string, number> = { gram: 1, kg: 1000, unit: 1 }

function cell(ws: Worksheet, row: number, col: number): CellValue {
  return ws.getRow(row).getCell(col).value
}

function rowTexts(ws: Worksheet, row: number): string[] {
  const values = ws.getRow(row).values as CellValue[]
  return values.filter((v) => v !== undefined && v !== null).map((v) => String(v))
}

describe('RecipeExportService (plan 471: house style, Hebrew)', () => {
  let service: RecipeExportService
  let scalingSpy: jasmine.SpyObj<ScalingService>
  let costSpy: jasmine.SpyObj<RecipeCostService>
  const seesMoney = signal(true)
  const productsSignal = signal<Product[]>([])
  const recipesSignal = signal<Recipe[]>([])

  const flour: Product = {
    _id: 'p1',
    nameHebrew: 'קמח',
    baseUnit: 'gram',
    sources: [],
    purchaseOptions: [],
    categories: ['Dry'],
    yieldFactor: 1,
    allergens: [],
    minStockLevel: 0,
    expiryDaysDefault: 0
  }

  const recipe: Recipe = {
    _id: 'r1',
    nameHebrew: 'לחם',
    ingredients: [
      { _id: 'i1', referenceId: 'p1', type: 'product', amount: 100, unit: 'gram' },
      { _id: 'i2', referenceId: 'r9', type: 'recipe', amount: 1, unit: 'unit' }
    ],
    steps: [
      { order: 2, instruction: 'לאפות', laborTimeMinutes: 30 },
      { order: 1, instruction: 'ללוש', laborTimeMinutes: 10 },
      { order: 3, instruction: '  ', laborTimeMinutes: 0 }
    ],
    yieldAmount: 2,
    yieldUnit: 'unit',
    defaultStation: '',
    isApproved: false
  }

  const scaledRows: ScaledIngredientRow[] = [
    { name: 'קמח', amount: 200, unit: 'gram', availableUnits: [], referenceId: 'p1', type: 'product' },
    { name: 'שאור', amount: 2, unit: 'unit', availableUnits: [], referenceId: 'r9', type: 'recipe' }
  ]
  const prepRows: ScaledPrepRow[] = [{ name: 'בצק', amount: 2, unit: 'kg', categoryName: 'dry' }]

  beforeEach(() => {
    productsSignal.set([flour])
    recipesSignal.set([])
    scalingSpy = jasmine.createSpyObj('ScalingService', [
      'getScaleFactor',
      'getScaledIngredients',
      'getScaledPrepItems'
    ])
    scalingSpy.getScaleFactor.and.returnValue(2)
    scalingSpy.getScaledIngredients.and.returnValue(scaledRows)
    scalingSpy.getScaledPrepItems.and.returnValue(prepRows)
    seesMoney.set(true)
    costSpy = jasmine.createSpyObj('RecipeCostService', ['getCostForIngredient', 'computeRecipeCost'])
    costSpy.getCostForIngredient.and.returnValue(10)
    costSpy.computeRecipeCost.and.returnValue(20)
    const translation = { translate: (k: string | undefined) => HE[(k ?? '').trim().toLowerCase()] ?? k ?? '' }

    TestBed.configureTestingModule({
      providers: [
        RecipeExportService,
        {
          provide: KitchenStateService,
          useValue: {
            products_: productsSignal,
            recipes_: recipesSignal,
            productsById_: computed(() => new Map(productsSignal().map((p) => [p._id, p]))),
            suppliersById_: signal(
              new Map<string, { _id: string; nameHebrew: string }>([
                ['s1', { _id: 's1', nameHebrew: 'בית הירקות' }],
                ['s2', { _id: 's2', nameHebrew: 'אלון' }]
              ])
            )
          }
        },
        { provide: ScalingService, useValue: scalingSpy },
        { provide: RecipeCostService, useValue: costSpy },
        { provide: PermissionService, useValue: { can: () => seesMoney() } },
        { provide: TranslationService, useValue: translation },
        {
          provide: UnitRegistryService,
          useValue: {
            getConversion: (k: string) => UNIT_RATES[k] ?? 1,
            globalUnits_: () => UNIT_RATES
          }
        }
      ]
    })
    service = TestBed.inject(RecipeExportService)
  })

  const builders: [string, () => Promise<Workbook>][] = [
    ['buildRecipeInfoWorkbook', () => service.buildRecipeInfoWorkbook(recipe, 4)],
    ['buildCookingStepsWorkbook', () => service.buildCookingStepsWorkbook(recipe, 4)],
    ['buildDishChecklistWorkbook', () => service.buildDishChecklistWorkbook(recipe, 4)],
    ['buildShoppingListWorkbook', () => service.buildShoppingListWorkbook(recipe, 4)],
    ['buildAllTogetherRecipeWorkbook', () => service.buildAllTogetherRecipeWorkbook(recipe, 4)]
  ]

  for (const [label, build] of builders) {
    it(`${label}: Hebrew sheet names, right to left, title band and meta line, A4 one page wide`, async () => {
      const wb = await build()
      expect(wb.worksheets.length).toBeGreaterThan(0)
      for (const ws of wb.worksheets) {
        expect(LATIN.test(ws.name)).withContext(ws.name).toBeFalse()
        expect(ws.views[0]?.rightToLeft).withContext(ws.name).toBeTrue()
        expect(String(cell(ws, 1, 1)))
          .withContext(ws.name)
          .toContain('לחם')
        expect(String(cell(ws, 2, 1)))
          .withContext(ws.name)
          .toContain('4')
        for (const text of rowTexts(ws, 3)) expect(LATIN.test(text)).withContext(`${ws.name}: ${text}`).toBeFalse()
        expect(ws.pageSetup.paperSize).toBe(9)
        expect(ws.pageSetup.fitToWidth).toBe(1)
      }
    })
  }

  it('table sheets: row 3 is the grey header and rows 1–3 are frozen', async () => {
    const wb = await service.buildCookingStepsWorkbook(recipe, 4)
    const ws = wb.worksheets[0]
    expect(ws.name).toBe('שלבי הכנה')
    expect(rowTexts(ws, 3)).toEqual(['סדר', 'הנחיה', "זמן עבודה (דק')", "זמן בישול (שנ')"])
    expect(ws.views[0]).toEqual(jasmine.objectContaining({ state: 'frozen', ySplit: 3 }))
    expect(cell(ws, 4, 2)).toBe('ללוש')
  })

  it('shopping list: Hebrew category for an English category key, preps in their group, bold SUM total', async () => {
    const wb = await service.buildShoppingListWorkbook(recipe, 4)
    const ws = wb.worksheets[0]
    expect(ws.name).toBe('רשימת קניות')
    const categories = [cell(ws, 4, 1), cell(ws, 5, 1)]
    expect(categories).toContain('יבש')
    expect(categories).toContain('הכנות המתכון')
    expect(categories).not.toContain('Dry')
    expect(cell(ws, 4, 6)).toEqual({ formula: 'C4*E4' })
    expect(cell(ws, 6, 2)).toBe('סה״כ')
    expect(cell(ws, 6, 6)).toEqual({ formula: 'SUM(F4:F5)' })
    expect(ws.getRow(6).font?.bold).toBeTrue()
  })

  it('a product with no category goes under the general group', async () => {
    productsSignal.set([{ ...flour, categories: [] }])
    const ws = (await service.buildShoppingListWorkbook(recipe, 4)).worksheets[0]
    expect([cell(ws, 4, 1), cell(ws, 5, 1)]).toContain('קבוצה כללית')
  })

  it('"Export all" has the info sheet and the shopping sheet with the same total', async () => {
    const wb = await service.buildAllTogetherRecipeWorkbook(recipe, 4)
    expect(wb.worksheets.map((w) => w.name)).toEqual(['פרטים', 'רשימת קניות'])
    expect(cell(wb.worksheets[1], 6, 6)).toEqual({ formula: 'SUM(F4:F5)' })
  })

  it('the shopping preview reads the same Hebrew rows', () => {
    const rows = service.getShoppingListPreviewPayload(recipe, 4).sections[0].rows
    expect(rows.map((r) => r[0])).toContain('יבש')
    expect(rows.map((r) => r[0])).not.toContain('Dry')
  })

  describe('shopping list by supplier (plan 897)', () => {
    const veg: Product = {
      ...flour,
      _id: 'p2',
      nameHebrew: 'עגבניה',
      categories: [],
      sources: [{ supplierId: 's1', price: 4 }] as Product['sources']
    }
    const oil: Product = {
      ...flour,
      _id: 'p3',
      nameHebrew: 'שמן',
      categories: [],
      sources: [{ supplierId: 's2', price: 9 }] as Product['sources']
    }
    const sub: Recipe = {
      ...recipe,
      _id: 'r9',
      nameHebrew: 'שאור',
      ingredients: [{ _id: 'j1', referenceId: 'p3', type: 'product', amount: 10, unit: 'gram' }],
      yieldAmount: 2
    }
    const rows = (product: string, name: string, amount: number): ScaledIngredientRow => ({
      name,
      amount,
      unit: 'gram',
      availableUnits: [],
      referenceId: product,
      type: 'product'
    })

    beforeEach(() => {
      productsSignal.set([flour, veg, oil])
      recipesSignal.set([sub])
    })

    it('one section per supplier named by the supplier, «no supplier» last, same total as the all-in list', () => {
      scalingSpy.getScaledIngredients.and.returnValue([
        rows('p1', 'קמח', 200),
        rows('p2', 'עגבניה', 50),
        rows('p3', 'שמן', 30)
      ])
      const payload = service.getShoppingListBySupplierPreviewPayload(recipe, 4)
      expect(payload.sections.map((s) => s.title)).toEqual(['אלון', 'בית הירקות', 'export_no_supplier'])
      const sum = (rs: (string | number)[][]): number => rs.reduce((t, r) => t + Number(r[2]), 0)
      const all = service.getShoppingListPreviewPayload(recipe, 4).sections[0].rows
      expect(payload.sections.reduce((t, s) => t + sum(s.rows), 0)).toBe(sum(all))
    })

    it('a nested preparation puts its products in their supplier section', () => {
      scalingSpy.getScaledIngredients.and.callFake((r: Recipe) =>
        r._id === 'r9'
          ? [rows('p3', 'שמן', 20)]
          : [rows('p2', 'עגבניה', 50), { ...rows('r9', 'שאור', 4), unit: 'unit', type: 'recipe' }]
      )
      const payload = service.getShoppingListBySupplierPreviewPayload(recipe, 4)
      const alon = payload.sections.find((s) => s.title === 'אלון')
      expect(alon?.rows.map((r) => r[1])).toEqual(['שמן'])
      expect(payload.sections.some((s) => s.title === 'export_no_supplier')).toBeFalse()
      // 4 units used of a preparation that yields 2 units → the preparation is opened at × 2
      expect(scalingSpy.getScaledIngredients).toHaveBeenCalledWith(jasmine.objectContaining({ _id: 'r9' }), 2)
    })

    it('a nested preparation used in another unit is converted into its yield unit before it is scaled', () => {
      recipesSignal.set([{ ...sub, yieldAmount: 2, yieldUnit: 'kg' }])
      scalingSpy.getScaledIngredients.and.callFake((r: Recipe) =>
        r._id === 'r9' ? [rows('p3', 'שמן', 5)] : [{ ...rows('r9', 'שאור', 500), unit: 'gram', type: 'recipe' }]
      )
      service.getShoppingListBySupplierPreviewPayload(recipe, 4)
      // 500 gram of a preparation that yields 2 kg → 0.5 kg ÷ 2 kg = × 0.25 (not 500 ÷ 2 = × 250)
      expect(scalingSpy.getScaledIngredients).toHaveBeenCalledWith(jasmine.objectContaining({ _id: 'r9' }), 0.25)
    })

    it('a nested preparation whose unit does not convert stays one row, with its reason, in its own section', () => {
      scalingSpy.getScaledIngredients.and.callFake((r: Recipe) =>
        r._id === 'r9' ? [rows('p3', 'שמן', 5)] : [{ ...rows('r9', 'שאור', 500), unit: 'gram', type: 'recipe' }]
      )
      const payload = service.getShoppingListBySupplierPreviewPayload(recipe, 4)
      expect(payload.sections.map((s) => s.title)).toEqual(['export_preps_not_opened'])
      expect(payload.sections[0].rows.map((r) => r[1])).toEqual(['שאור — export_prep_held_no_unit_path'])
    })

    it('plan 908: an implausible yield conversion is not used to open the preparation', () => {
      // 750 g batch also written as «40 ml»: 300 ml used would read as 7.5 batches
      recipesSignal.set([
        {
          ...sub,
          yieldAmount: 750,
          yieldUnit: 'gram',
          yieldConversions: [
            { amount: 750, unit: 'gram' },
            { amount: 40, unit: 'ml' }
          ]
        }
      ])
      scalingSpy.getScaledIngredients.and.callFake((r: Recipe) =>
        r._id === 'r9' ? [rows('p3', 'שמן', 5)] : [{ ...rows('r9', 'שאור', 300), unit: 'ml', type: 'recipe' }]
      )
      const payload = service.getShoppingListBySupplierPreviewPayload(recipe, 4)
      expect(payload.sections.map((s) => s.title)).toEqual(['export_preps_not_opened'])
      expect(payload.sections[0].rows[0][1]).toBe('שאור — export_prep_held_bad_conversion')
      expect(scalingSpy.getScaledIngredients).not.toHaveBeenCalledWith(jasmine.objectContaining({ _id: 'r9' }), 7.5)
    })

    it('plan 908: more than ten batches of a preparation in one batch of the parent is held, not opened', () => {
      scalingSpy.getScaleFactor.and.returnValue(1)
      recipesSignal.set([{ ...sub, yieldAmount: 2, yieldUnit: 'kg' }])
      scalingSpy.getScaledIngredients.and.callFake((r: Recipe) =>
        r._id === 'r9' ? [rows('p3', 'שמן', 5)] : [{ ...rows('r9', 'שאור', 30), unit: 'kg', type: 'recipe' }]
      )
      const payload = service.getShoppingListBySupplierPreviewPayload(recipe, 1)
      expect(payload.sections[0].rows[0][1]).toBe('שאור — export_prep_held_too_many_batches')
    })

    it('plan 908: the same product from the dish and from a preparation is one row with the summed amount', () => {
      scalingSpy.getScaledIngredients.and.callFake((r: Recipe) =>
        r._id === 'r9'
          ? [rows('p3', 'שמן', 20)]
          : [rows('p3', 'שמן', 30), { ...rows('r9', 'שאור', 4), unit: 'unit', type: 'recipe' }]
      )
      const payload = service.getShoppingListBySupplierPreviewPayload(recipe, 4)
      const alon = payload.sections.find((s) => s.title === 'אלון')
      expect(alon?.rows.map((r) => [r[1], r[2]])).toEqual([['שמן', 50]])
    })

    it('plan 908: the all-in list shows a product used twice once', () => {
      scalingSpy.getScaledIngredients.and.returnValue([rows('p2', 'עגבניה', 50), rows('p2', 'עגבניה', 25)])
      const all = service.getShoppingListPreviewPayload(recipe, 4).sections[0].rows
      expect(all.map((r) => [r[1], r[2]])).toEqual([['עגבניה', 75]])
    })

    it('the supplier chosen on the ingredient line wins over the cheapest one', () => {
      const tomato: Product = {
        ...veg,
        sources: [
          { supplierId: 's1', price: 4 },
          { supplierId: 's2', price: 6 }
        ] as Product['sources']
      }
      productsSignal.set([flour, tomato, oil])
      const chosenRecipe: Recipe = {
        ...recipe,
        ingredients: [{ _id: 'i1', referenceId: 'p2', type: 'product', amount: 50, unit: 'gram', supplierId: 's2' }]
      }
      scalingSpy.getScaledIngredients.and.returnValue([rows('p2', 'עגבניה', 50)])
      expect(service.getShoppingListBySupplierPreviewPayload(chosenRecipe, 4).sections.map((s) => s.title)).toEqual([
        'אלון'
      ])
      const unchosen: Recipe = {
        ...chosenRecipe,
        ingredients: [{ ...chosenRecipe.ingredients[0], supplierId: undefined }]
      }
      expect(service.getShoppingListBySupplierPreviewPayload(unchosen, 4).sections.map((s) => s.title)).toEqual([
        'בית הירקות'
      ])
    })

    it('the workbook has one sheet per supplier, each with its total', async () => {
      scalingSpy.getScaledIngredients.and.returnValue([rows('p2', 'עגבניה', 50), rows('p1', 'קמח', 200)])
      const wb = await service.buildShoppingListBySupplierWorkbook(recipe, 4)
      expect(wb.worksheets.map((w) => w.name)).toEqual(['בית הירקות', 'export_no_supplier'])
      expect(cell(wb.worksheets[0], 5, 6)).toEqual({ formula: 'SUM(F4:F4)' })
    })
  })

  describe('getFullRecipePreviewPayload', () => {
    it('numbers the steps in order, skips blank steps and has no price column', () => {
      const payload = service.getFullRecipePreviewPayload(recipe, 4)
      expect(payload.title).toContain('המתכון המלא')
      expect(payload.recipeSheet?.recipeName).toBe('לחם')
      expect(payload.recipeSheetStepsAsSection).toBeTrue()
      const [ingredients, steps] = payload.sections
      expect(ingredients.headerRow?.length).toBe(3)
      expect(ingredients.headerRow).not.toContain('מחיר ליחידה')
      expect(ingredients.rows[0]).toEqual(['קמח', 200, 'גרם'])
      expect(steps.rows).toEqual([
        ['1.', 'ללוש', 10],
        ['2.', 'לאפות', 30]
      ])
      expect(payload.summary).toEqual([{ label: 'זמן הכנה כולל (דקות)', value: 40 }])
    })

    it('a recipe with no steps shows the ingredients and no steps section', () => {
      const payload = service.getFullRecipePreviewPayload({ ...recipe, steps: [] }, 4)
      expect(payload.sections.length).toBe(1)
    })
  })

  describe('plan 922: the recipe file states what the dish costs', () => {
    const PRICES: Record<string, number> = { spaghetti: 12, sauce: 11.6, parmesan: 120, oil: 30 }
    const lines: [string, string, number, string][] = [
      ['spaghetti', 'ספגטי יבש', 0.12, 'kg'],
      ['sauce', 'רוטב עגבניות הבית', 0.2, 'kg'],
      ['parmesan', 'גבינת פרמזן', 0.01, 'kg'],
      ['oil', 'שמן זית', 0.01, 'liter']
    ]
    const pasta: Recipe = {
      ...recipe,
      nameHebrew: 'פסטה ברוטב עגבניות',
      recipeType: 'dish',
      yieldAmount: 1,
      ingredients: lines.map(([id, , amount, unit]) => ({
        _id: id,
        referenceId: id,
        type: 'product' as const,
        amount,
        unit
      }))
    }
    const costOf = (ing: Recipe['ingredients'][number]): number => (ing.amount ?? 0) * PRICES[ing.referenceId ?? '']

    beforeEach(() => {
      scalingSpy.getScaleFactor.and.callFake((_r: Recipe, qty: number) => qty)
      scalingSpy.getScaledIngredients.and.callFake((_r: Recipe, factor: number) =>
        lines.map(([id, name, amount, unit]) => ({
          name,
          amount: amount * factor,
          unit,
          availableUnits: [],
          referenceId: id,
          type: 'product' as const
        }))
      )
      costSpy.getCostForIngredient.and.callFake(costOf)
      costSpy.computeRecipeCost.and.callFake((r: Recipe) => r.ingredients.reduce((sum, i) => sum + costOf(i), 0))
    })

    const rowNumberOf = (ws: Worksheet, text: string): number =>
      Array.from({ length: ws.rowCount }, (_, i) => i + 1).find((n) => cell(ws, n, 1) === text) ?? 0

    for (const [qty, total] of [
      [1, 5.26],
      [4, 21.04]
    ]) {
      it(`${qty} portion(s): line totals, total cost ${total} and 5.26 per portion, as shekels`, async () => {
        const ws = (await service.buildRecipeInfoWorkbook(pasta, qty)).worksheets[0]
        const first = rowNumberOf(ws, 'ספגטי יבש')
        const lineTotals = [0, 1, 2, 3].map((i) => cell(ws, first + i, 5))
        expect(lineTotals).toEqual([1.44, 2.32, 1.2, 0.3].map((v) => Math.round(v * qty * 100) / 100))
        const totalRow = rowNumberOf(ws, 'עלות כוללת')
        const perRow = rowNumberOf(ws, 'עלות למנה')
        expect(cell(ws, totalRow, 5)).toBe(total)
        expect(cell(ws, perRow, 5)).toBe(5.26)
        for (const [row, col] of [
          [first, 4],
          [first, 5],
          [first + 3, 5],
          [totalRow, 5],
          [perRow, 5]
        ]) {
          expect(ws.getCell(row, col).numFmt).withContext(`${row}:${col}`).toBe('"₪"#,##0.00')
        }

        const preview = service.getRecipeInfoPreviewPayload(pasta, qty)
        expect(preview.summary).toEqual([
          { label: 'עלות כוללת', value: `₪${total.toFixed(2)}` },
          { label: 'עלות למנה', value: '₪5.26' }
        ])
        expect(preview.sections[0].headerRow).toContain('סה״כ שורה')
      })
    }

    it('a caller who cannot see money gets no line total, total cost or cost per portion', async () => {
      seesMoney.set(false)
      const ws = (await service.buildRecipeInfoWorkbook(pasta, 1)).worksheets[0]
      const first = rowNumberOf(ws, 'ספגטי יבש')
      expect(cell(ws, first, 5)).toBeNull()
      expect(rowTexts(ws, first - 1)).not.toContain('סה״כ שורה')
      expect(rowNumberOf(ws, 'עלות כוללת')).toBe(0)
      expect(rowNumberOf(ws, 'עלות למנה')).toBe(0)
      const preview = service.getRecipeInfoPreviewPayload(pasta, 1)
      expect(preview.summary).toBeUndefined()
      expect(preview.sections[0].headerRow).not.toContain('סה״כ שורה')
      expect(preview.sections[0].rows.every((r) => r.length === 4)).toBeTrue()
    })
  })
})
