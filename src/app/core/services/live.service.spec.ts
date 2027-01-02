import { Injectable } from '@angular/core'
import { fakeAsync, TestBed, tick } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { of } from 'rxjs'
import { LIVE_BACKOFF_MS, LIVE_HIDDEN_MS, LiveService } from './live.service'
import { UserService } from './user.service'
import { LoggingService } from './logging.service'
import { BaseEntityDataService } from './base-entity-data.service'
import { StorageService } from './async-storage.service'
import { LoadingService } from './loading.service'
import { OperatorChatService } from './operator-chat.service'

class FakeSource {
  static all: FakeSource[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  constructor(public url: string) {
    FakeSource.all.push(this)
  }
  close() {
    this.closed = true
  }
  say(notice: unknown) {
    this.onmessage?.({ data: JSON.stringify(notice) })
  }
}

@Injectable()
class ThingService extends BaseEntityDataService<{ _id: string }> {
  constructor() {
    super('things', false)
  }
}

describe('LiveService (plan 872)', () => {
  let live: LiveService
  let http: HttpTestingController
  let user: jasmine.SpyObj<UserService>
  let storage: jasmine.SpyObj<StorageService>
  let things: ThingService
  let chat: jasmine.SpyObj<Pick<OperatorChatService, 'addStep'>>
  let visibility: jasmine.Spy
  const realEventSource = (window as unknown as { EventSource: unknown }).EventSource

  beforeEach(() => {
    FakeSource.all = []
    ;(window as unknown as { EventSource: unknown }).EventSource = FakeSource
    user = jasmine.createSpyObj<UserService>('UserService', ['isLoggedIn', 'refreshToken'])
    user.isLoggedIn.and.returnValue(true)
    user.refreshToken.and.returnValue(of({ token: 't' }))
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['query', 'get'])
    storage.query.and.resolveTo([{ _id: 'a' }] as never)
    chat = jasmine.createSpyObj('OperatorChatService', ['addStep'])
    TestBed.configureTestingModule({
      providers: [
        { provide: OperatorChatService, useValue: chat },
        provideHttpClient(),
        provideHttpClientTesting(),
        ThingService,
        { provide: UserService, useValue: user },
        { provide: StorageService, useValue: storage },
        { provide: LoadingService, useValue: { track: <T>(p: Promise<T>) => p } },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['info', 'warn', 'error']) }
      ]
    })
    http = TestBed.inject(HttpTestingController)
    live = TestBed.inject(LiveService)
    things = TestBed.inject(ThingService)
    visibility = spyOnProperty(document, 'visibilityState').and.returnValue('visible')
  })

  afterEach(() => {
    live.stop()
    ;(window as unknown as { EventSource: unknown }).EventSource = realEventSource
  })

  const TICKET = /\/api\/v1\/live\/ticket$/
  const answerTicket = (ticket: string) => http.expectOne((r) => TICKET.test(r.url)).flush({ ticket })

  it('hands a working step of the assistant to its chat (plan 1059)', fakeAsync(() => {
    live.start()
    answerTicket('t1')
    tick()
    const notice = { type: 'operator-step', turnId: 'turn-0001', step: 'item' }
    FakeSource.all[0].say(notice)
    expect(chat.addStep).toHaveBeenCalledOnceWith(notice as never)
  }))

  it('connects after start with a ticket and keeps the ticket out of the headers', fakeAsync(() => {
    live.start()
    answerTicket('t1')
    tick()
    expect(FakeSource.all.length).toBe(1)
    expect(FakeSource.all[0].url).toContain('/api/v1/live?ticket=t1')
  }))

  it('gets a new ticket on every reconnect and backs off 1 s, 2 s, 5 s, 10 s, 30 s', fakeAsync(() => {
    live.start()
    answerTicket('t1')
    tick()
    for (const [i, wait] of LIVE_BACKOFF_MS.entries()) {
      FakeSource.all[FakeSource.all.length - 1].onerror?.()
      tick(wait - 1)
      http.expectNone((r) => TICKET.test(r.url))
      tick(1)
      answerTicket(`t${i + 2}`)
      tick()
    }
    expect(FakeSource.all.length).toBe(LIVE_BACKOFF_MS.length + 1)
    expect(FakeSource.all[1].url).toContain('ticket=t2')
  }))

  it('closes on stop and connects no more', fakeAsync(() => {
    live.start()
    answerTicket('t1')
    tick()
    FakeSource.all[0].onopen?.()
    FakeSource.all[0].onerror?.()
    tick(1000)
    answerTicket('t2')
    tick()
    FakeSource.all[1].onopen?.()
    live.stop()
    expect(FakeSource.all[1].closed).toBeTrue()
    tick(60_000)
    http.expectNone((r) => TICKET.test(r.url))
  }))

  it('plan 886: started before sign-in, it keeps retrying and connects once signed in, with no second start', fakeAsync(() => {
    user.isLoggedIn.and.returnValue(false)
    live.start()
    tick(LIVE_BACKOFF_MS[0])
    tick(LIVE_BACKOFF_MS[1])
    http.expectNone((r) => TICKET.test(r.url))
    user.isLoggedIn.and.returnValue(true)
    tick(LIVE_BACKOFF_MS[2] - 1)
    http.expectNone((r) => TICKET.test(r.url))
    tick(1)
    answerTicket('t1')
    tick()
    expect(FakeSource.all.length).toBe(1)
  }))

  it('plan 886: stop cancels the retry of a start made before sign-in', fakeAsync(() => {
    user.isLoggedIn.and.returnValue(false)
    live.start()
    live.stop()
    user.isLoggedIn.and.returnValue(true)
    tick(60_000)
    http.expectNone((r) => TICKET.test(r.url))
  }))

  it('pauses while the tab is hidden for more than 5 minutes and reconnects when visible', fakeAsync(() => {
    live.start()
    answerTicket('t1')
    tick()
    visibility.and.returnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    tick(LIVE_HIDDEN_MS - 1)
    expect(FakeSource.all[0].closed).toBeFalse()
    tick(1)
    expect(FakeSource.all[0].closed).toBeTrue()
    visibility.and.returnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    answerTicket('t2')
    tick()
    expect(FakeSource.all.length).toBe(2)
  }))

  describe('notices', () => {
    beforeEach(async () => {
      await things.ensureLoaded()
    })

    const connect = () => {
      live.start()
      answerTicket('t1')
      tick()
      return FakeSource.all[0]
    }

    it('routes a changed notice to the matching data service, which reloads the listed id', fakeAsync(() => {
      storage.get.and.resolveTo({ _id: 'a', name: 'new' } as never)
      connect().say({ type: 'changed', entity: 'things', ids: ['a'], kind: 'update', by: 'other' })
      tick(300)
      expect(storage.get).toHaveBeenCalledWith('things', 'a')
    }))

    it('asks every loaded list to reload once after a reconnect, not after the first connect', fakeAsync(() => {
      const first = connect()
      first.onopen?.()
      tick(300)
      expect(storage.query).toHaveBeenCalledTimes(1)
      first.onerror?.()
      tick(1000)
      answerTicket('t2')
      tick()
      FakeSource.all[1].onopen?.()
      tick(300)
      expect(storage.query).toHaveBeenCalledTimes(2)
    }))

    it('ignores a notice the tab itself caused (by: self) and an unknown entity', fakeAsync(() => {
      const source = connect()
      source.say({ type: 'changed', entity: 'things', ids: ['a'], kind: 'update', by: 'self' })
      source.say({ type: 'changed', entity: 'nothing', ids: ['a'], kind: 'update', by: 'other' })
      tick(300)
      expect(storage.get).not.toHaveBeenCalled()
      expect(storage.query).toHaveBeenCalledTimes(1)
    }))

    it('routes session-ended to the sign-out path (the refresh answer carries the reason) and closes', fakeAsync(() => {
      const source = connect()
      source.say({ type: 'session-ended', reason: 'removed' })
      expect(user.refreshToken).toHaveBeenCalled()
      expect(source.closed).toBeTrue()
    }))
  })
})
