import { TestBed } from '@angular/core/testing'
import { Injectable } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { BaseEntityDataService } from './base-entity-data.service'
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

  it('a 401 never sets failed', async () => {
    answerStatus(401)
    await service.ensureLoaded()
    expect(service.loadState_()).toBe('idle')
    expect(service.loadFailed_()).toBeFalse()
    expect(logging.error).not.toHaveBeenCalled()
  })
})
