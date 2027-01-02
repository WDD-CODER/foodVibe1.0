import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { EventDietaryPanelComponent } from './event-dietary-panel.component'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { TranslationService } from '@services/translation.service'
import type { MenuEvent } from '@models/menu-event.model'

describe('EventDietaryPanelComponent', () => {
  let fixture: ComponentFixture<EventDietaryPanelComponent>
  let el: HTMLElement
  let pipeline: jasmine.SpyObj<EventPipelineService>

  const gluten = { _id: 'n1', kind: 'allergy' as const, allergenKey: 'gluten', label: 'גלוטן', guests: 2 }
  const base: MenuEvent = {
    _id: 'e1',
    name: 'אירוע',
    eventType: '',
    servingType: '',
    guestCount: 10,
    stage: 'inquiry',
    sections: [
      {
        _id: 's1',
        name: 'עיקריות',
        sortOrder: 0,
        items: [{ recipeId: 'r1', recipeType: 'dish', derivedPortions: 1 }]
      }
    ],
    dietaryNeeds: [gluten]
  }

  function make(event: MenuEvent, canEdit = true) {
    fixture = TestBed.createComponent(EventDietaryPanelComponent)
    fixture.componentRef.setInput('event', event)
    fixture.componentRef.setInput('canEdit', canEdit)
    fixture.detectChanges()
    el = fixture.nativeElement
  }

  const click = (sel: string) => {
    ;(el.querySelector(sel) as HTMLElement).click()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    pipeline = jasmine.createSpyObj<EventPipelineService>('EventPipelineService', ['saveDietary'])
    pipeline.saveDietary.and.resolveTo({ ok: true, event: base })
    const recipes = new Map([
      ['r1', { _id: 'r1', nameHebrew: 'פסטה', ingredients: [{ type: 'product', referenceId: 'p1' }] }]
    ])
    const products = new Map([['p1', { _id: 'p1', allergens: ['gluten'] }]])
    await TestBed.configureTestingModule({
      imports: [EventDietaryPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: EventPipelineService, useValue: pipeline },
        {
          provide: KitchenStateService,
          useValue: { recipesById_: signal(recipes), productsById_: signal(products) }
        },
        { provide: MetadataRegistryService, useValue: { allAllergens_: signal(['gluten', 'nuts']) } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
  })

  it('shows the stored need with its guest count', () => {
    make(base)
    expect(el.textContent).toContain('× 2')
  })

  it('draws a need as a row, with the actions column only for an editor', () => {
    make(base)
    expect(el.querySelector('li.c-rows__row .dietary-remove')).not.toBeNull()
    expect(el.querySelectorAll('li.c-rows__head > span').length).toBe(5)
    make(base, false)
    expect(el.querySelector('li.c-rows__row')).not.toBeNull()
    expect(el.querySelectorAll('li.c-rows__head > span').length).toBe(4)
    expect(el.querySelector('.dietary-remove')).toBeNull()
  })

  it('removes a row locally and enables save', () => {
    make(base)
    expect(el.querySelector('.dietary-actions button')?.getAttribute('disabled')).toBeNull()
    click('.dietary-remove')
    expect(el.querySelectorAll('.dietary-row').length).toBe(0)
    expect(el.textContent).toContain('event_dietary_empty')
  })

  it('adds a vegan row', () => {
    make({ ...base, dietaryNeeds: [] })
    const cmp = fixture.componentInstance as unknown as { setKind(k: string): void; add(): void }
    cmp.setKind('vegan')
    cmp.add()
    fixture.detectChanges()
    expect(el.querySelectorAll('.dietary-row').length).toBe(1)
    expect(el.textContent).toContain('event_dietary_kind_vegan')
  })

  it('names the dish that holds a flagged allergen', () => {
    make(base)
    expect(el.querySelector('.dietary-warning')?.textContent).toContain('פסטה')
  })

  it('read-only mode hides the add row, trash and save', () => {
    make(base, false)
    expect(el.querySelector('.dietary-add')).toBeNull()
    expect(el.querySelector('.dietary-remove')).toBeNull()
    expect(el.querySelector('.dietary-actions')).toBeNull()
  })

  it('a finished event is read-only even with the edit right', () => {
    make({ ...base, stage: 'finished' }, true)
    expect(el.querySelector('.dietary-add')).toBeNull()
  })

  it('a failed save keeps the draft and shows the error', async () => {
    pipeline.saveDietary.and.resolveTo({ ok: false, code: null })
    make({ ...base, dietaryNeeds: [] })
    const cmp = fixture.componentInstance as unknown as { setKind(k: string): void; add(): void; save(): Promise<void> }
    cmp.setKind('kosher')
    cmp.add()
    await cmp.save()
    fixture.detectChanges()
    expect(pipeline.saveDietary).toHaveBeenCalled()
    expect(el.querySelectorAll('.dietary-row').length).toBe(1)
    expect(el.querySelector('.dietary-error')).not.toBeNull()
  })
})
