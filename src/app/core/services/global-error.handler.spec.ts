import { TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'
import { GlobalErrorHandler } from './global-error.handler'
import { LoggingService } from './logging.service'
import { TranslationService } from './translation.service'
import { UserMsgService } from './user-msg.service'

describe('GlobalErrorHandler (plan 779)', () => {
  let handler: GlobalErrorHandler
  let logging: jasmine.SpyObj<LoggingService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let now: number

  beforeEach(() => {
    now = 1_000_000
    spyOn(Date, 'now').and.callFake(() => now)
    spyOn(console, 'error')
    logging = jasmine.createSpyObj<LoggingService>('LoggingService', ['error'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg'])
    TestBed.configureTestingModule({
      providers: [
        GlobalErrorHandler,
        { provide: LoggingService, useValue: logging },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    handler = TestBed.inject(GlobalErrorHandler)
  })

  it('one error is logged and shows one toast with the fixed message', () => {
    handler.handleError(new Error('secret detail'))
    expect(logging.error).toHaveBeenCalledOnceWith(jasmine.objectContaining({ event: 'error.unhandled' }))
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith('error_unexpected')
  })

  it('a second error within 10 seconds shows no toast; a later one does', () => {
    handler.handleError(new Error('first'))
    now += 9_999
    handler.handleError(new Error('second'))
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledTimes(1)
    expect(logging.error).toHaveBeenCalledTimes(2)
    now += 1
    handler.handleError(new Error('third'))
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledTimes(2)
  })

  it('a 401 answer is logged and shows no toast', () => {
    handler.handleError(new HttpErrorResponse({ status: 401 }))
    expect(logging.error).toHaveBeenCalledTimes(1)
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
  })
})
