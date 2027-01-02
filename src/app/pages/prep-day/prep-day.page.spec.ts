import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { ListChecks, Link, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { LIVE_DEBOUNCE_MS, routeLiveChange } from '@services/base-entity-data.service'
import { PrepSheetService } from '@services/prep-sheet.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { OfflineSyncService } from '@services/offline-sync.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { israelDayOf, shiftPrepDay, type PrepSheet } from '@models/prep-sheet.model'
import type { MenuEvent } from '@models/menu-event.model'
import { PrepDayPage, periodRange } from './prep-day.page'

const TODAY = israelDayOf(Date.now())

function makeSheet(): PrepSheet {
  return {
    _id: 's1',
    schemaVersion: 2,
    businessId: 'b1',
    createdBy: 'own1',
    createdAt: 1,
    updatedAt: 1,
    eventId: 'e1',
    eventName: 'Wedding',
    eventDate: TODAY,
    eventUpdatedAt: 100,
    guests: 80,
    savedAt: 1,
    savedBy: 'own1',
    savedByName: 'owner',
    lines: [
      {
        key: 'r1|kg|hot',
        name: 'Sauce',
        qty: 2,
        unit: 'kg',
        station: 'hot',
        category: '',
        forDishes: ['Soup'],
        recipeId: 'r1'
      },
      {
        key: 'm|kg|hot',
        name: 'Onion',
        qty: 3,
        unit: 'kg',
        station: 'hot',
        category: '',
        forDishes: [],
        changedFrom: 2,
        done: { by: 'u2', byName: 'Dana', at: Date.now() }
      },
      { key: 'h|unit|', name: 'Herbs', qty: 1, unit: 'unit', station: '', category: '', forDishes: [] }
    ]
  }
}

describe('PrepDayPage', () => {
  let harness: RouterTestingHarness
  let sheets: ReturnType<typeof signal<PrepSheet[]>>
  let unsent: ReturnType<typeof signal<Set<string>>>
  let cachedAt: ReturnType<typeof signal<number | null>>
  let pending: ReturnType<typeof signal<number>>
  let online: ReturnType<typeof signal<boolean>>
  let loading: ReturnType<typeof signal<boolean>>
  let loadFailed: ReturnType<typeof signal<boolean>>
  let service: {
    sheets_: typeof sheets
    loading_: typeof loading
    loadFailed_: typeof loadFailed
    unsentKeys_: typeof unsent
    cachedAt_: typeof cachedAt
    sendNow: jasmine.Spy
    load: jasmine.Spy
    refresh: jasmine.Spy
    tick: jasmine.Spy
    remove: jasmine.Spy
  }
  let events: ReturnType<typeof signal<MenuEvent[]>>
  let confirm: jasmine.SpyObj<ConfirmModalService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let canDelete: boolean

  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement
  const all = (sel: string): HTMLElement[] => Array.from(el().querySelectorAll<HTMLElement>(sel))
  const text = (): string => el().textContent ?? ''

  async function open(url = '/prep-sheets'): Promise<void> {
    harness = await RouterTestingHarness.create(url)
    harness.detectChanges()
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  beforeEach(() => {
    sheets = signal<PrepSheet[]>([makeSheet()])
    unsent = signal<Set<string>>(new Set())
    cachedAt = signal<number | null>(null)
    pending = signal(0)
    online = signal(true)
    loading = signal(false)
    loadFailed = signal(false)
    service = {
      sheets_: sheets,
      loading_: loading,
      loadFailed_: loadFailed,
      unsentKeys_: unsent,
      cachedAt_: cachedAt,
      sendNow: jasmine.createSpy('sendNow').and.resolveTo(true),
      load: jasmine.createSpy('load').and.resolveTo(true),
      refresh: jasmine.createSpy('refresh').and.resolveTo(),
      tick: jasmine.createSpy('tick').and.resolveTo(true),
      remove: jasmine.createSpy('remove').and.resolveTo()
    }
    events = signal<MenuEvent[]>([])
    confirm = jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
    canDelete = true
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks, Link })],
      providers: [
        provideRouter([{ path: 'prep-sheets', component: PrepDayPage }]),
        { provide: PrepSheetService, useValue: service },
        { provide: OfflineSyncService, useValue: { pending_: pending, online_: online } },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: events } },
        { provide: PermissionService, useValue: { can: () => canDelete } },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: TranslationService, useValue: translation },
        { provide: UserMsgService, useValue: userMsg }
      ]
    })
  })

  describe('periods', () => {
    it('periodRange gives today, tomorrow and the next 7 days', () => {
      expect(periodRange('today', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2026-12-31' })
      expect(periodRange('tomorrow', '2026-12-31')).toEqual({ from: '2027-01-01', to: '2027-01-01' })
      expect(periodRange('week', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2027-01-06' })
    })

    it('reads today by default with «היום» selected, and a period chip puts its range in the address', async () => {
      await open()
      expect(service.load).toHaveBeenCalledWith(TODAY, TODAY)
      expect(el().querySelector('[data-testid="pd-period-today"]')?.getAttribute('aria-selected')).toBe('true')
      el().querySelector<HTMLElement>('[data-testid="pd-period-week"]')!.click()
      await harness.fixture.whenStable()
      harness.detectChanges()
      const url = TestBed.inject(Router).url
      expect(url).toContain(`from=${TODAY}`)
      expect(url).toContain(`to=${shiftPrepDay(TODAY, 6)}`)
      expect(service.load).toHaveBeenCalledWith(TODAY, shiftPrepDay(TODAY, 6))
      expect(el().querySelector('[data-testid="pd-period-week"]')?.getAttribute('aria-selected')).toBe('true')
    })
  })

  it('shows one card per sheet with its lines, the progress and the recipe link', async () => {
    await open()
    expect(all('[data-testid="pd-card"]').length).toBe(1)
    expect(text()).toContain('Wedding')
    expect(all('[data-testid="pd-line"]').length).toBe(3)
    expect(el().querySelector('[data-testid="pd-progress"]')?.textContent).toContain('live_prep_progress')
    expect(el().querySelector('a[href="/cook/r1"]')).toBeTruthy()
  })

  it('the name does not grow, so the quantity sits beside it (plan 1043)', async () => {
    await open()
    expect(getComputedStyle(el().querySelector('.pd-line-name')!).flexGrow).toBe('0')
  })

  it('station chips: all, each station, general last; one at a time filters the lines', async () => {
    await open()
    const chips = all('[data-testid="pd-station"]')
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      'live_prep_all_stations',
      'hot',
      'live_prep_general_station'
    ])
    expect(chips[0].getAttribute('aria-selected')).toBe('true')
    chips[2].click()
    harness.detectChanges()
    expect(all('[data-testid="pd-line"]').length).toBe(1)
    expect(text()).toContain('Herbs')
    expect(all('[data-testid="pd-station"]')[2].getAttribute('aria-selected')).toBe('true')
    all('[data-testid="pd-station"]')[1].click()
    harness.detectChanges()
    expect(all('[data-testid="pd-line"]').length).toBe(2)
  })

  it('a tick calls the service; a failed tick puts the box back and shows the error', async () => {
    await open()
    const box = all('[data-testid="pd-box"]')[0] as HTMLInputElement
    box.click()
    await harness.fixture.whenStable()
    expect(service.tick).toHaveBeenCalledWith('s1', 'r1|kg|hot', true)
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
    service.tick.and.resolveTo(false)
    const second = all('[data-testid="pd-box"]')[2] as HTMLInputElement
    second.click()
    await harness.fixture.whenStable()
    expect(second.checked).toBeFalse()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('live_prep_tick_failed')
  })

  it('a ticked line says who and when; a changed line shows the old quantity', async () => {
    await open()
    const doneBy = all('[data-testid="pd-done-by"]')
    expect(doneBy.length).toBe(1)
    expect(doneBy[0].textContent).toContain('live_prep_done_by')
    expect((all('[data-testid="pd-box"]')[1] as HTMLInputElement).checked).toBeTrue()
    expect(all('[data-testid="pd-changed"]').length).toBe(1)
  })

  it('marks a card whose event changed after the save, with a link to the event', async () => {
    events.set([{ _id: 'e1', updatedAt: 50 } as MenuEvent])
    await open()
    expect(el().querySelector('[data-testid="pd-event-changed"]')).toBeNull()
    events.set([{ _id: 'e1', updatedAt: 200 } as MenuEvent])
    harness.detectChanges()
    expect(el().querySelector('[data-testid="pd-event-changed"]')?.textContent).toContain('live_prep_event_changed')
    expect(el().querySelector('a[href="/menu-intelligence/e1"]')).toBeTruthy()
  })

  describe('on a weak connection', () => {
    it('shows the saved-copy note only while the list is a cached one', async () => {
      await open()
      expect(el().querySelector('[data-testid="pd-cached"]')).toBeNull()
      cachedAt.set(Date.now())
      harness.detectChanges()
      expect(el().querySelector('[data-testid="pd-cached"]')?.textContent).toContain('offline_cached')
    })

    it('marks a queued line «עוד לא נשלח» instead of who ticked it', async () => {
      unsent.set(new Set(['s1|m|kg|hot']))
      await open()
      const marks = all('[data-testid="pd-unsent"]')
      expect(marks.length).toBe(1)
      expect(marks[0].textContent).toContain('offline_unsent')
      expect(all('[data-testid="pd-done-by"]').length).toBe(0)
    })

    it('shows the pending count and a send-now button that sends, and says when the signal is still missing', async () => {
      await open()
      expect(el().querySelector('[data-testid="pd-pending"]')).toBeNull()
      pending.set(2)
      harness.detectChanges()
      expect(el().querySelector('[data-testid="pd-pending-text"]')?.textContent).toContain('offline_pending')
      service.sendNow.and.resolveTo(false)
      el().querySelector<HTMLButtonElement>('[data-testid="pd-send-now"]')!.click()
      await harness.fixture.whenStable()
      harness.detectChanges()
      expect(service.sendNow).toHaveBeenCalled()
      expect(el().querySelector('[data-testid="pd-still-offline"]')).toBeTruthy()
      service.sendNow.and.resolveTo(true)
      el().querySelector<HTMLButtonElement>('[data-testid="pd-send-now"]')!.click()
      await harness.fixture.whenStable()
      harness.detectChanges()
      expect(el().querySelector('[data-testid="pd-still-offline"]')).toBeNull()
    })

    it('delete says why it cannot be used while offline', async () => {
      online.set(false)
      await open()
      const button = el().querySelector<HTMLElement>('[data-testid="pd-delete"]')!
      expect(button.getAttribute('aria-disabled')).toBe('true')
      button.click()
      await harness.fixture.whenStable()
      expect(confirm.open).not.toHaveBeenCalled()
    })
  })

  it('shows no "event changed" note until the event is later than the saved sheet', async () => {
    events.set([{ _id: 'e1', updatedAt: 100 } as MenuEvent])
    await open()
    const saved = sheets()[0].eventUpdatedAt
    events.set([{ _id: 'e1', updatedAt: saved } as MenuEvent])
    harness.detectChanges()
    expect(el().querySelector('[data-testid="pd-event-changed"]')).toBeNull()
  })

  it('shows the empty state when the period has no sheet', async () => {
    sheets.set([])
    await open()
    expect(el().querySelector('app-empty-state')?.textContent).toContain('live_prep_empty')
    expect(text()).toContain('live_prep_empty_hint')
  })

  it('shows the loader while reading and the error with a retry when the read failed', async () => {
    loading.set(true)
    await open()
    expect(el().querySelector('app-loader')).toBeTruthy()
    loading.set(false)
    loadFailed.set(true)
    harness.detectChanges()
    expect(text()).toContain('live_prep_load_failed')
    const calls = service.load.calls.count()
    el().querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    expect(service.load.calls.count()).toBe(calls + 1)
  })

  it('plan 995: a failed delete says the delete failed', async () => {
    await open()
    confirm.open.and.resolveTo(true)
    service.remove.and.rejectWith(new Error('down'))
    el().querySelector<HTMLElement>('[data-testid="pd-delete"]')!.click()
    await harness.fixture.whenStable()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('delete_error_generic')
  })

  it('delete asks first; cancel removes nothing, confirm removes the sheet; hidden without the right', async () => {
    await open()
    confirm.open.and.resolveTo(false)
    el().querySelector<HTMLElement>('[data-testid="pd-delete"]')!.click()
    await harness.fixture.whenStable()
    expect(confirm.open).toHaveBeenCalled()
    expect(service.remove).not.toHaveBeenCalled()
    confirm.open.and.resolveTo(true)
    el().querySelector<HTMLElement>('[data-testid="pd-delete"]')!.click()
    await harness.fixture.whenStable()
    expect(service.remove).toHaveBeenCalledWith('s1')
    canDelete = false
    sheets.set([makeSheet()])
    harness.detectChanges()
    expect(el().querySelector('[data-testid="pd-delete"]')).toBeNull()
  })

  it('plan 1050: a change in another window refreshes quietly and keeps the picked station; not after leaving', async () => {
    await open()
    const hot = all('[data-testid^="pd-station"]').find((c) => c.textContent?.includes('hot'))
    hot?.click()
    harness.detectChanges()
    const before = text()
    service.load.calls.reset()
    routeLiveChange('prepSheets', ['s1'], 'update')
    await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
    harness.detectChanges()
    expect(service.refresh).toHaveBeenCalledTimes(1)
    expect(service.load).not.toHaveBeenCalled()
    expect(text()).toBe(before)
    harness.fixture.destroy()
    routeLiveChange('prepSheets', ['s1'], 'update')
    await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
    expect(service.refresh).toHaveBeenCalledTimes(1)
  })
})
