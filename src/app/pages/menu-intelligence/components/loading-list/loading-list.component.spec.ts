import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { EquipmentDataService } from '@services/equipment-data.service'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LogisticsItemRegistryService } from '@services/logistics-item-registry.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import type { Equipment } from '@models/equipment.model'
import type { MenuEvent } from '@models/menu-event.model'
import { LoadingListComponent } from './loading-list.component'

const eq = (id: string, ownedQuantity: number): Equipment => ({
  _id: id,
  nameHebrew: 'ציוד ' + id,
  category: 'tool',
  ownedQuantity,
  scalingRule: { perGuests: 50, minQuantity: 2, maxQuantity: 4 },
  isConsumable: false,
  createdAt: 1,
  updatedAt: 1
})

const answer = (itemKey: string, extra: Record<string, unknown> = {}) => ({
  itemKey,
  phase: 'site_visit' as const,
  section: 'space',
  status: 'needed' as const,
  payer: 'ours' as const,
  at: 1,
  by: 'u',
  byName: 'U',
  ...extra
})

describe('LoadingListComponent', () => {
  let fixture: ComponentFixture<LoadingListComponent>
  let el: HTMLElement
  let pipeline: jasmine.SpyObj<EventPipelineService>
  const store = signal<MenuEvent[]>([])
  const equipment = signal<Equipment[]>([])
  const recipes = signal(new Map<string, unknown>())
  let canMoney = true

  const event = (extra: Partial<MenuEvent> = {}): MenuEvent => ({
    _id: 'e1',
    name: 'אירוע',
    eventType: '',
    servingType: '',
    guestCount: 220,
    sections: [],
    stage: 'inquiry',
    siteLogistics: { answers: [answer('adhoc:1', { label: 'מנגל פחמים' })] },
    ...extra
  })
  const create = async () => {
    fixture = TestBed.createComponent(LoadingListComponent)
    fixture.componentRef.setInput('eventId', 'e1')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    el = fixture.nativeElement
  }
  const boxes = () => Array.from(el.querySelectorAll<HTMLInputElement>('.loading-table tbody input[type=checkbox]'))

  beforeEach(async () => {
    store.set([event()])
    equipment.set([eq('a', 3)])
    recipes.set(new Map())
    canMoney = true
    pipeline = jasmine.createSpyObj<EventPipelineService>('EventPipelineService', ['saveLoading', 'saveReturn'])
    pipeline.saveLoading.and.resolveTo({ ok: true, event: event() })
    pipeline.saveReturn.and.resolveTo({ ok: true, event: event() })
    await TestBed.configureTestingModule({
      imports: [LoadingListComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MenuEventDataService, useValue: { allMenuEvents_: store.asReadonly() } },
        {
          provide: EquipmentDataService,
          useValue: { allEquipment_: equipment.asReadonly(), ensureLoaded: () => Promise.resolve() }
        },
        { provide: EventPipelineService, useValue: pipeline },
        { provide: KitchenStateService, useValue: { recipesById_: recipes.asReadonly() } },
        { provide: PermissionService, useValue: { can: () => canMoney } },
        {
          provide: LogisticsItemRegistryService,
          useValue: { sections_: () => ['space'], sectionLabel: (k: string) => `logistics_section_${k}` }
        },
        // Plan 948: the loaded-by line keeps its template so the filled name and time can be checked.
        {
          provide: TranslationService,
          useValue: { translate: (k: string) => (k === 'loading_loaded_by' ? 'נטען על ידי {name} · {time}' : k) }
        }
      ]
    }).compileComponents()
  })

  it('shows the equipment row with its shortage and the ad-hoc logistics row', async () => {
    await create()
    const text = el.textContent ?? ''
    expect(text).toContain('ציוד a')
    expect(text).toContain('מנגל פחמים')
    expect(el.querySelector('.c-chip--red')?.textContent?.trim()).toBe('1')
    expect(boxes().length).toBe(2)
  })

  it('leaves out the answers of a question hidden on the event', async () => {
    store.set([event({ siteLogistics: { answers: [answer('adhoc:1', { label: 'מנגל' })], hiddenKeys: ['adhoc:1'] } })])
    await create()
    expect(el.textContent).not.toContain('מנגל')
  })

  it('a tick calls saveLoading with the row key and the new state', async () => {
    await create()
    boxes()[0].click()
    expect(pipeline.saveLoading).toHaveBeenCalledWith('e1', 'eq:a', true)
  })

  describe('plan 948: who loaded each row', () => {
    const loadedBy = () => Array.from(el.querySelectorAll('[data-testid="loading-loaded-by"]'))
    const israelTime = (at: number) =>
      new Date(at).toLocaleTimeString('he-IL', {
        timeZone: 'Asia/Jerusalem',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      })

    it('a row loaded today shows the name and its Israel time under the item', async () => {
      const at = Date.now()
      store.set([
        event({ siteLogistics: { answers: [], loaded: [{ key: 'eq:a', at, by: 'st1', byName: 'מיכל סגל' }] } })
      ])
      await create()
      const lines = loadedBy()
      expect(lines.length).toBe(1)
      expect(lines[0].textContent?.trim()).toBe(`נטען על ידי מיכל סגל · ${israelTime(at)}`)
      expect(lines[0].classList).toContain('loading-hint')
      expect(lines[0].closest('td')?.textContent).toContain('ציוד a')
    })

    it('a row loaded on another day also shows its day', async () => {
      const at = Date.UTC(2026, 0, 5, 12, 5) // 14:05 in Israel, 05/01
      store.set([
        event({ siteLogistics: { answers: [], loaded: [{ key: 'eq:a', at, by: 'st1', byName: 'מיכל סגל' }] } })
      ])
      await create()
      expect(loadedBy()[0].textContent?.trim()).toBe('נטען על ידי מיכל סגל · 05/01 14:05')
    })

    it('a row not loaded shows no such line', async () => {
      store.set([event({ siteLogistics: { answers: [answer('adhoc:1', { label: 'מנגל פחמים' })] } })])
      await create()
      expect(boxes().length).toBe(2)
      expect(loadedBy().length).toBe(0)
    })

    it('a stamp with an empty byName shows no line', async () => {
      store.set([event({ siteLogistics: { answers: [], loaded: [{ key: 'eq:a', at: 1, by: 'st1', byName: '' }] } })])
      await create()
      expect(boxes()[0].checked).toBeTrue()
      expect(loadedBy().length).toBe(0)
    })
  })

  it('a ticked row is checked and the progress counts it', async () => {
    store.set([event({ siteLogistics: { answers: [], loaded: [{ key: 'eq:a', at: 1, by: 'u', byName: 'U' }] } })])
    await create()
    expect(boxes()[0].checked).toBeTrue()
    expect(el.querySelector('.loading-progress')?.textContent).toBe('loading_list_progress')
  })

  it('a finished event disables every box', async () => {
    store.set([event({ stage: 'finished' })])
    await create()
    expect(boxes().every((b) => b.getAttribute('aria-disabled') === 'true')).toBeTrue()
    boxes()[0].click()
    expect(pipeline.saveLoading).not.toHaveBeenCalled()
  })

  it('no rows: the empty state and a disabled print button', async () => {
    equipment.set([])
    store.set([event({ siteLogistics: { answers: [] } })])
    await create()
    expect(el.querySelector('app-empty-state')).not.toBeNull()
    expect(el.querySelector<HTMLButtonElement>('.loading-actions .c-btn-primary')!.getAttribute('aria-disabled')).toBe(
      'true'
    )
  })

  it('adds the print body class and removes it on destroy; the print button prints', async () => {
    await create()
    expect(document.body.classList.contains('loading-list-open')).toBeTrue()
    const printSpy = spyOn(window, 'print')
    el.querySelector<HTMLButtonElement>('.loading-actions .c-btn-primary')!.click()
    expect(printSpy).toHaveBeenCalled()
    fixture.destroy()
    expect(document.body.classList.contains('loading-list-open')).toBeFalse()
  })

  describe('plan 853 - dishes, rent block and returns', () => {
    const withDish = () => {
      equipment.set([{ ...eq('a', 1), scalingRule: undefined }])
      recipes.set(
        new Map([
          [
            'r1',
            {
              nameHebrew: 'אורז',
              logistics: { baseline: [{ equipmentId: 'a', quantity: 2, phase: 'service', isCritical: true }] }
            }
          ]
        ])
      )
      store.set([
        event({
          sections: [
            { _id: 's', name: 'x', sortOrder: 0, items: [{ recipeId: 'r1', recipeType: 'dish', derivedPortions: 1 }] }
          ],
          siteLogistics: { answers: [] }
        })
      ])
    }
    const num = (label: string) => el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
    const type = (input: HTMLInputElement, value: string) => {
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const buttons = (text: string) =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('.loading-row-actions button')).filter((b) =>
        b.textContent?.includes(text)
      )
    const openReturn = () => {
      Array.from(el.querySelectorAll<HTMLButtonElement>('.loading-views button'))[1].click()
      fixture.detectChanges()
    }

    it('a dish equipment row shows its dish name and the critical chip, with no guest rule', async () => {
      withDish()
      await create()
      expect(el.textContent).toContain('ציוד a')
      expect(el.querySelector('.loading-hint')?.textContent).toContain('אורז')
      expect(el.textContent).toContain('loading_critical')
    })

    it('a short item shows in the rent block; no block when nothing is short', async () => {
      withDish()
      await create()
      expect(el.querySelector('.loading-rent')?.textContent).toContain('ציוד a')
      fixture.destroy()
      equipment.set([{ ...eq('a', 5), scalingRule: undefined }])
      await create()
      expect(el.querySelector('.loading-rent')).toBeNull()
    })

    it('saves the typed numbers with the row quantity and label', async () => {
      withDish()
      await create()
      openReturn()
      type(num('loading_return_col_missing ציוד a'), '1')
      buttons('loading_return_save')[0].click()
      expect(pipeline.saveReturn).toHaveBeenCalledWith(
        'e1',
        jasmine.objectContaining({ key: 'eq:a', label: 'ציוד a', planned: 2, returned: 0, missing: 1, broken: 0 })
      )
    })

    it('a sum above the planned quantity disables save with the reason', async () => {
      withDish()
      await create()
      openReturn()
      type(num('loading_return_col_missing ציוד a'), '3')
      expect(buttons('loading_return_save')[0].getAttribute('aria-disabled')).toBe('true')
      buttons('loading_return_save')[0].click()
      expect(pipeline.saveReturn).not.toHaveBeenCalled()
    })

    it('"all back" sends returned = planned and zeros', async () => {
      withDish()
      await create()
      openReturn()
      buttons('loading_return_all_back')[0].click()
      expect(pipeline.saveReturn).toHaveBeenCalledWith(
        'e1',
        jasmine.objectContaining({ returned: 2, missing: 0, broken: 0 })
      )
    })

    it('the cost box and cost total are hidden for a non-owner and shown for the owner', async () => {
      withDish()
      canMoney = false
      await create()
      openReturn()
      expect(el.querySelector('.loading-cost')).toBeNull()
      expect(el.querySelector('.loading-totals-cost')).toBeNull()
      fixture.destroy()
      canMoney = true
      await create()
      openReturn()
      expect(el.querySelector('.loading-cost')).not.toBeNull()
      expect(el.querySelector('.loading-totals-cost')).not.toBeNull()
    })

    it('a failed save keeps the typed numbers', async () => {
      withDish()
      pipeline.saveReturn.and.resolveTo({ ok: false, code: null })
      await create()
      openReturn()
      type(num('loading_return_col_missing ציוד a'), '1')
      buttons('loading_return_save')[0].click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(num('loading_return_col_missing ציוד a').value).toBe('1')
    })

    it('the totals line follows typing before save', async () => {
      withDish()
      await create()
      openReturn()
      type(num('loading_return_col_broken ציוד a'), '2')
      expect(el.querySelector('.loading-totals-counts')?.textContent).toBe('loading_return_totals')
      expect(fixture.componentInstance['summary_']().broken).toBe(2)
    })

    it('a finished event disables the return save and all-back buttons', async () => {
      withDish()
      store.set([{ ...store()[0], stage: 'finished' }])
      await create()
      openReturn()
      expect(buttons('loading_return_save')[0].getAttribute('aria-disabled')).toBe('true')
      expect(buttons('loading_return_all_back')[0].getAttribute('aria-disabled')).toBe('true')
      expect(num('loading_return_col_missing ציוד a').getAttribute('aria-disabled')).toBe('true')
    })
  })

  describe('plan 938 - the locked returns tab says how to open the event', () => {
    const lockedLine = async () => {
      await create()
      Array.from(el.querySelectorAll<HTMLButtonElement>('.loading-views button'))[1].click()
      fixture.detectChanges()
      return el.querySelector('.loading-locked')?.textContent?.trim()
    }

    it('tells the owner how to reopen a finished event', async () => {
      store.set([event({ stage: 'finished' })])
      expect(await lockedLine()).toBe('loading_return_finished_owner')
    })

    it('tells a user without money permission who can', async () => {
      canMoney = false
      store.set([event({ stage: 'finished' })])
      expect(await lockedLine()).toBe('loading_return_finished_staff')
    })

    it('shows neither line on an event that is not finished', async () => {
      expect(await lockedLine()).toBeUndefined()
    })
  })

  it('the close button emits close', async () => {
    await create()
    let closed = false
    fixture.componentInstance.close.subscribe(() => (closed = true))
    el.querySelector<HTMLButtonElement>('.loading-actions .c-icon-btn')!.click()
    expect(closed).toBeTrue()
  })
})
