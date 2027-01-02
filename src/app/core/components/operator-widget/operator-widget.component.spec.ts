import { computed, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { AlertTriangle, Bot, LucideAngularModule, Send } from 'lucide-angular'
import type { OperatorPlan, OperatorProposal, OperatorTurnLink } from '@schemas/ai-operator.schema'
import { GeminiService, type GeminiModelSwitch } from '@services/gemini.service'
import {
  OperatorChatService,
  type OperatorAttachment,
  type OperatorChatLine,
  type OperatorJob,
  type OperatorPlanResult
} from '@services/operator-chat.service'
import { TranslationService } from '@services/translation.service'
import { ChatThreadComponent } from 'src/app/shared/chat-thread/chat-thread.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { OperatorWidgetComponent } from './operator-widget.component'

const WORDS: Record<string, string> = {
  op_why_empty: 'כתבו הודעה קודם',
  op_why_no_chat: 'אין עדיין שיחה להתחיל מחדש',
  op_starter_1: 'יש לי עגבניות?',
  op_starter_2: 'כמה ספקים יש לי?',
  op_starter_3: 'אילו אירועים יש השבוע?',
  op_starter_4: 'תוסיף ספק חדש',
  op_card_title_create: 'להוסיף {type}?',
  op_card_title_update: 'לעדכן {type}?',
  op_type_suppliers: 'ספק',
  op_field_name: 'שם',
  op_field_phone: 'טלפון',
  op_starter_5: 'מה עשית היום?',
  op_card_title_action: 'לבצע: {action}?',
  op_send_note: 'לא ניתן לבטל שליחה.',
  op_msg_channel_whatsapp: 'וואטסאפ',
  op_msg_channel_email: 'מייל',
  op_msg_to: 'אל',
  op_msg_subject: 'נושא',
  op_plan_title: 'לבצע {count} שלבים?',
  op_card_title_trash: 'להעביר {type} לאשפה?',
  op_step_create: 'הוספת {type}',
  op_step_update: 'עדכון {type}',
  op_step_trash: 'העברת {type} לאשפה',
  op_trash_note: 'אפשר לשחזר מהאשפה במשך 30 יום.',
  op_type_clients: 'לקוח',
  op_field_delivery_days: 'ימי משלוח',
  op_day_0: 'ראשון',
  op_day_3: 'רביעי',
  op_unit_days: '{n} ימים',
  op_confirm: 'אישור',
  op_undone: 'בוטל: {name}',
  op_link: 'לעבור ל{label}',
  why_busy: 'הפעולה רצה כרגע',
  op_error_generic: 'העוזר לא הצליח לענות. נסו שוב.',
  ai_model_switch_to: 'עבור ל-{model}',
  ai_answered_by_fallback: 'ענה ספק הגיבוי ({{provider}})'
}

const CREATE: OperatorProposal = {
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }
}

const plan = (...steps: OperatorProposal[]): OperatorPlan => ({ planId: 'plan-0001', steps })
const UPDATE: OperatorProposal = {
  id: 'proposal-2',
  action: 'F2',
  kind: 'update',
  type: 'clients',
  targetId: 'c1',
  label: 'דנה כהן',
  fields: { phone: '052' },
  before: { phone: '050' }
}
const TRASH: OperatorProposal = {
  id: 'proposal-3',
  action: 'C3.trash',
  kind: 'trash',
  type: 'suppliers',
  targetId: 's1',
  label: 'ירקות הגליל',
  fields: {}
}
const RESULT: OperatorPlanResult = {
  lines: [
    { id: 'p1', state: 'ok', title: '1. הוספת ספק', name: 'ירקות הגליל', text: 'נוסף: ירקות הגליל' },
    { id: 'p2', state: 'ok', title: '2. עדכון לקוח', name: 'דנה כהן', text: 'עודכן: דנה כהן' },
    { id: 'p3', state: 'failed', title: '3. הוספת ספק', name: 'הדגים', text: 'הדגים — כבר יש פריט כזה' },
    { id: 'p4', state: 'skipped', title: '4. עדכון לקוח', name: 'אבי', text: 'אבי — לא בוצע' }
  ],
  undoIndex: 1,
  undone: false,
  stoppedAt: 3
}

