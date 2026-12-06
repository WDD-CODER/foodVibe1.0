import { TestBed, fakeAsync, tick } from '@angular/core/testing'
import { signal } from '@angular/core'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import type { DailyPrepSheet } from '@schemas/entities'
import type { Recipe } from '@models/recipe.model'
import { DailyPrepService, parLinesFromRecipes } from './daily-prep.service'
import { KitchenStateService } from './kitchen-state.service'
import { LoggingService } from './logging.service'

const sheet = (): DailyPrepSheet =>
  ({
    _id: 's1',
    sheetDate: '2026-12-06',
    lines: [
      { key: 'a|kg|hot', recipeId: 'a', name: 'a', station: 'hot', unit: 'kg', par: 5, batch: 2, make: 6 },
      {
        key: 'b|kg|hot',
        recipeId: 'b',
        name: 'b',
        station: 'hot',
        unit: 'kg',
        par: 2,
        make: 2,
        done: { by: 'u1', byName: 'Dana', at: 5 }
      }
    ]
  }) as unknown as DailyPrepSheet

const recipe = (id: string, extra: Partial<Recipe> = {}): Recipe =>
  ({
    _id: id,
    nameHebrew: `prep ${id}`,
    yieldAmount: 2,
    yieldUnit: 'kg',
    defaultStation: ' hot ',
    recipeType: 'preparation',
    ...extra
  }) as unknown as Recipe

