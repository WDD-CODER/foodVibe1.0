import { TestBed } from '@angular/core/testing'
import type { Recipe } from '@models/recipe.model'
import { ExportService } from '@services/export.service'
import type { ExportPayload } from '../../../core/utils/export.util'
import { RecipeBuilderExportService } from './recipe-builder-export.service'

describe('RecipeBuilderExportService', () => {
  const recipe = { _id: 'r1' } as Recipe
  const payload = { title: 'x' } as unknown as ExportPayload
  let service: RecipeBuilderExportService
  let exportService: jasmine.SpyObj<ExportService>

  const views: [string, keyof ExportService][] = [
    ['recipe-info', 'getRecipeInfoPreviewPayload'],
    ['shopping-all', 'getShoppingListPreviewPayload'],
    ['shopping-supplier', 'getShoppingListBySupplierPreviewPayload'],
    ['cooking-steps', 'getCookingStepsPreviewPayload'],
    ['dish-checklist', 'getDishChecklistPreviewPayload'],
    ['all', 'getRecipeInfoPreviewPayload']
  ]
  const exports: [string, keyof ExportService][] = [
    ['recipe-info', 'exportRecipeInfo'],
    ['shopping-all', 'exportShoppingList'],
    ['shopping-supplier', 'exportShoppingListBySupplier'],
    ['cooking-steps', 'exportCookingSteps'],
    ['dish-checklist', 'exportDishChecklist'],
    ['all', 'exportAllTogetherRecipe']
  ]

  beforeEach(() => {
    exportService = jasmine.createSpyObj<ExportService>('ExportService', [
      'getRecipeInfoPreviewPayload',
      'getShoppingListPreviewPayload',
      'getShoppingListBySupplierPreviewPayload',
      'getCookingStepsPreviewPayload',
      'getDishChecklistPreviewPayload',
      'getFullRecipePreviewPayload',
      'exportRecipeInfo',
      'exportShoppingList',
      'exportShoppingListBySupplier',
      'exportCookingSteps',
      'exportDishChecklist',
      'exportAllTogetherRecipe'
    ])
    for (const [, name] of views) (exportService[name] as jasmine.Spy).and.returnValue(payload)
    exportService.getFullRecipePreviewPayload.and.returnValue(payload)
    for (const [, name] of exports) (exportService[name] as jasmine.Spy).and.resolveTo()
    TestBed.configureTestingModule({
      providers: [RecipeBuilderExportService, { provide: ExportService, useValue: exportService }]
    })
    service = TestBed.inject(RecipeBuilderExportService)
    service.connect({ recipe: () => recipe, quantity: () => 4 })
  })

  it('opens and closes the sheet and drops the old toolbar signals', () => {
    service.openSheet()
    expect(service.isExportSheetOpen_()).toBeTrue()
    service.closeSheet()
    expect(service.isExportSheetOpen_()).toBeFalse()
    const old = service as unknown as Record<string, unknown>
    for (const gone of [
      'isExportToolbarOpen_',
      'viewExportModal_',
      'openToolbar',
      'closeToolbar',
      'openViewExportModal'
    ]) {
      expect(old[gone]).withContext(gone).toBeUndefined()
    }
  })

  for (const [id, method] of views) {
    it(`view of "${id}" opens the preview with the ${method} payload`, () => {
      service.onAction(id, 'view')
      expect(exportService[method]).toHaveBeenCalledWith(recipe, 4)
      expect(service.exportPreviewPayload_()).toBe(payload)
    })
  }

  for (const [id, method] of exports) {
    it(`export of "${id}" runs ${method}`, () => {
      service.onAction(id, 'export')
      expect(exportService[method]).toHaveBeenCalledWith(recipe, 4)
      expect(service.exportPreviewPayload_()).toBeNull()
    })
  }

  it('print opens the full-recipe preview', () => {
    service.onAction('print', 'run')
    expect(exportService.getFullRecipePreviewPayload).toHaveBeenCalledWith(recipe, 4)
    expect(service.exportPreviewPayload_()).toBe(payload)
  })

  it('exports the previewed type from the preview and closes it', () => {
    service.onAction('shopping-supplier', 'view')
    service.onExportFromPreview()
    expect(exportService.exportShoppingListBySupplier).toHaveBeenCalledWith(recipe, 4)
    expect(service.exportPreviewPayload_()).toBeNull()
  })

  it('closeAllExportOverlays leaves nothing open', () => {
    service.openSheet()
    service.onAction('shopping-all', 'view')
    service.closeAllExportOverlays()
    expect(service.isExportSheetOpen_()).toBeFalse()
    expect(service.exportPreviewPayload_()).toBeNull()
  })
})
