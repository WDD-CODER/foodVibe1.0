import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import { computeEventPlan } from 'src/app/core/engine/event-plan.engine'
import {
  FIXTURE_SUPPLIERS,
  buildFixtureInput,
  makeEvent,
  makeInput,
  makeProduct,
  makeRecipe,
  productIng
} from 'src/app/core/engine/testing/event-plan.fixture'
import type { EventPlan, EventPlanInput } from 'src/app/core/engine/event-plan.types'
import { buildPrepSheetGroups, prepSheetTableRows } from 'src/app/core/utils/prep-sheet-groups.util'
import { ExportService } from '@services/export.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import type { MenuEvent } from '@models/menu-event.model'
import { StationRegistryService } from '@services/station-registry.service'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { PrepSheetService } from '@services/prep-sheet.service'
import { UserMsgService } from '@services/user-msg.service'
import type { PrepSheet, PrepSheetSaveResult } from '@models/prep-sheet.model'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import type { Supplier } from '@models/supplier.model'
import { PrepSheetsComponent } from './prep-sheets.component'

const TEXTS: Record<string, string> = {
  general_group: 'כללי',
  prep_sheets_no_preps: 'אין הכנות במנה זו',
  prep_sheets_page_footer: 'עמוד {x} מתוך {y} · {group}',
  prep_sheets_guests: '{n} סועדים',
  prep_sheets_for_dish: 'למנה',
  kg: 'ק"ג',
  no_supplier: 'ללא ספק'
}

