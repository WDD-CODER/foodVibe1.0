import { DestroyRef } from '@angular/core'
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { UserMsgService } from './user-msg.service'
import { TranslationService } from './translation.service'
import { StorageService } from './async-storage.service'
import { LoggingService } from './logging.service'

describe('UserMsgService', () => {
  let service: UserMsgService

  beforeEach(() => {
    service = new UserMsgService()
  })

  it('should show success and clear after 2s', fakeAsync(() => {
    service.onSetSuccessMsg('Done')
    expect(service.msg_()).toEqual({ txt: 'Done', type: 'success' })
    tick(2000)
    expect(service.msg_()).toBeNull()
  }))

  it('should coalesce rapid successes: replace and reset timer', fakeAsync(() => {
    service.onSetSuccessMsg('Saved 1')
    service.onSetSuccessMsg('Saved 2')
    service.onSetSuccessMsg('Saved 3')
    expect(service.msg_()?.txt).toBe('Saved 3')
    tick(2000)
    expect(service.msg_()).toBeNull()
    tick(2000)
    expect(service.msg_()).toBeNull()
  }))

  it('should interrupt success when error arrives', fakeAsync(() => {
    service.onSetSuccessMsg('Saved')
    expect(service.msg_()?.type).toBe('success')
    service.onSetErrorMsg('Network failed')
    expect(service.msg_()?.type).toBe('error')
    expect(service.msg_()?.txt).toBe('Network failed')
    tick(4000)
    expect(service.msg_()).toBeNull()
  }))

  it('should queue multiple errors and show each in order', fakeAsync(() => {
    service.onSetErrorMsg('Error 1')
    expect(service.msg_()?.txt).toBe('Error 1')
    service.onSetErrorMsg('Error 2')
    service.onSetErrorMsg('Error 3')
    expect(service.msg_()?.txt).toBe('Error 1')
    tick(4000)
    expect(service.msg_()?.txt).toBe('Error 2')
    tick(4000)
    expect(service.msg_()?.txt).toBe('Error 3')
    tick(4000)
    expect(service.msg_()).toBeNull()
  }))

  it('should coalesce rapid warnings like success', fakeAsync(() => {
    service.onSetWarningMsg('Warn 1')
    service.onSetWarningMsg('Warn 2')
    expect(service.msg_()?.txt).toBe('Warn 2')
    tick(2000)
    expect(service.msg_()).toBeNull()
  }))

  it('CloseMsg clears current and shows next from pending', fakeAsync(() => {
    service.onSetSuccessMsg('First')
    service.onSetSuccessMsg('Second')
    expect(service.msg_()?.txt).toBe('Second')
    service.CloseMsg()
    expect(service.msg_()).toBeNull()
    service.onSetErrorMsg('Error after close')
    expect(service.msg_()?.txt).toBe('Error after close')
  }))

  it('success while error is showing is queued and shown after error', fakeAsync(() => {
    service.onSetErrorMsg('Error first')
    service.onSetSuccessMsg('Success after')
    expect(service.msg_()?.txt).toBe('Error first')
    tick(4000)
    expect(service.msg_()?.txt).toBe('Success after')
    tick(2000)
    expect(service.msg_()).toBeNull()
  }))

  it('onSetSuccessMsgWithUndo sets message with undo', () => {
    const undo = jasmine.createSpy('undo')
    service.onSetSuccessMsgWithUndo('Undo me', undo)
    expect(service.msg_()).toEqual({ txt: 'Undo me', type: 'success', undo })
  })

  // Plan 456 — toasts take translate(key), never a Hebrew literal: the dictionary text is what shows.
  it('shows the dictionary text of a translated key', fakeAsync(() => {
    localStorage.removeItem('DICTIONARY_CACHE')
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: StorageService,
          useValue: { getGlobalDictionaryOverrides: async () => ({}), query: async () => [] }
        },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['info', 'warn', 'error']) }
      ]
    })
    const translation = TestBed.inject(TranslationService)
    TestBed.inject(HttpTestingController)
      .expectOne('assets/data/dictionary.json')
      .flush({ general: { product_saved: 'המוצר נשמר', unit_added_named: 'היחידה {name} נוספה בהצלחה' } })
    flushMicrotasks()

    service.onSetSuccessMsg(translation.translate('product_saved'))
    expect(service.msg_()).toEqual({ txt: 'המוצר נשמר', type: 'success' })
    service.onSetSuccessMsg(translation.translate('unit_added_named').replace('{name}', 'jar'))
    expect(service.msg_()?.txt).toBe('היחידה jar נוספה בהצלחה')
    tick(2000)
  }))

  it('onLineRemoved shows an undo toast that runs restore', fakeAsync(() => {
    let restored = 0
    service.onLineRemoved('Row removed', () => {
      restored++
    })
    const msg = service.msg_()
    expect(msg?.txt).toBe('Row removed')
    msg?.undo?.()
    expect(restored).toBe(1)
    tick(30000)
  }))

  it('an undo toast stays 30 000 ms; a plain success toast still goes after 2 000 ms (plan 511)', fakeAsync(() => {
    service.onLineRemoved('Row removed', () => undefined)
    tick(29999)
    expect(service.msg_()?.txt).toBe('Row removed')
    tick(1)
    expect(service.msg_()).toBeNull()

    service.onSetSuccessMsg('Saved')
    tick(1999)
    expect(service.msg_()?.txt).toBe('Saved')
    tick(1)
    expect(service.msg_()).toBeNull()
  }))

  it('a newer plain toast replaces the undo toast and goes after 2 s', fakeAsync(() => {
    service.onLineRemoved('Row removed', () => undefined)
    service.onSetSuccessMsg('Saved')
    expect(service.msg_()?.txt).toBe('Saved')
    tick(2000)
    expect(service.msg_()).toBeNull()
  }))

  it('shows an info message and clears it after 4 s, not 2 s (plan 986)', fakeAsync(() => {
    service.onSetInfoMsg('x')
    expect(service.msg_()).toEqual({ txt: 'x', type: 'info' })
    tick(3999)
    expect(service.msg_()?.txt).toBe('x')
    tick(1)
    expect(service.msg_()).toBeNull()
  }))

  it('a second info replaces the showing one and restarts the timer (plan 986)', fakeAsync(() => {
    service.onSetInfoMsg('Info 1')
    tick(3000)
    service.onSetInfoMsg('Info 2')
    expect(service.msg_()?.txt).toBe('Info 2')
    tick(3999)
    expect(service.msg_()?.txt).toBe('Info 2')
    tick(1)
    expect(service.msg_()).toBeNull()
  }))

  it('an error replaces a showing info (plan 986)', fakeAsync(() => {
    service.onSetInfoMsg('Info')
    service.onSetErrorMsg('Error')
    expect(service.msg_()).toEqual({ txt: 'Error', type: 'error' })
    tick(4000)
    expect(service.msg_()).toBeNull()
  }))

  it('an info arriving while an error shows is queued and shown after it (plan 986)', fakeAsync(() => {
    service.onSetErrorMsg('Error')
    service.onSetInfoMsg('Info')
    expect(service.msg_()?.txt).toBe('Error')
    tick(4000)
    expect(service.msg_()).toEqual({ txt: 'Info', type: 'info' })
    tick(4000)
    expect(service.msg_()).toBeNull()
  }))

  it('onLineRemoved dismisses its toast when the owner is destroyed', fakeAsync(() => {
    let destroy: () => void = () => undefined
    const owner = { onDestroy: (cb: () => void) => (destroy = cb) } as unknown as DestroyRef
    service.onLineRemoved('Row removed', () => undefined, owner)
    destroy()
    expect(service.msg_()).toBeNull()
  }))
})
