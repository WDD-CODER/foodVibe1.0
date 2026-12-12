import { TestBed } from '@angular/core/testing'
import type { Recipe } from '@models/recipe.model'
import { ExportService } from '@services/export.service'
import type { ExportPayload } from '../../../core/utils/export.util'
import { CookViewExportService } from './cook-view-export.service'

describe('CookViewExportService (plan 897: still works through ExportService)', () => {
  const recipe = { _id: 'r1' } as Recipe
  const payload = { title: 'x' } as unknown as ExportPayload
  let service: CookViewExportService
  let exportService: jasmine.SpyObj<ExportService>

  beforeEach(() => {
    exportService = jasmine.createSpyObj<ExportService>('ExportService', [
      'getShoppingListPreviewPayload',
      'exportShoppingList'
    ])
    exportService.getShoppingListPreviewPayload.and.returnValue(payload)
    exportService.exportShoppingList.and.resolveTo()
    TestBed.configureTestingModule({
      providers: [CookViewExportService, { provide: ExportService, useValue: exportService }]
    })
    service = TestBed.inject(CookViewExportService)
  })

  it('previews the shopping list and exports it from the preview', async () => {
    service.onViewShoppingList(recipe, 3)
    expect(exportService.getShoppingListPreviewPayload).toHaveBeenCalledWith(recipe, 3)
    expect(service.exportPreviewPayload_()).toBe(payload)
    await service.onExportFromPreview(recipe, 3)
    expect(exportService.exportShoppingList).toHaveBeenCalledWith(recipe, 3)
    expect(service.exportPreviewPayload_()).toBeNull()
  })
})
