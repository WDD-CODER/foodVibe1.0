import { signal } from '@angular/core'
import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing'
import { UserService } from './user.service'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { PrepSheetService, linesFromGroups } from './prep-sheet.service'
import { LoggingService } from './logging.service'
import type { PrepLine } from '../engine/event-plan.types'
import type { PrepSheetGroup } from '../utils/prep-sheet-groups.util'
import type { PrepSheet } from '@models/prep-sheet.model'

const sheet = (): PrepSheet =>
  ({
    _id: 's1',
    eventId: 'e1',
    eventName: 'Wedding',
    eventDate: '2026-12-05',
    lines: [
      { key: 'a|kg|hot', name: 'a', qty: 1, unit: 'kg', station: 'hot', category: '', forDishes: [] },
      {
        key: 'b|kg|hot',
        name: 'b',
        qty: 2,
        unit: 'kg',
        station: 'hot',
        category: '',
        forDishes: [],
        done: { by: 'u1', byName: 'Dana', at: 5 }
      }
    ]
  }) as unknown as PrepSheet

describe('PrepSheetService', () => {
  let service: PrepSheetService
  let http: HttpTestingController
  let logging: jasmine.SpyObj<LoggingService>

  beforeEach(() => {
    logging = jasmine.createSpyObj('LoggingService', ['error', 'warn', 'info', 'debug'])
    localStorage.clear()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LoggingService, useValue: logging },
        { provide: UserService, useValue: { user_: signal({ _id: 'u1' }) } }
      ]
    })
    service = TestBed.inject(PrepSheetService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('load reads the period into sheets_ and clears the loading flag', fakeAsync(() => {
    let ok: boolean | undefined
    void service.load('2026-12-05', '2026-12-11').then((r) => (ok = r))
    expect(service.loading_()).toBeTrue()
    const req = http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/api/v1/prep-sheets'))
    expect(req.request.params.get('from')).toBe('2026-12-05')
    expect(req.request.params.get('to')).toBe('2026-12-11')
    req.flush({ sheets: [sheet()] })
    tick()
    expect(ok).toBeTrue()
    expect(service.sheets_().length).toBe(1)
    expect(service.loading_()).toBeFalse()
    expect(service.loadFailed_()).toBeFalse()
  }))

  it('a failed load sets loadFailed_', fakeAsync(() => {
    let ok: boolean | undefined
    void service.load('2026-12-05', '2026-12-05').then((r) => (ok = r))
    http.expectOne((r) => r.url.endsWith('/api/v1/prep-sheets')).flush({}, { status: 500, statusText: 'x' })
    tick()
    expect(ok).toBeFalse()
    expect(service.loadFailed_()).toBeTrue()
    expect(logging.error).toHaveBeenCalled()
  }))

  it('forEvent reads /event/:id and answers null on 404', fakeAsync(() => {
    let found: PrepSheet | null | undefined
    void service.forEvent('e1').then((r) => (found = r))
    http
      .expectOne((r) => r.method === 'GET' && r.url.endsWith('/api/v1/prep-sheets/event/e1'))
      .flush({ error: 'SHEET_NOT_FOUND' }, { status: 404, statusText: 'Not Found' })
    tick()
    expect(found).toBeNull()
  }))

  it('save puts the body to /event/:id; tick and remove use the sheet id', fakeAsync(() => {
    const input = { eventName: 'W', eventDate: '2026-12-05', eventUpdatedAt: 1, lines: [] }
    void service.save('e1', input)
    const put = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/prep-sheets/event/e1'))
    expect(put.request.body).toEqual(input)
    put.flush({ ...sheet(), changed: 0, removed: 0, added: 0 })
    service.sheets_.set([sheet()])
    void service.tick('s1', 'a|kg|hot', true)
    const t = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/prep-sheets/s1/lines/done'))
    expect(t.request.body).toEqual({ key: 'a|kg|hot', done: true })
    t.flush({ key: 'a|kg|hot', done: { by: 'u2', byName: 'Avi', at: 9 } })
    void service.remove('s1')
    http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/api/v1/prep-sheets/s1')).flush(null)
    tick()
    expect(service.sheets_()).toEqual([])
  }))

  it('a tick shows at once and takes the server stamp', fakeAsync(() => {
    service.sheets_.set([sheet()])
    let ok: boolean | undefined
    void service.tick('s1', 'a|kg|hot', true).then((r) => (ok = r))
    expect(service.sheets_()[0].lines[0].done).toBeDefined()
    http
      .expectOne((r) => r.url.endsWith('/s1/lines/done'))
      .flush({ key: 'a|kg|hot', done: { by: 'u2', byName: 'Avi', at: 9 } })
    tick()
    expect(ok).toBeTrue()
    expect(service.sheets_()[0].lines[0].done).toEqual({ by: 'u2', byName: 'Avi', at: 9 })
  }))

  it('a failed tick puts the line back (rollback)', fakeAsync(() => {
    service.sheets_.set([sheet()])
    let ok: boolean | undefined
    void service.tick('s1', 'b|kg|hot', false).then((r) => (ok = r))
    expect(service.sheets_()[0].lines[1].done).toBeUndefined()
    http.expectOne((r) => r.url.endsWith('/s1/lines/done')).flush({}, { status: 500, statusText: 'x' })
    tick()
    expect(ok).toBeFalse()
    expect(service.sheets_()[0].lines[1].done).toEqual({ by: 'u1', byName: 'Dana', at: 5 })
  }))

  describe('refresh after a change in another window (plan 1050)', () => {
    const isList = (r: { method: string; url: string }): boolean =>
      r.method === 'GET' && r.url.endsWith('/api/v1/prep-sheets')
    const isTick = (r: { url: string }): boolean => r.url.endsWith('/s1/lines/done')
    const stamp = { by: 'u1', byName: 'Me', at: 9 }
    const ticked = (): PrepSheet => {
      const s = sheet()
      s.lines[0].done = stamp
      return s
    }
    const first = () => service.sheets_()[0].lines[0]
    function loaded(): void {
      void service.load('2026-12-05', '2026-12-05')
      http.expectOne(isList).flush({ sheets: [sheet()] })
      tick()
    }

    it('shows the new answer with no loader; before any load it reads nothing', fakeAsync(() => {
      void service.refresh()
      http.expectNone(isList)
      loaded()
      void service.refresh()
      expect(service.loading_()).toBeFalse()
      const req = http.expectOne(isList)
      expect(req.request.params.get('from')).toBe('2026-12-05')
      req.flush({ sheets: [ticked()] })
      tick()
      expect(first().done).toEqual(stamp)
    }))

    it('a failed refresh keeps the list and shows no error', fakeAsync(() => {
      loaded()
      void service.refresh()
      http.expectOne(isList).flush({}, { status: 500, statusText: 'x' })
      tick()
      expect(service.sheets_().length).toBe(1)
      expect(service.loadFailed_()).toBeFalse()
      expect(logging.error).not.toHaveBeenCalled()
    }))

    it('an answer that began before a tick never undoes it: it is read again after the tick', fakeAsync(() => {
      loaded()
      void service.refresh()
      const old = http.expectOne(isList)
      void service.tick('s1', 'a|kg|hot', true)
      old.flush({ sheets: [sheet()] })
      tick()
      expect(first().done).toBeDefined()
      http.expectNone(isList)
      http.expectOne(isTick).flush({ key: 'a|kg|hot', done: stamp })
      tick()
      expect(first().done).toEqual(stamp)
      http.expectOne(isList).flush({ sheets: [ticked()] })
      tick()
      expect(first().done).toEqual(stamp)
    }))

    it('a tick that began and ended during the read survives too', fakeAsync(() => {
      loaded()
      void service.refresh()
      const old = http.expectOne(isList)
      void service.tick('s1', 'a|kg|hot', true)
      http.expectOne(isTick).flush({ key: 'a|kg|hot', done: stamp })
      tick()
      old.flush({ sheets: [sheet()] })
      tick()
      expect(first().done).toEqual(stamp)
      http.expectOne(isList).flush({ sheets: [ticked()] })
      tick()
    }))

    it('a tick waiting for signal is laid over the answer', fakeAsync(
      () => {
        loaded()
        void service.tick('s1', 'a|kg|hot', true)
        http.expectOne(isTick).error(new ProgressEvent('error'))
        tick()
        void service.refresh()
        http.expectOne(isList).flush({ sheets: [sheet()] })
        tick()
        expect(first().done).toBeDefined()
        discardPeriodicTasks()
      },
      { flush: false }
    ))

    it('a period picked meanwhile wins', fakeAsync(() => {
      loaded()
      void service.refresh()
      const old = http.expectOne(isList)
      void service.load('2026-12-06', '2026-12-06')
      const next = http.expectOne((r) => isList(r) && r.params.get('from') === '2026-12-06')
      old.flush({ sheets: [sheet()] })
      tick()
      next.flush({ sheets: [] })
      tick()
      const again = http.expectOne(isList)
      expect(again.request.params.get('from')).toBe('2026-12-06')
      again.flush({ sheets: [] })
      tick()
      expect(service.sheets_()).toEqual([])
    }))
  })

  describe('without signal', () => {
    const netFail = (req: { error(e: ProgressEvent): void }): void => req.error(new ProgressEvent('error'))

    it('a status 0 tick is queued and kept on the screen', fakeAsync(
      () => {
        service.sheets_.set([sheet()])
        let ok: boolean | undefined
        void service.tick('s1', 'a|kg|hot', true).then((r) => (ok = r))
        netFail(http.expectOne((r) => r.url.endsWith('/s1/lines/done')))
        tick()
        expect(ok).toBeTrue()
        expect(service.sheets_()[0].lines[0].done).toBeDefined()
        expect(service.unsentKeys_().has('s1|a|kg|hot')).toBeTrue()
        expect(service.hasUnsent()).toBeTrue()
        discardPeriodicTasks()
      },
      { flush: false }
    ))

    it('a 4xx tick is rolled back and not queued', fakeAsync(() => {
      service.sheets_.set([sheet()])
      let ok: boolean | undefined
      void service.tick('s1', 'a|kg|hot', true).then((r) => (ok = r))
      http.expectOne((r) => r.url.endsWith('/s1/lines/done')).flush({}, { status: 403, statusText: 'x' })
      tick()
      expect(ok).toBeFalse()
      expect(service.sheets_()[0].lines[0].done).toBeUndefined()
      expect(service.hasUnsent()).toBeFalse()
    }))

    it('the queued tick is sent with its own time', fakeAsync(
      () => {
        service.sheets_.set([sheet()])
        const before = Date.now()
        void service.tick('s1', 'a|kg|hot', true)
        netFail(http.expectOne((r) => r.url.endsWith('/s1/lines/done')))
        tick()
        void service.sendNow()
        const req = http.expectOne((r) => r.url.endsWith('/s1/lines/done'))
        expect(req.request.body.key).toBe('a|kg|hot')
        expect(req.request.body.done).toBeTrue()
        expect(req.request.body.at).toBeGreaterThanOrEqual(before)
        req.flush({ key: 'a|kg|hot', done: { by: 'u2', byName: 'Avi', at: req.request.body.at } })
        tick()
        expect(service.hasUnsent()).toBeFalse()
        expect(service.sheets_()[0].lines[0].done?.byName).toBe('Avi')
        discardPeriodicTasks()
      },
      { flush: false }
    ))

    it('plan 878: a day never read offline shows its sheets from the last list read', fakeAsync(() => {
      void service.load('2026-12-05', '2026-12-11')
      http.expectOne((r) => r.method === 'GET').flush({ sheets: [sheet()] })
      tick()
      for (const [from, to] of [
        ['2026-12-05', '2026-12-05'],
        ['2026-12-06', '2026-12-06']
      ]) {
        void service.load(from, to)
        netFail(http.expectOne((r) => r.method === 'GET'))
        tick()
        expect(service.loadFailed_()).toBeFalse()
        expect(service.cachedAt_()).not.toBeNull()
        expect(service.sheets_().length).toBe(from === '2026-12-05' ? 1 : 0)
      }
    }))

    it('plan 878: the 504 of the service worker with no signal reads the saved copy too', fakeAsync(() => {
      void service.load('2026-12-05', '2026-12-05')
      http.expectOne((r) => r.method === 'GET').flush({ sheets: [sheet()] })
      tick()
      void service.load('2026-12-05', '2026-12-05')
      http.expectOne((r) => r.method === 'GET').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      tick()
      expect(service.cachedAt_()).not.toBeNull()
      expect(service.sheets_().length).toBe(1)
    }))

    it('a failed read answers the last saved copy with its time, ticks laid over it', fakeAsync(
      () => {
        void service.load('2026-12-05', '2026-12-05')
        http.expectOne((r) => r.method === 'GET').flush({ sheets: [sheet()] })
        tick()
        expect(service.cachedAt_()).toBeNull()
        void service.tick('s1', 'a|kg|hot', true)
        netFail(http.expectOne((r) => r.url.endsWith('/s1/lines/done')))
        tick()
        let ok: boolean | undefined
        void service.load('2026-12-05', '2026-12-05').then((r) => (ok = r))
        netFail(http.expectOne((r) => r.method === 'GET'))
        tick()
        expect(ok).toBeTrue()
        expect(service.cachedAt_()).not.toBeNull()
        expect(service.loadFailed_()).toBeFalse()
        expect(service.sheets_()[0].lines[0].done).toBeDefined()
        void service.load('2026-12-06', '2026-12-06').then((r) => (ok = r))
        netFail(http.expectOne((r) => r.method === 'GET'))
        tick()
        expect(ok).toBeFalse()
        expect(service.loadFailed_()).toBeTrue()
        discardPeriodicTasks()
      },
      { flush: false }
    ))
  })
})

