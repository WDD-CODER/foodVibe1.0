import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { LucideAngularModule, CalendarDays } from 'lucide-angular'
import type { MonthPlan } from '@schemas/entities'
import { defaultFixed, defaultLabour, monthKeyOf } from '@schemas/month/month-rules'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { LoggingService } from '@services/logging.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MonthlyPlanPage } from './monthly-plan.page'
import { MonthPlanService, type InvoicePurchases, type UnfinishedLine } from './services/month-plan.service'
import dictionary from '../../../../public/assets/data/dictionary.json'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/** The text the shared tooltip on this element carries (what the browser `title` used to hold). */
function tipOf(fixture: ComponentFixture<unknown>, el: Element | null | undefined): string | null {
  const found = fixture.debugElement.queryAll(By.directive(TooltipDirective)).find((d) => d.nativeElement === el)
  const value = found?.injector.get(TooltipDirective).appTooltip()
  return typeof value === 'string' ? value : null
}

const month = (key: string, over: Partial<MonthPlan> = {}): MonthPlan =>
  ({
    _id: 'm-' + key,
    schemaVersion: 2,
    businessId: 'b1',
    createdBy: 'u1',
    createdAt: 1,
    updatedAt: 1,
    month: key,
    status: 'open',
    targets: { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 10 },
    vatRatePct: 18,
    dealerType: 'murshe',
    revenue: { plan: null, actual: null },
    fixed: defaultFixed(),
    labour: defaultLabour(),
    purchases: { actual: null },
    ...over
  }) as MonthPlan

const sumOf = (over: Partial<InvoicePurchases> = {}): InvoicePurchases => ({
  total: 0,
  invoices: 0,
  lines: 0,
  undated: 0,
  unfinished: 0,
  unfinishedLines: [],
  ...over
})

