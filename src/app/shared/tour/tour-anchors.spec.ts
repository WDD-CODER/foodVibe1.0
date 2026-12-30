import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { FormBuilder } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { AddItemModalService } from '@services/add-item-modal.service'
import { HttpStorageAdapter } from '@services/http-storage.adapter'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { StationRegistryService } from '@services/station-registry.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { RecipeHeaderComponent } from '../../pages/recipe-builder/components/recipe-header/recipe-header.component'
import { LabelCreationModalService } from '../label-creation-modal/label-creation-modal.service'

/** The style rules of a list, with those inside `@media` and other groups. */
function styleRules(list: CSSRuleList): CSSStyleRule[] {
  return Array.from(list).flatMap((rule) => {
    if (rule instanceof CSSStyleRule) return [rule]
    return rule instanceof CSSGroupingRule ? styleRules(rule.cssRules) : []
  })
}

/** The rules of a sheet. A cross-origin one (a font link another spec left in the page) cannot be read. */
function sheetRules(sheet: CSSStyleSheet): CSSStyleRule[] {
  try {
    return styleRules(sheet.cssRules)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError') return []
    throw error
  }
}

describe('tour anchors (plan 1032)', () => {
  it('keeps a box on every recipe header anchor at any screen width', () => {
    // The tour measures its anchor: a `display: contents` element measures 0x0, so the guide skips it.
    TestBed.configureTestingModule({
      imports: [RecipeHeaderComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // Services behind the header load their data on creation: nothing may still be loading after the test.
        { provide: HttpStorageAdapter, useValue: { query: () => new Promise(() => undefined) } },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal(['gram']), getConversion: () => 1 } },
        { provide: KitchenStateService, useValue: {} },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        { provide: MetadataRegistryService, useValue: { allLabels_: signal([]), courses_: signal([]) } },
        { provide: LabelCreationModalService, useValue: {} },
        { provide: StationRegistryService, useValue: { stations_: signal([]), hasStation: () => false } },
        { provide: AddItemModalService, useValue: {} }
      ]
    })
    const fb = TestBed.inject(FormBuilder)
    const fixture = TestBed.createComponent(RecipeHeaderComponent)
    fixture.componentRef.setInput(
      'form',
      fb.group({
        recipe_type: ['preparation'],
        serving_portions: [1],
        yield_conversions: fb.array([fb.group({ unit: ['gram'], amount: [1] })]),
        nameHebrew: [''],
        total_weight_g: [0],
        labels: [[] as string[]],
        course: [''],
        default_station: ['']
      })
    )
    fixture.componentRef.setInput('currentCost', 0)
    fixture.componentRef.setInput('totalWeightG', 0)
    fixture.detectChanges()

    const boxless = Array.from(document.styleSheets)
      .flatMap(sheetRules)
      .filter((rule) => rule.style.display === 'contents')
    const anchors = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-tour]'))

    expect(anchors.map((el) => el.getAttribute('data-tour'))).toEqual(['rb-header', 'rb-yield'])
    expect(boxless.length).toBeGreaterThan(0)
    for (const el of anchors) {
      const hiding = boxless.filter((rule) => el.matches(rule.selectorText)).map((rule) => rule.selectorText)
      expect(hiding)
        .withContext(el.getAttribute('data-tour') ?? '')
        .toEqual([])
    }
  })
})
