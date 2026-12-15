import { Injectable, inject, signal } from '@angular/core'
import { ExportService } from '@services/export.service'
import type { Recipe } from '@models/recipe.model'
import type { ExportPayload } from '../../../core/utils/export.util'

/** The rows of the recipe's export popup (plan 897); the page builds the popup groups from these ids. */
export type RecipeExportItemId =
  'recipe-info' | 'cooking-steps' | 'dish-checklist' | 'shopping-all' | 'shopping-supplier' | 'all' | 'print'
export type RecipeExportKind = 'view' | 'export' | 'run'

type RecipeBuilderExportPreviewType =
  | 'recipe-info'
  | 'shopping-list'
  | 'shopping-supplier'
  | 'cooking-steps'
  | 'dish-checklist'
  | 'recipe-all'
  | 'recipe-full'

/** What the page hands over so this service never reads the recipe form itself. */
export interface RecipeBuilderExportSource {
  recipe: () => Recipe
  quantity: () => number
}

/**
 * Recipe-builder export popup state + preview popup (plan 897: the popup is the shared `app-export-sheet`).
 * Component-scoped (provided on RecipeBuilderPage); the page connects a recipe snapshot + export quantity source once.
 */
@Injectable()
export class RecipeBuilderExportService {
  private readonly exportService_ = inject(ExportService)

  private source_: RecipeBuilderExportSource | null = null

  /** The export popup (`app-export-sheet`). */
  readonly isExportSheetOpen_ = signal(false)
  /** Payload for the export preview popup (null = closed). */
  readonly exportPreviewPayload_ = signal<ExportPayload | null>(null)
  private exportPreviewType_: RecipeBuilderExportPreviewType | null = null

  connect(source: RecipeBuilderExportSource): void {
    this.source_ = source
  }

  openSheet(): void {
    this.isExportSheetOpen_.set(true)
  }

  closeSheet(): void {
    this.isExportSheetOpen_.set(false)
  }

  /** Close the export popup and preview so state is clean when user navigates away. */
  closeAllExportOverlays(): void {
    this.isExportSheetOpen_.set(false)
    this.closePreview()
  }

  /** One popup button: `view` opens the preview, `export` downloads, `run` is the single action (print). */
  onAction(id: string, kind: RecipeExportKind): void {
    if (kind === 'run') {
      if (id === 'print') this.print()
      return
    }
    if (kind === 'view') this.onView_(id)
    else this.onExport_(id)
  }

  onExportFromPreview(): void {
    const type = this.exportPreviewType_
    if (!this.exportPreviewPayload_() || !type || !this.source_) return
    const recipe = this.source_.recipe()
    const qty = this.source_.quantity()
    if (type === 'recipe-info' || type === 'recipe-full') this.exportService_.exportRecipeInfo(recipe, qty)
    else if (type === 'shopping-list') this.exportService_.exportShoppingList(recipe, qty)
    else if (type === 'shopping-supplier') this.exportService_.exportShoppingListBySupplier(recipe, qty)
    else if (type === 'cooking-steps') this.exportService_.exportCookingSteps(recipe, qty)
    else if (type === 'dish-checklist') this.exportService_.exportDishChecklist(recipe, qty)
    else if (type === 'recipe-all') this.exportService_.exportAllTogetherRecipe(recipe, qty)
    this.closePreview()
  }

  /** «הדפסת מתכון»: open the clean full-recipe preview; its own print button prints that sheet only (plan 471). */
  print(): void {
    this.openPreview_('recipe-full', (r, q) => this.exportService_.getFullRecipePreviewPayload(r, q))
  }

  /** The preview's print button: the open preview prints alone through the `export-preview-visible` rule. */
  printPreview(): void {
    window.print()
  }

  closePreview(): void {
    this.exportPreviewPayload_.set(null)
    this.exportPreviewType_ = null
  }

  private onView_(id: string): void {
    const s = this.exportService_
    if (id === 'recipe-info') this.openPreview_('recipe-info', (r, q) => s.getRecipeInfoPreviewPayload(r, q))
    else if (id === 'shopping-all') this.openPreview_('shopping-list', (r, q) => s.getShoppingListPreviewPayload(r, q))
    else if (id === 'shopping-supplier') {
      this.openPreview_('shopping-supplier', (r, q) => s.getShoppingListBySupplierPreviewPayload(r, q))
    } else if (id === 'cooking-steps') {
      this.openPreview_('cooking-steps', (r, q) => s.getCookingStepsPreviewPayload(r, q))
    } else if (id === 'dish-checklist') {
      this.openPreview_('dish-checklist', (r, q) => s.getDishChecklistPreviewPayload(r, q))
    } else if (id === 'all') this.openPreview_('recipe-all', (r, q) => s.getRecipeInfoPreviewPayload(r, q))
  }

  private onExport_(id: string): void {
    const s = this.exportService_
    if (id === 'recipe-info') this.runExport_((r, q) => s.exportRecipeInfo(r, q))
    else if (id === 'shopping-all') this.runExport_((r, q) => s.exportShoppingList(r, q))
    else if (id === 'shopping-supplier') this.runExport_((r, q) => s.exportShoppingListBySupplier(r, q))
    else if (id === 'cooking-steps') this.runExport_((r, q) => s.exportCookingSteps(r, q))
    else if (id === 'dish-checklist') this.runExport_((r, q) => s.exportDishChecklist(r, q))
    else if (id === 'all') this.runExport_((r, q) => s.exportAllTogetherRecipe(r, q))
  }

  private openPreview_(
    type: RecipeBuilderExportPreviewType,
    buildPayload: (recipe: Recipe, qty: number) => ExportPayload
  ): void {
    if (!this.source_) return
    this.exportPreviewPayload_.set(buildPayload(this.source_.recipe(), this.source_.quantity()))
    this.exportPreviewType_ = type
  }

  private runExport_(run: (recipe: Recipe, qty: number) => Promise<void>): void {
    if (!this.source_) return
    run(this.source_.recipe(), this.source_.quantity())
  }
}
