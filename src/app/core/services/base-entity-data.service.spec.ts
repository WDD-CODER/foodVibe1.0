import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing'
import { createEnvironmentInjector, EnvironmentInjector, Injectable, runInInjectionContext } from '@angular/core'
import { Location } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import {
  BaseEntityDataService,
  LIVE_DEBOUNCE_MS,
  onLiveChange,
  reloadAllLive,
  routeLiveChange
} from './base-entity-data.service'
import { StorageService } from './async-storage.service'
import { LoggingService } from './logging.service'

interface Row {
  _id: string
}

@Injectable()
class RowDataService extends BaseEntityDataService<Row> {
  constructor() {
    super('rows', false)
  }
}

describe('BaseEntityDataService load state (plan 779)', () => {
  let service: RowDataService
  let storage: jasmine.SpyObj<StorageService>
  let logging: jasmine.SpyObj<LoggingService>

  beforeEach(() => {
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['query'])
    logging = jasmine.createSpyObj<LoggingService>('LoggingService', ['info', 'warn', 'error'])
    TestBed.configureTestingModule({
      providers: [
        RowDataService,
        { provide: StorageService, useValue: storage },
        { provide: LoggingService, useValue: logging }
      ]
    })
    service = TestBed.inject(RowDataService)
  })

  const answerRows = (rows: Row[]) => storage.query.and.callFake(<T>() => Promise.resolve(rows as unknown as T[]))
  const answerStatus = (status: number) =>
    storage.query.and.callFake(() => Promise.reject(new HttpErrorResponse({ status })))

  it('starts idle, is loading while the request runs and ready after it', async () => {
    answerRows([{ _id: 'a' }])
    expect(service.loadState_()).toBe('idle')
    const load = service.ensureLoaded()
    expect(service.loadState_()).toBe('loading')
    await load
    expect(service.loadState_()).toBe('ready')
    expect(service.loadFailed_()).toBeFalse()
  })

  it('a failed load sets loadState_ to failed, keeps the list empty and logs it', async () => {
    answerStatus(500)
    await service.ensureLoaded()
    expect(service.loadState_()).toBe('failed')
    expect(service.loadFailed_()).toBeTrue()
    expect(service.all_()).toEqual([])
    expect(service.hasLoaded()).toBeTrue()
    expect(logging.error).toHaveBeenCalledOnceWith(jasmine.objectContaining({ event: 'crud.entity.hydrate_error' }))
    // No loop: only a retry (or a reload) asks again.
    await service.ensureLoaded()
    expect(storage.query).toHaveBeenCalledTimes(1)
  })

  it('retryLoad after the server is fixed sets ready and fills the list', async () => {
    answerStatus(500)
    await service.ensureLoaded()
    answerRows([{ _id: 'a' }])
    await service.retryLoad()
    expect(service.loadState_()).toBe('ready')
    expect(service.all_()).toEqual([{ _id: 'a' }])
  })

  it('a failed reload keeps the rows that were already there', async () => {
    answerRows([{ _id: 'a' }])
    await service.ensureLoaded()
    answerStatus(500)
    await service.reloadFromStorage()
    expect(service.loadState_()).toBe('failed')
    expect(service.all_()).toEqual([{ _id: 'a' }])
  })

  describe('plan 963: forced reload', () => {
    // Each read waits until the test answers it, in order.
    const holdReads = () => {
      const reads: ((rows: Row[]) => void)[] = []
      storage.query.and.callFake(<T>() => new Promise<T[]>((resolve) => reads.push((rows) => resolve(rows as T[]))))
      return reads
    }

    it('waits for the pending load, reads again and holds the second answer', async () => {
      const reads = holdReads()
      const first = service.ensureLoaded()
      const forced = service.reloadFromStorage({ force: true })
      expect(storage.query).toHaveBeenCalledTimes(1)
      reads[0]([{ _id: 'old' }])
      await first
      await Promise.resolve()
      expect(storage.query).toHaveBeenCalledTimes(2)
      expect(service.all_()).toEqual([{ _id: 'old' }])
      reads[1]([{ _id: 'new' }])
      await forced
      expect(service.all_()).toEqual([{ _id: 'new' }])
    })

    it('without the option returns after the pending load and reads once', async () => {
      const reads = holdReads()
      void service.ensureLoaded()
      const reload = service.reloadFromStorage()
      reads[0]([{ _id: 'old' }])
      await reload
      expect(storage.query).toHaveBeenCalledTimes(1)
      expect(service.all_()).toEqual([{ _id: 'old' }])
    })

    it('with nothing pending reads once', async () => {
      answerRows([{ _id: 'a' }])
      await service.reloadFromStorage({ force: true })
      expect(storage.query).toHaveBeenCalledTimes(1)
      expect(service.all_()).toEqual([{ _id: 'a' }])
    })
  })

  it('a 401 never sets failed', async () => {
    answerStatus(401)
    await service.ensureLoaded()
    expect(service.loadState_()).toBe('idle')
    expect(service.loadFailed_()).toBeFalse()
    expect(logging.error).not.toHaveBeenCalled()
  })
})

