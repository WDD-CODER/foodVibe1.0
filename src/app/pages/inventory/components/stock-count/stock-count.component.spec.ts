import { signal } from '@angular/core'
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { ListChecks, LucideAngularModule, Settings } from 'lucide-angular'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { StockAreaService } from './stock-area.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Product } from '@models/product.model'
import { By } from '@angular/platform-browser'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { GeminiService } from '@services/gemini.service'
import { StockAiDraftComponent } from './stock-ai-draft/stock-ai-draft.component'
import type { StockExtractResponse } from '@schemas/ai-stock-extract.schema'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import { OfflineSyncService } from '@services/offline-sync.service'
import { StockCountService } from '../../services/stock-count.service'
import { StockCountComponent } from './stock-count.component'
import { PastCountsService } from './past-counts.service'
import { StockAreaEditorComponent } from './stock-area-editor/stock-area-editor.component'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { ReturnToService } from '@services/return-to.service'
import { TOOLTIP_TAP_QUERY } from 'src/app/shared/tooltip/tooltip.directive'
import { PHONE_MAX, PHONE_SMALL_MAX, PHONE_SMALL_QUERY, TABLET_MAX } from '@utils/breakpoints'

const product = (id: string, name: string, min = 0): Product =>
  ({ _id: id, nameHebrew: name, baseUnit: 'kg', purchaseOptions: [], minStockLevel: min }) as unknown as Product

