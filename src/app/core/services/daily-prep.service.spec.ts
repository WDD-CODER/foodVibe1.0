import { signal } from '@angular/core'
import { TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import type { DailyPrepSheet } from '@schemas/entities'
import type { Recipe } from '@models/recipe.model'
import { DailyPrepService } from './daily-prep.service'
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
        par: 4,
        make: 4,
        done: { by: 'u1', byName: 'Dana', at: 5 }
      }
    ]
  }) as unknown as DailyPrepSheet

const recipe = (over: Partial<Recipe>): Recipe =>
  ({
    _id: 'r1',
    nameHebrew: 'Hummus',
    yieldAmount: 2,
    yieldUnit: 'kg',
    defaultStation: ' cold ',
    recipeType: 'preparation',
    ingredients: [],
    steps: [],
    ...over
  }) as Recipe

describe('DailyPrepService', () => {
  let service: DailyPrepService
  let http: HttpTestingController
  let recipes: ReturnType<typeof signal<Recipe[]>>
  let logging: jasmine.SpyObj<LoggingService>
  const URL = '/api/v1/daily-prep'

  beforeEach(() => {
    logging = jasmine.createSpyObj('LoggingService', ['error', 'warn', 'info', 'debug'])
    recipes = signal<Recipe[]>([])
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

  it('load reads the day by ?date= and keeps the sheet; a 404 means no sheet', fakeAsync(() => {
    let ok: boolean | undefined
    void service.load('2026-12-06').then((r) => (ok = r))
    expect(service.loading_()).toBeTrue()
    const req = http.expectOne((r) => r.url.endsWith(URL) && r.params.get('date') === '2026-12-06')
    expect(req.request.method).toBe('GET')
    req.flush(sheet())
    tick()
    expect(ok).toBeTrue()
    expect(service.sheet_()?._id).toBe('s1')
    expect(service.loading_()).toBeFalse()
    void service.load('2026-12-07').then((r) => (ok = r))
    http
      .expectOne((r) => r.url.endsWith(URL))
      .flush({ error: 'SHEET_NOT_FOUND' }, { status: 404, statusText: 'Not Found' })
    tick()
    expect(ok).toBeTrue()
    expect(service.sheet_()).toBeNull()
    expect(service.loadFailed_()).toBeFalse()
  }))

  it('load flags a failed read and logs it', fakeAsync(() => {
    let ok: boolean | undefined
    void service.load('2026-12-06').then((r) => (ok = r))
    http.expectOne((r) => r.url.endsWith(URL)).flush('x', { status: 500, statusText: 'Server Error' })
    tick()
    expect(ok).toBeFalse()
    expect(service.loadFailed_()).toBeTrue()
    expect(logging.error).toHaveBeenCalled()
  }))

  it('save sends the lines to PUT /:date and keeps the answered sheet without the merge counts', fakeAsync(() => {
    let changed: number | undefined
    void service.save('2026-12-06', []).then((r) => (changed = r.changed))
    const req = http.expectOne((r) => r.url.endsWith(`${URL}/2026-12-06`))
    expect(req.request.method).toBe('PUT')
    expect(req.request.body).toEqual({ lines: [] })
    req.flush({ ...sheet(), changed: 2, removed: 0, added: 1 })
    tick()
    expect(changed).toBe(2)
    expect(service.sheet_()?.lines.length).toBe(2)
    expect((service.sheet_() as unknown as Record<string, unknown>)['changed']).toBeUndefined()
  }))

  it('tick marks the box at once, then takes the server stamp', fakeAsync(() => {
    service.sheet_.set(sheet())
    let ok: boolean | undefined
    void service.tick('s1', 'a|kg|hot', true).then((r) => (ok = r))
    expect(service.sheet_()!.lines[0].done).toBeDefined()
    const req = http.expectOne((r) => r.url.endsWith(`${URL}/s1/lines/done`))
    expect(req.request.body).toEqual({ key: 'a|kg|hot', done: true })
    req.flush({ key: 'a|kg|hot', done: { by: 'u2', byName: 'Avi', at: 9 } })
    tick()
    expect(ok).toBeTrue()
    expect(service.sheet_()!.lines[0].done).toEqual({ by: 'u2', byName: 'Avi', at: 9 })
  }))

  it('a failed tick rolls the box back', fakeAsync(() => {
    service.sheet_.set(sheet())
    let ok: boolean | undefined
    void service.tick('s1', 'b|kg|hot', false).then((r) => (ok = r))
    expect(service.sheet_()!.lines[1].done).toBeUndefined()
    http
      .expectOne((r) => r.url.endsWith(`${URL}/s1/lines/done`))
      .flush('x', { status: 500, statusText: 'Server Error' })
    tick()
    expect(ok).toBeFalse()
    expect(service.sheet_()!.lines[1].done).toEqual({ by: 'u1', byName: 'Dana', at: 5 })
  }))

  it('setOnHand shows the new make at once, takes the server answer, and rolls back on failure', fakeAsync(() => {
    service.sheet_.set(sheet())
    let ok: boolean | undefined
    void service.setOnHand('s1', 'a|kg|hot', 1).then((r) => (ok = r))
    expect(service.sheet_()!.lines[0]).toEqual(jasmine.objectContaining({ onHand: 1, make: 4 }))
    const req = http.expectOne((r) => r.url.endsWith(`${URL}/s1/lines/on-hand`))
    expect(req.request.body).toEqual({ key: 'a|kg|hot', onHand: 1 })
    req.flush({ key: 'a|kg|hot', onHand: 1, make: 4, done: null })
    tick()
    expect(ok).toBeTrue()
    void service.setOnHand('s1', 'b|kg|hot', 10).then((r) => (ok = r))
    // make 0 < 4: the tick is dropped at once
    expect(service.sheet_()!.lines[1].done).toBeUndefined()
    http
      .expectOne((r) => r.url.endsWith(`${URL}/s1/lines/on-hand`))
      .flush('x', { status: 500, statusText: 'Server Error' })
    tick()
    expect(ok).toBeFalse()
    expect(service.sheet_()!.lines[1]).toEqual(
      jasmine.objectContaining({ make: 4, done: { by: 'u1', byName: 'Dana', at: 5 } })
    )
    expect(service.sheet_()!.lines[1].onHand).toBeUndefined()
  }))

  it('remove deletes the sheet and clears it', fakeAsync(() => {
    service.sheet_.set(sheet())
    void service.remove('s1')
    const req = http.expectOne((r) => r.url.endsWith(`${URL}/s1`))
    expect(req.request.method).toBe('DELETE')
    req.flush(null)
    tick()
    expect(service.sheet_()).toBeNull()
  }))

  it('parLinesFor maps the preps with a par on that weekday: unit, batch, station; none without par', () => {
    recipes.set([
      recipe({ _id: 'r1', par: { base: 5, byWeekday: [null, null, null, null, null, 8, null] } }),
      recipe({ _id: 'r2', nameHebrew: 'NoPar' }),
      recipe({ _id: 'r3', recipeType: 'dish', par: { base: 3 } }),
      recipe({ _id: 'r4', par: { base: 0 } }),
      recipe({ _id: 'r5', yieldAmount: 0, defaultStation: '', par: { base: 1.5 } })
    ])
    // 2026-12-06 is a Sunday: the base; 2026-12-11 is a Friday: its own number
    expect(service.parLinesFor('2026-12-06')).toEqual([
      { recipeId: 'r1', name: 'Hummus', station: 'cold', unit: 'kg', par: 5, batch: 2 },
      { recipeId: 'r5', name: 'Hummus', station: '', unit: 'kg', par: 1.5 }
    ])
    expect(service.parLinesFor('2026-12-11')[0].par).toBe(8)
    recipes.set([])
    expect(service.parLinesFor('2026-12-06')).toEqual([])
  })
})