describe('DailyPrepService', () => {
  let service: DailyPrepService
  let http: HttpTestingController
  let logging: jasmine.SpyObj<LoggingService>
  const recipes = signal<Recipe[]>([])

  beforeEach(() => {
    logging = jasmine.createSpyObj('LoggingService', ['error', 'warn', 'info', 'debug'])
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LoggingService, useValue: logging },
        { provide: KitchenStateService, useValue: { recipes_: recipes } }
      ]
    })
    service = TestBed.inject(DailyPrepService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('load reads GET /api/v1/daily-prep?date= into sheet_', fakeAsync(() => {
    let ok: boolean | undefined
    void service.load('2026-12-06').then((r) => (ok = r))
    expect(service.loading_()).toBeTrue()
    const req = http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/api/v1/daily-prep'))
    expect(req.request.params.get('date')).toBe('2026-12-06')
    req.flush(sheet())
    tick()
    expect(ok).toBeTrue()
    expect(service.sheet_()?._id).toBe('s1')
    expect(service.loading_()).toBeFalse()
    expect(service.loadFailed_()).toBeFalse()
  }))

  it('load answers no sheet on 404 and sets loadFailed_ on a server error', fakeAsync(() => {
    void service.load('2026-12-06')
    http
      .expectOne((r) => r.url.endsWith('/api/v1/daily-prep'))
      .flush({ error: 'SHEET_NOT_FOUND' }, { status: 404, statusText: 'x' })
    tick()
    expect(service.sheet_()).toBeNull()
    expect(service.loadFailed_()).toBeFalse()
    let ok: boolean | undefined
    void service.load('2026-12-06').then((r) => (ok = r))
    http.expectOne((r) => r.url.endsWith('/api/v1/daily-prep')).flush({}, { status: 500, statusText: 'x' })
    tick()
    expect(ok).toBeFalse()
    expect(service.loadFailed_()).toBeTrue()
    expect(logging.error).toHaveBeenCalled()
  }))

  it('save sends PUT /:date with the lines and keeps the answered sheet', fakeAsync(() => {
    let added: number | undefined
    const lines = [{ recipeId: 'a', name: 'a', station: 'hot', unit: 'kg', par: 5 }]
    void service.save('2026-12-07', lines).then((r) => (added = r.added))
    const req = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/daily-prep/2026-12-07'))
    expect(req.request.body).toEqual({ lines })
    req.flush({ ...sheet(), changed: 0, removed: 0, added: 2 })
    tick()
    expect(added).toBe(2)
    expect(service.sheet_()?.lines.length).toBe(2)
    expect((service.sheet_() as unknown as { added?: number }).added).toBeUndefined()
  }))

  it('a tick changes the line at once and takes the server stamp', fakeAsync(() => {
    service.sheet_.set(sheet())
    let ok: boolean | undefined
    void service.tick('a|kg|hot', true).then((r) => (ok = r))
    expect(service.sheet_()!.lines[0].done).toBeDefined()
    const req = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/daily-prep/s1/lines/done'))
    expect(req.request.body).toEqual({ key: 'a|kg|hot', done: true })
    req.flush({ key: 'a|kg|hot', done: { by: 'u2', byName: 'Avi', at: 9 } })
    tick()
    expect(ok).toBeTrue()
    expect(service.sheet_()!.lines[0].done).toEqual({ by: 'u2', byName: 'Avi', at: 9 })
  }))

  it('a failed tick puts the line back', fakeAsync(() => {
    service.sheet_.set(sheet())
    let ok: boolean | undefined
    void service.tick('b|kg|hot', false).then((r) => (ok = r))
    expect(service.sheet_()!.lines[1].done).toBeUndefined()
    http.expectOne((r) => r.url.endsWith('/s1/lines/done')).flush({}, { status: 500, statusText: 'x' })
    tick()
    expect(ok).toBeFalse()
    expect(service.sheet_()!.lines[1].done).toEqual({ by: 'u1', byName: 'Dana', at: 5 })
  }))

  it('a shelf amount recomputes make at once, drops a tick whose make changed, and rolls back on failure', fakeAsync(() => {
    service.sheet_.set(sheet())
    void service.setOnHand('b|kg|hot', 1)
    expect(service.sheet_()!.lines[1]).toEqual(jasmine.objectContaining({ onHand: 1, make: 1 }))
    expect(service.sheet_()!.lines[1].done).toBeUndefined()
    const req = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/daily-prep/s1/lines/on-hand'))
    expect(req.request.body).toEqual({ key: 'b|kg|hot', onHand: 1 })
    req.flush({}, { status: 500, statusText: 'x' })
    tick()
    expect(service.sheet_()!.lines[1].onHand).toBeUndefined()
    expect(service.sheet_()!.lines[1].make).toBe(2)
    expect(service.sheet_()!.lines[1].done?.byName).toBe('Dana')
    let ok: boolean | undefined
    void service.setOnHand('a|kg|hot', null).then((r) => (ok = r))
    http
      .expectOne((r) => r.url.endsWith('/s1/lines/on-hand'))
      .flush({ key: 'a|kg|hot', onHand: null, make: 6, done: null })
    tick()
    expect(ok).toBeTrue()
    expect(service.sheet_()!.lines[0].make).toBe(6)
  }))

  it('remove sends DELETE /:id and clears the sheet', fakeAsync(() => {
    service.sheet_.set(sheet())
    void service.remove()
    http
      .expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/api/v1/daily-prep/s1'))
      .flush(null, { status: 204, statusText: 'x' })
    tick()
    expect(service.sheet_()).toBeNull()
  }))

  it('parLinesFor maps plan 858 pars of the weekday, the yield as batch and the station; dishes and no-par preps are left out', () => {
    recipes.set([
      recipe('a', { par: { base: 3, byWeekday: [5, null, null, null, null, null, null] } }),
      recipe('b', { par: { base: 2 }, yieldAmount: 0, defaultStation: '' }),
      recipe('c', { par: { base: 0 } }),
      recipe('d'),
      recipe('e', { par: { base: 4 }, recipeType: 'dish' })
    ])
    // 2026-12-06 is a Sunday (weekday 0), 2026-12-07 a Monday.
    expect(service.parLinesFor('2026-12-06')).toEqual([
      { recipeId: 'a', name: 'prep a', station: 'hot', unit: 'kg', par: 5, batch: 2 },
      { recipeId: 'b', name: 'prep b', station: '', unit: 'kg', par: 2 }
    ])
    expect(service.parLinesFor('2026-12-07')[0].par).toBe(3)
    expect(parLinesFromRecipes([], '2026-12-06')).toEqual([])
  })
})
