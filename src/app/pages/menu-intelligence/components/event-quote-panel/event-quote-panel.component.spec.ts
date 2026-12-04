import { TestBed } from '@angular/core/testing'
import { Copy, Download, Eye, FileText, LucideAngularModule, MessageCircle, Send, Trash2 } from 'lucide-angular'
import { EventQuotePanelComponent, quoteFigures } from './event-quote-panel.component'
import { EventQuoteService } from '@services/event-quote.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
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
        { provide: PermissionService, useValue: { can: () => canEdit } },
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
        clientName: 'דנה'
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

  it('shows the empty state when there is no version yet', async () => {
    const fixture = create()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('event_quote_empty')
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
})
