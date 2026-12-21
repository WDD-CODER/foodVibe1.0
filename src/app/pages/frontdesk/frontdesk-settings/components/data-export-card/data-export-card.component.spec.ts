import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { LucideAngularModule, Download } from 'lucide-angular'
import type { Booking } from '@models/booking.model'
import { ClientDataService } from '@services/client-data.service'
import { RequestDataService } from '@services/request-data.service'
import { BookingDataService } from '@services/booking-data.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { DataExportCardComponent, jerusalemToday } from './data-export-card.component'

describe('DataExportCardComponent (plan 557)', () => {
  const isOwner_ = signal(true)
  let clientRows: unknown[]
  let requestRows: unknown[]
  let bookingRows: unknown[] = []
  let bookingsLoad = true
  let errors: string[]
  let downloads: { name: string; text: string }[]
  let blobReads: Promise<void>[]

  async function setup(): Promise<HTMLElement> {
    errors = []
    downloads = []
    blobReads = []
    spyOn(URL, 'createObjectURL').and.callFake((blob: Blob | MediaSource) => {
      // The anchor click (which pushes the download) comes after this call, so look the entry up once the text is read.
      blobReads.push((blob as Blob).text().then((text) => void (downloads[downloads.length - 1].text = text)))
      return 'blob:x'
    })
    spyOn(URL, 'revokeObjectURL')
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      downloads.push({ name: this.download, text: '' })
    })
    TestBed.configureTestingModule({
      imports: [DataExportCardComponent, LucideAngularModule.pick({ Download })],
      providers: [
        { provide: PermissionService, useValue: { isOwner_ } },
        {
          provide: ClientDataService,
          useValue: { reloadFromStorage: () => Promise.resolve(), allClients_: () => clientRows }
        },
        {
          provide: RequestDataService,
          useValue: { reloadFromStorage: () => Promise.resolve(), all_: () => requestRows }
        },
        {
          provide: BookingDataService,
          useValue: {
            reloadFromStorage: () => (bookingsLoad ? Promise.resolve() : Promise.reject(new Error('down'))),
            all_: () => bookingRows
          }
        },
        { provide: TranslationService, useValue: { translate: (k: string | undefined) => k ?? '' } },
        { provide: UserMsgService, useValue: { onSetErrorMsg: (m: string) => errors.push(m) } },
        { provide: LoggingService, useValue: { error: () => {} } }
      ]
    })
    const fixture = TestBed.createComponent(DataExportCardComponent)
    fixture.detectChanges()
    return fixture.nativeElement
  }

  const click = async (el: HTMLElement, id: string): Promise<void> => {
    ;(el.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
    await new Promise((r) => setTimeout(r, 20))
    // Blob.text() settles on its own clock; wait for every read so assertions never see an empty file.
    await Promise.all(blobReads)
  }

  beforeEach(() => {
    isOwner_.set(true)
    clientRows = [
      {
        _id: 'c1',
        name: 'דנה',
        phone: '0521234567',
        clientType: 'private',
        kinds: ['diner'],
        counters: { requests: 2 }
      }
    ]
    requestRows = [
      {
        _id: 'r1',
        kind: 'table',
        status: 'new',
        channel: 'manual',
        guestName: 'א',
        guestPhone: '1',
        wanted: {},
        answers: []
      },
      {
        _id: 'r2',
        kind: 'table',
        status: 'new',
        channel: 'manual',
        guestName: 'TESTER',
        guestPhone: '1',
        wanted: {},
        answers: [],
        test: true
      }
    ]
  })

  it('downloads clients-<today>.csv with a header row and one row per client', async () => {
    const el = await setup()
    await click(el, 'export-clients')
    expect(downloads[0].name).toBe(`clients-${jerusalemToday()}.csv`)
    expect(downloads[0].name).toMatch(/^clients-\d{4}-\d{2}-\d{2}\.csv$/)
    const lines = downloads[0].text.split('\r\n').filter(Boolean)
    expect(lines.length).toBe(2)
    expect(lines[1]).toContain('דנה')
  })

  afterEach(() => {
    bookingRows = []
    bookingsLoad = true
  })

  it('the bookings file has no booking with test: true', async () => {
    bookingRows = [
      {
        _id: 'b1',
        date: '2026-11-23',
        time: '19:00',
        kind: 'table',
        status: 'confirmed',
        source: 'phone',
        guestName: 'REALGUEST'
      },
      {
        _id: 'b2',
        date: '2026-11-23',
        time: '20:00',
        kind: 'table',
        status: 'confirmed',
        source: 'phone',
        guestName: 'SIMGUEST',
        test: true
      }
    ] as unknown as Booking[]
    bookingsLoad = true
    const el = await setup()
    await click(el, 'export-bookings')
    expect(downloads[0].text).toContain('REALGUEST')
    expect(downloads[0].text).not.toContain('SIMGUEST')
  })

  it('leaves test requests out of the requests file', async () => {
    const el = await setup()
    await click(el, 'export-requests')
    expect(downloads[0].name).toMatch(/^requests-/)
    expect(downloads[0].text).not.toContain('TESTER')
    expect(downloads[0].text.split('\r\n').filter(Boolean).length).toBe(2)
  })

  it('shows the failure toast when a load fails and downloads nothing', async () => {
    bookingsLoad = false
    const el = await setup()
    await click(el, 'export-bookings')
    expect(errors).toEqual(['fd_export_failed'])
    expect(downloads.length).toBe(0)
  })

  it('shows nothing for a member who is not the owner', async () => {
    isOwner_.set(false)
    const el = await setup()
    expect(el.querySelector('[data-testid="card-export"]')).toBeNull()
  })

  describe('plan 922: Hebrew words and files that agree', () => {
    const client = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
      _id: id,
      name,
      phone: '1',
      clientType: 'private',
      kinds: [],
      ...extra
    })

    it('writes the source in words, never the stored key', async () => {
      clientRows = [client('c1', 'א', { source: 'manual' }), client('c2', 'ב', { source: 'public_form' })]
      bookingRows = [{ _id: 'b1', date: '2026-11-23', time: '19:00', source: 'request', guestName: 'ג' }]
      const words: Record<string, string> = {
        fd_source_manual: 'ידני',
        fd_source_public_form: 'טופס באתר',
        fd_booking_source_request: 'בקשה'
      }
      const el = await setup()
      const translation = TestBed.inject(TranslationService)
      spyOn(translation, 'translate').and.callFake((k: string | undefined) => words[k ?? ''] ?? k ?? '')
      await click(el, 'export-clients')
      expect(downloads[0].text).toContain('ידני')
      expect(downloads[0].text).toContain('טופס באתר')
      expect(downloads[0].text).not.toContain('manual')
      expect(downloads[0].text).not.toContain('public_form')
      await click(el, 'export-bookings')
      expect(downloads[1].text).toContain('בקשה')
      expect(downloads[1].text).not.toContain(',request,')
    })

    it('keeps a test client an exported request or booking points to, and leaves the others out', async () => {
      clientRows = [
        client('c1', 'REAL'),
        client('c2', 'NAMEDBYREQUEST', { tags: ['test'] }),
        client('c3', 'NAMEDBYBOOKING', { tags: ['test'] }),
        client('c4', 'UNNAMED', { tags: ['test'] }),
        client('c5', 'ONLYTESTREQUEST', { tags: ['test'] })
      ]
      requestRows = [
        { _id: 'r1', clientId: 'c2', wanted: {}, answers: [] },
        { _id: 'r2', clientId: 'c5', wanted: {}, answers: [], test: true }
      ]
      bookingRows = [{ _id: 'b1', clientId: 'c3', source: 'phone' }]
      const el = await setup()
      await click(el, 'export-clients')
      const text = downloads[0].text
      for (const name of ['REAL', 'NAMEDBYREQUEST', 'NAMEDBYBOOKING']) expect(text).toContain(name)
      expect(text).not.toContain('UNNAMED')
      expect(text).not.toContain('ONLYTESTREQUEST')
    })

    it('writes the answers column in Hebrew (plan 934)', async () => {
      requestRows = [
        {
          _id: 'r1',
          clientId: 'c1',
          wanted: {},
          answers: [
            { questionKey: 'serving_style', label: 'fd_q_serving_style', value: 'fd_opt_buffet' },
            { questionKey: 'dietary', label: 'fd_q_dietary', value: 'צמחוני' }
          ]
        }
      ]
      const words: Record<string, string> = {
        fd_q_serving_style: 'סגנון הגשה',
        fd_opt_buffet: 'בופה',
        fd_q_dietary: 'העדפות ומגבלות תזונה'
      }
      const el = await setup()
      const translation = TestBed.inject(TranslationService)
      spyOn(translation, 'translate').and.callFake((k: string | undefined) => words[k ?? ''] ?? k ?? '')
      await click(el, 'export-requests')
      expect(downloads[0].text).toContain('סגנון הגשה: בופה | העדפות ומגבלות תזונה: צמחוני')
    })

    it('writes a budget of 250 as 250.00', async () => {
      requestRows = [{ _id: 'r1', clientId: 'c1', wanted: { budgetPerGuest: 250 }, answers: [] }]
      const el = await setup()
      await click(el, 'export-requests')
      expect(downloads[0].text).toContain('250.00')
    })
  })
})