describe('linesFromGroups', () => {
  const prepLines: PrepLine[] = [
    {
      prepId: 'r1',
      name: 'Sauce',
      qty: 1500,
      unit: 'g',
      dishId: 'd1',
      station: 'hot',
      category: 'course',
      source: 'prep'
    },
    {
      prepId: 'mise:Onion',
      name: 'Onion',
      qty: 2,
      unit: 'kg',
      dishId: 'd1',
      station: 'hot',
      category: 'veg',
      source: 'mise'
    },
    {
      prepId: 'mise:Herbs',
      name: 'Herbs',
      qty: 1,
      unit: 'unit',
      dishId: 'd2',
      station: '',
      category: '',
      source: 'mise'
    }
  ]
  const groups: PrepSheetGroup[] = [
    {
      key: 'hot',
      title: 'hot',
      columns: 'prep_dish',
      rows: [
        { name: 'Onion', qty: 2, unit: 'kg', forDishes: ['Soup'], note: 'fine' },
        { name: 'Sauce', qty: 1.5, unit: 'kg', forDishes: ['Soup'] }
      ]
    },
    {
      key: 'general',
      title: 'כללי',
      columns: 'prep_dish',
      rows: [{ name: 'Herbs', qty: 1, unit: 'unit', forDishes: ['Salad'] }]
    }
  ]

  it('prep lines get recipeId, mise lines do not, and the group station is copied', () => {
    const lines = linesFromGroups(groups, prepLines)
    expect(lines).toEqual([
      {
        key: 'mise:Onion|kg|hot',
        name: 'Onion',
        qty: 2,
        unit: 'kg',
        station: 'hot',
        category: 'veg',
        forDishes: ['Soup'],
        note: 'fine'
      },
      {
        key: 'r1|g|hot',
        name: 'Sauce',
        qty: 1.5,
        unit: 'kg',
        station: 'hot',
        category: 'course',
        forDishes: ['Soup'],
        recipeId: 'r1'
      },
      { key: 'mise:Herbs|unit|', name: 'Herbs', qty: 1, unit: 'unit', station: '', category: '', forDishes: ['Salad'] }
    ])
  })

  it('cuts long text and keeps at most 8 dishes', () => {
    const long = 'x'.repeat(300)
    const [line] = linesFromGroups(
      [
        {
          key: 'hot',
          title: 'hot',
          columns: 'prep_dish',
          rows: [{ name: 'Onion', qty: 2, unit: 'kg', forDishes: Array(12).fill(long), note: long }]
        }
      ],
      prepLines
    )
    expect(line.forDishes.length).toBe(8)
    expect(line.forDishes[0].length).toBe(60)
    expect(line.note?.length).toBe(200)
  })
})
