import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { AlertTriangle, Bot, LucideAngularModule, Send } from 'lucide-angular'
import type { OperatorProposal } from '@schemas/ai-operator.schema'
import { GeminiService, type GeminiModelSwitch } from '@services/gemini.service'
import { OperatorChatService, type OperatorChatLine } from '@services/operator-chat.service'
import { TranslationService } from '@services/translation.service'
import { ChatThreadComponent } from 'src/app/shared/chat-thread/chat-thread.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { AssistantPage } from './assistant.page'

const WORDS: Record<string, string> = {
  op_why_empty: 'כתבו הודעה קודם',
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

describe('AssistantPage (plan 1007)', () => {
  let fixture: ComponentFixture<AssistantPage>
  const messages = signal<OperatorChatLine[]>([])
  const isSending = signal(false)
  const isConfirming = signal(false)
  const errorKey = signal<string | null>(null)
  const isUnavailable = signal(false)
  const pending = signal<OperatorProposal | null>(null)
  const canRetry = signal(false)
  const modelSwitch = signal<GeminiModelSwitch | null>(null)
  let chat: jasmine.SpyObj<Pick<OperatorChatService, 'send' | 'retry' | 'confirm' | 'cancel' | 'clear'>>
  let acceptModelSwitch: jasmine.Spy

  beforeEach(async () => {
    messages.set([])
    isSending.set(false)
    isConfirming.set(false)
    errorKey.set(null)
    isUnavailable.set(false)
    pending.set(null)
    canRetry.set(false)
    modelSwitch.set(null)
    chat = jasmine.createSpyObj('OperatorChatService', ['send', 'retry', 'confirm', 'cancel', 'clear'])
    acceptModelSwitch = jasmine.createSpy('acceptModelSwitch')

    await TestBed.configureTestingModule({
      imports: [AssistantPage, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, AlertTriangle, Bot, Send })],
      providers: [
        provideRouter([]),
        {
          provide: OperatorChatService,
          useValue: { ...chat, messages, isSending, isConfirming, errorKey, isUnavailable, pending, canRetry }
        },
        { provide: GeminiService, useValue: { modelSwitch, acceptModelSwitch } },
        { provide: TranslationService, useValue: { translate: (key: string) => WORDS[key] ?? key } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(AssistantPage)
    fixture.detectChanges()
  })

  const q = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`)
  const all = (id: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`))
  const box = (): HTMLTextAreaElement => q('op-input') as HTMLTextAreaElement

  function type(text: string): void {
    box().value = text
    box().dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  function keydown(element: HTMLElement, key: string, shiftKey = false): void {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
    fixture.detectChanges()
  }

  it('shows the empty message first', () => {
    expect(q('op-empty')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('app-chat-thread')).toBeNull()
  })

  it('send waits for text', () => {
    const send = fixture.debugElement.query(By.css('[data-testid="op-send"]'))
    expect(send.injector.get(DisabledWhyDirective).appDisabledWhy()).toBe('כתבו הודעה קודם')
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

  it('shows the card with every value', () => {
    pending.set(CREATE)
    fixture.detectChanges()
    expect(q('op-card')!.querySelector('h2')!.textContent!.trim()).toBe('להוסיף ספק?')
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
    keydown(q('op-confirm')!, 'Escape')
    expect(chat.cancel).toHaveBeenCalledTimes(2)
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

  it('not switched on hides the box', () => {
    expect(q('op-input')).not.toBeNull()
    isUnavailable.set(true)
    fixture.detectChanges()
    expect(q('op-unavailable')).not.toBeNull()
    expect(q('op-input')).toBeNull()
  })
})