describe('MonthlyPlanPage (plan 727)', () => {
  let fixture: ComponentFixture<MonthlyPlanPage>
  let service: jasmine.SpyObj<MonthPlanService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let confirm: jasmine.SpyObj<ConfirmModalService>
  const el = () => fixture.nativeElement as HTMLElement
  const byId = <T extends HTMLElement>(id: string) => el().querySelector<T>(`[data-testid="${id}"]`)

  const press = (id: string) => {
    byId<HTMLButtonElement>(id)!.click()
    fixture.detectChanges()
  }
  /** The box of a forecast / actual side, opening its chip first; other boxes are always there. */
  const box = (id: string) => {
    if (!byId(id)) press(id + '-chip')
    return byId<HTMLInputElement>(id)!
  }
  const type = (id: string, value: string) => {
    const input = box(id)
    input.value = value
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }
  const text = (id: string) => byId(id)?.textContent ?? ''
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  /** Opens a box and lets Angular write its first value, so a later typed value stays in the box. */
  const openBox = async (id: string) => {
    box(id)
    await settle()
  }

  let recipesLoaded = false
  let recipesOk = true
  const ensureRecipesLoaded = jasmine.createSpy('ensureRecipesLoaded').and.callFake(async () => {
    if (recipesOk) recipesLoaded = true
    return recipesOk
  })
  const COSTS: Record<string, number> = { burger: 16.8, salad: 5.38, pasta: 5.26, schnitzel: 12.55, lemonade: 2.5 }

  /** `words`: the real texts of the keys a test reads; every other key is shown as itself. */
  async function setup(
    list: MonthPlan[] | Error,
    words: Record<string, string> = {},
    invoices: InvoicePurchases | Error = sumOf()
  ): Promise<void> {
    recipesLoaded = false
    recipesOk = true
    ensureRecipesLoaded.calls.reset()
    service = jasmine.createSpyObj('MonthPlanService', [
      'list',
      'get',
      'create',
      'update',
      'close',
      'invoicePurchases',
      'closeInvoiceLine'
    ])
    if (invoices instanceof Error) service.invoicePurchases.and.rejectWith(invoices)
    else service.invoicePurchases.and.resolveTo(invoices)
    service.closeInvoiceLine.and.resolveTo()
    service.close.and.callFake(async (m: string) => month(m, { status: 'closed' }))
    if (list instanceof Error) service.list.and.rejectWith(list)
    else service.list.and.resolveTo(list)
    userMsg = jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    confirm = jasmine.createSpyObj('ConfirmModalService', ['open'])
    confirm.open.and.resolveTo(true)
    TestBed.configureTestingModule({
      imports: [MonthlyPlanPage, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, CalendarDays })],
      providers: [
        provideRouter([]),
        { provide: MonthPlanService, useValue: service },
        { provide: TranslationService, useValue: { translate: (k: string) => words[k] ?? k } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: KitchenStateService, useValue: { ensureRecipesLoaded } },
        {
          provide: MenuDishDataService,
          useValue: {
            load: () => Promise.resolve(),
            loadFailed_: () => false,
            allDishes_: () =>
              Object.keys(COSTS).map((id) => ({
                _id: id,
                name: id,
                costSource: id === 'lemonade' ? 'typed' : 'recipe'
              }))
          }
        },
        {
          provide: MenuDishCostService,
          useValue: {
            costOf: (dish: { _id: string }) =>
              dish._id === 'lemonade' || recipesLoaded
                ? { state: 'costed', costPerPortion: COSTS[dish._id], missing: [] }
                : { state: 'missing', costPerPortion: null, missing: [] }
          }
        },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['error', 'warn', 'info']) }
      ]
    })
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true)
    fixture = TestBed.createComponent(MonthlyPlanPage)
    await settle()
  }

  describe('plan 926: closing straight from the address bar', () => {
    it('loads the recipes first, so every dish freezes its real cost', async () => {
      await setup([month('2026-12')])
      press('mp-close')
      await settle()
      expect(ensureRecipesLoaded).toHaveBeenCalled()
      const dishes = service.close.calls.mostRecent().args[1] as { menuDishId: string; costPerPortion: number | null }[]
      expect(dishes.map((d) => [d.menuDishId, d.costPerPortion])).toEqual([
        ['burger', 16.8],
        ['salad', 5.38],
        ['pasta', 5.26],
        ['schnitzel', 12.55],
        ['lemonade', 2.5]
      ])
    })

    it('refuses the close and freezes nothing when the recipes fail to load', async () => {
      await setup([month('2026-12')])
      recipesOk = false
      press('mp-close')
      await settle()
      expect(service.close).not.toHaveBeenCalled()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('mp_close_failed')
    })
  })

  describe('plan 924: the month tells the truth about its invoices', () => {
    const { mp_invoices_summary_count, mp_closed_invoices_changed } = dictionary.general
    const WORDS = { mp_invoices_summary_count, mp_closed_invoices_changed }
    const rice: UnfinishedLine = {
      invoiceId: 'inv-88140',
      invoiceNumber: '88140',
      supplierName: 'ספק יבש',
      printedName: 'אורז',
      amount: 275,
      line: 3
    }
    const before = sumOf({ total: 600, invoices: 5, lines: 4, unfinished: 1, unfinishedLines: [rice] })
    const after = sumOf({ total: 875, invoices: 5, lines: 5 })
    const purchasesChip = () => text('mp-purchases-actual-chip')
    const fill = async () => {
      press('mp-from-invoices')
      await settle()
    }

    it('names the line left out, and closing it fills the purchases box with the new sum, unsaved', async () => {
      await setup([month('2026-12')], WORDS, before)
      await fill()
      expect(purchasesChip()).toContain('₪600.00')
      expect(text('mp-invoices-line')).toBe('5 חשבוניות · 0 ללא תאריך · שורות לא סגורות: 1')
      const row = text('mp-unfinished-row')
      for (const part of ['88140', 'אורז', '₪275.00']) expect(row).toContain(part)
      const closeButton = fixture.debugElement.query(By.css('[data-testid="mp-unfinished-close"]'))
      expect(closeButton.injector.get(DisabledWhyDirective).disabledWhyTip()).toBe('mp_unfinished_close_hint')

      service.invoicePurchases.and.resolveTo(after)
      press('mp-unfinished-close')
      await settle()
      expect(service.closeInvoiceLine).toHaveBeenCalledOnceWith('2026-12', 'inv-88140', 3)
      expect(purchasesChip()).toContain('₪875.00')
      expect(text('mf-actual-foodCost')).toContain('₪875.00')
      expect(text('mp-invoices-line')).toContain('שורות לא סגורות: 0')
      expect(byId('mp-unfinished')).toBeNull()
      expect(service.update).not.toHaveBeenCalled()
      expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeFalse()
    })

    it('a second press while the line is closing sends nothing more', async () => {
      await setup([month('2026-12')], WORDS, before)
      await fill()
      let done!: () => void
      service.closeInvoiceLine.and.returnValue(new Promise<void>((resolve) => (done = resolve)))
      press('mp-unfinished-close')
      expect(byId('mp-unfinished-close')!.getAttribute('aria-disabled')).toBe('true')
      press('mp-unfinished-close')
      press('mp-from-invoices')
      done()
      await settle()
      expect(service.closeInvoiceLine).toHaveBeenCalledTimes(1)
      expect(service.invoicePurchases).toHaveBeenCalledTimes(2)
    })

    it('a refused close says so and keeps the line and the sum', async () => {
      await setup([month('2026-12')], WORDS, before)
      await fill()
      service.closeInvoiceLine.and.rejectWith({ status: 0 })
      press('mp-unfinished-close')
      await settle()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('mp_unfinished_failed')
      expect(text('mp-unfinished-row')).toContain('88140')
      expect(byId('mp-unfinished-close')!.getAttribute('aria-disabled')).toBeNull()
      expect(purchasesChip()).toContain('₪600.00')
    })

    it('a line with no amount is listed with no button', async () => {
      const bare = { ...rice, amount: null }
      await setup([month('2026-12')], WORDS, { ...before, unfinishedLines: [bare] })
      await fill()
      expect(text('mp-unfinished-row')).toContain('אורז')
      expect(byId('mp-unfinished-close')).toBeNull()
    })

    it('opening another month forgets the lines of the first', async () => {
      await setup([month('2026-12'), month('2026-11')], WORDS, before)
      await fill()
      await (fixture.componentInstance as unknown as { pick(m: string): Promise<void> }).pick('2026-11')
      await settle()
      expect(byId('mp-unfinished')).toBeNull()
    })

    const closed = (source: 'typed' | 'invoices') =>
      month('2026-12', { status: 'closed', purchases: { actual: 100, source } })

    it('a closed month says that invoices landed in it since, with both sums', async () => {
      await setup([closed('invoices')], WORDS, sumOf({ total: 300, invoices: 2, lines: 2 }))
      expect(text('mp-closed-invoices')).toBe(
        'מאז הסגירה נוספו חשבוניות לחודש: לפי החשבוניות ₪300.00, בחודש הסגור ₪100.00. פתחו מחדש כדי לעדכן.'
      )
      expect(purchasesChip()).toContain('₪100.00')
    })

    it('says nothing when the sums agree, when the reading fails, or when the purchases were typed', async () => {
      await setup([closed('invoices')], WORDS, sumOf({ total: 100, invoices: 1, lines: 1 }))
      expect(service.invoicePurchases).toHaveBeenCalledTimes(1)
      expect(byId('mp-closed-invoices')).toBeNull()
      TestBed.resetTestingModule()
      await setup([closed('invoices')], WORDS, new Error('down'))
      expect(service.invoicePurchases).toHaveBeenCalledTimes(1)
      expect(byId('mp-closed-invoices')).toBeNull()
      expect(byId('mp-revenue')).not.toBeNull()
      TestBed.resetTestingModule()
      await setup([closed('typed')], WORDS, sumOf({ total: 300, invoices: 2 }))
      expect(service.invoicePurchases).not.toHaveBeenCalled()
      expect(byId('mp-closed-invoices')).toBeNull()
    })
  })

  describe('plan 924: the month the page opens on', () => {
    beforeEach(() => {
      jasmine.clock().install()
      jasmine.clock().mockDate(new Date('2026-12-16T10:00:00Z'))
    })
    afterEach(() => jasmine.clock().uninstall())
    const openMonth = () => (fixture.componentInstance as unknown as { open_(): MonthPlan | null }).open_()?.month

    it('the current month when it is stored, not the newest', async () => {
      await setup([month('2027-03'), month('2026-12')])
      expect(openMonth()).toBe('2026-12')
    })

    it('the newest month when the current one is not stored', async () => {
      await setup([month('2027-03'), month('2026-10')])
      expect(openMonth()).toBe('2027-03')
    })
  })

  it('shows the empty state with the new month button when there are no months', async () => {
    await setup([])
    expect(byId('mp-empty')).not.toBeNull()
    expect(el().textContent).toContain('mp_empty')
  })

  it('a failed load shows the readable error and retry loads again', async () => {
    await setup(new Error('x'))
    expect(byId('mp-load-error')).not.toBeNull()
    service.list.and.resolveTo([month('2026-11')])
    byId<HTMLButtonElement>('mp-retry')!.click()
    await settle()
    expect(byId('mp-load-error')).toBeNull()
    expect(byId('mp-revenue')).not.toBeNull()
  })

  it('opens the newest month with closed revenue pairs and the five targets', async () => {
    await setup([month('2026-11'), month('2026-10')])
    expect(byId('mp-revenue-plan')).toBeNull()
    expect(byId('mp-revenue-actual')).toBeNull()
    expect(box('mp-revenue-plan').value).toBe('')
    expect(box('mp-revenue-plan').placeholder).toBe('mp_not_entered')
    expect(box('mp-revenue-actual').value).toBe('')
    const values = ['foodPct', 'labourPct', 'primePct', 'fixedPct', 'profitPct'].map(
      (k) => byId<HTMLInputElement>('mp-target-' + k)!.value
    )
    expect(values).toEqual(['32', '33', '65', '25', '10'])
    expect(byId('mp-vat-line')!.textContent).toContain('mp_vat_line')
  })

  it('plan 749: the target norm is a hover hint on the box, not text beside it', async () => {
    await setup([month('2026-11')])
    for (const [key, band] of [
      ['foodPct', 'mp_band'],
      ['primePct', 'mp_band_max']
    ]) {
      const input = byId<HTMLInputElement>('mp-target-' + key)!
      expect(tipOf(fixture, input.closest('.c-input-wrapper')!)).toBe(band)
      const described = el().querySelector('#' + input.getAttribute('aria-describedby'))!
      expect(described.textContent).toBe(band)
      expect(described.classList).toContain('visually-hidden')
      expect(byId('mp-band-' + key)).toBeNull()
    }
    const visible = byId('mp-targets')!.cloneNode(true) as HTMLElement
    visible.querySelectorAll('.visually-hidden').forEach((node) => node.remove())
    expect(visible.textContent).not.toContain('mp_band')
  })

  it('an empty revenue box saves nothing, 0 saves 0 (not null) and a changed target is sent', async () => {
    await setup([month('2026-11')])
    service.update.and.callFake(async (key, body) =>
      month(key, {
        revenue: { plan: body.revenue?.plan ?? null, actual: body.revenue?.actual ?? null },
        targets: { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 8 }
      })
    )
    expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
    await openBox('mp-revenue-actual')
    await openBox('mp-revenue-plan')
    type('mp-revenue-actual', '0')
    type('mp-revenue-plan', '120000')
    type('mp-target-profitPct', '8')
    expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeFalse()
    byId<HTMLButtonElement>('mp-save')!.click()
    await settle()
    expect(service.update).toHaveBeenCalledOnceWith('2026-11', {
      revenue: { plan: 120000, actual: 0 },
      targets: { profitPct: 8 }
    })
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('mp_saved')
    await openBox('mp-revenue-actual')
    expect(box('mp-revenue-actual').value).toBe('0')
    expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
  })

  it('opening and closing a chip is not a change', async () => {
    await setup([month('2026-11')])
    press('mp-revenue-plan-chip')
    press('mp-revenue-plan-chip')
    press('lc-actual-chip')
    expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
  })

  it('every pair starts closed again when another month opens', async () => {
    await setup([month('2026-11'), month('2026-10')])
    press('mp-revenue-plan-chip')
    press('fc-rent-actual-chip')
    await (fixture.componentInstance as unknown as { pick(m: string): Promise<void> }).pick('2026-10')
    await settle()
    expect(byId('mp-revenue-plan')).toBeNull()
    expect(byId('fc-rent-actual')).toBeNull()
  })

  it('clearing a box that held 0 sends null', async () => {
    await setup([month('2026-11', { revenue: { plan: 100, actual: 0 } })])
    service.update.and.resolveTo(month('2026-11', { revenue: { plan: 100, actual: null } }))
    type('mp-revenue-actual', '')
    byId<HTMLButtonElement>('mp-save')!.click()
    await settle()
    expect(service.update).toHaveBeenCalledOnceWith('2026-11', { revenue: { actual: null } })
  })

  describe('plan 749: the month picture follows what is typed, without saving', () => {
    afterEach(() => expect(service.update).not.toHaveBeenCalled())

    it('(a) a typed 0 actual revenue shows ₪0.00 at once', async () => {
      await setup([month('2026-11', { revenue: { plan: 100000, actual: null } })])
      expect(byId('mf-card')).not.toBeNull()
      expect(text('mf-badge')).toContain('mp_completeness')
      expect(text('mf-actual-revenue')).toContain('mp_not_entered')
      type('mp-revenue-actual', '0')
      expect(text('mf-actual-revenue')).toContain('₪0.00')
      expect(byId('dpc-card')).not.toBeNull()
    })

    it('(b) an added fixed line counts as typed and stops counting when removed', async () => {
      await setup([month('2026-11')])
      type('fc-rent-actual', '12000')
      expect(text('mf-actual-fixed')).toContain('₪12,000.00')
      press('fc-add')
      type('fc-own9-actual', '1500')
      expect(text('mf-actual-fixed')).toContain('₪13,500.00')
      press('fc-remove-own9')
      await settle()
      expect(confirm.open).toHaveBeenCalled()
      expect(text('mf-actual-fixed')).toContain('₪12,000.00')
    })

    it('(c) the estimated mode shows the estimated total, the detailed mode the sum of the lines', async () => {
      await setup([month('2026-11')])
      type('fc-rent-actual', '12000')
      press('fc-mode-rough')
      type('fc-rough-actual', '30000')
      expect(text('mf-actual-fixed')).toContain('₪30,000.00')
      press('fc-mode-lines')
      expect(text('mf-actual-fixed')).toContain('₪12,000.00')
    })

    it('(d) typed gross staff cost shows the employer cost', async () => {
      await setup([month('2026-11')])
      expect(byId('mp-flag-estimate')).toBeNull()
      type('lc-actual', '40000')
      expect(text('mf-actual-labour')).toContain('₪50,000.00')
      expect(byId('mp-flag-estimate')).not.toBeNull()
    })

    it('(e) an emptied food target box keeps the saved target in the figures', async () => {
      await setup([month('2026-11', { revenue: { plan: 100000, actual: null } })])
      type('mp-target-foodPct', '')
      expect(text('mf-plan-foodCost')).toContain('₪32,000.00')
      expect(text('mp-figures')).not.toContain('NaN')
      type('mp-target-foodPct', '30')
      expect(text('mf-plan-foodCost')).toContain('₪30,000.00')
    })

    it('plan 759: one typed actual fills the picture from the forecast; «חלקי» gives way once all is covered', async () => {
      await setup([
        month('2026-11', {
          revenue: { plan: 120000, actual: null },
          labour: { mode: 'gross', factor: 1.25, plan: 32000, actual: null },
          fixed: { ...defaultFixed(), mode: 'rough', rough: { plan: 20000, actual: null } }
        })
      ])
      expect(text('mf-actual-labour')).toContain('mp_not_entered')
      expect(byId('mp-flag-fixed-partial')).not.toBeNull()
      type('mp-revenue-actual', '100000')
      const money = (key: string) => byId(`mf-actual-${key}`)!.querySelector('.mf__money')!
      expect(text('mf-actual-labour')).toContain('₪40,000.00')
      expect(text('mf-actual-fixed')).toContain('₪20,000.00')
      expect(money('labour').classList).toContain('mf__money--forecast')
      expect(money('revenue').classList).not.toContain('mf__money--forecast')
      expect(byId('mp-flag-fixed-partial')).toBeNull()
      type('lc-actual', '36000')
      expect(text('mf-actual-labour')).toContain('₪45,000.00')
      expect(money('labour').classList).not.toContain('mf__money--forecast')
    })

    it('plan 759: a fixed line with neither forecast nor actual keeps the «חלקי» flag', async () => {
      await setup([month('2026-11')])
      type('fc-rent-plan', '9000')
      type('mp-revenue-actual', '100000')
      expect(text('mf-actual-fixed')).toContain('₪9,000.00')
      expect(byId('mp-flag-fixed-partial')).not.toBeNull()
    })

    it('typed purchases show as the actual food cost', async () => {
      await setup([month('2026-11')])
      type('mp-purchases-actual', '4200')
      expect(text('mf-actual-foodCost')).toContain('₪4,200.00')
    })

    it('the faded forecast in an empty actual box is not counted', async () => {
      await setup([month('2026-11', { revenue: { plan: 100000, actual: null } })])
      expect(box('mp-revenue-actual').placeholder).toBe('100,000')
      box('mp-revenue-actual').dispatchEvent(new Event('blur'))
      fixture.detectChanges()
      expect(text('mf-actual-revenue')).toContain('mp_not_entered')
      expect(text('mf-missing')).toContain('mp_missing')
      expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
    })

    it('the fixed «חלקי» flag carries the lines without an actual and describes itself', async () => {
      await setup([month('2026-11')])
      const flag = byId('mp-flag-fixed-partial')!
      // Plan 924: it also says that an unused line can be deleted.
      expect(tipOf(fixture, flag)).toBe('mp_fixed_missing_lines\nmp_fixed_unused_hint')
      expect(el().querySelector('#' + flag.getAttribute('aria-describedby'))!.textContent).toBe(tipOf(fixture, flag))
      press('fc-mode-rough')
      expect(tipOf(fixture, byId('mp-flag-fixed-partial')!)).toBe('mp_missing')
    })
  })

  it('plan 749: a stored employer total reads as gross, is not a change by itself and is saved as gross', async () => {
    await setup([
      month('2026-11', { labour: { mode: 'employer', factor: 1.25, plan: 50000, actual: 62500 } } as Partial<MonthPlan>)
    ])
    expect(box('lc-plan').getAttribute('aria-label')).toContain('mp_chip_plan')
    expect(byId('lc-actual-chip')).not.toBeNull()
    expect(text('lc-actual-chip')).toContain('₪50,000.00')
    expect(text('mf-actual-labour')).toContain('₪62,500.00')
    expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
    service.update.and.resolveTo(month('2026-11', { revenue: { plan: 5, actual: null } }))
    type('mp-revenue-plan', '5')
    byId<HTMLButtonElement>('mp-save')!.click()
    await settle()
    expect(service.update.calls.mostRecent().args[1].labour).toEqual({
      mode: 'gross',
      factor: 1.25,
      plan: 40000,
      actual: 50000
    })
  })

  it('a failed save keeps the typed values and shows the error', async () => {
    await setup([month('2026-11')])
    service.update.and.rejectWith(new Error('boom'))
    await openBox('mp-revenue-plan')
    type('mp-revenue-plan', '500')
    byId<HTMLButtonElement>('mp-save')!.click()
    await settle()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('mp_save_failed')
    expect(box('mp-revenue-plan').value).toBe('500')
    expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeFalse()
  })

  it('a target outside its band gets the amber tag', async () => {
    await setup([month('2026-11')])
    expect(byId('mp-out-foodPct')).toBeNull()
    type('mp-target-foodPct', '40')
    expect(byId('mp-out-foodPct')).not.toBeNull()
  })

  it('a 409 on create loads the stored month and opens it with the message', async () => {
    await setup([month('2026-10')])
    byId<HTMLButtonElement>('mp-new-month')!.click()
    await settle()
    service.create.and.rejectWith({ status: 409 })
    const stored = month(monthKeyOf(Date.now()))
    service.get.and.resolveTo(stored)
    byId<HTMLButtonElement>('mp-create')!.click()
    await settle()
    expect(service.get).toHaveBeenCalled()
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('mp_month_exists')
    expect(byId('mp-new-form')).toBeNull()
  })

  it('a new month opens with the 201 answer', async () => {
    await setup([])
    byId<HTMLButtonElement>('mp-empty')!.querySelector('button')!.click()
    await settle()
    service.create.and.callFake(async (key) => month(key))
    byId<HTMLButtonElement>('mp-create')!.click()
    await settle()
    expect(service.create).toHaveBeenCalledTimes(1)
    expect(byId('mp-revenue')).not.toBeNull()
  })

  it('a closed month is read-only and tagged', async () => {
    await setup([month('2026-11', { status: 'closed' })])
    expect(byId('mp-closed')).not.toBeNull()
    expect(byId<HTMLButtonElement>('mp-revenue-plan-chip')!.disabled).toBeTrue()
    press('mp-revenue-plan-chip')
    expect(byId('mp-revenue-plan')).toBeNull()
    expect(byId('mp-save')).toBeNull()
  })

  it('"amount includes VAT" divides the typed amount by 1.18 when the box is left', async () => {
    await setup([month('2026-11')])
    press('mp-incl-vat-plan')
    type('mp-revenue-plan', '118')
    expect(text('mf-plan-revenue')).toContain('₪118.00')
    box('mp-revenue-plan').dispatchEvent(new Event('blur'))
    await settle()
    expect(byId('mp-revenue-plan')).toBeNull()
    expect(text('mp-revenue-plan-chip')).toContain('₪100.00')
    await openBox('mp-revenue-plan')
    expect(box('mp-revenue-plan').value).toBe('100')
    expect(text('mf-plan-revenue')).toContain('₪100.00')
  })

  it('a dealer without VAT (patur) has no "includes VAT" box', async () => {
    await setup([month('2026-11', { dealerType: 'patur', vatRatePct: 0 })])
    expect(byId('mp-incl-vat-plan')).toBeNull()
  })

  describe('plan 729: fixed costs, labour and purchases', () => {
    it('shows the three inputs; a typed purchases total and a fixed line are saved as whole groups', async () => {
      await setup([month('2026-11')])
      expect(byId('fc-card')).not.toBeNull()
      expect(byId('lc-card')).not.toBeNull()
      expect(byId('mp-purchases-plan-chip')).toBeNull()
      service.update.and.callFake(async (key, body) =>
        month(key, { fixed: body.fixed, purchases: body.purchases } as Partial<MonthPlan>)
      )
      type('mp-purchases-actual', '4200')
      type('fc-rent-actual', '12000')
      byId<HTMLButtonElement>('mp-save')!.click()
      await settle()
      const body = service.update.calls.mostRecent().args[1]
      expect(body.purchases).toEqual({ actual: 4200, source: 'typed' })
      expect(body.fixed!.lines.find((l) => l.id === 'rent')!.actual).toBe(12000)
      expect(body.labour).toBeUndefined()
      expect(body.revenue).toBeUndefined()
      expect(byId('fc-entered')!.textContent).toContain('mp_fixed_entered')
    })

    it('a month stored before this plan shows the defaults and stores them on its first save', async () => {
      const older = month('2026-11')
      delete (older as Partial<MonthPlan>).fixed
      delete (older as Partial<MonthPlan>).labour
      delete (older as Partial<MonthPlan>).purchases
      await setup([older])
      expect(el().querySelectorAll('[data-testid^="fc-line-"]').length).toBe(8)
      expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
      service.update.and.resolveTo(month('2026-11', { revenue: { plan: 5, actual: null } }))
      type('mp-revenue-plan', '5')
      byId<HTMLButtonElement>('mp-save')!.click()
      await settle()
      const body = service.update.calls.mostRecent().args[1]
      expect(body.revenue).toEqual({ plan: 5 })
      expect(body.fixed).toEqual(defaultFixed())
      expect(body.labour).toEqual(defaultLabour())
      expect(body.purchases).toEqual({ actual: null, source: 'typed' })
    })

    it('a changed line counts as unsaved changes until saved', async () => {
      await setup([month('2026-11')])
      expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeTrue()
      type('fc-rent-plan', '9000')
      expect(byId<HTMLButtonElement>('mp-save')!.disabled).toBeFalse()
    })

    it('gross labour with an amount is flagged as an estimate; fixed lines not all entered are flagged partial', async () => {
      await setup([
        month('2026-11', { labour: { mode: 'gross', factor: 1.25, plan: null, actual: 10000 } } as Partial<MonthPlan>)
      ])
      expect(byId('mp-flag-estimate')).not.toBeNull()
      expect(byId('mp-flag-fixed-partial')).not.toBeNull()
    })

    it('a closed month keeps the new chips shut', async () => {
      await setup([month('2026-11', { status: 'closed' })])
      expect(byId<HTMLButtonElement>('mp-purchases-actual-chip')!.disabled).toBeTrue()
      expect(byId<HTMLButtonElement>('fc-rent-actual-chip')!.disabled).toBeTrue()
      expect(byId<HTMLButtonElement>('lc-actual-chip')!.disabled).toBeTrue()
    })
  })

  it('shows the soft line when the targets do not add up to 100', async () => {
    await setup([month('2026-11')])
    expect(byId('mp-sum-off')).toBeNull()
    type('mp-target-fixedPct', '30')
    expect(byId('mp-sum-off')).not.toBeNull()
  })
})
