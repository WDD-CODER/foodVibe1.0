import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { signal } from '@angular/core'
import type { ModuleKey } from '@schemas/modules-pure'
import { HttpStorageAdapter } from './http-storage.adapter'
import { ModuleService } from './module.service'
import { MODULE_OF_TYPE } from '@schemas/modules-pure'

describe('HttpStorageAdapter module gate (plan 620)', () => {
  const on = signal<ModuleKey[]>(['events'])
  let adapter: HttpStorageAdapter
  let http: HttpTestingController

  beforeEach(() => {
    on.set(['events'])
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ModuleService,
          useValue: {
            ready: () => Promise.resolve(),
            hasType: (type: string) => {
              const keys = MODULE_OF_TYPE[type]
              return keys ? keys.some((k) => on().includes(k)) : true
            }
          }
        }
      ]
    })
    adapter = TestBed.inject(HttpStorageAdapter)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('convertKind sends PUT .../recipes/<id>/convert (plan 914)', async () => {
    const done = adapter.convertKind('recipes', 'r1')
    const req = http.expectOne((r) => r.url.endsWith('/recipes/r1/convert'))
    expect(req.request.method).toBe('PUT')
    req.flush({ ok: true, converted: true })
    expect((await done).converted).toBeTrue()
  })

  it('query("requests") with frontdesk off returns [] and sends no request', async () => {
    expect(await adapter.query('requests')).toEqual([])
    expect(await adapter.count('bookings')).toBe(0)
    expect(await adapter.trash('requests')).toEqual([])
    await adapter.restoreAll('requests')
    await adapter.emptyTrash('requests')
    http.expectNone(() => true)
  })

  it('query("clients") sends a request when only events is on', async () => {
    const pending = adapter.query('clients')
    await new Promise((r) => setTimeout(r))
    http.expectOne((req) => req.url.endsWith('/data/clients')).flush([{ _id: 'c1' }])
    expect(await pending).toEqual([{ _id: 'c1' }])
  })

  it('plan 913: remove sends ?removeFromRecipes=true only when asked', async () => {
    const plain = adapter.remove('products', 'p1')
    await new Promise((r) => setTimeout(r))
    const first = http.expectOne((req) => req.url.endsWith('/data/products/p1'))
    expect(first.request.method).toBe('DELETE')
    first.flush(null)
    await plain
    const flagged = adapter.remove('products', 'p2', { removeFromRecipes: true })
    await new Promise((r) => setTimeout(r))
    http.expectOne((req) => req.urlWithParams.endsWith('/data/products/p2?removeFromRecipes=true')).flush(null)
    await flagged
  })

  it('query("products") always sends one', async () => {
    on.set([])
    const pending = adapter.query('products')
    await new Promise((r) => setTimeout(r))
    http.expectOne((req) => req.url.endsWith('/data/products')).flush([])
    expect(await pending).toEqual([])
  })
})

describe('HttpStorageAdapter count (plan 985)', () => {
  let adapter: HttpStorageAdapter
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ModuleService, useValue: { ready: () => Promise.resolve(), hasType: () => true } }
      ]
    })
    adapter = TestBed.inject(HttpStorageAdapter)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  async function flushCount(type: string, body: object | null, filter?: string) {
    const settled = adapter.count(type, filter).then(
      (value) => ({ value }),
      (error: unknown) => ({ error })
    )
    await new Promise((r) => setTimeout(r))
    const req = http.expectOne((r) => r.url.includes(`/${type}/count`))
    req.flush(body)
    return { req, settled }
  }

  it('resolves the number of a { count } reply', async () => {
    const { settled } = await flushCount('recipes', { count: 7 })
    expect(await settled).toEqual({ value: 7 })
  })

  it('rejects a reply that is an array', async () => {
    const { settled } = await flushCount('recipes', [])
    expect('error' in (await settled)).toBeTrue()
  })

  it('rejects a reply with no count', async () => {
    const { settled } = await flushCount('recipes', {})
    expect('error' in (await settled)).toBeTrue()
  })

  it('rejects a non-number count', async () => {
    const { settled } = await flushCount('recipes', { count: 'x' })
    expect('error' in (await settled)).toBeTrue()
  })

  it('rejects a null count', async () => {
    const { settled } = await flushCount('recipes', { count: null })
    expect('error' in (await settled)).toBeTrue()
  })

  it('sends the filter and resolves 0', async () => {
    const { req, settled } = await flushCount('recipes', { count: 0 }, 'unapproved')
    expect(req.request.url.endsWith('/count?filter=unapproved')).toBeTrue()
    expect(await settled).toEqual({ value: 0 })
  })

  it('the dashboard sum of two counts is a number', async () => {
    const a = await flushCount('recipes', { count: 2 })
    const b = await flushCount('dishes', { count: 2 })
    const sum = ((await a.settled) as { value: number }).value + ((await b.settled) as { value: number }).value
    expect(sum).toBe(4)
    expect(Number.isNaN(sum)).toBeFalse()
  })
})