describe('OperatorWidgetComponent (plan 1009)', () => {
  let fixture: ComponentFixture<OperatorWidgetComponent>
  const messages = signal<OperatorChatLine[]>([])
  const finished = signal<OperatorJob[]>([])
  /** The finished jobs, and the open one that `messages` is the lines of. */
  const jobs = computed<OperatorJob[]>(() => [
    ...finished(),
    ...(messages().length ? [{ id: 'open', lines: messages(), state: 'open' as const, summary: '' }] : [])
  ])
  const isCardExpired = signal(false)
  const isSending = signal(false)
  const isConfirming = signal(false)
  const errorKey = signal<string | null>(null)
  const isUnavailable = signal(false)
  const pending = signal<OperatorPlan | null>(null)
  const result = signal<OperatorPlanResult | null>(null)
  const isUndoing = signal(false)
  const links = signal<OperatorTurnLink[]>([])
  const fallbackProvider = signal<string | null>(null)
  const attachment = signal<OperatorAttachment | null>(null)
  const navigateByUrl = jasmine.createSpy('navigateByUrl')
  const canRetry = signal(false)
  const draft = signal('')
  const modelSwitch = signal<GeminiModelSwitch | null>(null)
  let chat: jasmine.SpyObj<
    Pick<
      OperatorChatService,
      'send' | 'retry' | 'confirm' | 'cancel' | 'clear' | 'setDraft' | 'undo' | 'attach' | 'detach' | 'refresh'
    >
  >
  let acceptModelSwitch: jasmine.Spy

  beforeEach(async () => {
    messages.set([])
    finished.set([])
    isCardExpired.set(false)
    isSending.set(false)
    isConfirming.set(false)
    errorKey.set(null)
    isUnavailable.set(false)
    pending.set(null)
    result.set(null)
    isUndoing.set(false)
    links.set([])
    fallbackProvider.set(null)
    attachment.set(null)
    navigateByUrl.calls.reset()
    canRetry.set(false)
    draft.set('')
    modelSwitch.set(null)
    chat = jasmine.createSpyObj('OperatorChatService', [
      'send',
      'retry',
      'confirm',
      'cancel',
      'clear',
      'setDraft',
      'undo',
      'attach',
      'detach',
      'refresh'
    ])
    chat.setDraft.and.callFake((text) => draft.set(text))
    chat.send.and.callFake(async () => draft.set(''))
    acceptModelSwitch = jasmine.createSpy('acceptModelSwitch')

    await TestBed.configureTestingModule({
      imports: [OperatorWidgetComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, AlertTriangle, Bot, Send })],
      providers: [
        {
          provide: OperatorChatService,
          useValue: {
            ...chat,
            messages,
            jobs,
            isCardExpired,
            isSending,
            isConfirming,
            errorKey,
            isUnavailable,
            pending,
            canRetry,
            draft,
            result,
            isUndoing,
            links,
            fallbackProvider,
            attachment
          }
        },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: GeminiService, useValue: { modelSwitch, acceptModelSwitch } },
        { provide: TranslationService, useValue: { translate: (key: string) => WORDS[key] ?? key } }
      ]
    }).compileComponents()
    fixture = open()
  })

  // The panel is fixed and its fade really runs: it has to be in the page to take the focus and to close.
  function open(): ComponentFixture<OperatorWidgetComponent> {
    const created = TestBed.createComponent(OperatorWidgetComponent)
    created.detectChanges()
    return created
  }

  /** Waits for the fade-out, which ends with `closed`. */
  const faded = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 400))
  const why = (id: string): string | null =>
    fixture.debugElement
      .query(By.css(`[data-testid="${id}"]`))
      .injector.get(DisabledWhyDirective)
      .appDisabledWhy()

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

  it('has an attach button that takes only pictures', () => {
    const input = q('op-attach') as HTMLInputElement
    expect(input.type).toBe('file')
    expect(input.accept).toBe('image/jpeg,image/png,image/webp')
    expect(input.hasAttribute('capture')).toBeFalse()
    expect(input.hidden).toBeTrue()
    expect(q('op-attach-button')!.getAttribute('aria-label')).toBe('op_attach')
    const opened = spyOn(input, 'click')
    q('op-attach-button')!.click()
    expect(opened).toHaveBeenCalledTimes(1)

    const files = new DataTransfer()
    files.items.add(new File(['x'], 'a.png', { type: 'image/png' }))
    input.files = files.files
    input.dispatchEvent(new Event('change'))
    expect(chat.attach).toHaveBeenCalledTimes(1)
  })

  it('shows the chosen photo and lets it go', () => {
    attachment.set({ name: 'hummus.jpg', mimeType: 'image/jpeg' })
    pending.set(plan(CREATE))
    fixture.detectChanges()
    expect(q('op-attachment')!.textContent).toContain('hummus.jpg')
    expect(why('op-send')).toBeNull()
    expect(q('op-attach-button')).not.toBeNull()
    q('op-attachment-remove')!.click()
    expect(chat.detach).toHaveBeenCalledTimes(1)
    q('op-send')!.click()
    expect(chat.send).toHaveBeenCalledOnceWith('')
  })

  it('the box keeps its place with a photo', () => {
    attachment.set({ name: `${'a-very-long-photo-name-'.repeat(8)}.jpg`, mimeType: 'image/jpeg' })
    fixture.detectChanges()
    const frame = window.frameElement as HTMLElement | null
    const before = frame && { width: frame.style.width, height: frame.style.height }
    try {
      for (const [width, height] of [
        [360, 640],
        [1440, 900]
      ]) {
        if (frame) Object.assign(frame.style, { width: `${width}px`, height: `${height}px` })
        const panel = q('op-widget')!.getBoundingClientRect()
        for (const id of ['op-input', 'op-attach-button', 'op-attachment', 'op-attachment-remove']) {
          const inner = q(id)!.getBoundingClientRect()
          expect(inner.left).toBeGreaterThanOrEqual(panel.left - 1)
          expect(inner.right).toBeLessThanOrEqual(panel.right + 1)
          expect(inner.bottom).toBeLessThanOrEqual(panel.bottom + 1)
        }
      }
    } finally {
      if (frame && before) Object.assign(frame.style, before)
    }
  })

  it('shows the starter questions first', () => {
    expect(all('op-starter').map((chip) => chip.textContent!.trim())).toEqual([
      'יש לי עגבניות?',
      'כמה ספקים יש לי?',
      'אילו אירועים יש השבוע?',
      'תוסיף ספק חדש',
      'מה עשית היום?'
    ])
    expect(q('op-empty')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('app-chat-thread')).toBeNull()
  })

  it('has five starter questions and the last asks what was done', () => {
    expect(all('op-starter').length).toBe(5)
    all('op-starter')[4].click()
    expect(chat.send).toHaveBeenCalledOnceWith('מה עשית היום?')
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
    fixture = open()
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

  it('the close button and Escape close the widget', async () => {
    const closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    q('op-close')!.click()
    q('op-close')!.click()
    fixture.detectChanges()
    await faded()
    expect(closed).toHaveBeenCalledTimes(1)

    fixture.destroy()
    closed.calls.reset()
    pending.set(plan(CREATE))
    fixture = open()
    fixture.componentInstance.closed.subscribe(closed)
    const behind = jasmine.createSpy('behind')
    document.addEventListener('keydown', behind)
    keydown(q('op-confirm')!, 'Escape')
    await faded()
    expect(chat.cancel).toHaveBeenCalledTimes(1)
    expect(closed).not.toHaveBeenCalled()

    keydown(box(), 'Escape')
    await faded()
    document.removeEventListener('keydown', behind)
    expect(closed).toHaveBeenCalledTimes(1)
    expect(chat.cancel).toHaveBeenCalledTimes(1)
    expect(behind).not.toHaveBeenCalled()
  })

  it('takes the focus when it opens', () => {
    expect(document.activeElement).toBe(box())
  })

  it('gives the focus to the card and back to the box', () => {
    pending.set(plan(CREATE))
    fixture.detectChanges()
    expect(document.activeElement).toBe(q('op-confirm'))
    pending.set(null)
    messages.set([{ id: '1', role: 'assistant', text: 'בוטל', at: 1 }])
    fixture.detectChanges()
    expect(document.activeElement).toBe(box())
  })

  it('shows the card with every value', () => {
    pending.set(plan(CREATE))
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

    pending.set(plan({ ...UPDATE, type: 'suppliers' }))
    fixture.detectChanges()
    expect(q('op-card-before')!.textContent!.trim()).toBe('050')
  })

  it('shows a list value as chips', () => {
    pending.set(plan({ ...CREATE, fields: { nameHebrew: 'א', deliveryDays: [0, 3] } }))
    fixture.detectChanges()
    expect(q('op-card-after')!.textContent!.trim()).toBe('א')
    expect(all('op-chip').map((chip) => chip.textContent!.trim())).toEqual(['ראשון', 'רביעי'])
  })

  it('the card buttons call confirm and cancel', () => {
    pending.set(plan(CREATE))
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

  it('not switched on hides the box and the starters', () => {
    expect(q('op-input')).not.toBeNull()
    isUnavailable.set(true)
    fixture.detectChanges()
    expect(q('op-unavailable')).not.toBeNull()
    expect(q('op-input')).toBeNull()
    expect(q('op-starter')).toBeNull()
  })

  it('shows a plan of steps in words', () => {
    pending.set(
      plan({ ...CREATE, fields: { nameHebrew: 'ירקות הגליל', deliveryDays: [0, 3], leadTimeDays: 2 } }, UPDATE, TRASH)
    )
    fixture.detectChanges()
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('לבצע 3 שלבים?')
    const steps = all('op-step')
    expect(steps.length).toBe(3)
    expect(all('op-step-number').map((number) => number.textContent!.trim())).toEqual(['1', '2', '3'])
    const chips = Array.from(steps[0].querySelectorAll('[data-testid="op-chip"]'), (chip) => chip.textContent!.trim())
    expect(chips).toEqual(['ראשון', 'רביעי'])
    expect(steps[0].textContent).toContain('2 ימים')
    expect(steps[1].querySelector('[data-testid="op-step-title"]')!.textContent).toContain('עדכון לקוח')
    expect(all('op-confirm').map((button) => button.textContent!.trim())).toEqual(['אישור'])
  })

  it('one step looks like the single card of plan 1009', () => {
    pending.set(plan(CREATE))
    fixture.detectChanges()
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('להוסיף ספק?')
    expect(q('op-step-number')).toBeNull()
    expect(q('op-step-title')!.textContent!.trim()).toBe('ירקות הגליל')
    expect(all('op-card-row').map((row) => row.querySelector('dt')!.textContent!.trim())).toEqual(['שם', 'טלפון'])
    expect(all('op-card-after').map((value) => value.textContent!.trim())).toEqual(['ירקות הגליל', '0501234567'])
  })

  it('an update shows the old value', () => {
    pending.set(plan(UPDATE))
    fixture.detectChanges()
    expect(q('op-card-before')!.textContent!.trim()).toBe('050')
    expect(q('op-card-before')!.tagName).toBe('S')
    expect(q('op-card-after')!.textContent!.trim()).toBe('052')
  })

  it('a trash step names the item and the 30 days', () => {
    pending.set(plan(TRASH))
    fixture.detectChanges()
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('להעביר ספק לאשפה?')
    expect(q('op-step-title')!.textContent!.trim()).toBe('ירקות הגליל')
    expect(q('op-step-note')!.textContent!.trim()).toBe('אפשר לשחזר מהאשפה במשך 30 יום.')
  })

  it('shows a line per step after the confirm', () => {
    result.set(RESULT)
    fixture.detectChanges()
    const lines = all('op-result-line')
    expect(lines.map((line) => line.getAttribute('data-state'))).toEqual(['ok', 'ok', 'failed', 'skipped'])
    expect(lines.every((line) => line.closest('[role="status"]') !== null)).toBeTrue()
    expect(lines[1].textContent).toContain('עודכן: דנה כהן')
  })

  it('a result line keeps the title of its step', () => {
    result.set(RESULT)
    fixture.detectChanges()
    expect(all('op-result-step').map((title) => title.textContent!.trim())).toEqual([
      '1. הוספת ספק',
      '2. עדכון לקוח',
      '3. הוספת ספק',
      '4. עדכון לקוח'
    ])
  })

  it('undo is on the last done line only', () => {
    result.set(RESULT)
    fixture.detectChanges()
    expect(all('op-undo').length).toBe(1)
    expect(all('op-result-line')[1].contains(q('op-undo'))).toBeTrue()
    q('op-undo')!.click()
    expect(chat.undo).toHaveBeenCalledTimes(1)

    isUndoing.set(true)
    fixture.detectChanges()
    expect(why('op-undo')).toBe('הפעולה רצה כרגע')
    q('op-undo')!.click()
    expect(chat.undo).toHaveBeenCalledTimes(1)

    q('op-undo')!.focus()
    isUndoing.set(false)
    result.set({ ...RESULT, undoIndex: null, undone: true })
    messages.set([{ id: '1', role: 'assistant', text: 'בוטל: דנה כהן', at: 1 }])
    fixture.detectChanges()
    expect(q('op-undo')).toBeNull()
    expect(all('op-result-line').map((line) => line.getAttribute('data-undone'))).toEqual([null, 'true', null, null])
    expect(all('op-result-line')[1].textContent).toContain('בוטל: דנה כהן')
    expect(document.activeElement).toBe(box())
  })

  it('says under the answer that the fallback AI provider gave it', () => {
    messages.set([{ id: 'a', role: 'assistant', text: 'שניים', at: 1 }])
    fixture.detectChanges()
    const note = () => fixture.nativeElement.querySelector('[data-testid="op-fallback-note"]') as HTMLElement | null
    expect(note()).toBeNull()
    fallbackProvider.set('gemini')
    fixture.detectChanges()
    expect(note()?.textContent?.trim()).toBe('ענה ספק הגיבוי (Gemini)')
  })

  it('an action that is off links to its page and keeps the widget open', () => {
    const closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    expect(q('op-link')).toBeNull()
    messages.set([{ id: '1', role: 'assistant', text: 'אני לא שולח הזמנות', at: 1 }])
    links.set([{ label: 'שליחת הזמנה לספק', page: '/suppliers/list' }])
    fixture.detectChanges()
    expect(q('op-link')!.textContent!.trim()).toBe('לעבור לשליחת הזמנה לספק')
    q('op-link')!.click()
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/suppliers/list')
    expect(closed).not.toHaveBeenCalled()
    expect(q('op-widget')).not.toBeNull()
  })

  // The test window has one size: the widget is laid out in an iframe of the wanted size, with the page's styles.
  const longCard = (): OperatorPlan =>
    plan({ ...CREATE, fields: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i}`, 'ערך'])) })
  const longPlan = (): OperatorPlan =>
    plan(
      ...Array.from({ length: 20 }, (_, i) => ({
        ...UPDATE,
        id: `proposal-${i}`,
        fields: { deliveryDays: [0, 3], note: 'x'.repeat(200) },
        before: { deliveryDays: [0] }
      }))
    )
  for (const [title, card, width, height] of [
    ['a long chat with the longest card keeps the box in view', longCard, 360, 640],
    ['a long chat with the longest card keeps the box in view', longCard, 1440, 900],
    ['twenty steps keep the box in view', longPlan, 360, 640],
    ['twenty steps keep the box in view', longPlan, 1440, 900]
  ] as const) {
    it(`${title} at ${width}x${height}`, () => {
      messages.set(Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, role: 'user', text: `שורה ${i}`, at: i })))
      // Plan 1055: many folded jobs with long lines stay inside the scroll area.
      finished.set(Array.from({ length: 20 }, (_, i) => job(`j${i}`, 'saved', 'x'.repeat(200))))
      pending.set(card())
      result.set(RESULT)
      errorKey.set('op_error_generic')
      canRetry.set(true)
      fixture.detectChanges()
      const frame = document.body.appendChild(document.createElement('iframe'))
      try {
        frame.style.cssText = `width: ${width}px; height: ${height}px; border: 0`
        const doc = frame.contentDocument!
        doc.documentElement.dir = 'rtl'
        const style = doc.head.appendChild(doc.createElement('style'))
        style.textContent = Array.from(document.styleSheets)
          .flatMap((sheet) => {
            // A cross-origin sheet (a web font) cannot be read, and its rules are not needed here.
            try {
              return Array.from(sheet.cssRules, (rule) => rule.cssText)
            } catch {
              return []
            }
          })
          .join('\n')
        doc.body.appendChild(fixture.nativeElement)
        const rect = (id: string): DOMRect => q(id)!.getBoundingClientRect()
        const panel = rect('op-widget')
        expect(panel.height).toBeLessThanOrEqual(height * 0.7 + 1)
        expect(panel.top).toBeGreaterThan(0)
        if (width === 360) expect(panel.width).toBe(doc.documentElement.clientWidth)
        else expect(panel.width).toBeLessThan(400)
        expect(rect('op-send').bottom).toBeLessThanOrEqual(panel.bottom)
        expect(rect('op-error').bottom).toBeLessThanOrEqual(rect('op-input').top)
        const scroller = fixture.nativeElement.querySelector('.c-scroll-area') as HTMLElement
        expect(scroller.clientHeight).toBeGreaterThan(100)
        expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
        expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth)
        expect(rect('op-input').bottom).toBeLessThanOrEqual(panel.bottom)
        expect(scroller.getBoundingClientRect().bottom).toBeLessThanOrEqual(rect('op-error').top)
      } finally {
        frame.remove()
      }
    })
  }

  it('new conversation is blocked while the thread is empty', () => {
    expect(why('op-new')).toBe('אין עדיין שיחה להתחיל מחדש')
    q('op-new')!.click()
    expect(chat.clear).not.toHaveBeenCalled()
    messages.set([{ id: '1', role: 'user', text: 'שלום', at: 1 }])
    fixture.detectChanges()
    expect(why('op-new')).toBeNull()
    q('op-new')!.click()
    expect(chat.clear).toHaveBeenCalledTimes(1)
  })

  const job = (id: string, state: OperatorJob['state'], summary: string): OperatorJob => ({
    id,
    state,
    summary,
    lines: [
      { id: `${id}-1`, role: 'user', text: 'זרקתי', at: 1 },
      { id: `${id}-2`, role: 'assistant', text: summary, at: 2 }
    ]
  })

  it('shows one line per finished job and opens its messages on a press (plan 1055)', () => {
    expect(chat.refresh).toHaveBeenCalledTimes(1)
    finished.set([job('a', 'saved', 'בוצע: עגבניות'), job('b', 'cancelled', 'בוטל'), job('c', 'expired', 'ישן')])
    fixture.detectChanges()
    expect(q('op-empty')).toBeNull()
    expect(all('op-job').map((line) => line.getAttribute('data-state'))).toEqual(['saved', 'cancelled', 'expired'])
    expect(all('op-job-line').map((line) => line.textContent!.trim())).toEqual(['בוצע: עגבניות', 'בוטל', 'ישן'])
    expect(all('chat-bubble').length).toBe(0)

    const [first] = all('op-job-line')
    expect(first.getAttribute('aria-expanded')).toBe('false')
    first.click()
    fixture.detectChanges()
    expect(first.getAttribute('aria-expanded')).toBe('true')
    expect(all('chat-bubble').length).toBe(2)
    first.click()
    fixture.detectChanges()
    expect(all('chat-bubble').length).toBe(0)
    expect(why('op-new')).toBeNull()
  })

  it('an expired card has no confirm button and says why (plan 1055)', () => {
    pending.set(plan(CREATE))
    fixture.detectChanges()
    expect(q('op-card-expired')).toBeNull()
    isCardExpired.set(true)
    fixture.detectChanges()
    expect(q('op-confirm')).toBeNull()
    expect(q('op-card-expired')!.textContent!.trim()).toBe('op_card_expired')
    expect(document.activeElement).toBe(box())
    q('op-cancel')!.click()
    expect(chat.cancel).toHaveBeenCalledTimes(1)
  })

  it('draws the undo card of a typed request in the card frame (plan 1055)', () => {
    pending.set(plan({ ...TRASH, action: 'L1', kind: 'special', fields: {} }))
    fixture.detectChanges()
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('op_card_title_undo')
    expect(q('op-step-title')!.textContent!.trim()).toBe('op_step_undo')
    expect(q('op-step-number')).toBeNull()
    q('op-confirm')!.click()
    expect(chat.confirm).toHaveBeenCalledTimes(1)
  })

  const SEND: OperatorProposal = {
    id: 'proposal-send',
    action: 'F7',
    kind: 'special',
    type: 'conversations',
    targetId: 'c1',
    label: 'דנה כהן',
    actionLabel: 'מענה בשיחת אורחים',
    fields: { text: 'שלום\nנתראה' },
    preview: { channel: 'whatsapp', to: 'דנה כהן · +972501234567', text: 'שלום\nנתראה' }
  }
  const textOf = (id: string): string | undefined => all(id)[0]?.textContent?.trim()

  it('shows the recipient and the exact text of a send', () => {
    pending.set(plan(SEND))
    fixture.detectChanges()
    expect(textOf('op-card')).toContain('לבצע: מענה בשיחת אורחים?')
    expect(all('op-step-message').length).toBe(1)
    expect(textOf('op-step-to')).toBe('דנה כהן · +972501234567')
    expect(all('op-step-text')[0].textContent).toBe('שלום\nנתראה')
    expect(getComputedStyle(all('op-step-text')[0]).whiteSpace).toBe('pre-wrap')
    expect(textOf('op-step-note')).toBe('לא ניתן לבטל שליחה.')
    expect(all('op-step-subject').length).toBe(0)
    expect(all('op-confirm').length).toBe(1)
    expect(textOf('op-confirm')).toBe('אישור')

    pending.set(plan({ ...SEND, preview: { channel: 'email', to: 'a@b.co', subject: 'הזמנה', text: 'שלום' } }))
    fixture.detectChanges()
    expect(textOf('op-step-subject')).toBe('הזמנה')
  })

  it('has no undo next to a send', () => {
    result.set({
      lines: [{ id: 'p1', state: 'ok', title: null, name: 'דנה כהן', text: 'נשלח: דנה כהן', isSend: true }],
      undoIndex: null,
      undone: false,
      stoppedAt: null
    })
    fixture.detectChanges()
    expect(all('op-result-line').length).toBe(1)
    expect(all('op-undo').length).toBe(0)
  })
})
