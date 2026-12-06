import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CreditRequestDialogComponent } from './credit-request-dialog.component'
import type { CreditLine } from './credit-request.util'

const TEXTS: Record<string, string> = {
  credit_request_greeting: 'שלום {supplier},',
  credit_request_intro_invoice_plain: 'החשבונית האחרונה:',
  credit_request_line_price: '• {name}: {charged} במקום {agreed}',
  credit_request_line_price_qty: '• {name}: {charged} במקום {agreed} = {amount}',
  credit_request_total: 'סה״כ: {amount}',
  credit_request_total_partial: 'סה״כ לפחות: {amount}',
  credit_request_closing: 'תודה, {business}',
  credit_request_whatsapp_no_phone: 'אין מספר',
  credit_request_copy_failed: 'ההעתקה נחסמה',
  credit_request_copied: 'ההודעה הועתקה'
}

const LINES: CreditLine[] = [
  { id: 'a', kind: 'price', name: 'עגבניות', unit: 'kg', agreedPrice: 10, chargedPrice: 12, qty: null },
  { id: 'b', kind: 'price', name: 'מלפפון', unit: 'kg', agreedPrice: 4, chargedPrice: 5, qty: null }
]

describe('CreditRequestDialogComponent (plan 857)', () => {
  let fixture: ComponentFixture<CreditRequestDialogComponent>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let writeText: jasmine.Spy
  let openSpy: jasmine.Spy
  const el = (): HTMLElement => fixture.nativeElement as HTMLElement
  const q = <T extends HTMLElement>(id: string): T => el().querySelector(`[data-testid="${id}"]`) as T
  const message = (): string => q<HTMLTextAreaElement>('cr-message').value

  function create(phone: string | null): void {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => TEXTS[k ?? ''] ?? k ?? '')
    userMsg = jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    TestBed.configureTestingModule({
      imports: [CreditRequestDialogComponent],
      providers: [
        { provide: TranslationService, useValue: translation },
        { provide: UserMsgService, useValue: userMsg }
      ]
    })
    fixture = TestBed.createComponent(CreditRequestDialogComponent)
    fixture.componentRef.setInput('lines', LINES)
    fixture.componentRef.setInput('supplierName', 'ספק א')
    fixture.componentRef.setInput('phone', phone)
    fixture.componentRef.setInput('business', 'המסעדה')
    fixture.componentRef.setInput('reference', { kind: 'invoice' })
    fixture.detectChanges()
  }

  beforeEach(() => {
    writeText = jasmine.createSpy('writeText').and.resolveTo()
    spyOnProperty(navigator, 'clipboard', 'get').and.returnValue({ writeText } as unknown as Clipboard)
    openSpy = spyOn(window, 'open')
  })

  it('shows the message in a read-only box', () => {
    create('0521234567')
    expect(q<HTMLTextAreaElement>('cr-message').readOnly).toBeTrue()
    expect(message()).toContain('שלום ספק א,')
    expect(message()).toContain('עגבניות')
    expect(message()).toContain('מלפפון')
  })

  it('unchecking a line removes it from the message and the total at once', () => {
    create('0521234567')
    const qty = q<HTMLInputElement>('cr-qty-a')
    qty.value = '5'
    qty.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(q('cr-total').textContent).toContain('סה״כ לפחות: ₪10.00')
    const check = q<HTMLInputElement>('cr-check-b')
    check.checked = false
    check.dispatchEvent(new Event('change'))
    fixture.detectChanges()
    expect(message()).not.toContain('מלפפון')
    expect(q('cr-total').textContent).toContain('סה״כ: ₪10.00')
  })

  it('typing a quantity on a price line gives it an amount', () => {
    create('0521234567')
    expect(message()).not.toContain('= ₪')
    const qty = q<HTMLInputElement>('cr-qty-a')
    qty.value = '3'
    qty.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(message()).toContain('= ₪6.00')
  })

  it('opens WhatsApp with the text when the supplier has a number', () => {
    create('0521234567')
    q('cr-whatsapp').click()
    const url = openSpy.calls.mostRecent().args[0] as string
    expect(url.startsWith('https://wa.me/972521234567?text=')).toBeTrue()
    expect(openSpy.calls.mostRecent().args[2]).toBe('noopener')
  })

  it('disables WhatsApp with a reason when the supplier has no valid number', () => {
    create(null)
    q('cr-whatsapp').click()
    expect(openSpy).not.toHaveBeenCalled()
    const comp = fixture.componentInstance as unknown as { whatsappWhy_(): string | null }
    expect(comp.whatsappWhy_()).toBe('אין מספר')
  })

  it('copies the message and says so', async () => {
    create('0521234567')
    q('cr-copy').click()
    await fixture.whenStable()
    expect(writeText).toHaveBeenCalledWith(message())
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('ההודעה הועתקה')
  })

  it('a refused clipboard selects the text and shows the usual message', async () => {
    writeText.and.rejectWith(new Error('denied'))
    create('0521234567')
    q('cr-copy').click()
    await fixture.whenStable()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('ההעתקה נחסמה')
    const box = q<HTMLTextAreaElement>('cr-message')
    expect(box.selectionEnd - box.selectionStart).toBe(box.value.length)
  })

  it('Escape closes it', () => {
    create('0521234567')
    let closed = 0
    fixture.componentInstance.dismissed.subscribe(() => closed++)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toBe(1)
  })
})
