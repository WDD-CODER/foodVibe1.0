import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { environment } from '../../../../../environments/environment'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import {
  costOfEntries,
  groupEntries,
  periodBounds,
  wasteDateAllowed,
  wasteDateBounds,
  WasteService,
  wastedAtOf
} from './waste.service'

const URL = `${environment.apiUrl}/api/v1/waste`

const entry = (id: string, extra: Partial<WasteEntry> = {}): WasteEntry =>
  ({
    _id: id,
    kind: 'product',
    itemId: 'p1',
    itemName: 'קמח',
    quantity: 1,
    unit: 'kg',
    reason: 'expired',
    ...extra
  }) as WasteEntry

describe('WasteService', () => {
  let service: WasteService
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    service = TestBed.inject(WasteService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('posts a new entry, posts a void and reads a range', () => {
    void service.create({ kind: 'product', itemId: 'p1', quantity: 2, unit: 'kg', reason: 'spoiled' })
    const made = http.expectOne(URL)
    expect(made.request.method).toBe('POST')
    made.flush({})

    void service.void('a b')
    const voided = http.expectOne(`${URL}/a%20b/void`)
    expect(voided.request.method).toBe('POST')
    voided.flush({})

    void service.load(10, 20)
    const read = http.expectOne((r) => r.url === URL)
    expect(read.request.method).toBe('GET')
    expect(read.request.params.get('from')).toBe('10')
    expect(read.request.params.get('to')).toBe('20')
    read.flush([])
  })
})

describe('waste report maths', () => {
  const entries = [
    entry('1', { station: 'גריל' }),
    entry('2', { reason: 'dropped' }),
    entry('3', { reason: 'dropped' }),
    entry('4', { kind: 'dish', itemId: 'd1', itemName: 'סלט', reason: 'dropped', station: 'גריל' }),
    entry('5', { itemId: 'gone', itemName: 'ישן', reason: 'comp' })
  ]

  it('groups by reason and station, most first, with the items and their common reason', () => {
    const groups = groupEntries(entries)
    expect(groups.byReason).toEqual([
      { key: 'dropped', count: 3 },
      { key: 'expired', count: 1 },
      { key: 'comp', count: 1 }
    ])
    expect(groups.byStation).toEqual([
      { key: '', count: 3 },
      { key: 'גריל', count: 2 }
    ])
    expect(groups.topItems[0]).toEqual({ key: 'product:p1', count: 3, name: 'קמח', topReason: 'dropped' })
    expect(groups.topItems.length).toBe(3)
  })

  it('keeps the ten items with the most entries', () => {
    const many = Array.from({ length: 12 }, (_, i) => entry(`${i}`, { itemId: `p${i}` }))
    expect(groupEntries(many).topItems.length).toBe(10)
  })

  it('adds cost only for entries that can be priced and counts the others', () => {
    const cost = costOfEntries(entries, (e) => (e.itemId === 'gone' ? null : 5))
    expect(cost.total).toBe(20)
    expect(cost.unpriced).toBe(1)
    expect(cost.byReason.get('dropped')).toBe(15)
    expect(cost.byReason.has('comp')).toBeFalse()
    expect(cost.byStation.get('גריל')).toBe(10)
    expect(cost.byItem.get('product:p1')).toBe(15)
  })

  it('turns the picked day into a wastedAt: nothing for today, noon Israel time for another day (F-069)', () => {
    const now = Date.UTC(2026, 0, 10, 8, 0) // 10 January, 10:00 in Israel
    expect(wastedAtOf('', now)).toBeUndefined()
    expect(wastedAtOf('2026-01-10', now)).toBeUndefined()
    expect(wastedAtOf('2026-01-05', now)).toBe(Date.UTC(2026, 0, 5, 10, 0))
  })

  it('allows today and up to 30 days of the report, nothing older and nothing in the future', () => {
    const now = Date.UTC(2026, 0, 10, 8, 0)
    expect(wasteDateBounds(now)).toEqual({ min: '2025-12-12', max: '2026-01-10' })
    expect(wasteDateAllowed('2025-12-12', now)).toBeTrue()
    expect(wasteDateAllowed('2025-12-11', now)).toBeFalse()
    expect(wasteDateAllowed('2026-01-11', now)).toBeFalse()
    expect(wasteDateAllowed('', now)).toBeTrue()
  })

  it('bounds today, 7 days and 30 days on Israel calendar days', () => {
    // 22:30 UTC on 5 January is already 6 January in Israel (UTC+2).
    const now = Date.UTC(2026, 0, 5, 22, 30)
    const end = Date.UTC(2026, 0, 6, 22) - 1
    expect(periodBounds('today', now)).toEqual({ from: Date.UTC(2026, 0, 5, 22), to: end })
    expect(periodBounds('week', now)).toEqual({ from: Date.UTC(2025, 11, 30, 22), to: end })
    expect(periodBounds('month', now)).toEqual({ from: Date.UTC(2025, 11, 7, 22), to: end })
  })
})
