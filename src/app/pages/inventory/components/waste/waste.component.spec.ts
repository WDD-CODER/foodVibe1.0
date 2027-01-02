import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { WasteExportService } from '@services/waste-export.service'
import { ExportPreviewComponent } from 'src/app/shared/export-preview/export-preview.component'
import { StockCountService } from '../../services/stock-count.service'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import { LIVE_DEBOUNCE_MS, routeLiveChange } from '@services/base-entity-data.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { StationRegistryService } from '@services/station-registry.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { israelDayOf, shiftPrepDay } from '@schemas/entities/prep-sheet.schema'
import { jerusalemEpoch } from '@schemas/front-desk/local-time'
import { WasteService } from './waste.service'
import { WasteComponent } from './waste.component'

const flour = { _id: 'p1', nameHebrew: 'קמח', baseUnit: 'kg', purchaseOptions: [] } as unknown as Product
/** Supplier a's box holds 5 kg, supplier b's 10 kg. */
const boxed = {
  _id: 'box',
  nameHebrew: 'סלמון',
  baseUnit: 'kg',
  purchaseOptions: [
    { unitSymbol: 'ארגז', conversionRate: 5, supplierIds: ['a'] },
    { unitSymbol: 'ארגז', conversionRate: 10, supplierIds: ['b'] }
  ]
} as unknown as Product
const sauce = {
  _id: 'r1',
  nameHebrew: 'רוטב',
  recipeType: 'preparation',
  yieldUnit: 'liter',
  defaultStation: 'גריל'
} as unknown as Recipe

const stored = (id: string, createdBy = 'u1'): WasteEntry =>
  ({
    _id: id,
    businessId: 'b1',
    createdBy,
    createdByName: 'דנה',
    kind: 'product',
    itemId: 'p1',
    itemName: 'קמח',
    quantity: 2,
    unit: 'kg',
    reason: 'expired',
    wastedAt: Date.now()
  }) as unknown as WasteEntry

import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'

/** Plan 896: the pages load the catalog themselves; here it has arrived. */
const catalog = {
  ensureLoaded: () => Promise.resolve(),
  retryLoad: () => Promise.resolve(),
  loadFailed_: signal(false),
  loadState_: signal('ready')
}

