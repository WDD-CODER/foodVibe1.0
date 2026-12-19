/**
 * Recipe/dish export domain service.
 * Handles all recipe-scoped Excel exports and preview payloads.
 * Plan: refactor/split-export-service; plan 471 (house style, Hebrew, builders).
 */

import { Injectable, Injector, inject } from '@angular/core'
// Type-only (erased): the runtime module is loaded on demand via `await import('exceljs')`, so the
// ~1 MB library stays out of the boot bundle for users who never click Export (plan 302 M4b).
import type { Workbook } from 'exceljs'

import { Recipe, RecipeStep } from '@models/recipe.model'
import { Product } from '@models/product.model'
import { KitchenStateService } from './kitchen-state.service'
import { ScalingService } from './scaling.service'
import { RecipeCostService } from './recipe-cost.service'
import { TranslationService } from './translation.service'
import { PermissionService } from './permission.service'
import { UnitRegistryService } from './unit-registry.service'
import { MAX_PREP_BATCHES_PER_BATCH, readYield } from '../engine/units'
import type { UnitConversion } from '../engine/event-plan.types'
import {
  buildExportFileName,
  exportDateStr,
  heHeader,
  heUnit,
  roundExportNumber,
  type ExportPayload,
  type ExportSection
} from '../utils/export.util'
import {
  HOUSE_FIRST_DATA_ROW,
  addRecipeInfoSheet,
  addStyledTableSheet,
  buildRecipeSheetBlock,
  downloadWorkbook,
  heCategoryLabel,
  type RecipeSheetMoney
} from './excel-workbook.util'
import {
  groupRowsBySupplier,
  mergeSameRows,
  supplierIdOfProduct,
  type SupplierSection
} from '../utils/recipe-supplier-split.util'
import { formatDate } from '../utils/supplier-orders.util'

/** One row of a recipe's shopping list: category already in Hebrew. */
interface RecipeShoppingRow {
  category: string
  name: string
  amount: number
  unit: string
  unitPrice: number
  /** The product the row buys (absent for a preparation that could not be opened, or an unlinked row). */
  productId?: string
  /** The supplier chosen on the recipe's ingredient line (plan 536), when one is set. */
  chosenSupplierId?: string
  /** Plan 908 — why a preparation was not opened into its products (already in Hebrew); absent on every other row. */
  heldReason?: string
}

/** Plan 908 — why a preparation stays one row in the by-supplier list. */
type HeldReason = 'gone' | 'loop' | 'too-deep' | 'no-yield' | 'no-unit-path' | 'bad-conversion' | 'too-many-batches'

const HELD_REASON_KEY: Record<HeldReason, string> = {
  gone: 'export_prep_held_gone',
  loop: 'export_prep_held_loop',
  'too-deep': 'export_prep_held_too_deep',
  'no-yield': 'export_prep_held_no_yield',
  'no-unit-path': 'export_prep_held_no_unit_path',
  'bad-conversion': 'export_prep_held_bad_conversion',
  'too-many-batches': 'export_prep_held_too_many_batches'
}

/** Plan 908 — rows of the same product, unit and chosen supplier (or the same unlinked name and unit) are one row. */
function shoppingRowKey(row: RecipeShoppingRow): string {
  return row.productId
    ? `p|${row.productId}|${row.unit}|${row.chosenSupplierId ?? ''}`
    : `n|${row.name}|${row.unit}|${row.heldReason ?? ''}`
}

/** How deep a preparation inside a preparation is opened for the supplier split. */
const MAX_PREP_DEPTH = 4

