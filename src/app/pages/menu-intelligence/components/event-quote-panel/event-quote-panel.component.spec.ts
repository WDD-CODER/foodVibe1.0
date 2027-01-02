import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Copy, Download, Eye, FileText, LucideAngularModule, MessageCircle, Send, Trash2 } from 'lucide-angular'
import { EventQuotePanelComponent, quoteFigures } from './event-quote-panel.component'
import { EventQuoteService } from '@services/event-quote.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import type { EventPricing } from '../../../../core/engine/event-pricing'

describe('quoteFigures', () => {
  it('splits a gross total into net and VAT to the cent', () => {
    expect(quoteFigures(50, 118, 18)).toEqual({ total: 5900, vatAmount: 900, netTotal: 5000 })
  })
  it('has no VAT at a zero rate', () => {
    expect(quoteFigures(10, 100, 0)).toEqual({ total: 1000, vatAmount: 0, netTotal: 1000 })
  })
})

describe('EventQuotePanelComponent', () => {
  let service: jasmine.SpyObj<EventQuoteService>
  let canEdit: boolean
  let user: ReturnType<typeof signal<{ businessRole: string } | null>>
  let stored: ReturnType<typeof signal<Record<string, unknown>[]>>
  let openSpy: jasmine.Spy

  const event = {
    name: 'חתונה',
    eventType: 'wedding',
    servingType: '',
    guestCount: 50,
    pricePerGuest: 118,
    clientName: 'דנה',
    sections: [
      { _id: 's2', name: 'עיקריות', sortOrder: 2, items: [{ recipeId: 'r1', recipeType: 'dish', derivedPortions: 1 }] },
      {
        _id: 's1',
        name: '',
        unlinkedName: 'ראשונות',
        sortOrder: 1,
        items: [{ recipeId: '', recipeType: 'dish', derivedPortions: 1, unlinkedName: 'סלט' }]
      }
    ]
  }

  function create(overrides: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(EventQuotePanelComponent)
    fixture.componentRef.setInput('eventId', 'e1')
    fixture.componentRef.setInput('event', event)
    fixture.componentRef.setInput('recipes', [{ _id: 'r1', nameHebrew: 'סלמון' }])
    fixture.componentRef.setInput('pricing', { pricePerGuest: 118 } as EventPricing)
    fixture.componentRef.setInput('vatRatePct', 18)
    for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value)
    fixture.detectChanges()
    return fixture
  }

  beforeEach(() => {
    canEdit = true
    user = signal<{ businessRole: string } | null>({ businessRole: 'owner' })
    stored = signal<Record<string, unknown>[]>([{ _id: 'e1', clientName: 'משפחת מזרחי', clientPhone: '052-4445566' }])
    openSpy = spyOn(window, 'open')
    service = jasmine.createSpyObj<EventQuoteService>('EventQuoteService', [
      'list',
      'create',
      'sendEmail',
      'markSent',
      'withdraw',
      'linkOf'
    ])
    service.list.and.resolveTo([])
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ Copy, Download, Eye, FileText, MessageCircle, Send, Trash2 })],
      providers: [
        { provide: EventQuoteService, useValue: service },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: stored.asReadonly() } },
        { provide: PermissionService, useValue: { can: () => canEdit } },
        { provide: UserService, useValue: { user_: user.asReadonly() } },
        { provide: ConfirmModalService, useValue: { open: async () => false } },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
        }
      ]
    })
  })

  it('builds the input from the event: sorted sections, dish names, matching figures, only whitelisted fields', () => {
    const input = create().componentInstance.buildInput()
    expect(input.sections).toEqual([
      { title: 'ראשונות', dishes: ['סלט'] },
      { title: 'עיקריות', dishes: ['סלמון'] }
    ])
    expect(input).toEqual(
      jasmine.objectContaining({
        guestCount: 50,
        pricePerGuest: 118,
        total: 5900,
        vatAmount: 900,
        netTotal: 5000,
        validityDays: 14,
        clientName: 'משפחת מזרחי'
      })
    )
    expect(Object.keys(input).join()).not.toMatch(/cost|profit|margin/i)
  })

  it('shows nothing without the editMoney right and asks nothing of the server', () => {
    canEdit = false
    const fixture = create()
    expect(fixture.nativeElement.querySelector('.quote')).toBeNull()
    expect(service.list).not.toHaveBeenCalled()
  })

  for (const businessRole of ['consultant', 'staff']) {
    it(`plan 1040: shows nothing to a ${businessRole} and asks nothing of the server`, () => {
      user.set({ businessRole })
      const fixture = create()
      expect(fixture.nativeElement.querySelector('.quote')).toBeNull()
      expect(service.list).not.toHaveBeenCalled()
    })
  }

  it('plan 1040: shows the panel to the owner and loads the quotes', () => {
    const fixture = create()
    expect(fixture.nativeElement.querySelector('.quote')).not.toBeNull()
    expect(service.list).toHaveBeenCalledOnceWith('e1')
  })

  it('shows the empty state when there is no version yet', async () => {
    const fixture = create()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('event_quote_empty')
  })

  it('draws an active version as one row with its six buttons under a titles line', async () => {
    service.list.and.resolveTo([
      { _id: 'q1', version: 1, status: 'active', createdAt: 1, snapshot: { total: 5900 } }
    ] as never)
    const fixture = create()
    await fixture.whenStable()
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelectorAll('li.c-rows__row').length).toBe(1)
    expect(el.querySelectorAll('li.c-rows__row button.c-icon-btn').length).toBe(6)
    expect(el.querySelector('li.c-rows__head')).not.toBeNull()
  })

  it('does not create a quote while the form is dirty', async () => {
    const fixture = create({ dirty: true })
    await (fixture.componentInstance as unknown as { create(): Promise<void> }).create()
    expect(service.create).not.toHaveBeenCalled()
  })

  it('creates a version and reloads the list', async () => {
    service.create.and.resolveTo({ snapshot: {} } as never)
    const fixture = create()
    await (fixture.componentInstance as unknown as { create(): Promise<void> }).create()
    expect(service.create).toHaveBeenCalledOnceWith('e1', jasmine.objectContaining({ total: 5900 }))
    expect(service.list).toHaveBeenCalledTimes(2)
  })

  const row = { _id: 'q1', token: 't1', version: 1 }

  async function sendWhatsapp(fixture: ReturnType<typeof create>): Promise<string> {
    service.linkOf.and.returnValue('https://app/q/t1')
    service.markSent.and.resolveTo({} as never)
    await (fixture.componentInstance as unknown as { whatsapp(r: unknown): Promise<void> }).whatsapp(row)
    return openSpy.calls.mostRecent().args[0] as string
  }

  it('opens WhatsApp on the stored client phone with a leading 0 turned into 972', async () => {
    expect(await sendWhatsapp(create())).toMatch(/^https:\/\/wa\.me\/972524445566\?text=/)
  })

  it('keeps a stored phone already written with 972', async () => {
    stored.set([{ _id: 'e1', clientPhone: '972524445566' }])
    expect(await sendWhatsapp(create())).toMatch(/^https:\/\/wa\.me\/972524445566\?text=/)
  })

  it('opens WhatsApp with the text only when there is no usable phone', async () => {
    stored.set([{ _id: 'e1', clientPhone: '123' }])
    expect(await sendWhatsapp(create())).toMatch(/^https:\/\/wa\.me\/\?text=/)
    stored.set([{ _id: 'e1' }])
    expect(await sendWhatsapp(create())).toMatch(/^https:\/\/wa\.me\/\?text=/)
  })

  it('plan 995: withdraw asks with its own button text', async () => {
    const ask = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(false)
    const fixture = create()
    await (fixture.componentInstance as unknown as { withdraw(r: unknown): Promise<void> }).withdraw(row)
    expect(ask).toHaveBeenCalledOnceWith('event_quote_withdraw_confirm', {
      variant: 'danger',
      saveLabel: 'event_quote_withdraw'
    })
    expect(service.withdraw).not.toHaveBeenCalled()
  })

  it('sends the stored client name with a new quote', () => {
    const fixture = create({ event: { ...event, clientName: undefined } })
    expect(fixture.componentInstance.buildInput().clientName).toBe('משפחת מזרחי')
  })
})