describe('StockCountComponent', () => {
  let fixture: ComponentFixture<StockCountComponent>
  let service: jasmine.SpyObj<StockCountService>
  let onSetErrorMsg: jasmine.Spy
  let onSetSuccessMsg: jasmine.Spy
  let onSetWarningMsg: jasmine.Spy
  let logError: jasmine.Spy
  let navigate: jasmine.Spy
  /** Plan 1039: the shared question; every test answers yes unless it says otherwise. */
  let confirmOpen: jasmine.Spy
  let past: jasmine.SpyObj<PastCountsService>
  let saveProduct: jasmine.Spy
  let openUnitCreator: jasmine.Spy
  let unitAdded: Promise<unknown>
  let query: Record<string, string> = {}
  let returnTo = new ReturnToService()

  async function setup(
    products: Product[] = [product('a', 'אורז'), product('b', 'קמח')],
    draft: unknown = null
  ): Promise<void> {
    // Plan 651: the autosave waits 2 s; a mocked clock keeps it from firing while a test waits for the page to settle.
    jasmine.clock().install()
    userSignal = signal({ _id: 'u1', ...(role && { businessRole: role }) })
    service = jasmine.createSpyObj<StockCountService>('StockCountService', [
      'loadOnHand',
      'loadOpenDraft',
      'saveDraft',
      'finalize'
    ])
    service.loadOnHand.and.resolveTo([])
    service.loadOpenDraft.and.resolveTo(draft as never)
    service.saveDraft.and.resolveTo({ _id: 'c1', updatedAt: 5 } as never)
    service.finalize.and.resolveTo({ _id: 'c1' } as never)
    onSetErrorMsg = jasmine.createSpy('onSetErrorMsg')
    onSetSuccessMsg = jasmine.createSpy('onSetSuccessMsg')
    onSetWarningMsg = jasmine.createSpy('onSetWarningMsg')
    logError = jasmine.createSpy('error')
    navigate = jasmine.createSpy('navigate').and.resolveTo(true)
    past = jasmine.createSpyObj<PastCountsService>('PastCountsService', ['list'])
    past.list.and.resolveTo(history as never)
    saveProduct = jasmine.createSpy('saveProduct').and.resolveTo(null)
    openUnitCreator = jasmine.createSpy('openUnitCreator')
    unitAdded = Promise.resolve(null)
    TestBed.configureTestingModule({
      imports: [StockCountComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks, Settings })],
      providers: [
        {
          provide: StockAreaService,
          useValue: {
            areasSorted_: signal(areas),
            loadState_: signal('ready'),
            loadFailed_: signal(false),
            ensureLoaded: () => Promise.resolve(),
            retryLoad: () => Promise.resolve()
          }
        },
        {
          provide: KitchenStateService,
          useValue: { products_: signal(products), suppliersById_: signal(new Map()), saveProduct }
        },
        { provide: StockCountService, useValue: service },
        { provide: UserService, useValue: { user_: userSignal } },
        {
          provide: UnitRegistryService,
          useValue: { getConversion: () => 1, openUnitCreator, awaitProductUnitAdded: () => unitAdded }
        },
        { provide: UserMsgService, useValue: { onSetErrorMsg, onSetSuccessMsg, onSetWarningMsg } },
        { provide: GeminiService, useValue: jasmine.createSpyObj('GeminiService', ['extractStockCount']) },
        { provide: LoggingService, useValue: { error: logError } },
        // Plan 867: the header link to the variance page needs a real router; only `navigate` is replaced.
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        { provide: PastCountsService, useValue: past },
        { provide: ReturnToService, useValue: returnTo },
        { provide: TranslationService, useValue: { translate: (k: string) => unitNames[k] ?? k } }
      ]
    })
    TestBed.inject(Router).navigate = navigate
    confirmOpen = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(true)
    fixture = TestBed.createComponent(StockCountComponent)
    // Plan 655: the width is the test's choice, not the test browser's window: desktop unless a case asks for narrow.
    ;(fixture.componentInstance as unknown as { narrow_: { set(v: boolean): void } }).narrow_.set(narrowMode)
    ;(fixture.componentInstance as unknown as { phone_: { set(v: boolean): void } }).phone_.set(false)
    ;(fixture.componentInstance as unknown as { narrowPhone_: { set(v: boolean): void } }).narrowPhone_.set(false)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  let userSignal = signal<{ _id: string }>({ _id: 'u1' })
  /** Plan 863: the business's storage areas, the user's role and the past counts of the next `setup`. */
  let areas: StockArea[] = []
  let role = ''
  let history: unknown[] = []
  let narrowMode = false
  /** Plan 658: the saved Hebrew names of units, by key (a key with none reads as itself). */
  let unitNames: Record<string, string> = {}

  beforeEach(() => localStorage.clear())

  afterEach(() => {
    localStorage.clear()
    narrowMode = false
    unitNames = {}
    areas = []
    role = ''
    history = []
    jasmine.clock().uninstall()
    returnTo = new ReturnToService()
  })

  /** Plan 762: from here on the tooltips work by tap, as on a phone or a device with no hover. */
  const useTapTooltips = (): void => {
    const real = window.matchMedia.bind(window)
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q === TOOLTIP_TAP_QUERY ? ({ matches: true } as MediaQueryList) : real(q)
    )
  }

  const el = () => fixture.nativeElement as HTMLElement
  const rows = () => Array.from(el().querySelectorAll<HTMLElement>('[data-testid="stk-row"]'))
  const btn = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!
  const chipOf = (row: HTMLElement) => row.querySelector<HTMLInputElement>('input[type="checkbox"]')!
  const comp = () => fixture.componentInstance as unknown as { setAmount(p: Product, n: number): void }

  const save = () => (fixture.componentInstance as unknown as { autosave_(): Promise<void> }).autosave_()

  async function settle(): Promise<void> {
    await fixture.whenStable()
    fixture.detectChanges()
  }

  /**
   * Waits two frames. The shared tooltip closes on any scroll, and opening it makes `whenStable` wait for a frame:
   * a scroll event the test page still owes (another spec left the window scrolled, and this spec's own page changed
   * its height) is sent in that frame and closes the tooltip the moment it opens. Let it go before the click.
   */
  async function pendingScrollSent(): Promise<void> {
    for (let i = 0; i < 2; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  }

  it('marks a row counted when its amount changes and counts it in the header', async () => {
    await setup()
    expect(chipOf(rows()[0]).checked).toBeFalse()
    comp().setAmount(product('a', 'אורז'), 3)
    await settle()
    expect(chipOf(rows()[0]).checked).toBeTrue()
  })

  it('plan 651 (h): sits on app-list-shell with app-page-header; the header has one action, no draft button', async () => {
    await setup()
    expect(el().querySelector('app-list-shell app-page-header')).not.toBeNull()
    const end = el().querySelector<HTMLElement>('app-page-header .ph-end')!
    expect(end.querySelectorAll('button.c-btn-primary').length).toBe(1)
    expect(end.contains(btn('stk-finalize'))).toBeTrue()
    expect(end.querySelector('app-date-field')).not.toBeNull()
    expect(el().querySelector('[data-testid="stk-save-draft"]')).toBeNull()
  })

  describe('plan 653 — narrow screens, compact date, unit after a pick', () => {
    const child = () =>
      fixture.debugElement.query(By.directive(StockAiDraftComponent)).componentInstance as StockAiDraftComponent
    const withCrates = (id: string, name: string): Product =>
      ({
        ...product(id, name),
        purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10 }]
      }) as unknown as Product
    const emitChoose = (): void => {
      child().extracted.emit({
        answer: {
          draftId: null,
          lines: [],
          unmatched: [
            {
              spoken: 'עגבניות',
              status: 'choose',
              quantity: 3,
              spokenUnit: 'ארגזים',
              candidates: [
                { productId: 'a', nameHebrew: 'עגבניות שרי' },
                { productId: 'b', nameHebrew: 'עגבניות רגילות' }
              ]
            }
          ]
        },
        source: 'voice'
      })
    }

    it('(a) the base-amount column sits in the column carousel in the header and in every row', async () => {
      await setup([{ ...product('a', 'אורז'), baseUnit: 'gram' } as Product, product('b', 'קמח')])
      ;(fixture.componentInstance as unknown as { setUnit(p: Product, u: string): void }).setUnit(
        product('a', 'אורז'),
        'kg'
      )
      await settle()
      expect(el().querySelector('app-column-carousel-header')).not.toBeNull()
      expect(rows().every((r) => r.querySelector('app-column-carousel-cell') !== null)).toBeTrue()
    })

    it('(b) no cell of a list row is hidden with display: none', async () => {
      await setup()
      const hidden = rows().flatMap((r) =>
        Array.from(r.querySelectorAll<HTMLElement>('.c-list-body-cell')).filter(
          (c) => getComputedStyle(c).display === 'none'
        )
      )
      expect(hidden.length).toBe(0)
    })

    it('(c) the date is in the header actions area, in a box of at most 12rem', async () => {
      await setup()
      const end = el().querySelector<HTMLElement>('app-page-header .ph-end')!
      const date = end.querySelector<HTMLElement>('[data-testid="stk-date"]')!
      expect(date.querySelector('app-date-field')).not.toBeNull()
      expect(date.classList.contains('stock-count__date')).toBeTrue()
    })

    it('(d) the header strip carries the headings in one row; the old second band is gone', async () => {
      await setup()
      expect(el().querySelectorAll('.c-grid-header-cell').length).toBeGreaterThanOrEqual(4)
      expect(el().querySelector('.stock-count__base-head')).toBeNull()
    })

    it('a picked product gets the spoken unit mapped to its own units (ארגזים → ארגז)', async () => {
      await setup([withCrates('a', 'עגבניות שרי'), product('b', 'עגבניות רגילות')])
      emitChoose()
      await settle()
      el().querySelectorAll<HTMLInputElement>('[data-testid="stk-ai-candidates"] .c-chip--toggle input')[0].click()
      await settle()
      expect(chipOf(rows()[0]).checked).toBeTrue()
      expect(el().querySelector('[data-testid="stk-unit-note"]')).toBeNull()
      const state = (
        fixture.componentInstance as unknown as { rows_(): Record<string, { amount: number; unit: string }> }
      ).rows_()['a']
      expect(state).toEqual(jasmine.objectContaining({ amount: 3, unit: 'ארגז' }))
    })

    it('a picked product without that unit shows the unit note and is not counted', async () => {
      await setup([withCrates('a', 'עגבניות שרי'), product('b', 'עגבניות רגילות')])
      emitChoose()
      await settle()
      el().querySelectorAll<HTMLInputElement>('[data-testid="stk-ai-candidates"] .c-chip--toggle input')[1].click()
      await settle()
      expect(el().querySelector('[data-testid="stk-unit-note"]')).not.toBeNull()
      expect(chipOf(rows()[1]).checked).toBeFalse()
    })

    it('plan 654 (a,b): a line with no unit leaves the row uncounted, with the product units as chips and add-unit', async () => {
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      child().extracted.emit({
        answer: {
          draftId: null,
          lines: [{ productId: 'a', quantity: 3, unit: null, unitMissing: true }],
          unmatched: []
        },
        source: 'text'
      })
      await settle()
      const choice = el().querySelector('[data-testid="stk-unit-choice"]')!
      expect(choice).not.toBeNull()
      expect(choice.querySelectorAll('.c-chip--toggle').length).toBeGreaterThanOrEqual(2)
      expect(choice.querySelector('[data-testid="stk-unit-add"]')).not.toBeNull()
      expect(chipOf(rows()[0]).checked).toBeFalse()
      // The counted mark says why it is blocked (the chip's input, or the row checkbox on a narrow screen).
      expect(rows()[0].querySelector('.stock-count__counted [aria-disabled="true"]')).not.toBeNull()
      choice.querySelector<HTMLInputElement>('input[value="ארגז"]')!.click()
      await settle()
      expect(el().querySelector('[data-testid="stk-unit-choice"]')).toBeNull()
      expect(chipOf(rows()[0]).checked).toBeTrue()
      const state = (
        fixture.componentInstance as unknown as { rows_(): Record<string, { amount: number; unit: string }> }
      ).rows_()['a']
      expect(state).toEqual(jasmine.objectContaining({ amount: 3, unit: 'ארגז' }))
    })

    it('plan 654 (d): after a pick from choose, no unit shows the unit choice', async () => {
      await setup([withCrates('a', 'עגבניות שרי'), product('b', 'עגבניות רגילות')])
      child().extracted.emit({
        answer: {
          draftId: null,
          lines: [],
          unmatched: [
            {
              spoken: 'עגבניות',
              status: 'choose',
              quantity: 3,
              candidates: [{ productId: 'a', nameHebrew: 'עגבניות שרי' }]
            }
          ]
        },
        source: 'voice'
      })
      await settle()
      el().querySelectorAll<HTMLInputElement>('[data-testid="stk-ai-candidates"] .c-chip--toggle input')[0].click()
      await settle()
      expect(el().querySelector('[data-testid="stk-unit-choice"]')).not.toBeNull()
      expect(el().querySelector('[data-testid="stk-unit-note"]')).toBeNull()
      expect(chipOf(rows()[0]).checked).toBeFalse()
    })

    it('plan 654 (e): the base-amount column is not drawn while all its cells are empty, and is drawn once one has a value', async () => {
      await setup()
      expect(el().querySelector('app-column-carousel-header')).toBeNull()
      expect(el().querySelector('app-column-carousel-cell')).toBeNull()
      ;(fixture.componentInstance as unknown as { setUnit(p: Product, u: string): void }).setUnit(
        product('a', 'אורז'),
        'gram'
      )
      await settle()
      expect(el().querySelector('app-column-carousel-header')).not.toBeNull()
      expect(rows().every((r) => r.querySelector('app-column-carousel-cell') !== null)).toBeTrue()
    })

    it('plan 654 (f): the name cell wraps and stays visible', async () => {
      await setup([product('a', 'שם מוצר ארוך מאוד מאוד מאוד מאוד מאוד מאוד מאוד מאוד מאוד')])
      const name = rows()[0].querySelector<HTMLElement>('.stock-count__name')!
      const style = getComputedStyle(name)
      expect(style.whiteSpace).toBe('normal')
      expect(style.textOverflow).not.toBe('ellipsis')
      expect(name.textContent).toContain('שם מוצר ארוך')
    })
  })

  describe('plan 651', () => {
    const comp2 = () =>
      fixture.componentInstance as unknown as {
        setUnit(p: Product, u: string): void
        setAmount(p: Product, n: number): void
      }
    const child = () =>
      fixture.debugElement.query(By.directive(StockAiDraftComponent)).componentInstance as StockAiDraftComponent
    const names = () => rows().map((r) => r.querySelector('.stock-count__name')!.textContent!.trim())

    it('(a) after an AI fill the filled rows are first', async () => {
      await setup([product('a', 'אורז'), product('b', 'קמח'), product('c', 'תפוח')])
      child().extracted.emit({
        answer: { draftId: null, lines: [{ productId: 'c', quantity: 2, unit: 'kg' }], unmatched: [] },
        source: 'text'
      })
      await settle()
      expect(names()[0]).toContain('תפוח')
    })

    it('(b) «העברת המסומנים לראש הרשימה» moves the counted rows first', async () => {
      await setup([product('a', 'אורז'), product('b', 'קמח'), product('c', 'תפוח')])
      comp().setAmount(product('c', 'תפוח'), 1)
      await settle()
      btn('stk-move-counted').click()
      await settle()
      expect(names()[0]).toContain('תפוח')
      expect(btn('stk-move-counted').textContent).toContain('stk_move_counted_top')
    })

    it('(c) a unitNeedsFix row shows the note and is not counted until a unit is picked', async () => {
      await setup()
      child().extracted.emit({
        answer: {
          draftId: null,
          lines: [{ productId: 'b', quantity: 3, unit: null, unitNeedsFix: true, spokenUnit: 'ארגזים' }],
          unmatched: []
        },
        source: 'text'
      })
      await settle()
      const note = el().querySelector('[data-testid="stk-unit-note"]')!
      expect(note.textContent).toContain('stk_unit_needs_fix')
      expect(chipOf(rows()[0]).checked).toBeFalse()
      await save()
      expect(service.saveDraft).not.toHaveBeenCalled()
      comp2().setUnit(product('b', 'קמח'), 'kg')
      await settle()
      expect(el().querySelector('[data-testid="stk-unit-note"]')).toBeNull()
      expect(chipOf(rows()[0]).checked).toBeTrue()
    })

    describe('a box that is 5 kg from one supplier and 10 kg from another', () => {
      const salmon = {
        ...product('s', 'סלמון'),
        purchaseOptions: [
          { unitSymbol: 'ארגז', conversionRate: 5, supplierIds: ['a'] },
          { unitSymbol: 'ארגז', conversionRate: 10, supplierIds: ['b'] }
        ]
      } as unknown as Product

      it('is counted by the supplier picked: base amount and saved line', async () => {
        await setup([salmon])
        comp().setAmount(salmon, 2)
        comp2().setUnit(salmon, 'ארגז|b')
        await settle()
        expect(rows()[0].textContent).toContain('20')
        await save()
        expect(service.saveDraft.calls.argsFor(0)[0].lines).toEqual([
          { productId: 's', quantity: 2, unit: 'ארגז', supplierId: 'b' }
        ])
      })

      it('spoken or saved without its supplier, waits for the unit and is not counted', async () => {
        await setup([salmon])
        child().extracted.emit({
          answer: { draftId: null, lines: [{ productId: 's', quantity: 2, unit: 'ארגז' }], unmatched: [] },
          source: 'voice'
        })
        await settle()
        expect(el().querySelector('[data-testid="stk-unit-choice"]')).not.toBeNull()
        expect(chipOf(rows()[0]).checked).toBeFalse()
      })

      const oldDraft = {
        _id: 'd9',
        status: 'draft',
        countedAt: Date.now(),
        updatedAt: 1,
        lines: [
          { productId: 'b', quantity: 1, unit: 'kg', baseQuantity: 1 },
          { productId: 's', quantity: 2, unit: 'ארגז', baseQuantity: 10 }
        ]
      }

      it('an old draft line without its supplier waits on top, blocks the finish and is never dropped', async () => {
        await setup([product('a', 'אורז'), product('b', 'קמח'), salmon], oldDraft)
        expect(rows()[0].textContent).toContain('סלמון')
        expect(rows()[0].classList).toContain('stock-count__row--needs-action')
        expect(btn('stk-finalize').getAttribute('aria-disabled')).toBe('true')
        btn('stk-finalize').click()
        await settle()
        expect(service.finalize).not.toHaveBeenCalled()

        child().extracted.emit({
          answer: { draftId: null, lines: [{ productId: 's', quantity: 7, unit: 'ארגז' }], unmatched: [] },
          source: 'voice'
        })
        await settle()
        expect(el().querySelector('[data-testid="stk-ai-conflicts"]')!.textContent).toContain('2 ארגז')
        child().keep.emit('s')

        comp().setAmount(product('a', 'אורז'), 3)
        await save()
        expect(service.saveDraft.calls.argsFor(0)[0].lines).toEqual([
          { productId: 'a', quantity: 3, unit: 'kg' },
          { productId: 's', quantity: 2, unit: 'ארגז' },
          { productId: 'b', quantity: 1, unit: 'kg' }
        ])

        comp2().setUnit(salmon, 'ארגז|b')
        await settle()
        expect(btn('stk-finalize').getAttribute('aria-disabled')).toBeNull()
        await save()
        expect(service.saveDraft.calls.mostRecent().args[0].lines[1]).toEqual({
          productId: 's',
          quantity: 2,
          unit: 'ארגז',
          supplierId: 'b'
        })
      })

      it('another amount spoken for a counted row opens the conflict, and replacing it asks whose box', async () => {
        await setup([salmon])
        comp().setAmount(salmon, 2)
        comp2().setUnit(salmon, 'ארגז|b')
        const say = async (quantity: number): Promise<void> => {
          child().extracted.emit({
            answer: { draftId: null, lines: [{ productId: 's', quantity, unit: 'ארגז' }], unmatched: [] },
            source: 'voice'
          })
          await settle()
        }
        await say(2)
        expect(el().querySelector('[data-testid="stk-ai-conflicts"]')).toBeNull()
        await say(7)
        expect(el().querySelector('[data-testid="stk-ai-conflicts"]')!.textContent).toContain('7 ארגז')
        expect(chipOf(rows()[0]).checked).toBeTrue()
        child().replace.emit('s')
        await settle()
        expect(el().querySelector('[data-testid="stk-ai-conflicts"]')).toBeNull()
        expect(chipOf(rows()[0]).checked).toBeFalse()
        expect(el().querySelector('[data-testid="stk-unit-choice"]')).not.toBeNull()
        expect(btn('stk-finalize').getAttribute('aria-disabled')).toBe('true')
      })
    })

    it('(d) the unit dropdown ends with the add-unit option, which opens the creator and selects the new unit', async () => {
      await setup()
      const options = (
        fixture.componentInstance as unknown as { unitOptionsById_(): Record<string, { value: string }[]> }
      ).unitOptionsById_()['a']
      expect(options[options.length - 1].value).toBe('__add_unit__')
      unitAdded = Promise.resolve({ key: 'crate', amount: 10, basis: 'kg' })
      comp2().setUnit(product('a', 'אורז'), '__add_unit__')
      jasmine.clock().tick(1)
      await settle()
      expect(openUnitCreator).toHaveBeenCalled()
      expect(saveProduct).toHaveBeenCalled()
      expect(saveProduct.calls.mostRecent().args[0].purchaseOptions[0].unitSymbol).toBe('crate')
      expect(chipOf(rows()[0]).checked).toBeTrue()
    })

    it('(e) no save-draft button; a change saves after 2 s and says «נשמר אוטומטית · HH:mm»', async () => {
      await setup()
      expect(el().querySelector('[data-testid="stk-save-draft"]')).toBeNull()
      comp().setAmount(product('a', 'אורז'), 3)
      fixture.detectChanges()
      jasmine.clock().tick(1999)
      expect(service.saveDraft).not.toHaveBeenCalled()
      jasmine.clock().tick(2)
      await settle()
      expect(service.saveDraft).toHaveBeenCalledTimes(1)
      expect(onSetSuccessMsg).not.toHaveBeenCalledWith('stk_draft_saved')
      expect(el().querySelector('[data-testid="stk-draft-note"]')!.textContent).toContain('stk_autosaved')
    })

    it('(f) «ספירות קודמות» lists drafts and finished counts and opens a draft', async () => {
      await setup()
      past.list.and.resolveTo([
        {
          _id: 'p1',
          status: 'draft',
          countedAt: 1_700_000_000_000,
          lines: [{ productId: 'b', quantity: 4, unit: 'kg' }]
        },
        { _id: 'p2', status: 'final', countedAt: 1_690_000_000_000, lines: [] }
      ] as never)
      btn('stk-tab-past').click()
      await settle()
      const listed = Array.from(el().querySelectorAll<HTMLElement>('.c-list-row[data-testid="stk-past-row"]'))
      expect(listed.length).toBe(2)
      expect(listed[0].textContent).toContain('stk_count_status_draft')
      expect(listed[1].textContent).toContain('stk_count_status_final')
      expect(listed[1].getAttribute('aria-disabled')).toBeNull()
      listed[0].click()
      await settle()
      expect(btn('stk-tab-sheet').classList).toContain('active')
      expect(chipOf(rows()[1]).checked).toBeTrue()
    })

    it('(g) «הוספת מוצר חדש» saves the draft and opens the form with the name, no confirm', async () => {
      await setup()
      comp().setAmount(product('a', 'אורז'), 1)
      await settle()
      child().extracted.emit({
        answer: { draftId: null, lines: [], unmatched: [{ spoken: 'אבוקדו', status: 'unmatched', quantity: 2 }] },
        source: 'text'
      })
      await settle()
      btn('stk-ai-add-new').click()
      await settle()
      expect(service.saveDraft).toHaveBeenCalled()
      expect(navigate).toHaveBeenCalledWith(['/inventory/add'], {
        queryParams: { name: 'אבוקדו', returnUrl: '/inventory/count' }
      })
    })

    it('comes back with ?addedProduct= and the new product fills the line it came from', async () => {
      query = { addedProduct: 'b' }
      returnTo = new ReturnToService()
      returnTo.setPending({ spoken: 'קמח', quantity: 5, unit: 'kg' })
      try {
        await setup()
      } finally {
        query = {}
      }
      expect(chipOf(rows()[0]).checked).toBeTrue()
      expect(names()[0]).toContain('קמח')
    })

    it('(i) the counter is 2rem high whatever the width (no phone-only 44px rule)', async () => {
      TestBed.configureTestingModule({
        imports: [CounterComponent],
        providers: [{ provide: TranslationService, useValue: { translate: (k: string) => k } }]
      })
      const counterFixture = TestBed.createComponent(CounterComponent)
      counterFixture.componentRef.setInput('value', 1)
      counterFixture.detectChanges()
      const grid = (counterFixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.counter-grid')!
      const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize)
      expect(grid.getBoundingClientRect().height).toBeCloseTo(2 * remPx, 0)
      expect(getComputedStyle(grid).minHeight).not.toBe('44px')
    })
  })

  it('saves only counted rows, then uses PUT (same id) for the second save', async () => {
    await setup()
    comp().setAmount(product('a', 'אורז'), 3)
    await settle()
    await save()
    await settle()
    const [input, id] = service.saveDraft.calls.argsFor(0)
    expect(id).toBeUndefined()
    expect(input.lines).toEqual([{ productId: 'a', quantity: 3, unit: 'kg' }])
    expect(onSetSuccessMsg).not.toHaveBeenCalledWith('stk_draft_saved')
    await save()
    await settle()
    expect(service.saveDraft.calls.argsFor(1)[1]).toBe('c1')
  })

  it('marks the row of a UNIT_NOT_CONVERTIBLE answer with line 1', async () => {
    await setup()
    comp().setAmount(product('a', 'אורז'), 3)
    comp().setAmount(product('b', 'קמח'), 2)
    await settle()
    service.saveDraft.and.rejectWith(
      new HttpErrorResponse({ status: 400, error: { error: 'UNIT_NOT_CONVERTIBLE', line: 1 } })
    )
    await save()
    await settle()
    expect(rows()[1].classList).toContain('stock-count__row--error')
    expect(rows()[0].classList).not.toContain('stock-count__row--error')
    expect(onSetErrorMsg).toHaveBeenCalledWith('stk_line_refused')
    expect(logError).toHaveBeenCalled()
    expect(rows().length).toBe(2)
  })

  it('disables finalise while no row is counted', async () => {
    await setup()
    expect(btn('stk-finalize').getAttribute('aria-disabled')).toBe('true')
    btn('stk-finalize').click()
    await settle()
    expect(service.finalize).not.toHaveBeenCalled()
    comp().setAmount(product('a', 'אורז'), 1)
    await settle()
    expect(btn('stk-finalize').getAttribute('aria-disabled')).toBeNull()
  })

  describe('?view= (plan 1038)', () => {
    afterEach(() => (query = {}))

    it('opens on the below-minimum view', async () => {
      query = { view: 'below' }
      await setup()
      expect(btn('stk-tab-below').classList).toContain('active')
    })

    for (const [name, value] of [
      ['no view', {}],
      ['another value', { view: 'other' }]
    ] as [string, Record<string, string>][]) {
      it(`opens on the sheet with ${name}`, async () => {
        query = value
        await setup()
        expect(btn('stk-tab-below').classList).not.toContain('active')
      })
    }
  })

  it('finalises: saves, closes, empties the sheet and switches to below minimum', async () => {
    await setup()
    comp().setAmount(product('a', 'אורז'), 1)
    await settle()
    btn('stk-finalize').click()
    await settle()
    expect(service.finalize).toHaveBeenCalledWith('c1')
    expect(onSetSuccessMsg).toHaveBeenCalledWith('stk_finalized')
    expect(service.loadOnHand).toHaveBeenCalledTimes(2)
    expect(btn('stk-tab-below').classList).toContain('active')
  })

  it('plan 1039: finishing asks once, and a yes closes the count once', async () => {
    await setup()
    comp().setAmount(product('a', 'אורז'), 1)
    await settle()
    btn('stk-finalize').click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledOnceWith('stk_finalize_confirm', { saveLabel: 'stk_finalize' })
    expect(service.finalize).toHaveBeenCalledOnceWith('c1')
  })

  it('plan 1039: a no sends nothing and keeps the sheet with its typed amounts', async () => {
    await setup()
    confirmOpen.and.resolveTo(false)
    comp().setAmount(product('a', 'אורז'), 7)
    await settle()
    btn('stk-finalize').click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledTimes(1)
    expect(service.saveDraft).not.toHaveBeenCalled()
    expect(service.finalize).not.toHaveBeenCalled()
    expect(btn('stk-tab-sheet').classList).toContain('active')
    expect(chipOf(rows()[0]).checked).toBeTrue()
    expect(rows()[0].querySelector<HTMLInputElement>('app-counter input')!.value).toBe('7')
  })

  it('continues the open draft: its lines fill the rows and the next save is a PUT', async () => {
    await setup(undefined, {
      _id: 'd9',
      updatedAt: 7,
      countedAt: new Date(2026, 10, 10, 12).getTime(),
      lines: [{ productId: 'b', quantity: 4, unit: 'kg', baseQuantity: 4 }]
    })
    expect(chipOf(rows()[1]).checked).toBeTrue()
    expect(chipOf(rows()[0]).checked).toBeFalse()
    expect(el().querySelector('[data-testid="stk-draft-note"]')).not.toBeNull()
    comp().setAmount(product('a', 'אורז'), 1)
    await settle()
    await save()
    await settle()
    expect(service.saveDraft.calls.argsFor(0)[1]).toBe('d9')
  })

  describe('AI suggestion (plan 637)', () => {
    const child = () =>
      fixture.debugElement.query(By.directive(StockAiDraftComponent)).componentInstance as StockAiDraftComponent
    const answer = (over: Partial<StockExtractResponse> = {}): StockExtractResponse => ({
      draftId: 'dr1',
      lines: [],
      unmatched: [],
      ...over
    })
    const tag = (row: HTMLElement) => row.querySelector('[data-testid="stk-ai-tag"]')
    const amountOf = (row: HTMLElement) => row.querySelector('app-counter')

    it('fills an uncounted row, marks it, and the mark goes when the person changes the row', async () => {
      await setup()
      child().extracted.emit({
        answer: answer({ lines: [{ productId: 'b', quantity: 4, unit: 'kg' }] }),
        source: 'text'
      })
      await settle()
      expect(chipOf(rows()[0]).checked).toBeTrue()
      expect(tag(rows()[0])).not.toBeNull()
      expect(tag(rows()[1])).toBeNull()
      expect(onSetSuccessMsg).toHaveBeenCalledWith('stk_ai_applied')
      expect(amountOf(rows()[0])).not.toBeNull()
      comp().setAmount(product('b', 'קמח'), 5)
      await settle()
      expect(tag(rows()[0])).toBeNull()
    })

    it('leaves a counted row alone: the same figure is ignored, another goes to "already counted"', async () => {
      await setup()
      comp().setAmount(product('a', 'אורז'), 2)
      comp().setAmount(product('b', 'קמח'), 4)
      await settle()
      child().extracted.emit({
        answer: answer({
          lines: [
            { productId: 'a', quantity: 2, unit: 'kg' },
            { productId: 'b', quantity: 9, unit: 'kg' },
            { productId: 'ghost', quantity: 1, unit: 'kg' }
          ]
        }),
        source: 'text'
      })
      await settle()
      expect(el().querySelector('[data-testid="stk-ai-conflicts"]')!.textContent).toContain('קמח')
      expect(tag(rows()[0])).toBeNull()
      expect(tag(rows()[1])).toBeNull()
      child().replace.emit('b')
      await settle()
      expect(tag(rows()[1])).not.toBeNull()
      expect(el().querySelector('[data-testid="stk-ai-conflicts"]')).toBeNull()
      await save()
      await settle()
      expect(service.saveDraft.calls.argsFor(0)[0].lines).toContain({ productId: 'b', quantity: 9, unit: 'kg' })
    })

    it('keeps the sheet figure on "keep" and lists unmatched words until removed', async () => {
      await setup()
      comp().setAmount(product('b', 'קמח'), 4)
      await settle()
      child().extracted.emit({
        answer: answer({
          lines: [{ productId: 'b', quantity: 9, unit: 'kg' }],
          unmatched: [{ spoken: 'בננות', quantity: 3, unit: 'kg' }]
        }),
        source: 'text'
      })
      await settle()
      expect(el().querySelector('[data-testid="stk-ai-unmatched"]')!.textContent).toContain('בננות 3 kg')
      child().keep.emit('b')
      child().dismiss.emit(1)
      await settle()
      expect(el().querySelector('[data-testid="stk-ai-conflicts"]')).toBeNull()
      expect(el().querySelector('[data-testid="stk-ai-unmatched"]')).toBeNull()
      expect(tag(rows()[1])).toBeNull()
    })

    it('plan 650: a choose line shows its candidates and the pick fills that row; no row is added by itself', async () => {
      await setup([product('a', 'בצל צהוב'), product('b', 'בצל סגול')])
      child().extracted.emit({
        answer: answer({
          unmatched: [
            {
              spoken: 'בצל',
              status: 'choose',
              quantity: 2,
              unit: 'kg',
              candidates: [
                { productId: 'a', nameHebrew: 'בצל צהוב' },
                { productId: 'b', nameHebrew: 'בצל סגול' }
              ]
            }
          ]
        }),
        source: 'voice'
      })
      await settle()
      expect(rows().length).toBe(2)
      expect(chipOf(rows()[0]).checked).toBeFalse()
      const chips = el().querySelectorAll<HTMLInputElement>('[data-testid="stk-ai-candidates"] .c-chip--toggle input')
      expect(chips.length).toBe(2)
      chips[0].click()
      await settle()
      expect(chipOf(rows()[0]).checked).toBeTrue()
      expect(tag(rows()[0])).not.toBeNull()
      expect(rows().length).toBe(2)
      expect(el().querySelector('[data-testid="stk-ai-unmatched"]')).toBeNull()
      expect(onSetSuccessMsg).toHaveBeenCalledWith('stk_ai_applied')
    })

    it('plan 650: an unmatched line adds nothing; «הוספת מוצר חדש» opens the add page only when pressed', async () => {
      await setup()
      child().extracted.emit({
        answer: answer({ unmatched: [{ spoken: 'בננות', status: 'unmatched', quantity: 3 }] }),
        source: 'text'
      })
      await settle()
      expect(rows().length).toBe(2)
      expect(onSetSuccessMsg).not.toHaveBeenCalled()
      expect(navigate).not.toHaveBeenCalled()
      expect(el().querySelector('[data-testid="stk-ai-search"]')).not.toBeNull()
      btn('stk-ai-add-new').click()
      expect(navigate).toHaveBeenCalledWith(['/inventory/add'], {
        queryParams: { name: 'בננות', returnUrl: '/inventory/count' }
      })
    })

    it('says so when nothing was found', async () => {
      await setup()
      child().extracted.emit({ answer: answer({ draftId: null }), source: 'text' })
      expect(onSetWarningMsg).toHaveBeenCalledWith('stk_ai_nothing_found')
    })

    it('sends source and draftIds with the save, voice sticking once used; manual with none otherwise', async () => {
      await setup()
      comp().setAmount(product('a', 'אורז'), 1)
      await settle()
      await save()
      await settle()
      const plain = service.saveDraft.calls.argsFor(0)[0]
      expect(plain.source).toBe('manual')
      expect(plain.draftIds).toBeUndefined()
      child().extracted.emit({ answer: answer({ draftId: 'dr1' }), source: 'voice' })
      child().extracted.emit({ answer: answer({ draftId: 'dr2' }), source: 'text' })
      child().extracted.emit({ answer: answer({ draftId: 'dr2' }), source: 'text' })
      await settle()
      await save()
      await settle()
      const second = service.saveDraft.calls.argsFor(1)[0]
      expect(second.source).toBe('voice')
      expect(second.draftIds).toEqual(['dr1', 'dr2'])
    })

    it('adds at most 20 draft ids and a continued draft keeps its own', async () => {
      await setup(undefined, {
        _id: 'd9',
        updatedAt: 7,
        countedAt: new Date(2026, 10, 10, 12).getTime(),
        source: 'voice',
        draftIds: ['old'],
        lines: [{ productId: 'b', quantity: 4, unit: 'kg', baseQuantity: 4 }]
      })
      for (let i = 0; i < 25; i++) child().extracted.emit({ answer: answer({ draftId: `n${i}` }), source: 'text' })
      await save()
      await settle()
      const sent = service.saveDraft.calls.argsFor(0)[0]
      expect(sent.source).toBe('voice')
      expect(sent.draftIds!.length).toBe(20)
      expect(sent.draftIds![0]).toBe('old')
    })
  })

  describe('plan 962 — AI rows on top, the waiting ones marked', () => {
    const child = () =>
      fixture.debugElement.query(By.directive(StockAiDraftComponent)).componentInstance as StockAiDraftComponent
    const names = () => rows().map((r) => r.querySelector('.stock-count__name span')!.textContent!.trim())
    const rowOf = (name: string) => rows()[names().indexOf(name)]
    const has = (name: string, id: string) => rowOf(name).querySelector(`[data-testid="${id}"]`) !== null
    const noUnit = { productId: 'b', quantity: 3, unit: null, unitMissing: true }
    const counted = { productId: 'c', quantity: 2, unit: 'kg' }
    const emit = async (lines: StockExtractResponse['lines']): Promise<void> => {
      child().extracted.emit({ answer: { draftId: null, lines, unmatched: [] }, source: 'text' })
      await settle()
    }
    const start = () => setup([product('a', 'אורז'), product('b', 'קמח'), product('c', 'תפוח'), product('d', 'בצל')])
    const countRice = async (): Promise<void> => {
      comp().setAmount(product('a', 'אורז'), 1)
      await settle()
    }
    const moveCounted = async (): Promise<void> => {
      btn('stk-move-counted').click()
      await settle()
    }

    it('(1) a line with no unit is first, unchecked, and marked as waiting', async () => {
      await start()
      await emit([noUnit])
      expect(names()[0]).toBe('קמח')
      expect(chipOf(rows()[0]).checked).toBeFalse()
      expect(has('קמח', 'stk-ai-needs-action')).toBeTrue()
      expect(has('קמח', 'stk-ai-tag')).toBeFalse()
      expect(rows()[0].textContent).toContain('stk_ai_needs_action')
      expect(rows()[0].classList).toContain('stock-count__row--needs-action')
    })

    it('(1b) the warning tint of the waiting row shows over the global cell background', async () => {
      await start()
      await emit([noUnit])
      const tint = (name: string) => getComputedStyle(rowOf(name).querySelector('.c-list-body-cell')!).backgroundColor
      expect(tint('קמח')).not.toBe(tint('אורז'))
    })

    it('(2) the waiting row is above a counted AI row, which keeps the plain chip', async () => {
      await start()
      await emit([counted, noUnit])
      expect(names().slice(0, 2)).toEqual(['קמח', 'תפוח'])
      expect(has('תפוח', 'stk-ai-tag')).toBeTrue()
      expect(has('תפוח', 'stk-ai-needs-action')).toBeFalse()
      expect(rowOf('תפוח').classList).not.toContain('stock-count__row--needs-action')
    })

    it('(2b) a later AI answer does not push the waiting row down', async () => {
      await start()
      await emit([noUnit])
      await emit([counted])
      expect(names().slice(0, 2)).toEqual(['קמח', 'תפוח'])
    })

    it('(3) «move counted» keeps the AI rows on top, then the rows counted by hand', async () => {
      await start()
      await emit([noUnit, counted])
      await countRice()
      await moveCounted()
      expect(names()).toEqual(['קמח', 'תפוח', 'אורז', 'בצל'])
    })

    it('(4) with only a waiting AI row, the button is enabled and keeps it first', async () => {
      await start()
      await emit([noUnit])
      expect(btn('stk-move-counted').getAttribute('aria-disabled')).not.toBe('true')
      await moveCounted()
      expect(names()[0]).toBe('קמח')
    })

    it('(5) picking a unit takes the waiting mark away and counts the row', async () => {
      await start()
      await emit([noUnit])
      rows()[0].querySelector<HTMLInputElement>('[data-testid="stk-unit-choice"] input[value="kg"]')!.click()
      await settle()
      expect(has('קמח', 'stk-ai-needs-action')).toBeFalse()
      expect(rowOf('קמח').classList).not.toContain('stock-count__row--needs-action')
      expect(chipOf(rowOf('קמח')).checked).toBeTrue()
    })

    it('(6) a row the person added by hand has neither mark', async () => {
      await start()
      await countRice()
      expect(has('אורז', 'stk-ai-needs-action')).toBeFalse()
      expect(has('אורז', 'stk-ai-tag')).toBeFalse()
    })
  })

  describe('plan 785 — add a product the search cannot find', () => {
    const search = async (text: string) => {
      const input = el().querySelector<HTMLInputElement>('#stock-count-search')!
      input.value = text
      input.dispatchEvent(new Event('input'))
      await settle()
    }
    const noMatch = () => el().querySelector<HTMLElement>('[data-testid="stk-no-match"]')
    const addButton = () => noMatch()?.querySelector<HTMLButtonElement>('button.c-btn-primary') ?? null

    it('the no-match line offers «הוספת מוצר חדש»: it saves the count, then opens the form with the searched name', async () => {
      await setup()
      comp().setAmount(product('a', 'אורז'), 3)
      await settle()
      await search('  אבוקדו  ')
      expect(addButton()!.textContent!.trim()).toBe('stk_ai_add_new')
      addButton()!.click()
      await settle()
      expect(service.saveDraft).toHaveBeenCalledTimes(1)
      expect(service.saveDraft.calls.argsFor(0)[0].lines).toEqual([{ productId: 'a', quantity: 3, unit: 'kg' }])
      expect(navigate).toHaveBeenCalledOnceWith(['/inventory/add'], {
        queryParams: { name: 'אבוקדו', returnUrl: '/inventory/count' }
      })
      expect(returnTo.takePending()).toEqual({ spoken: 'אבוקדו' })
    })

    it('with nothing to save it opens the form at once', async () => {
      await setup()
      await search('אבוקדו')
      addButton()!.click()
      await settle()
      expect(service.saveDraft).not.toHaveBeenCalled()
      expect(navigate).toHaveBeenCalledTimes(1)
    })

    it('a save that fails keeps the person on the count', async () => {
      await setup()
      comp().setAmount(product('a', 'אורז'), 3)
      await settle()
      service.saveDraft.and.rejectWith(new HttpErrorResponse({ status: 500 }))
      await search('אבוקדו')
      addButton()!.click()
      await settle()
      expect(navigate).not.toHaveBeenCalled()
    })

    it('offers no button when the list is empty only because of the filter (no search text)', async () => {
      await setup()
      ;(fixture.componentInstance as unknown as { show_: { set(v: string): void } }).show_.set('counted')
      await settle()
      expect(noMatch()).not.toBeNull()
      expect(addButton()).toBeNull()
      await search('   ')
      expect(addButton()).toBeNull()
    })
  })

  describe('thousands of products (plan 645)', () => {
    const many = Array.from({ length: 3000 }, (_, i) => product(`p${i}`, `מוצר ${String(i).padStart(4, '0')}`))
    const search = async (text: string) => {
      const input = el().querySelector<HTMLInputElement>('#stock-count-search')!
      input.value = text
      input.dispatchEvent(new Event('input'))
      await settle()
    }
    const rowOf = (name: string) => rows().find((r) => r.textContent!.includes(name))
    const amountIn = (row: HTMLElement) => row.querySelector<HTMLInputElement>('app-counter input')!.value

    it('draws fewer than 100 rows at first, more on "show more"', async () => {
      await setup(many)
      expect(rows().length).toBeLessThan(100)
      expect(rows().length).toBeGreaterThan(0)
      btn('stk-show-more').click()
      await settle()
      expect(rows().length).toBe(100)
      expect(btn('stk-show-more').textContent).toContain('2900')
    })

    it('search filters the whole list, not only the drawn rows', async () => {
      await setup(many)
      await search('מוצר 2999')
      expect(rows().length).toBe(1)
      expect(rows()[0].textContent).toContain('מוצר 2999')
      expect(el().querySelector('[data-testid="stk-show-more"]')).toBeNull()
    })

    it('keeps a counted value after it leaves the drawn rows and comes back', async () => {
      await setup(many)
      btn('stk-show-more').click()
      btn('stk-show-more').click()
      await settle()
      comp().setAmount(many[120], 7)
      await settle()
      expect(amountIn(rowOf('מוצר 0120')!)).toBe('7')
      await search('מוצר 0001')
      expect(rowOf('מוצר 0120')).toBeUndefined()
      await search('')
      expect(rowOf('מוצר 0120')).toBeUndefined()
      btn('stk-show-more').click()
      btn('stk-show-more').click()
      await settle()
      expect(amountIn(rowOf('מוצר 0120')!)).toBe('7')
      expect(chipOf(rowOf('מוצר 0120')!).checked).toBeTrue()
    })

    it('unit options are a computed map by product id, not a template method', async () => {
      await setup(many)
      const c = fixture.componentInstance as unknown as Record<string, unknown> & {
        unitOptionsById_: () => Record<string, unknown[]>
      }
      expect(c['unitOptions_']).toBeUndefined()
      const map = c.unitOptionsById_()
      expect(Object.keys(map).length).toBe(3000)
      expect(c.unitOptionsById_()).toBe(map)
    })
  })

  describe('plan 762 — the name in its own container, the controls in another', () => {
    const children = (parent: Element): Element[] => Array.from(parent.children)

    for (const width of ['narrow', 'desktop'] as const) {
      it(`each ${width} row has one name container and one controls container with every control`, async () => {
        narrowMode = width === 'narrow'
        await setup([{ ...product('a', 'אורז'), baseUnit: 'gram' } as Product, product('b', 'קמח')])
        ;(fixture.componentInstance as unknown as { setUnit(p: Product, u: string): void }).setUnit(
          product('a', 'אורז'),
          'kg'
        )
        await settle()
        expect(rows().length).toBe(2)
        for (const row of rows()) {
          const names = row.querySelectorAll(':scope > .stock-count__name-box')
          const boxes = row.querySelectorAll(':scope > .stock-count__controls')
          expect(names.length).toBe(1)
          expect(boxes.length).toBe(1)
          expect(children(names[0]).length).toBe(1)
          expect(names[0].firstElementChild!.classList).toContain('stock-count__name')
          const controls = boxes[0]
          // The amount, the unit cell and the counted cell, then the base column where it is drawn.
          const cells = children(controls)
          expect(cells[0].querySelector('app-counter')).not.toBeNull()
          expect(cells[1].querySelector('app-custom-select')).not.toBeNull()
          expect(cells[1].classList.contains('stock-count__unit-cell')).toBe(width === 'narrow')
          expect(cells[2].classList).toContain('stock-count__counted')
          expect(cells.length).toBe(width === 'narrow' ? 3 : 4)
          if (width === 'desktop') expect(cells[3].tagName.toLowerCase()).toBe('app-column-carousel-cell')
          expect(controls.querySelector('.stock-count__name')).toBeNull()
          // No cell is left outside the two containers.
          expect(row.querySelector(':scope > .c-list-body-cell, :scope > app-column-carousel-cell')).toBeNull()
        }
      })
    }

    it('the narrow-phone grid has columns for the controls only: the name takes a line of its own', async () => {
      await setup()
      const c = fixture.componentInstance as unknown as {
        mobileGridTemplate_(): string
        narrowPhone_: { set(v: boolean): void }
      }
      expect(c.mobileGridTemplate_()).toBe('minmax(0, 1.5fr) auto minmax(6rem, 1fr) auto')
      c.narrowPhone_.set(true)
      expect(c.mobileGridTemplate_()).toBe('auto minmax(6rem, 1fr) auto')
    })
  })

  describe('plan 763 — two-line rows only on a narrow phone', () => {
    let frame: HTMLIFrameElement | null = null

    afterEach(() => {
      frame?.remove()
      frame = null
    })

    /**
     * Draws the sheet as a window `width` px wide shows it. The layout is media queries and the test browser's
     * own window cannot be resized, so the drawn page and its styles are copied into a frame of that width.
     */
    async function layoutAt(width: number): Promise<Document> {
      narrowMode = width <= TABLET_MAX
      await setup([product('a', 'אורז'), product('b', 'קמח')])
      const c = fixture.componentInstance as unknown as {
        phone_: { set(v: boolean): void }
        narrowPhone_: { set(v: boolean): void }
      }
      c.phone_.set(width <= PHONE_MAX)
      c.narrowPhone_.set(width <= PHONE_SMALL_MAX)
      await settle()
      frame = document.createElement('iframe')
      frame.style.cssText = `inline-size: ${width}px; block-size: 800px; border: 0`
      document.body.appendChild(frame)
      const doc = frame.contentDocument!
      doc.open()
      doc.write('<!doctype html><html dir="rtl"><head></head><body></body></html>')
      doc.close()
      // The rules the page has loaded, copied as text: nothing to fetch and nothing to wait for. A sheet from
      // another origin cannot be read, and none of the app's layout lives in one.
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRule[]
        try {
          rules = Array.from(sheet.cssRules)
        } catch {
          continue
        }
        const style = doc.createElement('style')
        style.textContent =
          sheet.ownerNode instanceof HTMLStyleElement
            ? sheet.ownerNode.textContent
            : rules.map((rule) => rule.cssText).join('\n')
        doc.head.appendChild(style)
      }
      doc.body.appendChild(doc.importNode(el(), true))
      expect(frame.contentWindow!.innerWidth).toBe(width)
      expect(frame.contentWindow!.matchMedia(PHONE_SMALL_QUERY).matches).toBe(width <= PHONE_SMALL_MAX)
      return doc
    }

    const boxes = (doc: Document): { name: DOMRect; cells: DOMRect[] }[] =>
      Array.from(doc.querySelectorAll('[data-testid="stk-row"]')).map((row) => ({
        name: row.querySelector('.stock-count__name')!.getBoundingClientRect(),
        cells: Array.from(row.querySelector('.stock-count__controls')!.children)
          .slice(0, 3)
          .map((cell) => cell.getBoundingClientRect())
      }))

    it('at 375px each row is two lines: the name above the controls', async () => {
      const rowBoxes = boxes(await layoutAt(375))
      expect(rowBoxes.length).toBe(2)
      for (const { name, cells } of rowBoxes) {
        expect(name.height).toBeGreaterThan(0)
        expect(cells.every((c) => c.top >= name.bottom - 1)).toBeTrue()
        expect(new Set(cells.map((c) => Math.round(c.top))).size).toBe(1)
        expect(name.width).toBeGreaterThan(Math.max(...cells.map((c) => c.width)))
      }
    })

    for (const width of [390, 500, 800]) {
      it(`at ${width}px each row is one line: the name beside the controls`, async () => {
        const rowBoxes = boxes(await layoutAt(width))
        expect(rowBoxes.length).toBe(2)
        for (const { name, cells } of rowBoxes) {
          expect(name.width).toBeGreaterThan(0)
          expect(new Set([name, ...cells].map((c) => Math.round(c.top))).size).toBe(1)
          // Side by side, no cell over the name, and every cell inside the window.
          expect(cells.every((c) => c.right <= name.left + 1 || c.left >= name.right - 1)).toBeTrue()
          expect(cells.every((c) => c.width > 0 && c.left >= -1 && c.right <= width + 1)).toBeTrue()
        }
      })
    }
  })

  describe('plan 657 — the counted mark sizes per width', () => {
    const instance = () => fixture.componentInstance as unknown as { phone_: { set(v: boolean): void } }
    const markSize = (): number => {
      const cell = rows()[0].querySelector<HTMLElement>('.stock-count__counted')!
      return parseFloat(cell.style.getPropertyValue('--stock-count-mark-size'))
    }

    it('(a) the counted checkbox gets a different size per width, desktop the largest', async () => {
      await setup()
      const desktop = markSize()
      instance().phone_.set(false)
      ;(fixture.componentInstance as unknown as { narrow_: { set(v: boolean): void } }).narrow_.set(true)
      await settle()
      const tablet = markSize()
      instance().phone_.set(true)
      await settle()
      const phone = markSize()
      expect(new Set([phone, tablet, desktop]).size).toBe(3)
      expect(desktop).toBeGreaterThan(tablet)
      expect(tablet).toBeGreaterThan(phone)
    })
  })

  describe('plan 658 — unit names, the base amount beside its row', () => {
    const withCrates = (id: string, name: string): Product =>
      ({
        ...product(id, name),
        baseUnit: 'gram',
        purchaseOptions: [{ unitSymbol: 'crate', conversionRate: 10000 }]
      }) as unknown as Product
    const child = () =>
      fixture.debugElement.query(By.directive(StockAiDraftComponent)).componentInstance as StockAiDraftComponent
    const instance = () =>
      fixture.componentInstance as unknown as {
        setAmount(p: Product, n: number): void
        setUnit(p: Product, u: string): void
        phone_: { set(v: boolean): void }
        narrow_: { set(v: boolean): void }
      }
    const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const emit = (answer: Partial<StockExtractResponse>): void => {
      child().extracted.emit({ answer: { draftId: null, lines: [], unmatched: [], ...answer }, source: 'text' })
    }
    const tip = (): HTMLElement | null => document.body.querySelector<HTMLElement>('.c-tooltip')
    afterEach(() => document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove()))
    /** Plan 747: the base hint is the shared tooltip; a tap on its control opens it (plan 762). */
    const openBase = async (width: 'phone' | 'tablet' | 'desktop'): Promise<HTMLElement> => {
      narrowMode = width !== 'desktop'
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      instance().phone_.set(width === 'phone')
      instance().narrow_.set(width !== 'desktop')
      instance().setAmount(withCrates('a', 'עגבניות'), 2)
      instance().setUnit(withCrates('a', 'עגבניות'), 'crate')
      await settle()
      await pendingScrollSent()
      const control = rows()[0].querySelector<HTMLButtonElement>('[data-testid="stk-base-btn"]')!
      useTapTooltips()
      control.click()
      await settle()
      return control
    }

    it('(a) an unmatched line reads the unit by its saved name, and by its key when it has none', async () => {
      unitNames = { crate: 'ארגז' }
      await setup()
      emit({ unmatched: [{ spoken: 'עגבניות', quantity: 1, unit: 'crate' }] })
      await settle()
      expect(q('stk-ai-unmatched')!.textContent).toContain('עגבניות 1 ארגז')
      expect(q('stk-ai-unmatched')!.textContent).not.toContain('crate')
    })

    it('(a) a unit with no saved name falls back to its key', async () => {
      await setup()
      emit({ unmatched: [{ spoken: 'עגבניות', quantity: 1, unit: 'crate' }] })
      await settle()
      expect(q('stk-ai-unmatched')!.textContent).toContain('עגבניות 1 crate')
    })

    it('(b) the conflict texts show the unit name', async () => {
      unitNames = { kg: 'קילו' }
      await setup()
      comp().setAmount(product('b', 'קמח'), 4)
      await settle()
      emit({ lines: [{ productId: 'b', quantity: 9, unit: 'kg' }] })
      await settle()
      const text = q('stk-ai-conflicts')!.textContent ?? ''
      expect(text).toContain('4 קילו')
      expect(text).toContain('9 קילו')
    })

    it('(b) the base amount shows the unit name', async () => {
      unitNames = { gram: 'גרם', kg: 'קילו' }
      await openBase('tablet')
      expect(tip()!.textContent).toMatch(/20\s*קילו/)
    })

    for (const width of ['phone', 'tablet', 'desktop'] as const) {
      it(`(c) at ${width} width the base amount is the shared tooltip of the info button (none at desktop)`, async () => {
        // Below desktop the control is the info button; at desktop the column is printed and the control is absent.
        if (width === 'desktop') {
          await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
          expect(rows()[0].querySelector('[data-testid="stk-base-btn"]')).toBeNull()
          return
        }
        const control = await openBase(width)
        expect(tip()!.textContent).toContain('20')
        expect(tip()!.getAttribute('role')).toBe('tooltip')
        expect(control.getAttribute('aria-describedby')).toBe(tip()!.id)
        expect(fixture.debugElement.query(By.css('app-modal-shell'))).toBeNull()
      })
    }

    it('(747) a row with no base amount has no info button', async () => {
      narrowMode = true
      await setup([product('b', 'קמח')])
      expect(rows()[0].querySelector('[data-testid="stk-base-btn"]')).toBeNull()
    })

    it('(659d) the control has no title attribute, its aria-label stays', async () => {
      await openBase('tablet')
      const control = rows()[0].querySelector<HTMLButtonElement>('[data-testid="stk-base-btn"]')!
      expect(control.hasAttribute('title')).toBeFalse()
      expect(control.getAttribute('aria-label')).toContain('stk_base_amount')
    })

    it('the counted checkbox box size comes from --row-checkbox-size on its cell', async () => {
      narrowMode = true
      await setup()
      const cell = rows()[0].querySelector<HTMLElement>('.stock-count__counted')!
      expect(cell.style.getPropertyValue('--row-checkbox-size')).toBe(
        cell.style.getPropertyValue('--stock-count-mark-size')
      )
    })
  })

  describe('plan 655 — a question per missing part, a compact row below desktop', () => {
    const withCrates = (id: string, name: string): Product =>
      ({
        ...product(id, name),
        baseUnit: 'gram',
        purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10000 }]
      }) as unknown as Product
    const child = () =>
      fixture.debugElement.query(By.directive(StockAiDraftComponent)).componentInstance as StockAiDraftComponent
    const instance = () =>
      fixture.componentInstance as unknown as {
        setAmount(p: Product, n: number): void
        setUnit(p: Product, u: string): void
      }
    const emit = (unmatched: NonNullable<StockExtractResponse['unmatched']>): void => {
      child().extracted.emit({ answer: { draftId: null, lines: [], unmatched }, source: 'text' })
    }
    const q = (id: string) => el().querySelector(`[data-testid="${id}"]`)

    it('(a) a line with no product, amount or unit asks all three; a counted row waits for all of them', async () => {
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      emit([{ spoken: 'משהו', status: 'unmatched', missing: ['product', 'amount', 'unit'] }])
      await settle()
      expect(q('stk-ai-q-product')).not.toBeNull()
      expect(q('stk-ai-q-amount')).not.toBeNull()
      expect(q('stk-ai-q-unit')).not.toBeNull()
      expect(rows().every((r) => !chipOf(r).checked)).toBeTrue()
    })

    it('(a) a known product with no amount and no unit asks only how much, then which unit; counts when all are set', async () => {
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      emit([{ spoken: 'ארגז עגבניות', status: 'unmatched', productId: 'a', missing: ['amount', 'unit'] }])
      await settle()
      expect(q('stk-ai-q-product')).toBeNull()
      expect(q('stk-ai-q-amount')).not.toBeNull()
      expect(q('stk-ai-q-unit')).not.toBeNull()
      const counter = fixture.debugElement.query(By.css('[data-testid="stk-ai-q-amount"] app-counter'))
      ;(counter.componentInstance as CounterComponent).valueChange.emit(3)
      await settle()
      q('stk-ai-confirm-amount')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await settle()
      // The amount is in; the row waits for the unit and is not counted.
      expect(q('stk-ai-q-amount')).toBeNull()
      expect(chipOf(rows()[0]).checked).toBeFalse()
      el().querySelector<HTMLInputElement>('[data-testid="stk-unit-choice"] input[value="ארגז"]')!.click()
      await settle()
      expect(chipOf(rows()[0]).checked).toBeTrue()
    })

    it('(b) below 1200px the counted cell is the compact row checkbox, and toggling it counts the row', async () => {
      narrowMode = true
      await setup()
      expect(rows()[0].querySelector('app-list-row-checkbox')).not.toBeNull()
      expect(rows()[0].querySelector('.c-chip--toggle')).toBeNull()
      expect(chipOf(rows()[0]).checked).toBeFalse()
      chipOf(rows()[0]).click()
      await settle()
      expect(chipOf(rows()[0]).checked).toBeTrue()
    })

    it('(c) below 1200px the base amount is not printed; its control has the label and no title, and a tap opens the tooltip', async () => {
      narrowMode = true
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      instance().setAmount(withCrates('a', 'עגבניות'), 2)
      instance().setUnit(withCrates('a', 'עגבניות'), 'ארגז')
      await settle()
      expect(el().querySelector('app-column-carousel-cell')).toBeNull()
      expect(rows()[0].querySelector('.stock-count__base')).toBeNull()
      const control = rows()[0].querySelector<HTMLButtonElement>('[data-testid="stk-base-btn"]')!
      expect(control.hasAttribute('title')).toBeFalse()
      expect(control.getAttribute('aria-label')).toContain('stk_base_amount')
      expect(control.getAttribute('aria-label')).toContain('20')
      expect(document.body.querySelector('.c-tooltip')).toBeNull()
      await pendingScrollSent()
      useTapTooltips()
      control.click()
      await settle()
      const box = document.body.querySelector<HTMLElement>('.c-tooltip')!
      expect(box.textContent).toContain('20')
      const rect = box.getBoundingClientRect()
      expect(rect.left).toBeGreaterThanOrEqual(0)
      expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
      box.remove()
    })

    it('(c2) below 1200px every row has the fixed slot beside the unit, with or without the "i" button (plan 747)', async () => {
      narrowMode = true
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      instance().setAmount(withCrates('a', 'עגבניות'), 2)
      instance().setUnit(withCrates('a', 'עגבניות'), 'ארגז')
      await settle()
      const slots = rows().map((row) => row.querySelector<HTMLElement>('[data-testid="stk-base-slot"]'))
      expect(slots.every((slot) => slot !== null)).toBeTrue()
      expect(slots.filter((slot) => slot?.querySelector('[data-testid="stk-base-btn"]')).length).toBe(1)
      expect(new Set(slots.map((slot) => Math.round(slot!.getBoundingClientRect().width))).size).toBe(1)
    })

    it('(d) at 1200px and above the row is as today: the counted chip and the base column, no base control', async () => {
      await setup([withCrates('a', 'עגבניות'), product('b', 'קמח')])
      instance().setUnit(withCrates('a', 'עגבניות'), 'ארגז')
      await settle()
      expect(rows()[0].querySelector('app-list-row-checkbox')).toBeNull()
      expect(rows()[0].querySelector('.c-chip--toggle')).not.toBeNull()
      expect(rows()[0].querySelector('[data-testid="stk-base-btn"]')).toBeNull()
      expect(rows()[0].querySelector('app-column-carousel-cell')).not.toBeNull()
    })
  })

  describe('storage areas (plan 863)', () => {
    const three = () => [product('a', 'אורז'), product('b', 'קמח'), product('c', 'תפוח')]
    const area = (id: string, name: string, productIds: string[], cadence?: StockArea['cadence']): StockArea =>
      ({ _id: id, name, productIds, ...(cadence && { cadence }) }) as unknown as StockArea
    const names = () => rows().map((r) => r.querySelector('.stock-count__name')!.textContent!.trim())
    const chips = () => Array.from(el().querySelectorAll<HTMLButtonElement>('[data-testid="stk-area-chip"]'))
    const dueNames = () =>
      Array.from(el().querySelectorAll('[data-testid="stk-area-due"]')).map((b) => b.textContent!.trim())

    it('choosing an area shows only its products, in shelf order; «הכל» shows all again', async () => {
      areas = [area('f', 'מקרר', ['c', 'ghost', 'a'])]
      await setup(three())
      chips()[0].click()
      await settle()
      expect(names()).toEqual(['תפוח', 'אורז'])
      btn('stk-area-all').click()
      await settle()
      expect(rows().length).toBe(3)
    })

    it('looking into an area with nothing counted is not a change', async () => {
      areas = [area('f', 'מקרר', ['a'])]
      await setup(three())
      chips()[0].click()
      await settle()
      expect((fixture.componentInstance as unknown as { hasRealChanges(): boolean }).hasRealChanges()).toBeFalse()
    })

    it('saves an area count with its areaId and a whole-kitchen count without one', async () => {
      areas = [area('f', 'מקרר', ['a'])]
      await setup(three())
      chips()[0].click()
      comp().setAmount(product('a', 'אורז'), 2)
      await settle()
      await save()
      expect(service.saveDraft.calls.argsFor(0)[0].areaId).toBe('f')
      btn('stk-area-all').click()
      await settle()
      await save()
      expect(service.saveDraft.calls.argsFor(1)[0].areaId).toBeUndefined()
    })

    it('the reminder names the due areas and its name chooses the area', async () => {
      areas = [area('f', 'מקרר', ['a'], 'weekly'), area('s', 'מחסן', ['b'], 'weekly'), area('n', 'מדף', ['c'])]
      history = [{ status: 'final', countedAt: Date.now(), areaId: 's' }]
      await setup(three())
      expect(el().querySelector('[data-testid="stk-area-banner"]')!.textContent).toContain('stk_area_banner')
      expect(dueNames()).toEqual(['מקרר'])
      expect(chips()[0].querySelector('[data-testid="stk-area-bell"]')).not.toBeNull()
      expect(chips()[1].querySelector('[data-testid="stk-area-bell"]')).toBeNull()
      btn('stk-area-due').click()
      await settle()
      expect(names()).toEqual(['אורז'])
    })

    it('closing an area count removes that area from the reminder and the owner reads the value', async () => {
      areas = [area('f', 'מקרר', ['a'], 'weekly')]
      role = 'owner'
      await setup(three())
      service.finalize.and.resolveTo({ _id: 'c1', totalValue: 12.5 } as never)
      chips()[0].click()
      comp().setAmount(product('a', 'אורז'), 2)
      await settle()
      btn('stk-finalize').click()
      await settle()
      expect(onSetSuccessMsg).toHaveBeenCalledWith('stk_finalized_value')
      btn('stk-tab-sheet').click()
      await settle()
      expect(el().querySelector('[data-testid="stk-area-banner"]')).toBeNull()
    })

    it('locks the chips with the reason while counted lines sit outside the area', async () => {
      areas = [area('f', 'מקרר', ['a']), area('s', 'מחסן', ['b']), area('both', 'הכול יחד', ['a', 'b'])]
      await setup(three())
      comp().setAmount(product('a', 'אורז'), 1)
      await settle()
      expect(chips().map((c) => c.getAttribute('aria-disabled'))).toEqual([null, 'true', null])
      await pendingScrollSent()
      useTapTooltips()
      chips()[1].click()
      await settle()
      expect(document.body.querySelector('.c-tooltip')!.textContent).toContain('stk_area_locked')
      expect(btn('stk-area-all').classList).toContain('active')
      document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove())
    })

    it('a saved draft of an area count reopens on that area; a deleted area falls back to «הכל»', async () => {
      areas = [area('f', 'מקרר', ['b'])]
      const draft = {
        _id: 'd1',
        updatedAt: 7,
        countedAt: Date.now(),
        areaId: 'f',
        lines: [{ productId: 'b', quantity: 4, unit: 'kg', baseQuantity: 4 }]
      }
      await setup(three(), draft)
      expect(chips()[0].classList).toContain('active')
      expect(names()).toEqual(['קמח'])
      TestBed.resetTestingModule()
      jasmine.clock().uninstall()
      await setup(three(), { ...draft, areaId: 'gone' })
      expect(btn('stk-area-all').classList).toContain('active')
      expect(rows().length).toBe(3)
    })

    it('a voice line outside the chosen area takes the page back to «הכל»', async () => {
      areas = [area('f', 'מקרר', ['a'])]
      await setup(three())
      chips()[0].click()
      await settle()
      const child = fixture.debugElement.query(By.directive(StockAiDraftComponent))
        .componentInstance as StockAiDraftComponent
      child.extracted.emit({
        answer: { draftId: null, lines: [{ productId: 'c', quantity: 2, unit: 'kg' }], unmatched: [] },
        source: 'text'
      })
      await settle()
      expect(btn('stk-area-all').classList).toContain('active')
    })

    it('shows «ניהול אזורים» to the owner only, and says an area with no products is empty', async () => {
      areas = [area('f', 'מקרר', [])]
      await setup(three())
      expect(el().querySelector('[data-testid="stk-area-manage"]')).toBeNull()
      chips()[0].click()
      await settle()
      expect(el().querySelector('[data-testid="stk-area-no-products"]')).not.toBeNull()
    })

    it('a finished count opens its lines with each value for an owner, none for staff, and opens no sheet (F-039)', async () => {
      role = 'owner'
      history = [
        {
          _id: 'p1',
          status: 'final',
          countedAt: 1,
          totalValue: 784,
          lines: [
            { productId: 'a', quantity: 3, unit: 'kg', baseQuantity: 3, value: 720 },
            { productId: 'b', quantity: 2, unit: 'kg', baseQuantity: 2, value: 64 }
          ]
        }
      ]
      await setup(three())
      btn('stk-tab-past').click()
      await settle()
      expect(el().querySelector('[data-testid="stk-past-lines"]')).toBeNull()
      el().querySelector<HTMLElement>('[data-testid="stk-past-row"]')!.click()
      await settle()
      const lines = Array.from(el().querySelectorAll<HTMLElement>('[data-testid="stk-past-line"]'))
      expect(lines.length).toBe(2)
      expect(lines[0].textContent).toContain('₪720.00')
      expect(lines[1].textContent).toContain('₪64.00')
      expect(el().querySelector('[data-testid="stk-past-total"]')!.textContent).toContain('₪784.00')
      expect(btn('stk-tab-past').classList).toContain('active')
      el().querySelector<HTMLElement>('[data-testid="stk-past-row"]')!.click()
      await settle()
      expect(el().querySelector('[data-testid="stk-past-lines"]')).toBeNull()
      TestBed.resetTestingModule()
      jasmine.clock().uninstall()
      role = 'staff'
      history = [
        {
          _id: 'p1',
          status: 'final',
          countedAt: 1,
          lines: [
            { productId: 'a', quantity: 3, unit: 'kg', baseQuantity: 3 },
            { productId: 'b', quantity: 2, unit: 'kg', baseQuantity: 2 }
          ]
        }
      ]
      await setup(three())
      btn('stk-tab-past').click()
      await settle()
      el().querySelector<HTMLElement>('[data-testid="stk-past-row"]')!.click()
      await settle()
      expect(el().querySelectorAll('[data-testid="stk-past-line"]').length).toBe(2)
      expect(el().querySelector('[data-testid="stk-past-line-value"]')).toBeNull()
      expect(el().textContent).not.toContain('₪')
    })

    it('plan 1042: a finished count lists rows under one titles line: three titles for an owner, two for staff', async () => {
      for (const [who, titles] of [
        ['owner', ['product', 'stk_col_amount', 'stk_col_value']],
        ['staff', ['product', 'stk_col_amount']]
      ] as const) {
        role = who
        history = [
          {
            _id: 'p1',
            status: 'final',
            countedAt: 1,
            lines: [{ productId: 'a', quantity: 3, unit: 'kg', baseQuantity: 3 }]
          }
        ]
        await setup(three())
        btn('stk-tab-past').click()
        await settle()
        el().querySelector<HTMLElement>('[data-testid="stk-past-row"]')!.click()
        await settle()
        const list = el().querySelector('[data-testid="stk-past-lines"] ul.c-rows')!
        expect(list.querySelectorAll('.c-rows__head').length).toBe(1)
        expect(Array.from(list.querySelectorAll('.c-rows__head > span'), (e) => e.textContent?.trim())).toEqual([
          ...titles
        ])
        expect(el().querySelector('[data-testid="stk-past-line"]')!.matches('li.c-rows__row')).toBeTrue()
        TestBed.resetTestingModule()
        jasmine.clock().uninstall()
      }
    })

    it('plan 1046: the total row holds the amount column on a wide screen, and no empty value on a phone', async () => {
      role = 'owner'
      history = [
        {
          _id: 'p1',
          status: 'final',
          countedAt: 1,
          totalValue: 784,
          lines: [{ productId: 'a', quantity: 3, unit: 'kg', baseQuantity: 3, value: 784 }]
        }
      ]
      await setup(three())
      btn('stk-tab-past').click()
      await settle()
      el().querySelector<HTMLElement>('[data-testid="stk-past-row"]')!.click()
      await settle()
      const values = () => el().querySelectorAll('[data-testid="stk-past-total"] .c-rows__value')
      expect(values().length).toBe(2)
      ;(fixture.componentInstance as unknown as { phone_: { set(v: boolean): void } }).phone_.set(true)
      await settle()
      expect(values().length).toBe(1)
      expect(values()[0].textContent).toContain('₪784.00')
    })

    it('the past-counts row shows the area, and the value to the owner only', async () => {
      role = 'owner'
      history = [
        { _id: 'p1', status: 'final', countedAt: 1, lines: [], areaName: 'מקרר', totalValue: 40, unpricedLines: 1 },
        { _id: 'p2', status: 'final', countedAt: 1, lines: [] }
      ]
      await setup(three())
      btn('stk-tab-past').click()
      await settle()
      const listed = Array.from(el().querySelectorAll<HTMLElement>('[data-testid="stk-past-row"]'))
      expect(listed[0].textContent).toContain('מקרר')
      expect(listed[1].textContent).toContain('stk_area_full')
      expect(el().querySelectorAll('[data-testid="stk-past-value"]').length).toBe(1)
      expect(listed[0].getAttribute('aria-disabled')).toBeNull()
      TestBed.resetTestingModule()
      jasmine.clock().uninstall()
      role = 'staff'
      await setup(three())
      btn('stk-tab-past').click()
      await settle()
      expect(el().querySelector('[data-testid="stk-past-value"]')).toBeNull()
    })
  })

  describe('without signal (plan 869)', () => {
    const offline = (): OfflineSyncService => TestBed.inject(OfflineSyncService)

    it('a status 0 autosave keeps the lines locally, shows «עוד לא נשלח» and no error', async () => {
      await setup()
      service.saveDraft.and.rejectWith(new HttpErrorResponse({ status: 0 }))
      comp().setAmount(product('a', 'אורז'), 3)
      await settle()
      await save()
      await settle()
      expect(onSetErrorMsg).not.toHaveBeenCalled()
      expect(offline().has('stock-draft', 'draft')).toBeTrue()
      expect(el().querySelector('[data-testid="stk-unsent"]')?.textContent).toContain('offline_unsent')
      expect((fixture.componentInstance as unknown as { hasRealChanges(): boolean }).hasRealChanges()).toBeTrue()
      const finalize = btn('stk-finalize')
      expect(finalize.getAttribute('aria-disabled')).toBe('true')
    })

    it('the next online signal sends them and shows the autosave line again', async () => {
      await setup()
      service.saveDraft.and.rejectWith(new HttpErrorResponse({ status: 0 }))
      comp().setAmount(product('a', 'אורז'), 3)
      await settle()
      await save()
      service.saveDraft.and.resolveTo({ _id: 'c1', updatedAt: 5 } as never)
      window.dispatchEvent(new Event('online'))
      await settle()
      await settle()
      expect(service.saveDraft).toHaveBeenCalledTimes(2)
      expect(offline().has('stock-draft', 'draft')).toBeFalse()
      expect(el().querySelector('[data-testid="stk-unsent"]')).toBeNull()
      expect(el().querySelector('[data-testid="stk-draft-note"]')?.textContent).toContain('stk_autosaved')
    })

    it('a non-network failure behaves as before: the error shows and nothing is kept locally', async () => {
      await setup()
      service.saveDraft.and.rejectWith(new HttpErrorResponse({ status: 500 }))
      comp().setAmount(product('a', 'אורז'), 3)
      await settle()
      await save()
      expect(onSetErrorMsg).toHaveBeenCalledWith('stk_save_failed')
      expect(offline().has('stock-draft', 'draft')).toBeFalse()
    })

    it('a reload restores the local copy when it is newer than the server draft', async () => {
      localStorage.setItem(
        'fv_offline_u1',
        JSON.stringify({
          queue: [
            {
              kind: 'stock-draft',
              key: 'draft',
              queuedAt: Date.now(),
              payload: {
                draftId: null,
                input: {
                  countedAt: Date.now(),
                  source: 'manual',
                  lines: [
                    { productId: 'a', quantity: 4, unit: 'kg' },
                    { productId: 'b', quantity: 2, unit: 'kg' }
                  ]
                }
              }
            }
          ],
          cache: {}
        })
      )
      await setup()
      expect(rows().filter((r) => chipOf(r).checked).length).toBe(2)
      expect(el().querySelector('[data-testid="stk-unsent"]')).not.toBeNull()
      expect((fixture.componentInstance as unknown as { hasRealChanges(): boolean }).hasRealChanges()).toBeTrue()
    })

    it('an older local copy is dropped when the server draft is newer', async () => {
      localStorage.setItem(
        'fv_offline_u1',
        JSON.stringify({
          queue: [
            {
              kind: 'stock-draft',
              key: 'draft',
              queuedAt: 1,
              payload: { draftId: 'c9', input: { countedAt: 1, source: 'manual', lines: [] } }
            }
          ],
          cache: {}
        })
      )
      await setup([product('a', 'אורז')], { _id: 'c9', updatedAt: 99, countedAt: Date.now(), lines: [] })
      expect(offline().has('stock-draft', 'draft')).toBeFalse()
      expect(el().querySelector('[data-testid="stk-unsent"]')).toBeNull()
    })
  })

  describe('plan 892 — the area editor on the count page', () => {
    const fridge = { _id: 'f', name: 'מקרר', productIds: ['b', 'a'], createdAt: 1 } as unknown as StockArea
    const editor = () => el().querySelector('[data-testid="stk-area-editor"]')
    const names = () => rows().map((r) => r.querySelector('.stock-count__name')!.textContent!.trim())
    const editorComp = () =>
      fixture.debugElement.query(By.directive(StockAreaEditorComponent)).componentInstance as StockAreaEditorComponent
    const chooseFridge = async (): Promise<void> => {
      btn('stk-area-chip').click()
      await settle()
    }

    it('offers the edit button to the owner on a chosen area only, and opens the editor under the chips', async () => {
      role = 'owner'
      areas = [fridge]
      await setup()
      expect(btn('stk-area-edit')).toBeNull()
      await chooseFridge()
      expect(editor()).toBeNull()
      btn('stk-area-edit').click()
      await settle()
      expect(editor()).not.toBeNull()
    })

    it('never shows the edit button to staff', async () => {
      role = 'staff'
      areas = [fridge]
      await setup()
      await chooseFridge()
      expect(btn('stk-area-edit')).toBeNull()
    })

    it('changes the rows at once when the editor saves a new order and members', async () => {
      role = 'owner'
      areas = [fridge]
      await setup()
      const service = TestBed.inject(StockAreaService) as unknown as {
        areasSorted_: ReturnType<typeof signal<StockArea[]>>
        saveArea: (draft: { productIds: string[] }) => Promise<StockArea>
      }
      await chooseFridge()
      expect(names()).toEqual(['קמח', 'אורז'])
      btn('stk-area-edit').click()
      await settle()
      service.saveArea = (draft) => {
        service.areasSorted_.set([{ ...fridge, productIds: draft.productIds }])
        return Promise.resolve(service.areasSorted_()[0])
      }
      ;(editorComp() as unknown as { ids_: { set(v: string[]): void } }).ids_.set(['a'])
      await editorComp().save()
      await settle()
      expect(names()).toEqual(['אורז'])
      expect(editor()).toBeNull()
    })

    for (const leave of [false, true]) {
      it(`finishing the count asks about unsaved editor changes first (leave: ${leave})`, async () => {
        role = 'owner'
        areas = [fridge]
        await setup()
        confirmOpen.and.callFake((key: string) => Promise.resolve(key === 'stk_finalize_confirm' || leave))
        await chooseFridge()
        comp().setAmount(product('a', 'אורז'), 3)
        btn('stk-area-edit').click()
        await settle()
        ;(editorComp() as unknown as { ids_: { set(v: string[]): void } }).ids_.set(['a', 'b'])
        await settle()
        btn('stk-finalize').click()
        await settle()
        expect(confirmOpen.calls.argsFor(0)[0]).not.toBe('stk_finalize_confirm')
        expect(confirmOpen.calls.allArgs().filter(([key]) => key === 'stk_finalize_confirm').length).toBe(leave ? 1 : 0)
        expect(confirmOpen).toHaveBeenCalledTimes(leave ? 2 : 1)
        expect(service.finalize).toHaveBeenCalledTimes(leave ? 1 : 0)
        expect(editor() === null).toBe(leave)
      })
    }

    it('draws no column headings on a phone, and keeps the date with the tabs', async () => {
      await setup()
      expect(el().querySelectorAll('.c-grid-header-cell').length).toBeGreaterThan(0)
      ;(fixture.componentInstance as unknown as { phone_: { set(v: boolean): void } }).phone_.set(true)
      await settle()
      expect(el().querySelectorAll('.c-grid-header-cell').length).toBe(0)
      expect(el().querySelector('.stock-count__tabs [data-testid="stk-date"]')).not.toBeNull()
      expect(el().querySelector('app-page-header [data-testid="stk-date"]')?.closest('.stock-count__tabs')).toBeFalsy()
    })
  })
})
