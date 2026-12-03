import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideRouter } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { QuickEditProductModalService, type QuickEditProductConfig } from '@services/quick-edit-product-modal.service'
import { TranslationService } from '@services/translation.service'
import { ProductDataService } from '@services/product-data.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { QuickEditProductPanelComponent } from 'src/app/shared/quick-edit-product-panel/quick-edit-product-panel.component'
import { QuickEditProductModalComponent } from './quick-edit-product-modal.component'
import type { Product } from '@models/product.model'

const product = { _id: 'p1', nameHebrew: 'בצל', baseUnit: 'kg', categories: [], sources: [] } as unknown as Product

describe('QuickEditProductModalComponent (plan 785)', () => {
  const isOpen = signal(false)
  const config = signal<QuickEditProductConfig | null>(null)

  beforeEach(async () => {
    isOpen.set(false)
    config.set(null)
    await TestBed.configureTestingModule({
      imports: [QuickEditProductModalComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: QuickEditProductModalService,
          useValue: { isOpen_: isOpen, config, save: () => {}, cancel: () => {} }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
        { provide: ProductDataService, useValue: {} },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal(['kg']) } },
        { provide: MetadataRegistryService, useValue: { allCategories_: signal([]) } },
        { provide: KitchenStateService, useValue: { suppliers_: signal([]) } },
        { provide: AddSupplierFlowService, useValue: {} }
      ]
    }).compileComponents()
  })

  const changes = (fixture: ComponentFixture<QuickEditProductModalComponent>): boolean =>
    (fixture.componentInstance as unknown as { hasChanges(): boolean }).hasChanges()

  it('the panel answers false, without throwing, before it has its product', () => {
    const panel = TestBed.createComponent(QuickEditProductPanelComponent).componentInstance
    expect(() => panel.hasChanges()).not.toThrow()
    expect(panel.hasChanges()).toBeFalse()
  })

  it('opening the popup reads no input before it is set, and an untouched popup has no changes', async () => {
    const fixture = TestBed.createComponent(QuickEditProductModalComponent)
    fixture.detectChanges()
    expect(changes(fixture)).toBeFalse()

    config.set({ product, tier: 'incomplete' })
    isOpen.set(true)
    // The first pass over the open popup is where NG0950 was thrown (the shell asks before the panel is bound).
    expect(() => fixture.detectChanges()).not.toThrow()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(changes(fixture)).toBeFalse()
  })

  it('the popup body scrolls with the app arrows and the card stays inside the window, so Save is reachable (plans 787, 807)', async () => {
    const fixture = TestBed.createComponent(QuickEditProductModalComponent)
    config.set({ product, tier: 'incomplete' })
    isOpen.set(true)
    fixture.detectChanges()
    await fixture.whenStable()

    const card = fixture.debugElement.query(By.css('.quick-edit-product-modal')).nativeElement as HTMLElement
    const style = getComputedStyle(card)
    expect(style.overflowY).toBe('visible')
    expect(parseFloat(style.maxHeight)).toBeLessThan(window.innerHeight)
    const body = card.querySelector('app-scroll-area .c-scroll-area') as HTMLElement
    expect(body.querySelector('app-quick-edit-product-panel')).not.toBeNull()
    expect(getComputedStyle(body).overflowY).toBe('auto')
  })

  it('reports a typed change once the panel has its product', async () => {
    const fixture = TestBed.createComponent(QuickEditProductModalComponent)
    config.set({ product, tier: 'incomplete' })
    isOpen.set(true)
    fixture.detectChanges()
    await fixture.whenStable()

    const input = fixture.debugElement.query(By.css('#qep-name')).nativeElement as HTMLInputElement
    input.value = 'בצל סגול'
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(changes(fixture)).toBeTrue()
  })
})
