import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { AlertTriangle, Bot, LucideAngularModule, Send } from 'lucide-angular'
import type { OperatorProposal } from '@schemas/ai-operator.schema'
import { GeminiService, type GeminiModelSwitch } from '@services/gemini.service'
import { OperatorChatService, type OperatorChatLine } from '@services/operator-chat.service'
import { TranslationService } from '@services/translation.service'
import { ChatThreadComponent } from 'src/app/shared/chat-thread/chat-thread.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { OperatorWidgetComponent } from './operator-widget.component'

const WORDS: Record<string, string> = {
  op_why_empty: 'כתבו הודעה קודם',
  op_why_no_chat: 'עוד אין שיחה',
  op_starter_1: 'יש לי עגבניות?',
  op_starter_2: 'כמה ספקים יש לי?',
  op_starter_3: 'אילו אירועים יש השבוע?',
  op_starter_4: 'תוסיף ספק חדש',
  op_card_title_create: 'להוסיף {type}?',
  op_card_title_update: 'לעדכן {type}?',
  op_type_suppliers: 'ספק',
  op_field_name: 'שם',
  op_field_phone: 'טלפון',
  op_error_generic: 'העוזר לא הצליח לענות. נסו שוב.',
  ai_model_switch_to: 'עבור ל-{model}'
}

const CREATE: OperatorProposal = {
  action: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }
}

