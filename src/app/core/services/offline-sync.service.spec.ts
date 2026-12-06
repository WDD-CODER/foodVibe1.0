import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { LoggingService } from './logging.service'
import { UserService } from './user.service'
import { OfflineSyncService } from './offline-sync.service'

const down = (status = 0): HttpErrorResponse => new HttpErrorResponse({ status })

describe('OfflineSyncService', () => {
  let user: ReturnType<typeof signal<{ _id: string } | null>>
  let warn: jasmine.Spy

  const make = (): OfflineSyncService => {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { user_: user } },
        { provide: LoggingService, useValue: { warn, error: jasmine.createSpy('error') } }
      ]
    })
    return TestBed.inject(OfflineSyncService)
  }

  beforeEach(() => {
    localStorage.clear()
    user = signal<{ _id: string } | null>({ _id: 'u1' })
    warn = jasmine.createSpy('warn')
  })

  afterEach(() => localStorage.clear())

  it('keeps one entry per kind and key; a second call replaces the first', () => {
    const svc = make()
    svc.queue('prep-tick', 's1|a', { done: true })
    svc.queue('prep-tick', 's1|a', { done: false })
    svc.queue('prep-tick', 's1|b', { done: true })
    expect(svc.pending_()).toBe(2)
    expect(svc.queued('prep-tick').find((e) => e.key === 's1|a')?.payload).toEqual({ done: false })
    svc.remove('prep-tick', 's1|b')
    expect(svc.pending_()).toBe(1)
  })

  it('keeps entries per signed-in user', () => {
    const svc = make()
    svc.queue('k', 'a', 1)
    user.set({ _id: 'u2' })
    expect(svc.pending_()).toBe(0)
    expect(svc.queued('k')).toEqual([])
    user.set(null)
    svc.queue('k', 'x', 1)
    expect(svc.pending_()).toBe(0)
    user.set({ _id: 'u1' })
    expect(svc.pending_()).toBe(1)
  })

  it('survives a new service instance', () => {
    make().queue('k', 'a', { n: 1 })
    make().cacheWrite('list', [1, 2])
    const again = make()
    expect(again.queued('k').map((e) => e.key)).toEqual(['a'])
    expect(again.cacheRead<number[]>('list')?.value).toEqual([1, 2])
    expect(localStorage.getItem('fv_offline_u1')).not.toContain('token')
  })

  it('does not throw when the local write fails and keeps working in memory', () => {
    const svc = make()
    spyOn(Storage.prototype, 'setItem').and.throwError('full')
    expect(() => svc.queue('k', 'a', 1)).not.toThrow()
    expect(() => svc.cacheWrite('list', 1)).not.toThrow()
    expect(svc.pending_()).toBe(1)
  })

  it('flush stops at the first network error and keeps the rest', async () => {
    const svc = make()
    svc.queue('k', 'a', 1)
    svc.queue('k', 'b', 2)
    const sent: string[] = []
    svc.registerFlusher('k', async (e) => {
      sent.push(e.key)
      throw down()
    })
    expect(await svc.flush()).toBeFalse()
    expect(sent).toEqual(['a'])
    expect(svc.pending_()).toBe(2)
    expect(svc.online_()).toBeFalse()
  })

  it('flush removes an entry only after the server answered, and drops a refused one with one warning', async () => {
    const svc = make()
    svc.queue('k', 'a', 1)
    svc.queue('k', 'b', 2)
    svc.queue('k', 'c', 3)
    let during = -1
    svc.registerFlusher('k', async (e) => {
      if (e.key === 'a') during = svc.pending_()
      if (e.key === 'b') throw down(404)
    })
    expect(await svc.flush()).toBeTrue()
    expect(during).toBe(3)
    expect(svc.pending_()).toBe(0)
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('keeps an entry the server answered with 500', async () => {
    const svc = make()
    svc.queue('k', 'a', 1)
    svc.registerFlusher('k', async () => {
      throw down(500)
    })
    await svc.flush()
    expect(svc.pending_()).toBe(1)
  })

  it('isNetworkError is true for status 0 and a timeout only', () => {
    expect(OfflineSyncService.isNetworkError(down(0))).toBeTrue()
    expect(OfflineSyncService.isNetworkError(down(500))).toBeFalse()
    expect(OfflineSyncService.isNetworkError({ name: 'TimeoutError' })).toBeTrue()
    expect(OfflineSyncService.isNetworkError(new Error('x'))).toBeFalse()
  })
})