describe('WasteComponent', () => {
  let fixture: ComponentFixture<WasteComponent>
  let service: jasmine.SpyObj<WasteService>
  let success: jasmine.Spy
  let error: jasmine.Spy
  let confirm: jasmine.Spy
  let loadOnHand: jasmine.Spy

  async function setup(role: 'owner' | 'staff' = 'owner', entries: WasteEntry[] | Error = []): Promise<void> {
    service = jasmine.createSpyObj<WasteService>('WasteService', ['create', 'void', 'load'])
    if (entries instanceof Error) service.load.and.rejectWith(entries)
    else service.load.and.resolveTo(entries)
    service.create.and.resolveTo(stored('new'))
    service.void.and.resolveTo(stored('a'))
    success = jasmine.createSpy('onSetSuccessMsg')
    error = jasmine.createSpy('onSetErrorMsg')
    confirm = jasmine.createSpy('open').and.resolveTo(true)
    loadOnHand = jasmine.createSpy('loadOnHand').and.resolveTo([])
    TestBed.configureTestingModule({
      imports: [WasteComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        { provide: ProductDataService, useValue: catalog },
        { provide: RecipeDataService, useValue: catalog },
        { provide: DishDataService, useValue: catalog },
        { provide: StockCountService, useValue: { loadOnHand } },
        { provide: WasteService, useValue: service },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal([flour, boxed]),
            recipes_: signal([sauce]),
            productsById_: signal(
              new Map([
                ['p1', flour],
                ['box', boxed]
              ])
            ),
            suppliersById_: signal(new Map([['a', { _id: 'a', nameHebrew: 'השוק' }]])),
            recipesById_: signal(new Map([['r1', sauce]]))
          }
        },
        { provide: StationRegistryService, useValue: { stations_: signal(['גריל']) } },
        { provide: RecipeCostService, useValue: { getCostAsBought: () => 7, getCostForIngredient: () => 7 } },
        { provide: UserService, useValue: { user_: signal({ _id: 'u1', businessRole: role }) } },
        { provide: ConfirmModalService, useValue: { open: confirm } },
        { provide: UserMsgService, useValue: { onSetSuccessMsg: success, onSetErrorMsg: error } },
        { provide: LoggingService, useValue: { error: () => undefined } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(WasteComponent)
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`)
  const all = (id: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`))
  const selectIn = (id: string): CustomSelectComponent =>
    fixture.debugElement.query(By.css(`[data-testid="${id}"]`)).componentInstance
  const amount = (): CounterComponent => fixture.debugElement.query(By.directive(CounterComponent)).componentInstance

  async function fill(itemId: string): Promise<void> {
    selectIn('waste-item').valueChange.emit(itemId)
    amount().valueChange.emit(2)
    el('waste-reason-expired')!.click()
    await settle()
  }

  it('draws no page header: the waste card comes first, under one hidden heading (plan 998)', async () => {
    await setup()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('app-page-header')).toBeNull()
    const headings = host.querySelectorAll('h1')
    expect(headings.length).toBe(1)
    expect(headings[0].classList).toContain('visually-hidden')
    expect(headings[0].textContent?.trim()).toBe('waste_title')
    const blocks = Array.from(host.querySelector('.c-page')!.children)
    expect(blocks.find((block) => !block.classList.contains('visually-hidden'))).toBe(el('waste-form')!)
  })

  it('starts empty with the save button blocked and a reason for it', async () => {
    await setup()
    const save = el('waste-save')!
    expect(save.getAttribute('aria-disabled')).toBe('true')
    expect(amount().value()).toBe(0)
    expect(fixture.nativeElement.querySelector('.wst-reasons .is-on')).toBeNull()
    save.click()
    expect(service.create).not.toHaveBeenCalled()
  })

  it("fills a prep's station and unit", async () => {
    await setup()
    el('waste-kind-prep')!.click()
    await settle()
    selectIn('waste-item').valueChange.emit('r1')
    await settle()
    expect(el('waste-unit-fixed')!.textContent!.trim()).toBe('liter')
    expect(el('waste-station')!.classList).toContain('is-on')
  })

  it('resets the item and amount after a save but keeps the kind, reason and station', async () => {
    await setup()
    el('waste-station')!.click()
    await fill('p1')
    el('waste-save')!.click()
    await settle()
    expect(service.create).toHaveBeenCalledOnceWith({
      kind: 'product',
      itemId: 'p1',
      quantity: 2,
      unit: 'kg',
      reason: 'expired',
      station: 'גריל'
    })
    expect(success).toHaveBeenCalledOnceWith('waste_saved')
    expect(amount().value()).toBe(0)
    expect(el('waste-unit')).toBeNull()
    expect(el('waste-kind-product')!.classList).toContain('is-on')
    expect(el('waste-reason-expired')!.classList).toContain('is-on')
    expect(el('waste-station')!.classList).toContain('is-on')
    expect(all('waste-entry').length).toBe(1)
  })

  it('offers a box once per supplier when their sizes differ, and sends whose box was wasted', async () => {
    await setup()
    await fill('box')
    expect(
      selectIn('waste-unit')
        .options()
        .map((o) => o.label)
    ).toEqual(['kg', 'ארגז · השוק', 'ארגז · supplier_unknown (10 kg)', 'gram'])
    selectIn('waste-unit').valueChange.emit('ארגז|b')
    await settle()
    el('waste-save')!.click()
    await settle()
    expect(service.create.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ itemId: 'box', unit: 'ארגז', supplierId: 'b' })
    )
  })

  it('keeps what was typed when the save fails', async () => {
    await setup()
    service.create.and.rejectWith(new Error('down'))
    await fill('p1')
    el('waste-save')!.click()
    await settle()
    expect(error).toHaveBeenCalledOnceWith('waste_save_failed')
    expect(amount().value()).toBe(2)
    expect(el('waste-unit')).not.toBeNull()
  })

  it('plan 995: a failed cancel says the cancel failed, not the save', async () => {
    await setup('owner', [stored('a')])
    confirm.and.resolveTo(true)
    service.void.and.rejectWith(new Error('down'))
    el('waste-cancel')!.click()
    await settle()
    expect(error).toHaveBeenCalledOnceWith('waste_cancel_failed')
  })

  it('shows the owner the cost of each row and the total', async () => {
    await setup('owner', [stored('a'), stored('b', 'u2')])
    expect(el('waste-cost-total')!.textContent).toContain('₪14.00')
    expect(all('waste-row-cost').length).toBeGreaterThan(0)
    expect(all('waste-cancel').length).toBe(2)
  })

  it('shows staff no cost anywhere and a cancel button only on their own rows', async () => {
    await setup('staff', [stored('a'), stored('b', 'u2')])
    expect(el('waste-cost-total')).toBeNull()
    expect(all('waste-row-cost').length).toBe(0)
    expect(el('waste-report')!.textContent).not.toContain('₪')
    expect(all('waste-cancel').length).toBe(1)
  })

  it('cancels an entry only after the confirm question', async () => {
    await setup('owner', [stored('a')])
    confirm.and.resolveTo(false)
    el('waste-cancel')!.click()
    await settle()
    expect(service.void).not.toHaveBeenCalled()
    confirm.and.resolveTo(true)
    el('waste-cancel')!.click()
    await settle()
    expect(service.void).toHaveBeenCalledOnceWith('a')
    expect(all('waste-entry').length).toBe(0)
  })

  it('names the event on an entry line, and only when it has one (plan 1057)', async () => {
    const ofEvent = { ...stored('b'), eventId: 'e1', eventName: 'חתונה - לוי' } as WasteEntry
    await setup('owner', [stored('a'), ofEvent])
    expect(all('waste-entry').length).toBe(2)
    expect(all('waste-entry-event').map((line) => line.textContent!.trim())).toEqual(['· waste_event'])
  })

  it('says when today and the period are empty', async () => {
    await setup()
    expect(el('waste-today')!.textContent).toContain('waste_empty_today')
    expect(el('waste-empty-period')!.textContent).toContain('waste_empty_period')
  })

  it('shows an error with a retry when loading fails', async () => {
    await setup('owner', new Error('down'))
    expect(el('waste-error')!.textContent).toContain('waste_load_failed')
    service.load.and.resolveTo([])
    el('waste-error')!.querySelector('button')!.click()
    await settle()
    expect(el('waste-error')).toBeNull()
  })

  // Plan 893 - the report leaves the page.
  const preview = (): ExportPreviewComponent | undefined =>
    fixture.debugElement.query(By.directive(ExportPreviewComponent))?.componentInstance

  it('blocks the export with a reason when the period has no entries', async () => {
    await setup()
    expect(el('waste-export')!.getAttribute('aria-disabled')).toBe('true')
    el('waste-export')!.click()
    await settle()
    expect(preview()).toBeUndefined()
  })

  it('opens the preview of the selected period, exports and closes it', async () => {
    await setup('owner', [stored('a')])
    const exported = spyOn(TestBed.inject(WasteExportService), 'exportReport').and.resolveTo()
    el('waste-period-week')!.click()
    await settle()
    el('waste-export')!.click()
    await settle()
    expect(preview()!.payload()!.subtitle).toBe('waste_period_7')
    preview()!.exportClick.emit()
    await settle()
    expect(exported).toHaveBeenCalledOnceWith([jasmine.objectContaining({ _id: 'a' })], 'week')
    expect(preview()).toBeUndefined()
    expect(document.activeElement).toBe(el('waste-export'))
  })

  it('shows the error toast when the export fails', async () => {
    await setup('owner', [stored('a')])
    spyOn(TestBed.inject(WasteExportService), 'exportReport').and.rejectWith(new Error('no'))
    el('waste-export')!.click()
    await settle()
    preview()!.exportClick.emit()
    await settle()
    expect(error).toHaveBeenCalledOnceWith('export_failed')
  })

  // Plan 893 - the waste lowers the stock, and the page says so.
  async function saveProduct(): Promise<void> {
    await fill('p1')
    el('waste-save')!.click()
    await settle()
  }

  it('says what is left of a counted product after the save', async () => {
    await setup()
    loadOnHand.and.resolveTo([{ productId: 'p1', baseQuantity: 3, countedAt: 1 }])
    await saveProduct()
    expect(el('waste-stock-line')!.textContent!.trim()).toBe('waste_stock_now')
    expect(el('waste-stock-line')!.querySelector('a')!.getAttribute('href')).toBe('/inventory/par')
  })

  it('says a product was never counted, and clears the line when the kind changes', async () => {
    await setup()
    await saveProduct()
    expect(el('waste-stock-line')!.textContent!.trim()).toBe('waste_stock_never_counted')
    el('waste-kind-prep')!.click()
    await settle()
    expect(el('waste-stock-line')).toBeNull()
  })

  it('replaces the line on the next save and leaves it out when the read fails', async () => {
    await setup()
    await saveProduct()
    loadOnHand.and.rejectWith(new Error('down'))
    await saveProduct()
    expect(el('waste-stock-line')).toBeNull()
    expect(success).toHaveBeenCalledTimes(2)
  })

  it('reads the stock again after a cancel so the line follows the stock (F-070)', async () => {
    await setup()
    spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k: string) =>
      k === 'waste_stock_now' ? 'now {qty}' : k
    )
    loadOnHand.and.resolveTo([{ productId: 'p1', baseQuantity: 4.5, countedAt: 1 }])
    await saveProduct()
    expect(el('waste-stock-line')!.textContent!.trim()).toBe('now 4.5')
    // the cancel puts the 0.5 back; the stock read now answers 5
    service.load.and.resolveTo([])
    ;(fixture.componentInstance as unknown as { entries_: { set(v: WasteEntry[]): void } }).entries_.set([
      stored('new')
    ])
    loadOnHand.and.resolveTo([{ productId: 'p1', baseQuantity: 5, countedAt: 1 }])
    await settle()
    el('waste-cancel')!.click()
    await settle()
    expect(service.void).toHaveBeenCalledOnceWith('new')
    expect(el('waste-stock-line')!.textContent!.trim()).toBe('now 5')
  })

  it('clears the stock line after cancelling an entry that is not a product', async () => {
    await setup()
    loadOnHand.and.resolveTo([{ productId: 'p1', baseQuantity: 4.5, countedAt: 1 }])
    await saveProduct()
    expect(el('waste-stock-line')).not.toBeNull()
    ;(fixture.componentInstance as unknown as { entries_: { set(v: WasteEntry[]): void } }).entries_.set([
      { ...stored('d'), kind: 'dish', itemId: 'r1' } as WasteEntry
    ])
    await settle()
    el('waste-cancel')!.click()
    await settle()
    expect(el('waste-stock-line')).toBeNull()
  })

  it('sends no wastedAt for today and noon Israel time for another day (F-069)', async () => {
    await setup()
    const today = israelDayOf(Date.now())
    const fiveBack = shiftPrepDay(today, -5)
    await fill('p1')
    const c = fixture.componentInstance as unknown as { date_: { set(v: string): void } }
    c.date_.set(fiveBack)
    await settle()
    el('waste-save')!.click()
    await settle()
    expect(service.create.calls.mostRecent().args[0].wastedAt).toBe(jerusalemEpoch(fiveBack, '12:00'))
    await fill('p1')
    c.date_.set(today)
    await settle()
    el('waste-save')!.click()
    await settle()
    expect('wastedAt' in service.create.calls.mostRecent().args[0]).toBeFalse()
  })

  it('cannot save a day older than 30 days or in the future', async () => {
    await setup()
    const today = israelDayOf(Date.now())
    const c = fixture.componentInstance as unknown as { date_: { set(v: string): void } }
    await fill('p1')
    for (const day of [shiftPrepDay(today, -40), shiftPrepDay(today, 1)]) {
      c.date_.set(day)
      await settle()
      expect(el('waste-save')!.getAttribute('aria-disabled')).toBe('true')
      el('waste-save')!.click()
      await settle()
    }
    expect(service.create).not.toHaveBeenCalled()
  })

  it('shows no stock line after saving a prep or a dish', async () => {
    await setup()
    service.create.and.resolveTo({ ...stored('new'), kind: 'prep', itemId: 'r1' } as WasteEntry)
    await saveProduct()
    expect(loadOnHand).not.toHaveBeenCalled()
    expect(el('waste-stock-line')).toBeNull()
  })

  it('plan 990: the station chips sit as close to their label as the note input does', async () => {
    await setup()
    const chip = el('waste-station')!
    const group = chip.closest<HTMLElement>('.c-chip-group')!
    expect(getComputedStyle(group).paddingBlockStart).toBe('0px')
    const note = fixture.nativeElement.querySelector('#waste-note') as HTMLElement
    const labelBottom = (inner: HTMLElement): number =>
      inner.closest('app-form-field')!.querySelector('label')!.getBoundingClientRect().bottom
    const chipGap = chip.getBoundingClientRect().top - labelBottom(group)
    const noteGap = note.getBoundingClientRect().top - labelBottom(note)
    expect(Math.abs(chipGap - noteGap)).toBeLessThanOrEqual(1)
  })

  describe('a change in another window (plan 1050)', () => {
    const page = () =>
      fixture.componentInstance as unknown as {
        note_: { (): string; set(v: string): void }
        entries_(): WasteEntry[]
        loadState_(): string
        load(): Promise<void>
        save(): Promise<void>
        cancel(e: WasteEntry): Promise<void>
      }
    const ids = (): string[] =>
      page()
        .entries_()
        .map((e) => e._id)
    async function notice(): Promise<void> {
      routeLiveChange('wasteEntries', ['x'], 'create')
      await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
      await settle()
    }

    it('lists the new entry with no loader and keeps the typed form; a failed read keeps the list', async () => {
      await setup('owner', [stored('a')])
      await fill('p1')
      page().note_.set('מגש')
      service.load.and.resolveTo([stored('b'), stored('a')])
      await notice()
      expect(ids()).toEqual(['b', 'a'])
      expect(page().note_()).toBe('מגש')
      expect(amount().value()).toBe(2)
      service.load.and.rejectWith(new Error('down'))
      await notice()
      expect(ids()).toEqual(['b', 'a'])
      expect(page().loadState_()).toBe('ready')
    })

    it('a notice that arrives while the page still loads is read once the page is ready', async () => {
      await setup('owner', [])
      let answer: (list: WasteEntry[]) => void = () => undefined
      service.load.and.callFake(() => new Promise<WasteEntry[]>((resolve) => (answer = resolve)))
      service.load.calls.reset()
      const loading = page().load()
      await notice()
      expect(service.load).toHaveBeenCalledTimes(1)
      service.load.and.resolveTo([stored('b')])
      answer([])
      await loading
      await settle()
      expect(service.load).toHaveBeenCalledTimes(2)
      expect(ids()).toEqual(['b'])
    })

    it('an own save is listed once, also when the refresh brought it first', async () => {
      await setup('owner', [])
      await fill('p1')
      let saved: (e: WasteEntry) => void = () => undefined
      service.create.and.callFake(() => new Promise<WasteEntry>((resolve) => (saved = resolve)))
      const saving = page().save()
      service.load.calls.reset()
      service.load.and.resolveTo([stored('new')])
      await notice()
      expect(service.load).not.toHaveBeenCalled()
      saved(stored('new'))
      await saving
      await settle()
      expect(service.load).toHaveBeenCalledTimes(1)
      expect(ids()).toEqual(['new'])
    })

    it('a read that began before an own cancel does not bring the entry back', async () => {
      await setup('owner', [stored('a')])
      const answers: ((list: WasteEntry[]) => void)[] = []
      service.load.and.callFake(() => new Promise<WasteEntry[]>((resolve) => answers.push(resolve)))
      routeLiveChange('wasteEntries', ['x'], 'create')
      await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
      await page().cancel(stored('a'))
      answers[0]([stored('a')])
      await new Promise((r) => setTimeout(r))
      expect(ids()).toEqual([])
      answers[1]([])
      await settle()
      expect(ids()).toEqual([])
    })
  })
})

describe('WasteComponent — the event of an entry (plan 1057)', () => {
  it('words the event on the entry line, and only when there is one', () => {
    const translate = (key: string): string => (key === 'waste_event' ? 'אירוע: {name}' : key)
    const text = WasteComponent.prototype['eventText'].call({ translation_: { translate } }, {
      eventName: 'חתונה - לוי'
    } as WasteEntry)
    expect(text).toBe('אירוע: חתונה - לוי')
  })
})