@Injectable({ providedIn: 'root' })
export class RecipeExportService {
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly scaling_ = inject(ScalingService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly translation_ = inject(TranslationService)
  private readonly permission_ = inject(PermissionService)
  private readonly injector_ = inject(Injector)

  // ── Workbook builders (plan 471: testable, no download) ──────────────────────

  /** Recipe/dish info: single sheet (header, yield, ingredients, instructions, prep time). Plan 108. */
  async buildRecipeInfoWorkbook(recipe: Recipe, quantity: number): Promise<Workbook> {
    const wb = await this.newWorkbook_()
    this.addInfoSheet_(wb, recipe, quantity)
    return wb
  }

  /** Cooking steps: order, instruction, labor time, cooking time. */
  async buildCookingStepsWorkbook(recipe: Recipe, quantity: number): Promise<Workbook> {
    const steps = this.sortedSteps_(recipe)
    const wb = await this.newWorkbook_()
    const sheetName = this.t_('export_sheet_cooking_steps')
    addStyledTableSheet(wb, {
      name: sheetName,
      title: `${this.recipeName_(recipe)} — ${sheetName}`,
      meta: this.recipeMeta_(recipe, quantity),
      header: [
        heHeader('order'),
        heHeader('instruction'),
        this.t_('export_labor_time_min'),
        this.t_('export_cooking_time_sec')
      ],
      rows: steps.map((s) => [
        s.order,
        s.instruction ?? '',
        roundExportNumber(s.laborTimeMinutes ?? 0),
        roundExportNumber(s.cookingTimeSecs ?? 0)
      ]),
      widths: [8, 50, 12, 12]
    })
    return wb
  }

  /** Checklist for a single dish (prep/mise items, sorted by category then name). */
  async buildDishChecklistWorkbook(recipe: Recipe, quantity: number): Promise<Workbook> {
    const factor = this.scaling_.getScaleFactor(recipe, quantity)
    const sortedPrep = [...this.scaling_.getScaledPrepItems(recipe, factor)].sort((a, b) => {
      const catA = a.categoryName ?? ''
      const catB = b.categoryName ?? ''
      return catA.localeCompare(catB) || a.name.localeCompare(b.name)
    })
    const wb = await this.newWorkbook_()
    const sheetName = this.t_('export_sheet_checklist')
    addStyledTableSheet(wb, {
      name: sheetName,
      title: `${recipe.nameHebrew || heHeader('dish')} — ${sheetName}`,
      meta: this.recipeMeta_(recipe, quantity),
      header: [heHeader('prep_item'), heHeader('category'), heHeader('quantity'), heHeader('unit')],
      rows: sortedPrep.map((pr) => [
        pr.name,
        heCategoryLabel(this.translation_, pr.categoryName),
        roundExportNumber(pr.amount),
        heUnit(pr.unit)
      ]),
      widths: [28, 16, 12, 10]
    })
    return wb
  }

  /** Shopping list: ingredients grouped by Hebrew category; unit price, line total and a bold SUM total. */
  async buildShoppingListWorkbook(recipe: Recipe, quantity: number): Promise<Workbook> {
    const items = this.recipeShoppingRows_(recipe, quantity)
    const wb = await this.newWorkbook_()
    this.addShoppingSheet_(wb, recipe, quantity, items)
    return wb
  }

  /** Shopping list split by supplier (plan 897): one sheet per supplier with its rows and total, «no supplier» last. */
  async buildShoppingListBySupplierWorkbook(recipe: Recipe, quantity: number): Promise<Workbook> {
    const sections = this.supplierSections_(recipe, quantity)
    const wb = await this.newWorkbook_()
    for (const section of sections) {
      const lastDataRow = HOUSE_FIRST_DATA_ROW + section.rows.length - 1
      addStyledTableSheet(wb, {
        name: section.name,
        title: `${this.recipeName_(recipe)} — ${section.name}`,
        meta: this.recipeMeta_(recipe, quantity),
        header: [
          heHeader('category'),
          heHeader('ingredient'),
          heHeader('amount'),
          heHeader('unit'),
          heHeader('unit_price'),
          heHeader('line_total')
        ],
        rows: section.rows.map((it, i) => {
          const r = HOUSE_FIRST_DATA_ROW + i
          return [
            it.category,
            it.name,
            roundExportNumber(it.amount),
            heUnit(it.unit),
            roundExportNumber(it.unitPrice),
            { formula: `C${r}*E${r}` }
          ]
        }),
        totalRow: [
          '',
          this.t_('shopping_total'),
          '',
          '',
          '',
          { formula: `SUM(F${HOUSE_FIRST_DATA_ROW}:F${lastDataRow})` }
        ],
        widths: [18, 28, 12, 10, 12, 12],
        moneyColumns: [5, 6]
      })
    }
    return wb
  }

  /** Export all together (recipe/dish): sheet 1 = recipe info (Plan 108), sheet 2 = shopping list. */
  async buildAllTogetherRecipeWorkbook(recipe: Recipe, quantity: number): Promise<Workbook> {
    const items = this.recipeShoppingRows_(recipe, quantity)
    const wb = await this.newWorkbook_()
    this.addInfoSheet_(wb, recipe, quantity)
    this.addShoppingSheet_(wb, recipe, quantity, items)
    return wb
  }

  // ── Excel exports ────────────────────────────────────────────────────────────

  /** Filename: recipe-info_{recipeName}_{date}.xlsx */
  async exportRecipeInfo(recipe: Recipe, quantity: number): Promise<void> {
    const wb = await this.buildRecipeInfoWorkbook(recipe, quantity)
    await downloadWorkbook(wb, buildExportFileName('recipe-info', recipe.nameHebrew ?? 'recipe'))
  }

  /** Filename: cooking-steps_{recipeName}_{date}.xlsx */
  async exportCookingSteps(recipe: Recipe, quantity: number): Promise<void> {
    const wb = await this.buildCookingStepsWorkbook(recipe, quantity)
    await downloadWorkbook(wb, buildExportFileName('cooking-steps', recipe.nameHebrew ?? 'recipe'))
  }

  /** Filename: check-list_by-category_{dishName}_{date}.xlsx */
  async exportDishChecklist(recipe: Recipe, quantity: number): Promise<void> {
    const wb = await this.buildDishChecklistWorkbook(recipe, quantity)
    await downloadWorkbook(
      wb,
      buildExportFileName('check-list', recipe.nameHebrew ?? 'dish', { variant: 'by-category' })
    )
  }

  /** Filename: shopping-list_{name}_{date}.xlsx */
  async exportShoppingList(recipe: Recipe, quantity: number): Promise<void> {
    const wb = await this.buildShoppingListWorkbook(recipe, quantity)
    await downloadWorkbook(wb, buildExportFileName('shopping-list', recipe.nameHebrew ?? 'recipe'))
  }

  /** Filename: shopping-list_by-supplier_{name}_{date}.xlsx */
  async exportShoppingListBySupplier(recipe: Recipe, quantity: number): Promise<void> {
    const wb = await this.buildShoppingListBySupplierWorkbook(recipe, quantity)
    await downloadWorkbook(
      wb,
      buildExportFileName('shopping-list', recipe.nameHebrew ?? 'recipe', { variant: 'by-supplier' })
    )
  }

  /** Filename: all_{recipeName}_{date}.xlsx */
  async exportAllTogetherRecipe(recipe: Recipe, quantity: number): Promise<void> {
    const wb = await this.buildAllTogetherRecipeWorkbook(recipe, quantity)
    await downloadWorkbook(wb, buildExportFileName('all', recipe.nameHebrew ?? 'recipe'))
  }

  // ── Preview payloads ─────────────────────────────────────────────────────────

  /** Build payload for recipe info preview (Plan 108: recipeSheet + ingredients with unit price). */
  getRecipeInfoPreviewPayload(recipe: Recipe, quantity: number): ExportPayload {
    const factor = this.scaling_.getScaleFactor(recipe, quantity)
    const scaledIngredients = this.scaling_.getScaledIngredients(recipe, factor)
    const scaledRecipe = this.scaledRecipe_(recipe, factor)
    const money = this.sheetMoney_(recipe, quantity)
    const ingredientRows: (string | number)[][] = scaledIngredients.map((row, i) => {
      const ing = scaledRecipe.ingredients[i]
      const cost = ing ? this.recipeCost_.getCostForIngredient(ing) : 0
      const unitPrice = row.amount > 0 ? cost / row.amount : 0
      const lineTotal = money ? [roundExportNumber(cost)] : []
      return [row.name, roundExportNumber(row.amount), heUnit(row.unit), roundExportNumber(unitPrice), ...lineTotal]
    })

    return {
      title: `${this.recipeName_(recipe)} — ${heHeader('info')}`,
      subtitle: `× ${quantity} ${heUnit(recipe.yieldUnit ?? 'unit')}`,
      exportedAt: new Date().toISOString(),
      recipeSheet: buildRecipeSheetBlock(recipe, quantity),
      recipeSheetLabels: this.recipeSheetLabels_(),
      sections: [
        {
          title: heHeader('ingredients_header'),
          headerRow: [
            heHeader('ingredients_header'),
            heHeader('amount'),
            heHeader('unit'),
            heHeader('unit_price'),
            ...(money ? [heHeader('line_total')] : [])
          ],
          rows: ingredientRows
        }
      ],
      summary: money
        ? [
            { label: money.totalLabel, value: `₪${money.total.toFixed(2)}` },
            { label: money.perPortionLabel, value: `₪${money.perPortion.toFixed(2)}` }
          ]
        : undefined
    }
  }

  /**
   * The whole recipe for the kitchen wall (plan 471): name, date, yield, ingredients without prices,
   * numbered steps with their minutes, and the total preparation time. Printed from the export preview.
   */
  getFullRecipePreviewPayload(recipe: Recipe, quantity: number): ExportPayload {
    const factor = this.scaling_.getScaleFactor(recipe, quantity)
    const ingredientRows: (string | number)[][] = this.scaling_
      .getScaledIngredients(recipe, factor)
      .map((row) => [row.name, roundExportNumber(row.amount), heUnit(row.unit)])
    const steps = this.sortedSteps_(recipe).filter((s) => (s.instruction ?? '').trim())
    const stepRows: (string | number)[][] = steps.map((s, i) => [
      `${i + 1}.`,
      (s.instruction ?? '').trim(),
      s.laborTimeMinutes ? roundExportNumber(s.laborTimeMinutes) : ''
    ])
    const sheet = buildRecipeSheetBlock(recipe, quantity)

    const sections: ExportSection[] = [
      {
        title: heHeader('ingredients_header'),
        headerRow: [heHeader('ingredients_header'), heHeader('amount'), heHeader('unit')],
        rows: ingredientRows
      }
    ]
    if (stepRows.length) {
      sections.push({
        title: heHeader('preparation_instructions'),
        headerRow: [heHeader('row_num'), heHeader('instruction'), heHeader('time_min')],
        rows: stepRows
      })
    }

    return {
      title: `${this.recipeName_(recipe)} — ${this.t_('export_full_recipe')}`,
      subtitle: `× ${quantity} ${heUnit(recipe.yieldUnit ?? 'unit')}`,
      exportedAt: new Date().toISOString(),
      recipeSheet: { ...sheet, preparationInstructions: [] },
      recipeSheetLabels: this.recipeSheetLabels_(),
      recipeSheetStepsAsSection: true,
      sections,
      summary: [{ label: this.t_('export_total_prep_time'), value: roundExportNumber(sheet.preparationTime) }]
    }
  }

  /** Build payload for cooking steps preview. */
  getCookingStepsPreviewPayload(recipe: Recipe, quantity: number): ExportPayload {
    const rows: (string | number)[][] = this.sortedSteps_(recipe).map((s) => [
      s.order,
      s.instruction ?? '',
      roundExportNumber(s.laborTimeMinutes ?? 0)
    ])
    return {
      title: `${this.recipeName_(recipe)} — ${heHeader('steps')}`,
      subtitle: `${heHeader('yield')}: ${quantity} ${heUnit(recipe.yieldUnit ?? 'unit')}`,
      exportedAt: new Date().toISOString(),
      sections: [{ headerRow: [heHeader('order'), heHeader('instruction'), heHeader('time_min')], rows }]
    }
  }

  /** Build payload for single-dish checklist preview. */
  getDishChecklistPreviewPayload(recipe: Recipe, quantity: number): ExportPayload {
    const factor = this.scaling_.getScaleFactor(recipe, quantity)
    const prepRows = this.scaling_.getScaledPrepItems(recipe, factor)
    const sortedPrep = [...prepRows].sort((a, b) => {
      const catA = a.categoryName ?? ''
      const catB = b.categoryName ?? ''
      return catA.localeCompare(catB) || a.name.localeCompare(b.name)
    })
    const rows: (string | number)[][] = sortedPrep.map((pr) => [
      pr.name,
      heCategoryLabel(this.translation_, pr.categoryName),
      roundExportNumber(pr.amount),
      heUnit(pr.unit)
    ])
    return {
      title: `${recipe.nameHebrew || heHeader('dish')} — ${heHeader('checklist')}`,
      subtitle: `${heHeader('portions')}: ${quantity}`,
      exportedAt: new Date().toISOString(),
      sections: [
        { headerRow: [heHeader('prep_item'), heHeader('category'), heHeader('quantity'), heHeader('unit')], rows }
      ]
    }
  }

  /** Build payload for shopping list preview (the same rows the Excel writes, without prices). */
  getShoppingListPreviewPayload(recipe: Recipe, quantity: number): ExportPayload {
    const rows: (string | number)[][] = this.recipeShoppingRows_(recipe, quantity).map((it) => [
      it.category,
      it.name,
      roundExportNumber(it.amount),
      heUnit(it.unit)
    ])
    return {
      title: `${this.recipeName_(recipe)} — ${heHeader('shopping_list')}`,
      subtitle: `× ${quantity} ${heUnit(recipe.yieldUnit ?? 'unit')}`,
      exportedAt: new Date().toISOString(),
      sections: [
        { headerRow: [heHeader('category'), heHeader('ingredient'), heHeader('amount'), heHeader('unit')], rows }
      ]
    }
  }

  /** Shopping list split by supplier: one titled section per supplier (the same rows, no prices), «no supplier» last. */
  getShoppingListBySupplierPreviewPayload(recipe: Recipe, quantity: number): ExportPayload {
    const sections: ExportSection[] = this.supplierSections_(recipe, quantity).map((section) => ({
      title: section.name,
      headerRow: [heHeader('category'), heHeader('ingredient'), heHeader('amount'), heHeader('unit')],
      rows: section.rows.map((it) => [it.category, it.name, roundExportNumber(it.amount), heUnit(it.unit)])
    }))
    return {
      title: `${this.recipeName_(recipe)} — ${heHeader('shopping_list')} — ${this.t_('export_shopping_by_supplier')}`,
      subtitle: `× ${quantity} ${heUnit(recipe.yieldUnit ?? 'unit')}`,
      exportedAt: new Date().toISOString(),
      sections
    }
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  private async newWorkbook_(): Promise<Workbook> {
    const ExcelJS = await import('exceljs')
    return new ExcelJS.Workbook()
  }

  private t_(key: string): string {
    return this.translation_.translate(key)
  }

  private recipeName_(recipe: Recipe): string {
    return recipe.nameHebrew || this.t_('recipe')
  }

  /** Meta line of every recipe sheet: yield and date. */
  private recipeMeta_(recipe: Recipe, quantity: number): string {
    return [
      `${heHeader('yield')}: ${quantity} ${heUnit(recipe.yieldUnit ?? 'unit')}`,
      formatDate(exportDateStr())
    ].join(' · ')
  }

  private sortedSteps_(recipe: Recipe): RecipeStep[] {
    return [...((recipe.steps ?? []) as RecipeStep[])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  }

  private scaledRecipe_(recipe: Recipe, factor: number): Recipe {
    return {
      ...recipe,
      ingredients: (recipe.ingredients ?? []).map((ing) => ({ ...ing, amount: (ing.amount ?? 0) * factor }))
    }
  }

  private recipeSheetLabels_(): NonNullable<ExportPayload['recipeSheetLabels']> {
    return {
      date: heHeader('date'),
      recipeName: heHeader('recipe_name'),
      amount: heHeader('amount'),
      unit: heHeader('unit'),
      preparationInstructions: heHeader('preparation_instructions'),
      preparationTime: heHeader('preparation_time'),
      ingredients: heHeader('ingredients_header')
    }
  }

  /** The total cost of `quantity` of the recipe and the cost of one; undefined when the caller cannot see money. */
  private sheetMoney_(recipe: Recipe, quantity: number): RecipeSheetMoney | undefined {
    if (!this.permission_.can('editMoney', { type: 'products' })) return undefined
    const scaled = this.scaledRecipe_(recipe, this.scaling_.getScaleFactor(recipe, quantity))
    const total = this.recipeCost_.computeRecipeCost(scaled)
    return {
      totalLabel: this.t_('export_total_cost'),
      perPortionLabel: this.t_('export_cost_per_portion'),
      total,
      perPortion: quantity > 0 ? total / quantity : total
    }
  }

  private addInfoSheet_(wb: Workbook, recipe: Recipe, quantity: number): void {
    addRecipeInfoSheet(
      wb,
      recipe,
      quantity,
      { name: heHeader('info'), title: this.recipeName_(recipe), meta: this.recipeMeta_(recipe, quantity) },
      { scaling: this.scaling_, recipeCost: this.recipeCost_ },
      this.sheetMoney_(recipe, quantity)
    )
  }

  private addShoppingSheet_(wb: Workbook, recipe: Recipe, quantity: number, items: RecipeShoppingRow[]): void {
    const lastDataRow = HOUSE_FIRST_DATA_ROW + items.length - 1
    const sheetName = this.t_('export_shopping_list')
    addStyledTableSheet(wb, {
      name: sheetName,
      title: `${this.recipeName_(recipe)} — ${sheetName}`,
      meta: this.recipeMeta_(recipe, quantity),
      header: [
        heHeader('category'),
        heHeader('ingredient'),
        heHeader('amount'),
        heHeader('unit'),
        heHeader('unit_price'),
        heHeader('line_total')
      ],
      rows: items.map((it, i) => {
        const r = HOUSE_FIRST_DATA_ROW + i
        return [
          it.category,
          it.name,
          roundExportNumber(it.amount),
          heUnit(it.unit),
          roundExportNumber(it.unitPrice),
          { formula: `C${r}*E${r}` }
        ]
      }),
      // No rows → no total: a SUM over an empty range would point at the total cell itself.
      totalRow: items.length
        ? ['', this.t_('shopping_total'), '', '', '', { formula: `SUM(F${HOUSE_FIRST_DATA_ROW}:F${lastDataRow})` }]
        : undefined,
      widths: [18, 28, 12, 10, 12, 12],
      moneyColumns: [5, 6]
    })
  }

  /**
   * The one shopping-list builder of a recipe (plan 471): ingredients grouped by Hebrew category
   * (products by their first category, else "general"; preparations under "preps"), groups sorted by label.
   */
  private recipeShoppingRows_(recipe: Recipe, quantity: number): RecipeShoppingRow[] {
    const factor = this.scaling_.getScaleFactor(recipe, quantity)
    return this.sortByCategory_(mergeSameRows(this.shoppingRowsOf_(recipe, factor), shoppingRowKey))
  }

  /** One row per ingredient of `recipe` at `factor` (a preparation stays one row). */
  private shoppingRowsOf_(recipe: Recipe, factor: number): RecipeShoppingRow[] {
    const scaledIngredients = this.scaling_.getScaledIngredients(recipe, factor)
    const scaledRecipe = this.scaledRecipe_(recipe, factor)
    const products = this.kitchenState_.products_()
    return scaledIngredients.map((row, i) => {
      const productCategory =
        row.type === 'product'
          ? (products.find((p) => p._id === row.referenceId) as Product | undefined)?.categories?.[0]
          : undefined
      const category =
        row.type === 'product'
          ? productCategory
            ? heCategoryLabel(this.translation_, productCategory)
            : this.t_('general_group')
          : this.t_('export_category_preps')
      const ing = scaledRecipe.ingredients[i]
      const cost = ing ? this.recipeCost_.getCostForIngredient(ing) : 0
      const unitPrice = row.amount > 0 ? cost / row.amount : 0
      const base: RecipeShoppingRow = { category, name: row.name, amount: row.amount, unit: row.unit, unitPrice }
      if (row.type !== 'product' || !row.referenceId) return base
      const chosen = recipe.ingredients?.[i]?.supplierId
      return chosen
        ? { ...base, productId: row.referenceId, chosenSupplierId: chosen }
        : { ...base, productId: row.referenceId }
    })
  }

  private sortByCategory_(rows: RecipeShoppingRow[]): RecipeShoppingRow[] {
    const byCategory = new Map<string, RecipeShoppingRow[]>()
    for (const row of rows) {
      const list = byCategory.get(row.category) ?? []
      list.push(row)
      byCategory.set(row.category, list)
    }
    return Array.from(byCategory.keys())
      .sort((a, b) => a.localeCompare(b, 'he'))
      .flatMap((cat) => byCategory.get(cat) ?? [])
  }

  /**
   * The shopping rows with every preparation opened into its own products (the amount used, converted into the
   * preparation's yield unit with `readYield` as the menu engine does, set against its yield), so a sub-recipe's
   * products land in their supplier's section. A preparation that cannot be opened (gone, a loop, too deep, no yield,
   * a unit that does not convert, an implausible yield conversion, or more than ten of its batches in one batch of the
   * parent) stays one row carrying the reason (plan 908).
   */
  private flatShoppingRows_(recipe: Recipe, factor: number, depth: number, path: Set<string>): RecipeShoppingRow[] {
    const recipes = this.kitchenState_.recipes_()
    const scaled = this.scaling_.getScaledIngredients(recipe, factor)
    const rows = this.shoppingRowsOf_(recipe, factor)
    return rows.flatMap((row, i) => {
      const source = scaled[i]
      if (!source || source.type === 'product' || !source.referenceId) return [row]
      const sub = recipes.find((r) => r._id === source.referenceId)
      const held = (reason: HeldReason): RecipeShoppingRow[] => {
        const text = this.t_(HELD_REASON_KEY[reason])
        return [{ ...row, name: `${row.name} — ${text}`, heldReason: text }]
      }
      if (!sub) return held('gone')
      if (path.has(sub._id ?? '')) return held('loop')
      if (depth >= MAX_PREP_DEPTH) return held('too-deep')
      const yieldAmount = sub.yieldAmount ?? 0
      if (!(yieldAmount > 0)) return held('no-yield')
      // The amount used, in the preparation's yield unit (the engine's rule), before it is set against the yield.
      const reading = readYield(source.amount, source.unit, sub, this.units_())
      if (reading.qty == null) return held(reading.reason)
      const subFactor = reading.qty / yieldAmount
      if (factor > 0 && subFactor / factor > MAX_PREP_BATCHES_PER_BATCH) return held('too-many-batches')
      return this.flatShoppingRows_(sub, subFactor, depth + 1, new Set([...path, sub._id ?? '']))
    })
  }

  /** Unit rates for converting a preparation's amount into its yield unit (read on demand, as the engine does). */
  private units_(): UnitConversion {
    const registry = this.injector_.get(UnitRegistryService)
    return {
      getConversion: (key) => registry.getConversion(key),
      has: (key) => key in registry.globalUnits_()
    }
  }

  private supplierSections_(recipe: Recipe, quantity: number): SupplierSection<RecipeShoppingRow>[] {
    const factor = this.scaling_.getScaleFactor(recipe, quantity)
    const flat = this.sortByCategory_(
      mergeSameRows(this.flatShoppingRows_(recipe, factor, 0, new Set([recipe._id ?? ''])), shoppingRowKey)
    )
    const productsById = this.kitchenState_.productsById_()
    const suppliersById = this.kitchenState_.suppliersById_()
    const sections = groupRowsBySupplier(
      flat.filter((row) => !row.heldReason),
      (row) => (row.productId ? supplierIdOfProduct(productsById.get(row.productId), row.chosenSupplierId) : null),
      (id) => suppliersById.get(id)?.nameHebrew ?? id,
      this.t_('export_no_supplier')
    )
    // Plan 908: preparations that could not be opened get their own section, after «no supplier».
    const held = flat.filter((row) => !!row.heldReason)
    if (!held.length) return sections
    return [...sections, { supplierId: null, name: this.t_('export_preps_not_opened'), rows: held }]
  }
}
