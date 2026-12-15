import { TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { EventTemplateDataService } from './event-template-data.service'
import { StorageService } from './async-storage.service'
import { LoggingService } from './logging.service'
import type { EventTemplate } from '@models/event-template.model'

const template = (id: string): EventTemplate =>
  ({
    _id: id,
    name: 'T' + id,
    eventType: 'wedding',
    servingType: 'plated',
    guestCount: 10,
    sections: []
  }) as unknown as EventTemplate

describe('EventTemplateDataService (plan 832)', () => {
  let service: EventTemplateDataService
  let storage: jasmine.SpyObj<StorageService>
  let logging: jasmine.SpyObj<LoggingService>

  beforeEach(() => {
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['query', 'get', 'post', 'put', 'remove'])
    logging = jasmine.createSpyObj<LoggingService>('LoggingService', ['error', 'warn', 'info'])
    TestBed.configureTestingModule({
      providers: [
        EventTemplateDataService,
        { provide: StorageService, useValue: storage },
        { provide: LoggingService, useValue: logging }
      ]
    })
    service = TestBed.inject(EventTemplateDataService)
  })

  it('does not load until ensureLoaded()', () => {
    expect(service.hasLoaded()).toBeFalse()
    expect(storage.query).not.toHaveBeenCalled()
  })

  it('ensureLoaded() reads eventTemplates and fills the list', async () => {
    storage.query.and.resolveTo([template('a'), template('b')] as never)
    await service.ensureLoaded()
    expect(storage.query).toHaveBeenCalledOnceWith('eventTemplates')
    expect(service.allTemplates_().map((t) => t._id)).toEqual(['a', 'b'])
    expect(service.loadFailed_()).toBeFalse()
  })

  it('a failed load sets loadFailed_', async () => {
    storage.query.and.rejectWith(new Error('down'))
    await service.ensureLoaded()
    expect(service.loadFailed_()).toBeTrue()
  })

  it('addTemplate() posts and adds to the list', async () => {
    storage.post.and.resolveTo(template('x') as never)
    const { _id: _unused, ...body } = template('x')
    await service.addTemplate(body)
    expect(storage.post.calls.mostRecent().args[0]).toBe('eventTemplates')
    expect(service.allTemplates_().map((t) => t._id)).toEqual(['x'])
  })

  it('deleteTemplate() removes it from the list', async () => {
    storage.query.and.resolveTo([template('a'), template('b')] as never)
    await service.ensureLoaded()
    storage.remove.and.resolveTo()
    await service.deleteTemplate('a')
    expect(storage.remove).toHaveBeenCalledWith('eventTemplates', 'a')
    expect(service.allTemplates_().map((t) => t._id)).toEqual(['b'])
  })

  it('rethrows a 401 without logging, and logs another failure', async () => {
    storage.post.and.rejectWith(new HttpErrorResponse({ status: 401 }))
    await expectAsync(service.addTemplate(template('x'))).toBeRejected()
    expect(logging.error).not.toHaveBeenCalled()
    storage.post.and.rejectWith(new HttpErrorResponse({ status: 500 }))
    await expectAsync(service.addTemplate(template('x'))).toBeRejected()
    expect(logging.error).toHaveBeenCalledTimes(1)
  })
})
