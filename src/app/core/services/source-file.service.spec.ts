import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing'
import { environment } from '../../../environments/environment'
import { LoggingService } from './logging.service'
import { SOURCE_FILE_MAX_BYTES, SourceFileService } from './source-file.service'
import { TranslationService } from './translation.service'
import { UserMsgService } from './user-msg.service'

describe('SourceFileService', () => {
  const ROOT = `${environment.authApiUrl}/api/v1/files`
  let service: SourceFileService
  let http: HttpTestingController
  let logging: jasmine.SpyObj<LoggingService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let tab: { opener: unknown; location: { replace: jasmine.Spy }; close: jasmine.Spy }

  beforeEach(() => {
    logging = jasmine.createSpyObj<LoggingService>('LoggingService', ['error'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetWarningMsg'])
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LoggingService, useValue: logging },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    service = TestBed.inject(SourceFileService)
    http = TestBed.inject(HttpTestingController)
    tab = { opener: 'x', location: { replace: jasmine.createSpy('replace') }, close: jasmine.createSpy('close') }
    spyOn(window, 'open').and.returnValue(tab as unknown as Window)
  })

  afterEach(() => http.verify())

  /** The file is read before the request goes out: wait for it. */
  async function posted(): Promise<TestRequest> {
    for (let i = 0; i < 100; i += 1) {
      const found = http.match(ROOT)
      if (found.length) return found[0]
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error('no upload request')
  }

  it('turns the file into base64 and posts it, typing a CSV by its extension', async () => {
    const result = service.upload(new File(['a,b'], 'list.csv', { type: 'application/vnd.ms-excel' }), 'prices')
    const request = await posted()
    expect(request.request.body).toEqual({
      purpose: 'prices',
      name: 'list.csv',
      mimeType: 'text/csv',
      base64: btoa('a,b')
    })
    request.flush({ fileId: 'f1' })
    expect(await result).toBe('f1')
    expect(userMsg.onSetWarningMsg).not.toHaveBeenCalled()
  })

  it('does not post a file above the limit and answers null', async () => {
    const big = new File([new Uint8Array(SOURCE_FILE_MAX_BYTES + 1)], 'big.jpg', { type: 'image/jpeg' })
    expect(await service.upload(big, 'product-photo')).toBeNull()
    http.expectNone(ROOT)
    expect(userMsg.onSetWarningMsg).toHaveBeenCalledOnceWith('source_file_not_saved')
  })

  it('a refused or failed upload answers null and never throws, so the import goes on', async () => {
    const refused = service.upload(new File(['x'], 'a.txt'), 'prices')
    ;(await posted()).flush({ fileId: null, reason: 'FILE_STORE_OFF' })
    expect(await refused).toBeNull()
    const failed = service.upload(new File(['x'], 'a.txt'), 'prices')
    ;(await posted()).flush({}, { status: 500, statusText: 'Server error' })
    expect(await failed).toBeNull()
    expect(userMsg.onSetWarningMsg).toHaveBeenCalledTimes(2)
  })

  it('opens the tab at once, then points it at the signed link with no opener', async () => {
    const result = service.open('f1')
    expect(window.open).toHaveBeenCalledWith('about:blank', '_blank')
    http.expectOne(`${ROOT}/f1`).flush({ url: 'https://files.example/x' })
    expect(await result).toBe('opened')
    expect(tab.opener).toBeNull()
    expect(tab.location.replace).toHaveBeenCalledWith('https://files.example/x')
  })

  it('closes the tab, logs the status only and tells storage-off apart from a failure', async () => {
    const off = service.open('f1')
    http.expectOne(`${ROOT}/f1`).flush({ error: 'FILE_STORE_OFF' }, { status: 503, statusText: 'Unavailable' })
    expect(await off).toBe('off')
    expect(tab.close).toHaveBeenCalled()
    expect(logging.error.calls.mostRecent().args[0].context).toEqual({ status: 503 })
    const failed = service.open('f1')
    http.expectOne(`${ROOT}/f1`).flush({}, { status: 404, statusText: 'Not found' })
    expect(await failed).toBe('failed')
  })
})
