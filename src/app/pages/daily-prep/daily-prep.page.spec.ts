import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { DailyPrepService } from '@services/daily-prep.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { israelDayOf, shiftPrepDay, type DailyPrepLineInput, type DailyPrepSheet } from '@schemas/entities'
import { DailyPrepPage } from './daily-prep.page'

const TODAY = israelDayOf(Date.now())
const TOMORROW = shiftPrepDay(TODAY, 1)

function makeSheet(): DailyPrepSheet {
  return {
    _id: 's1',
    schemaVersion: 2,
    businessId: 'b1',
    createdBy: 'own1',
    createdAt: 1,
    updatedAt: 1,
    sheetDate: TODAY,
    savedAt: 1,
    savedBy: 'own1',
    savedByName: 'owner',
    lines: [
      { key: 'r1|kg|hot', recipeId: 'r1', name: 'Sauce', station: 'hot', unit: 'kg', par: 5, batch: 2, make: 6 },
      {
        key: 'r2|kg|hot',
        recipeId: 'r2',
        name: 'Onion',
        station: 'hot',
        unit: 'kg',
        par: 3,
        make: 3,
        changedFrom: 2,
        carriedFrom: shiftPrepDay(TODAY, -1),
        done: { by: 'u2', byName: 'Dana', at: Date.now() }
      },
      {
        key: 'r3|unit|',
        recipeId: 'r3',
        name: 'Herbs',
        station: '',
        unit: 'unit',
        par: 1,
        onHand: 2,
        make: 0,
        carriedFrom: shiftPrepDay(TODAY, -3)
      }
    ]
  }
}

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