describe('PrepSheetsComponent', () => {
  let fixture: ComponentFixture<PrepSheetsComponent>
  let component: PrepSheetsComponent
  let input: EventPlanInput
  let plan: EventPlan
  let exportService: jasmine.SpyObj<ExportService>
  let printSpy: jasmine.Spy
  let prepSheets: jasmine.SpyObj<PrepSheetService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let savedSheet: PrepSheet | null
  let loadOnHand: jasmine.Spy
  /** An input other than the shared fixture. */
  let extra: EventPlanInput | null
  const storedEvents = signal<MenuEvent[]>([])

  const t = (key: string): string => TEXTS[key] ?? key
  const el = (): HTMLElement => fixture.nativeElement as HTMLElement
  const pages = (): HTMLElement[] => Array.from(el().querySelectorAll<HTMLElement>('.prep-page'))
  const styleText = (): string =>
    Array.from(document.head.querySelectorAll('style'))
      .map((s) => s.textContent ?? '')
      .filter((text) => text.includes('@page pg-'))
      .join('\n')

  function create(mode: 'by_dish' | 'by_category' | 'by_station' | 'by_supplier' = 'by_station'): void {
    input = extra ?? buildFixtureInput()
    for (const r of input.recipes) r.defaultStation = r._id === 'r-salad' ? 'קר' : ''
    plan = computeEventPlan(input)
    const planService = jasmine.createSpyObj<EventPlanService>('EventPlanService', ['planFor'])
    planService.planFor.and.callFake(() => plan)
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => TEXTS[k ?? ''] ?? k ?? '')
    exportService = jasmine.createSpyObj<ExportService>('ExportService', ['exportChecklist'])
    exportService.exportChecklist.and.resolveTo()
    const kitchenState = {
      recipes_: signal(input.recipes),
      recipesById_: signal(new Map(input.recipes.map((r) => [r._id, r]))),
      productsById_: signal(new Map(input.products.map((p) => [p._id, p]))),
      suppliersById_: signal(
        new Map(
          [...FIXTURE_SUPPLIERS, ...['A', 'B'].map((id) => ({ _id: id, nameHebrew: id }) as Supplier)].map((s) => [
            s._id,
            s
          ])
        )
      )
    }
    prepSheets = jasmine.createSpyObj<PrepSheetService>('PrepSheetService', ['forEvent', 'save'])
    prepSheets.forEvent.and.callFake(() => Promise.resolve(savedSheet))
    prepSheets.save.and.resolveTo({ changed: 2, removed: 0, added: 0 } as unknown as PrepSheetSaveResult)
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    TestBed.configureTestingModule({
      imports: [PrepSheetsComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        { provide: PrepSheetService, useValue: prepSheets },
        { provide: UserMsgService, useValue: userMsg },
        { provide: StockCountService, useValue: { loadOnHand } },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: storedEvents } },
        { provide: EventPlanService, useValue: planService },
        { provide: KitchenStateService, useValue: kitchenState },
        { provide: StationRegistryService, useValue: { stations_: signal(['חם', 'קר']) } },
        { provide: TranslationService, useValue: translation },
        { provide: ExportService, useValue: exportService },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error', 'warn']) }
      ]
    })
    fixture = TestBed.createComponent(PrepSheetsComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('event', input.event)
    fixture.componentRef.setInput('mode', mode)
    fixture.detectChanges()
  }

  beforeEach(() => {
    printSpy = spyOn(window, 'print')
    savedSheet = null
    extra = null
    loadOnHand = jasmine.createSpy('loadOnHand').and.resolveTo([])
    storedEvents.set([])
  })

  const liveButton = (): HTMLButtonElement => el().querySelector<HTMLButtonElement>('[data-testid="prep-live-save"]')!

  async function settle(): Promise<void> {
    await fixture.whenStable()
    fixture.detectChanges()
  }

  describe('live sheet button (plan 848)', () => {
    it('offers «save» when the event has no live sheet, and saves the station lines with a toast', async () => {
      create('by_dish')
      await settle()
      expect(prepSheets.forEvent).toHaveBeenCalledWith(input.event._id)
      expect(liveButton().textContent).toContain('live_prep_save')
      liveButton().click()
      await settle()
      expect(prepSheets.save).toHaveBeenCalledTimes(1)
      const [eventId, body] = prepSheets.save.calls.mostRecent().args
      expect(eventId).toBe(input.event._id)
      expect(body).toEqual(jasmine.objectContaining({ eventName: 'אירוע בדיקה', eventDate: '2026-11-20', guests: 100 }))
      expect(body.lines.length).toBeGreaterThan(0)
      expect(body.lines.every((l) => l.station === 'קר' || l.station === '')).toBeTrue()
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('live_prep_saved')
      expect(liveButton().textContent).toContain('live_prep_update')
    })

    it('stores the stored event\'s updatedAt, so the live page shows no "event changed" note after a save', async () => {
      create()
      storedEvents.set([{ _id: input.event._id, updatedAt: 900 } as MenuEvent])
      await settle()
      liveButton().click()
      await settle()
      const body = prepSheets.save.calls.mostRecent().args[1]
      // The note shows only when the event's updatedAt is later than the sheet's eventUpdatedAt.
      expect(body.eventUpdatedAt).toBeGreaterThanOrEqual(900)
    })

    it('offers «update» when the event has a sheet, and toasts the changed count', async () => {
      savedSheet = { _id: 's1' } as unknown as PrepSheet
      create()
      await settle()
      expect(liveButton().textContent).toContain('live_prep_update')
      liveButton().click()
      await settle()
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('live_prep_updated')
    })

    it('a failed save shows the error toast and keeps the window open', async () => {
      create()
      prepSheets.save.and.rejectWith(new Error('x'))
      await settle()
      liveButton().click()
      await settle()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('live_prep_save_failed')
      expect(el().querySelector('[role="dialog"]')).toBeTruthy()
    })

    it('is blocked with a reason when the event has no date or nothing to prep', async () => {
      create()
      fixture.componentRef.setInput('event', { ...input.event, eventDate: undefined })
      await settle()
      expect(liveButton().getAttribute('aria-disabled')).toBe('true')
      liveButton().click()
      await settle()
      expect(prepSheets.save).not.toHaveBeenCalled()
      plan = { ...plan, prepLines: [] }
      fixture.componentRef.setInput('event', { ...input.event })
      await settle()
      expect(liveButton().getAttribute('aria-disabled')).toBe('true')
      liveButton().click()
      await settle()
      expect(prepSheets.save).not.toHaveBeenCalled()
    })
  })

  it('shows one page per group with the title, event line and a printed box per row', () => {
    create()
    expect(pages().length).toBe(1)
    const page = pages()[0]
    expect(page.querySelector('.prep-title')?.textContent).toBe('קר')
    expect(page.querySelector('.prep-meta')?.textContent).toContain('אירוע בדיקה · 20.11.2026 · 100 סועדים')
    expect(page.querySelectorAll('tbody .prep-box').length).toBe(1)
  })

  it('renders the same cells as prepSheetTableRows', () => {
    create()
    const [group] = buildPrepSheetGroups(
      plan,
      input.event,
      new Map(input.recipes.map((r) => [r._id, r])),
      'by_station',
      t,
      ['חם', 'קר']
    )
    const expected = prepSheetTableRows(group, t)
    const header = Array.from(pages()[0].querySelectorAll('thead th:not(.prep-box-cell)')).map((c) => c.textContent)
    const body = Array.from(pages()[0].querySelectorAll('tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td:not(.prep-box-cell)')).map((c) => c.textContent)
    )
    expect(header).toEqual(expected[0].map(String))
    expect(body).toEqual(expected.slice(1).map((r) => r.map(String)))
  })

  it('by dish: the dish without preps lists its products', () => {
    create('by_dish')
    expect(pages().length).toBe(2)
    expect(pages()[1].querySelector('tbody td:not(.prep-box-cell)')?.textContent).toBe('עגבנייה')
    expect(pages()[1].querySelector('app-empty-state')).toBeNull()
  })

  it('by dish: a dish with nothing to list shows its empty text', () => {
    create('by_dish')
    plan = { ...plan, ingredientLines: plan.ingredientLines?.filter((l) => l.dishId !== 'r-pasta') }
    fixture.componentRef.setInput('event', { ...input.event })
    fixture.detectChanges()
    expect(pages().length).toBe(2)
    expect(pages()[1].querySelector('app-empty-state')?.textContent).toContain('אין הכנות במנה זו')
  })

  it('unchecking a group marks its page is-excluded and drops its @page rule', () => {
    create('by_dish')
    const boxes = el().querySelectorAll<HTMLInputElement>('.prep-choose-item input')
    expect(boxes.length).toBe(2)
    expect(pages().every((p) => !p.classList.contains('is-excluded'))).toBeTrue()
    boxes[1].click()
    fixture.detectChanges()
    expect(pages()[0].classList.contains('is-excluded')).toBeFalse()
    expect(pages()[1].classList.contains('is-excluded')).toBeTrue()
    expect(styleText()).toContain('@page pg-0')
    expect(styleText()).not.toContain('@page pg-1')
  })

  it('"הדפס" calls window.print and is disabled when nothing is chosen', () => {
    create()
    const print = el().querySelector<HTMLButtonElement>('.prep-print') as HTMLButtonElement
    print.click()
    expect(printSpy).toHaveBeenCalledTimes(1)
    el().querySelector<HTMLInputElement>('.prep-choose-item input')?.click()
    fixture.detectChanges()
    expect(print.getAttribute('aria-disabled')).toBe('true')
  })

  it('adds the body class and one @page rule per printed group with the footer text, and removes both on destroy', () => {
    create('by_dish')
    expect(document.body.classList.contains('prep-sheets-open')).toBeTrue()
    const css = styleText()
    expect(css).toContain('@page pg-0 { size: A4 portrait; margin: 12mm;')
    expect(css).toContain('@page pg-1')
    expect(css).toContain('content: "עמוד " counter(page) " מתוך " counter(pages) " · " "סלט"')
    expect(css).toContain('" · " "פסטה"')
    fixture.destroy()
    expect(document.body.classList.contains('prep-sheets-open')).toBeFalse()
    expect(styleText()).toBe('')
  })

  it('escapes quotes and backslashes of a group name in the @page footer', () => {
    create('by_station')
    input.recipes[0].defaultStation = 'ק"ר\\x'
    plan = computeEventPlan(input)
    fixture.componentRef.setInput('event', { ...input.event })
    fixture.detectChanges()
    expect(styleText()).toContain('"ק\\"ר\\\\x"')
  })

  it('switching tab shows the supplier pages without an export button, and prints no prices', () => {
    create('by_station')
    const tabs = Array.from(el().querySelectorAll<HTMLButtonElement>('.prep-tabs button'))
    tabs[3].click()
    fixture.detectChanges()
    expect(pages().map((p) => p.querySelector('.prep-title')?.textContent)).toEqual(['ירקן', 'ללא ספק'])
    expect(el().querySelector('.prep-export')).toBeNull()
    expect(el().querySelector('.prep-papers')?.textContent).not.toContain('₪')
  })

  it('exports the active mode through the export service', async () => {
    create('by_category')
    el().querySelector<HTMLButtonElement>('.prep-export')?.click()
    await fixture.whenStable()
    expect(exportService.exportChecklist).toHaveBeenCalledWith(input.event, input.recipes, 'by_category')
  })

  it('emits close on Escape, on the close button and on a backdrop click', () => {
    create()
    let closed = 0
    component.close.subscribe(() => closed++)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    ;(el().querySelector('.prep-bar .c-icon-btn') as HTMLElement).click()
    ;(el().querySelector('.c-modal-overlay') as HTMLElement).click()
    expect(closed).toBe(3)
  })

  it('draws the prep table with the shared table class', () => {
    create()
    expect(pages()[0].querySelector('table')?.classList.contains('c-table')).toBeTrue()
  })

  it('Escape emits close once, through the shared frame', () => {
    create()
    let closed = 0
    component.close.subscribe(() => closed++)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toBe(1)
    expect(el().querySelector('[role="dialog"]')).toBeTruthy()
  })

  it('by supplier: the same supplier as the order sheet once the shelf is counted, the plain one when it cannot be read', async () => {
    const product = makeProduct({
      _id: 'p',
      nameHebrew: 'תה',
      sources: [
        { supplierId: 'A', price: 10 },
        { supplierId: 'B', price: 9 }
      ],
      purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10, uom: 'kg', supplierIds: ['B'] }]
    })
    const dish = makeRecipe({ _id: 'd', nameHebrew: 'd', recipeType: 'dish', ingredients: [productIng('p', 10, 'kg')] })
    extra = makeInput(makeEvent([{ recipeId: 'd', derivedPortions: 1 }]), [product], [dish])
    loadOnHand.and.resolveTo([{ productId: 'p', baseQuantity: 7, countedAt: Date.now() }])
    const titles = (): string[] =>
      (component as unknown as { groups_: () => { key: string }[] }).groups_().map((g) => g.key)
    create('by_supplier')
    expect(titles()).toEqual(['B'])
    await settle()
    expect(titles()).toEqual(['A'])

    TestBed.resetTestingModule()
    loadOnHand.and.rejectWith(new Error('403'))
    create('by_supplier')
    await settle()
    expect(titles()).toEqual(['B'])
  })

  it('says there is nothing to print when the plan has no groups', () => {
    create('by_station')
    plan = { ...plan, prepLines: [] }
    fixture.componentRef.setInput('event', { ...input.event })
    fixture.detectChanges()
    expect(pages().length).toBe(0)
    expect(el().querySelector('app-empty-state')?.textContent).toContain('prep_sheets_nothing')
  })
})