describe('OperatorWidgetComponent (plan 1009)', () => {
  let fixture: ComponentFixture<OperatorWidgetComponent>
  let closed: jasmine.Spy
  const messages = signal<OperatorChatLine[]>([])
  const isSending = signal(false)
  const isConfirming = signal(false)
  const errorKey = signal<string | null>(null)
  const isUnavailable = signal(false)
  const pending = signal<OperatorProposal | null>(null)
  const canRetry = signal(false)
  const draft = signal('')
  const modelSwitch = signal<GeminiModelSwitch | null>(null)
  let chat: jasmine.SpyObj<Pick<OperatorChatService, 'send' | 'retry' | 'confirm' | 'cancel' | 'clear' | 'setDraft'>>
  let acceptModelSwitch: jasmine.Spy

  function build(): void {
    fixture = TestBed.createComponent(OperatorWidgetComponent)
    closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    fixture.detectChanges()
  }

  beforeEach(async () => {
    messages.set([])
    isSending.set(false)
    isConfirming.set(false)
    errorKey.set(null)
    isUnavailable.set(false)
    pending.set(null)
    canRetry.set(false)
    draft.set('')
    modelSwitch.set(null)
    chat = jasmine.createSpyObj('OperatorChatService', ['send', 'retry', 'confirm', 'cancel', 'clear', 'setDraft'])
    chat.setDraft.and.callFake((text: string) => draft.set(text))
    acceptModelSwitch = jasmine.createSpy('acceptModelSwitch')

    await TestBed.configureTestingModule({
      imports: [OperatorWidgetComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, AlertTriangle, Bot, Send })],
      providers: [
        {
          provide: OperatorChatService,
          useValue: { ...chat, messages, isSending, isConfirming, errorKey, isUnavailable, pending, canRetry, draft }
        },
        { provide: GeminiService, useValue: { modelSwitch, acceptModelSwitch } },
        { provide: TranslationService, useValue: { translate: (key: string) => WORDS[key] ?? key } }
      ]
    }).compileComponents()
    build()
  })

  const q = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`)
  const all = (id: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`))
  const box = (): HTMLTextAreaElement => q('op-input') as HTMLTextAreaElement
  const why = (id: string): string | null =>
    fixture.debugElement
      .query(By.css(`[data-testid="${id}"]`))
      .injector.get(DisabledWhyDirective)
      .appDisabledWhy()

  function type(text: string): void {
    box().value = text
    box().dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  function keydown(element: HTMLElement, key: string, shiftKey = false): void {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
    fixture.detectChanges()
  }

  it('shows the starter questions first', () => {
    expect(all('op-starter').map((chip) => chip.textContent!.trim())).toEqual([
      'יש לי עגבניות?',
      'כמה ספקים יש לי?',
      'אילו אירועים יש השבוע?',
      'תוסיף ספק חדש'
    ])
    expect(q('op-empty')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('app-chat-thread')).toBeNull()
  })

  it('a starter question sends on tap', () => {
    all('op-starter')[0].click()
    expect(chat.send).toHaveBeenCalledOnceWith('יש לי עגבניות?')
  })

  it('send waits for text', () => {
    expect(why('op-send')).toBe('כתבו הודעה קודם')
    q('op-send')!.click()
    type('   ')
    q('op-send')!.click()
    expect(chat.send).toHaveBeenCalledTimes(0)
  })

  it('Enter sends and Shift+Enter does not', () => {
    type('יש לי עגבניות?')
    keydown(box(), 'Enter', true)
    expect(chat.send).not.toHaveBeenCalled()
    keydown(box(), 'Enter')
    expect(chat.send).toHaveBeenCalledOnceWith('יש לי עגבניות?')
    expect(box().value).toBe('')
  })

  it('keeps the draft when the widget is closed', () => {
    type('יש לי')
    expect(chat.setDraft).toHaveBeenCalledWith('יש לי')
    fixture.destroy()
    build()
    expect(box().value).toBe('יש לי')
  })

  it('shows dots while the answer is coming', () => {
    messages.set([{ id: '1', role: 'user', text: 'שלום', at: 1 }])
    isSending.set(true)
    fixture.detectChanges()
    const thread = fixture.debugElement.query(By.directive(ChatThreadComponent))
    expect((thread.componentInstance as ChatThreadComponent).typing()).toBeTrue()
    expect(q('op-send')!.querySelector('app-loader')).not.toBeNull()
  })

  it('draws the user on one side and the assistant on the other', () => {
    messages.set([
      { id: '1', role: 'user', text: 'שלום', at: 1 },
      { id: '2', role: 'assistant', text: 'היי', at: 2 }
    ])
    fixture.detectChanges()
    expect(all('chat-bubble').map((b) => b.getAttribute('data-mine'))).toEqual(['true', 'false'])
  })

  it('the close button and Escape close the widget', () => {
    q('op-close')!.click()
    expect(closed).toHaveBeenCalledTimes(1)
    keydown(box(), 'Escape')
    expect(closed).toHaveBeenCalledTimes(2)
    pending.set(CREATE)
    fixture.detectChanges()
    keydown(q('op-confirm')!, 'Escape')
    expect(chat.cancel).toHaveBeenCalledTimes(1)
    expect(closed).toHaveBeenCalledTimes(2)
  })

  it('takes the focus when it opens', () => {
    expect(document.activeElement).toBe(box())
  })

  it('shows the card with every value', () => {
    pending.set(CREATE)
    fixture.detectChanges()
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('להוסיף ספק?')
    const rows = all('op-card-row').map((row) => [
      row.querySelector('dt')!.textContent!.trim(),
      row.querySelector('[data-testid="op-card-after"]')!.textContent!.trim()
    ])
    expect(rows).toEqual([
      ['שם', 'ירקות הגליל'],
      ['טלפון', '0501234567']
    ])
    expect(q('op-card-before')).toBeNull()

    pending.set({
      action: 'update',
      type: 'suppliers',
      id: 's1',
      label: 'א',
      fields: { phone: '052' },
      before: { phone: '050' }
    })
    fixture.detectChanges()
    expect(q('op-card-before')!.textContent!.trim()).toBe('050')
  })

  it('the card buttons call confirm and cancel', () => {
    pending.set(CREATE)
    fixture.detectChanges()
    q('op-confirm')!.click()
    expect(chat.confirm).toHaveBeenCalledTimes(1)
    q('op-cancel')!.click()
    expect(chat.cancel).toHaveBeenCalledTimes(1)
    isConfirming.set(true)
    fixture.detectChanges()
    // Disabled the house way: aria-disabled, a reason, and the press is swallowed.
    expect(q('op-confirm')!.getAttribute('aria-disabled')).toBe('true')
    q('op-confirm')!.click()
    expect(chat.confirm).toHaveBeenCalledTimes(1)
  })

  it('the error line has retry and the switch button', () => {
    errorKey.set('op_error_generic')
    canRetry.set(true)
    modelSwitch.set({ from: 'a', to: 'b' })
    fixture.detectChanges()
    expect(q('op-error')!.textContent).toContain('העוזר לא הצליח לענות. נסו שוב.')
    expect(q('op-switch-model')!.textContent!.trim()).toBe('עבור ל-b')
    q('op-retry')!.click()
    expect(chat.retry).toHaveBeenCalledTimes(1)
    q('op-switch-model')!.click()
    expect(acceptModelSwitch).toHaveBeenCalledTimes(1)
    expect(chat.retry).toHaveBeenCalledTimes(2)
  })

  it('not switched on hides the box and the starters', () => {
    expect(q('op-input')).not.toBeNull()
    isUnavailable.set(true)
    fixture.detectChanges()
    expect(q('op-unavailable')).not.toBeNull()
    expect(q('op-input')).toBeNull()
    expect(q('op-starter')).toBeNull()
  })

  it('new conversation is blocked while the thread is empty', () => {
    expect(why('op-new')).toBe('עוד אין שיחה')
    q('op-new')!.click()
    expect(chat.clear).not.toHaveBeenCalled()
    messages.set([{ id: '1', role: 'user', text: 'שלום', at: 1 }])
    fixture.detectChanges()
    q('op-new')!.click()
    expect(chat.clear).toHaveBeenCalledTimes(1)
  })
})