describe('DailyPrepPage', () => {
  let harness: RouterTestingHarness
  let sheet: ReturnType<typeof signal<DailyPrepSheet | null>>
  let loading: ReturnType<typeof signal<boolean>>
  let loadFailed: ReturnType<typeof signal<boolean>>
  let parLines: DailyPrepLineInput[]
  let service: {
    sheet_: typeof sheet
    loading_: typeof loading
    loadFailed_: typeof loadFailed
    load: jasmine.Spy
    save: jasmine.Spy
    tick: jasmine.Spy
    setOnHand: jasmine.Spy
    remove: jasmine.Spy
    parLinesFor: jasmine.Spy
  }
  let confirm: jasmine.SpyObj<ConfirmModalService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let canDelete: boolean

  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement
  const all = (sel: string): HTMLElement[] => Array.from(el().querySelectorAll<HTMLElement>(sel))
  const one = (sel: string): HTMLElement | null => el().querySelector<HTMLElement>(sel)
  const text = (): string => el().textContent ?? ''

  async function open(url = '/daily-prep'): Promise<void> {
    harness = await RouterTestingHarness.create(url)
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  beforeEach(() => {
    sheet = signal<DailyPrepSheet | null>(makeSheet())
    loading = signal(false)
    loadFailed = signal(false)
    parLines = [{ recipeId: 'r1', name: 'Sauce', station: 'hot', unit: 'kg', par: 5, batch: 2 }]
    service = {
      sheet_: sheet,
      loading_: loading,
      loadFailed_: loadFailed,
      load: jasmine.createSpy('load').and.resolveTo(true),
      save: jasmine.createSpy('save').and.resolveTo({ ...makeSheet(), changed: 1, removed: 0, added: 0 }),
      tick: jasmine.createSpy('tick').and.resolveTo(true),
      setOnHand: jasmine.createSpy('setOnHand').and.resolveTo(true),
      remove: jasmine.createSpy('remove').and.resolveTo(),
      parLinesFor: jasmine.createSpy('parLinesFor').and.callFake(() => parLines)
    }
    confirm = jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
    canDelete = true
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        provideRouter([{ path: 'daily-prep', component: DailyPrepPage }]),
        { provide: DailyPrepService, useValue: service },
        { provide: ProductDataService, useValue: catalog },
        { provide: RecipeDataService, useValue: catalog },
        { provide: DishDataService, useValue: catalog },
        { provide: KitchenStateService, useValue: { recipes_: signal([{ _id: 'r1' }, { _id: 'r2' }]) } },
        { provide: PermissionService, useValue: { can: () => canDelete } },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: TranslationService, useValue: translation },
        { provide: UserMsgService, useValue: userMsg }
      ]
    })
  })

  it('shows its own loader, and no empty state, while the catalog has not arrived (plan 896)', async () => {
    catalog.loadState_.set('loading')
    try {
      await open()
      const root = harness.fixture.nativeElement as HTMLElement
      expect(root.querySelector('app-loader')).not.toBeNull()
      expect(root.querySelector('app-empty-state')).toBeNull()
    } finally {
      catalog.loadState_.set('ready')
    }
  })

  it('day chips: reads today by default, «מחר» puts the date in the address and reads it', async () => {
    await open()
    expect(service.load).toHaveBeenCalledWith(TODAY)
    expect(one('[data-testid="dp-day-today"]')?.getAttribute('aria-selected')).toBe('true')
    one('[data-testid="dp-day-tomorrow"]')!.click()
    await settle()
    expect(TestBed.inject(Router).url).toContain(`date=${TOMORROW}`)
    expect(service.load).toHaveBeenCalledWith(TOMORROW)
    expect(one('[data-testid="dp-day-tomorrow"]')?.getAttribute('aria-selected')).toBe('true')
  })

  it('shows the lines with make, par, progress and the recipe link only for a recipe that still exists', async () => {
    await open()
    expect(text()).toContain('daily_prep_title')
    expect(all('[data-testid="dp-line"]').length).toBe(3)
    expect(all('[data-testid="dp-make"]')[0].textContent).toContain('daily_prep_make')
    expect(all('[data-testid="dp-par"]').length).toBe(3)
    expect(one('[data-testid="dp-progress"]')?.textContent).toContain('daily_prep_progress')
    expect(one('a[href^="/cook/r1"]')).toBeTruthy()
    expect(one('a[href^="/cook/r3"]')).toBeNull()
    expect(all('[data-testid="dp-line"]')[2].classList).toContain('dp-line--idle')
  })

  it('station chips: all, each station, general last; one at a time filters the lines', async () => {
    await open()
    const chips = all('[data-testid="dp-station"]')
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      'daily_prep_all_stations',
      'hot',
      'daily_prep_general_station'
    ])
    chips[2].click()
    harness.detectChanges()
    expect(all('[data-testid="dp-line"]').length).toBe(1)
    expect(text()).toContain('Herbs')
    all('[data-testid="dp-station"]')[1].click()
    harness.detectChanges()
    expect(all('[data-testid="dp-line"]').length).toBe(2)
  })

  it('a tick goes to the service; a failed tick puts the box back with the error', async () => {
    await open()
    const box = all('[data-testid="dp-box"]')[0] as HTMLInputElement
    box.click()
    await settle()
    expect(service.tick).toHaveBeenCalledWith('r1|kg|hot', true)
    service.tick.and.resolveTo(false)
    const second = all('[data-testid="dp-box"]')[1] as HTMLInputElement
    expect(second.checked).toBeTrue()
    second.click()
    await settle()
    expect(service.tick).toHaveBeenCalledWith('r2|kg|hot', false)
    expect(second.checked).toBeTrue()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('daily_prep_tick_failed')
  })

  it('the shelf field saves on blur and Enter, clears when empty, and puts back a bad number', async () => {
    await open()
    const fields = all('[data-testid="dp-on-hand"]') as HTMLInputElement[]
    expect(fields[2].value).toBe('2')
    fields[0].value = '1'
    fields[0].dispatchEvent(new Event('blur'))
    await settle()
    expect(service.setOnHand).toHaveBeenCalledWith('r1|kg|hot', 1)
    fields[2].value = ''
    fields[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await settle()
    expect(service.setOnHand).toHaveBeenCalledWith('r3|unit|', null)
    service.setOnHand.calls.reset()
    fields[1].value = '-3'
    fields[1].dispatchEvent(new Event('blur'))
    await settle()
    expect(service.setOnHand).not.toHaveBeenCalled()
    expect(fields[1].value).toBe('')
    service.setOnHand.and.resolveTo(false)
    fields[1].value = '4'
    fields[1].dispatchEvent(new Event('blur'))
    await settle()
    expect(fields[1].value).toBe('')
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('daily_prep_save_failed')
  })

  it('shows who ticked, the carried marker (with the day when older) and the changed marker', async () => {
    await open()
    expect(all('[data-testid="dp-done-by"]').length).toBe(1)
    expect(one('[data-testid="dp-done-by"]')?.textContent).toContain('daily_prep_done_by')
    const carried = all('[data-testid="dp-carried"]').map((e) => e.textContent?.trim())
    expect(carried).toEqual(['daily_prep_carried', 'daily_prep_carried_date'])
    expect(all('[data-testid="dp-changed"]').length).toBe(1)
    expect(one('[data-testid="dp-changed"]')?.textContent).toContain('daily_prep_changed_from')
  })

  it('refresh sends the pars again and says how many lines changed', async () => {
    await open()
    one('[data-testid="dp-refresh"]')!.click()
    await settle()
    expect(service.save).toHaveBeenCalledWith(TODAY, parLines)
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('daily_prep_refreshed')
  })

  it('no sheet: the empty state with the create button, which creates the day from the pars', async () => {
    sheet.set(null)
    await open()
    expect(text()).toContain('daily_prep_empty')
    const cta = Array.from(el().querySelectorAll<HTMLButtonElement>('app-empty-state button'))
    expect(cta.length).toBe(1)
    expect(cta[0].textContent).toContain('daily_prep_create')
    cta[0].click()
    await settle()
    expect(service.save).toHaveBeenCalledWith(TODAY, parLines)
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('daily_prep_created')
  })

  it('no pars: create says why and does nothing', async () => {
    sheet.set(null)
    parLines = []
    await open()
    const cta = el().querySelector<HTMLButtonElement>('app-empty-state button')!
    expect(cta.getAttribute('aria-disabled')).toBe('true')
    cta.click()
    await settle()
    expect(service.save).not.toHaveBeenCalled()
  })

  it('a failed read shows the error with a retry, and the loader while reading', async () => {
    loadFailed.set(true)
    await open()
    expect(text()).toContain('daily_prep_load_failed')
    expect(one('[data-testid="dp-card"]')).toBeNull()
    el().querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    expect(service.load).toHaveBeenCalledTimes(2)
    loadFailed.set(false)
    loading.set(true)
    harness.detectChanges()
    expect(one('app-loader')).toBeTruthy()
  })

  // Plan 893 - the recipe opens at the amount to make; par and stock show their unit.
  it('the recipe link carries the amount to make and its unit', async () => {
    await open()
    expect(one('a[href^="/cook/r1"]')?.getAttribute('href')).toBe('/cook/r1?qty=6&unit=kg')
  })

  it('par shows its unit; the shelf box is empty with no grey hint of the par, and has the unit beside it', async () => {
    const translate = TestBed.inject(TranslationService).translate as jasmine.Spy
    translate.and.callFake((k: string) => (k === 'daily_prep_par_unit' ? 'par {qty} {unit}' : k))
    await open()
    expect(all('[data-testid="dp-par"]')[0].textContent?.trim()).toBe('par 5 kg')
    const field = all('[data-testid="dp-on-hand"]')[0] as HTMLInputElement
    expect(field.placeholder).toBe('')
    expect(field.value).toBe('')
    expect(all('[data-testid="dp-on-hand-unit"]')[0].textContent?.trim()).toBe('kg')
    field.dispatchEvent(new Event('blur'))
    const saved = all('[data-testid="dp-on-hand"]')[2] as HTMLInputElement
    saved.dispatchEvent(new Event('blur'))
    await settle()
    expect(service.setOnHand).not.toHaveBeenCalled()
  })

  it('plan 995: a failed delete says the delete failed', async () => {
    confirm.open.and.resolveTo(true)
    service.remove.and.rejectWith(new Error('down'))
    await open()
    one('[data-testid="dp-delete"]')!.click()
    await settle()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('delete_error_generic')
  })

  it('delete asks first; cancel removes nothing; the button is hidden without the right', async () => {
    confirm.open.and.resolveTo(false)
    await open()
    one('[data-testid="dp-delete"]')!.click()
    await settle()
    expect(confirm.open).toHaveBeenCalled()
    expect(service.remove).not.toHaveBeenCalled()
    confirm.open.and.resolveTo(true)
    one('[data-testid="dp-delete"]')!.click()
    await settle()
    expect(service.remove).toHaveBeenCalled()
    canDelete = false
    sheet.set({ ...makeSheet(), _id: 's2' })
    harness.detectChanges()
    expect(one('[data-testid="dp-delete"]')).toBeNull()
  })

  it('keeps the tour anchor while the sheet still loads (plan 1034)', async () => {
    sheet.set(null)
    loading.set(true)
    await open()
    expect(one('[data-tour="daily-prep-sheet"] app-loader')).not.toBeNull()
  })
})
