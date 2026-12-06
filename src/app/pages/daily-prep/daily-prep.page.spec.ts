import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { ListChecks, Link, LucideAngularModule } from 'lucide-angular'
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
const YESTERDAY = shiftPrepDay(TODAY, -1)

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
        carriedFrom: YESTERDAY,
        done: { by: 'u2', byName: 'Dana', at: Date.now() }
      },
      { key: 'r3|kg|', recipeId: 'r3', name: 'Herbs', station: '', unit: 'kg', par: 1, onHand: 1, make: 0 }
    ]
  } as unknown as DailyPrepSheet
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
    parLinesFor: jasmine.Spy
    load: jasmine.Spy
    save: jasmine.Spy
    tick: jasmine.Spy
    setOnHand: jasmine.Spy
    remove: jasmine.Spy
  }
  let confirm: jasmine.SpyObj<ConfirmModalService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let canDelete: boolean

  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement
  const all = (sel: string): HTMLElement[] => Array.from(el().querySelectorAll<HTMLElement>(sel))
  const text = (): string => el().textContent ?? ''

  async function open(url = '/daily-prep'): Promise<void> {
    harness = await RouterTestingHarness.create(url)
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  beforeEach(() => {
    sheet = signal<DailyPrepSheet | null>(makeSheet())
    loading = signal(false)
    loadFailed = signal(false)
    parLines = [{ recipeId: 'r1', name: 'Sauce', station: 'hot', unit: 'kg', par: 5 }]
    service = {
      sheet_: sheet,
      loading_: loading,
      loadFailed_: loadFailed,
      parLinesFor: jasmine.createSpy('parLinesFor').and.callFake(() => parLines),
      load: jasmine.createSpy('load').and.resolveTo(true),
      save: jasmine.createSpy('save').and.resolveTo({ changed: 1, added: 1, removed: 0 }),
      tick: jasmine.createSpy('tick').and.resolveTo(true),
      setOnHand: jasmine.createSpy('setOnHand').and.resolveTo(true),
      remove: jasmine.createSpy('remove').and.resolveTo()
    }
    confirm = jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
    canDelete = true
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks, Link })],
      providers: [
        provideRouter([{ path: 'daily-prep', component: DailyPrepPage }]),
        { provide: DailyPrepService, useValue: service },
        { provide: KitchenStateService, useValue: { recipesById_: signal(new Map([['r1', {}]])) } },
        { provide: PermissionService, useValue: { can: () => canDelete } },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: TranslationService, useValue: translation },
        { provide: UserMsgService, useValue: userMsg }
      ]
    })
  })

  it('reads today by default and the day chips put ?date= in the address', async () => {
    await open()
    expect(service.load).toHaveBeenCalledWith(TODAY)
    expect(el().querySelector('[data-testid="dp-day-today"]')?.getAttribute('aria-selected')).toBe('true')
    el().querySelector<HTMLElement>('[data-testid="dp-day-tomorrow"]')!.click()
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(TestBed.inject(Router).url).toContain(`date=${shiftPrepDay(TODAY, 1)}`)
    expect(service.load).toHaveBeenCalledWith(shiftPrepDay(TODAY, 1))
    expect(el().querySelector('[data-testid="dp-day-tomorrow"]')?.getAttribute('aria-selected')).toBe('true')
  })

  it('shows the lines with make, par, the progress and the recipe link only for a recipe that exists', async () => {
    await open()
    expect(all('[data-testid="dp-line"]').length).toBe(3)
    expect(all('[data-testid="dp-make"]')[0].textContent).toContain('daily_prep_make')
    expect(all('[data-testid="dp-par"]').length).toBe(3)
    expect(el().querySelector('[data-testid="dp-progress"]')?.textContent).toContain('daily_prep_progress')
    expect(all('[data-testid="dp-recipe"]').length).toBe(1)
    expect(el().querySelector('a[href="/cook/r1"]')).toBeTruthy()
    expect(all('[data-testid="dp-line"]')[2].classList).toContain('is-zero')
  })

  it('station chips: all, each station, general last; one at a time filters the lines', async () => {
    await open()
    const chips = all('[data-testid="dp-station"]')
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      'daily_prep_all_stations',
      'hot',
      'daily_prep_general_station'
    ])
    expect(chips[0].getAttribute('aria-selected')).toBe('true')
    chips[2].click()
    harness.detectChanges()
    expect(all('[data-testid="dp-line"]').length).toBe(1)
    expect(text()).toContain('Herbs')
    all('[data-testid="dp-station"]')[1].click()
    harness.detectChanges()
    expect(all('[data-testid="dp-line"]').length).toBe(2)
  })

  it('a tick calls the service; a failed tick puts the box back and shows the error', async () => {
    await open()
    all('[data-testid="dp-box"]')[0].click()
    await harness.fixture.whenStable()
    expect(service.tick).toHaveBeenCalledWith('s1', 'r1|kg|hot', true)
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
    service.tick.and.resolveTo(false)
    const third = all('[data-testid="dp-box"]')[2] as HTMLInputElement
    third.click()
    await harness.fixture.whenStable()
    expect(third.checked).toBeFalse()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('daily_prep_tick_failed')
  })

  it('typing on hand saves on change; empty clears; a failure puts the value back and shows the error', async () => {
    await open()
    const input = all('[data-testid="dp-on-hand"]')[0] as HTMLInputElement
    input.value = '1.5'
    input.dispatchEvent(new Event('change'))
    await harness.fixture.whenStable()
    expect(service.setOnHand).toHaveBeenCalledWith('s1', 'r1|kg|hot', 1.5)
    const filled = all('[data-testid="dp-on-hand"]')[2] as HTMLInputElement
    expect(filled.value).toBe('1')
    filled.value = ''
    filled.dispatchEvent(new Event('change'))
    await harness.fixture.whenStable()
    expect(service.setOnHand).toHaveBeenCalledWith('s1', 'r3|kg|', null)
    service.setOnHand.and.resolveTo(false)
    input.value = '3'
    input.dispatchEvent(new Event('change'))
    await harness.fixture.whenStable()
    expect(input.value).toBe('')
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('daily_prep_save_failed')
  })

  it('a ticked line says who and when; carried and changed lines are marked', async () => {
    await open()
    const doneBy = all('[data-testid="dp-done-by"]')
    expect(doneBy.length).toBe(1)
    expect(doneBy[0].textContent).toContain('daily_prep_done_by')
    expect((all('[data-testid="dp-box"]')[1] as HTMLInputElement).checked).toBeTrue()
    expect(all('[data-testid="dp-carried"]')[0].textContent).toContain('daily_prep_carried')
    expect(all('[data-testid="dp-changed"]').length).toBe(1)
  })

  it('shows the empty state with the create button; pressing it builds the sheet from the pars', async () => {
    sheet.set(null)
    await open()
    expect(el().querySelector('app-empty-state')?.textContent).toContain('daily_prep_empty')
    const create = el().querySelector<HTMLElement>('[data-testid="dp-create"]')!
    expect(create.getAttribute('aria-disabled')).toBeNull()
    create.click()
    await harness.fixture.whenStable()
    expect(service.save).toHaveBeenCalledWith(TODAY, parLines)
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('daily_prep_created')
  })

  it('with no pars the create button is blocked and says why', async () => {
    sheet.set(null)
    parLines = []
    await open()
    const create = el().querySelector<HTMLElement>('[data-testid="dp-create"]')!
    expect(create.getAttribute('aria-disabled')).toBe('true')
    create.click()
    await harness.fixture.whenStable()
    expect(service.save).not.toHaveBeenCalled()
  })

  it('the refresh button sends the pars again and a failed save shows the error', async () => {
    await open()
    el().querySelector<HTMLElement>('[data-testid="dp-refresh"]')!.click()
    await harness.fixture.whenStable()
    expect(service.save).toHaveBeenCalledWith(TODAY, parLines)
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('daily_prep_refreshed')
    service.save.and.rejectWith(new Error('x'))
    el().querySelector<HTMLElement>('[data-testid="dp-refresh"]')!.click()
    await harness.fixture.whenStable()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('daily_prep_save_failed')
  })

  it('shows the loader while reading and the error with a retry when the read failed', async () => {
    loading.set(true)
    await open()
    expect(el().querySelector('app-loader')).toBeTruthy()
    loading.set(false)
    loadFailed.set(true)
    harness.detectChanges()
    expect(text()).toContain('daily_prep_load_failed')
    const calls = service.load.calls.count()
    el().querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    expect(service.load.calls.count()).toBe(calls + 1)
  })

  it('delete asks first; cancel removes nothing, confirm removes the sheet; hidden without the right', async () => {
    await open()
    confirm.open.and.resolveTo(false)
    el().querySelector<HTMLElement>('[data-testid="dp-delete"]')!.click()
    await harness.fixture.whenStable()
    expect(confirm.open).toHaveBeenCalled()
    expect(service.remove).not.toHaveBeenCalled()
    confirm.open.and.resolveTo(true)
    el().querySelector<HTMLElement>('[data-testid="dp-delete"]')!.click()
    await harness.fixture.whenStable()
    expect(service.remove).toHaveBeenCalledWith('s1')
    canDelete = false
    sheet.set({ ...makeSheet() })
    harness.detectChanges()
    expect(el().querySelector('[data-testid="dp-delete"]')).toBeNull()
  })
})