describe('BaseEntityDataService live changes (plan 872)', () => {
  let service: RowDataService
  let storage: jasmine.SpyObj<StorageService>

  beforeEach(async () => {
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['query', 'get'])
    storage.query.and.callFake(<T>() => Promise.resolve([{ _id: 'a' }, { _id: 'b' }] as unknown as T[]))
    TestBed.configureTestingModule({
      providers: [
        RowDataService,
        { provide: StorageService, useValue: storage },
        {
          provide: LoggingService,
          useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['info', 'warn', 'error'])
        }
      ]
    })
    service = TestBed.inject(RowDataService)
    await service.ensureLoaded()
  })

  it('reloads only the listed ids', fakeAsync(() => {
    storage.get.and.callFake(<T>() => Promise.resolve({ _id: 'b', name: 'new' } as unknown as T))
    service.onRemoteChange(['b'], 'update')
    tick(300)
    flushMicrotasks()
    expect(storage.get).toHaveBeenCalledOnceWith('rows', 'b')
    expect(storage.query).toHaveBeenCalledTimes(1)
    expect(service.all_()).toEqual([{ _id: 'a' }, { _id: 'b', name: 'new' } as Row])
  }))

  it('turns several notices within 300 ms into one reload', fakeAsync(() => {
    storage.get.and.callFake(<T>(_t: string, id: string) => Promise.resolve({ _id: id } as unknown as T))
    service.onRemoteChange(['a'], 'update')
    tick(100)
    service.onRemoteChange(['b'], 'update')
    tick(100)
    service.onRemoteChange(['c'], 'create')
    tick(300)
    flushMicrotasks()
    expect(storage.get).toHaveBeenCalledTimes(3)
    expect(service.all_().map((r) => r._id)).toEqual(['a', 'b', 'c'])
  }))

  it('removes a deleted id and reloads the whole list for a notice without ids', fakeAsync(() => {
    service.onRemoteChange(['a'], 'delete')
    tick(300)
    flushMicrotasks()
    expect(service.all_()).toEqual([{ _id: 'b' }])
    expect(storage.get).not.toHaveBeenCalled()
    service.onRemoteChange([], 'update')
    tick(300)
    flushMicrotasks()
    expect(storage.query).toHaveBeenCalledTimes(2)
  }))

  it('does nothing for an entity the person cannot read (the load failed)', async () => {
    storage.query.and.callFake(() => Promise.reject(new HttpErrorResponse({ status: 403 })))
    await service.reloadFromStorage()
    expect(service.loadState_()).toBe('failed')
    storage.query.calls.reset()
    jasmine.clock().install()
    try {
      service.onRemoteChange(['a'], 'update')
      jasmine.clock().tick(1000)
    } finally {
      jasmine.clock().uninstall()
    }
    expect(storage.query).not.toHaveBeenCalled()
    expect(storage.get).not.toHaveBeenCalled()
  })
})

@Injectable()
class AutoRowDataService extends BaseEntityDataService<Row> {
  constructor() {
    super('auto-rows')
  }
}

describe('BaseEntityDataService on the guest booking page (plan 952)', () => {
  function setup(path: string) {
    const storage = jasmine.createSpyObj<StorageService>('StorageService', ['query'])
    storage.query.and.callFake(<T>() => Promise.resolve([] as T[]))
    TestBed.configureTestingModule({
      providers: [
        AutoRowDataService,
        { provide: StorageService, useValue: storage },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['info', 'warn', 'error']) },
        { provide: Location, useValue: { path: () => path } }
      ]
    })
    return { service: TestBed.inject(AutoRowDataService), storage }
  }

  it('reads nothing at /book/ until ensureLoaded() is called', async () => {
    const { service, storage } = setup('/book/rdrep-2-cafe')
    expect(storage.query).not.toHaveBeenCalled()
    await service.ensureLoaded()
    expect(storage.query).toHaveBeenCalledTimes(1)
  })

  it('reads at once on any other page', () => {
    const { storage } = setup('/dashboard')
    expect(storage.query).toHaveBeenCalledTimes(1)
  })
})

describe('onLiveChange (plan 1050)', () => {
  let owner: EnvironmentInjector
  let run: jasmine.Spy
  let ended: boolean
  const end = (): void => {
    if (!ended) owner.destroy()
    ended = true
  }

  beforeEach(() => {
    ended = false
    owner = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector))
    run = jasmine.createSpy('run')
    runInInjectionContext(owner, () => onLiveChange(['alpha', 'beta'], run))
  })
  afterEach(end)

  it('joins the ids of notices within the window into one call', fakeAsync(() => {
    routeLiveChange('alpha', ['1'], 'update')
    tick(LIVE_DEBOUNCE_MS - 100)
    routeLiveChange('beta', ['2', '1'], 'create')
    tick(LIVE_DEBOUNCE_MS)
    expect(run).toHaveBeenCalledOnceWith(['1', '2'])
    routeLiveChange('alpha', ['3'], 'delete')
    tick(LIVE_DEBOUNCE_MS)
    expect(run.calls.mostRecent().args).toEqual([['3']])
  }))

  it('one notice without ids makes the whole call empty, and only that call', fakeAsync(() => {
    routeLiveChange('alpha', ['1'], 'update')
    routeLiveChange('alpha', [], 'update')
    routeLiveChange('alpha', ['2'], 'update')
    tick(LIVE_DEBOUNCE_MS)
    expect(run).toHaveBeenCalledOnceWith([])
    routeLiveChange('alpha', ['3'], 'update')
    tick(LIVE_DEBOUNCE_MS)
    expect(run.calls.mostRecent().args).toEqual([['3']])
  }))

  it('ignores other entities and hears a reconnect once', fakeAsync(() => {
    routeLiveChange('gamma', ['1'], 'update')
    tick(LIVE_DEBOUNCE_MS)
    expect(run).not.toHaveBeenCalled()
    reloadAllLive()
    tick(LIVE_DEBOUNCE_MS)
    expect(run).toHaveBeenCalledOnceWith([])
  }))

  it('is silent after its owner is destroyed, also for a waiting notice', fakeAsync(() => {
    routeLiveChange('alpha', ['1'], 'update')
    end()
    routeLiveChange('alpha', ['2'], 'update')
    reloadAllLive()
    tick(LIVE_DEBOUNCE_MS)
    expect(run).not.toHaveBeenCalled()
  }))
})
