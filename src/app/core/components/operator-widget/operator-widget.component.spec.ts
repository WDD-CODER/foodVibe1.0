import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { AlertTriangle, Bot, LucideAngularModule, Send } from 'lucide-angular'
import { Router } from '@angular/router'
import type { OperatorPlan, OperatorProposal, OperatorTurnResponse } from '@schemas/ai-operator.schema'
import { GeminiService, type GeminiModelSwitch } from '@services/gemini.service'
import { OperatorChatService, type OperatorChatLine, type OperatorResult } from '@services/operator-chat.service'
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
  op_error_generic: 'העוזר לא הצליח לענות. נסו שוב.',
  ai_model_switch_to: 'עבור ל-{model}',
  op_starter_5: 'מה עשית היום?',
  op_plan_title: 'לבצע {count} שלבים?',
  op_card_title_trash: 'להעביר {type} לאשפה?',
  op_step_create: 'הוספת {type}',
  op_step_update: 'עדכון {type}',
  op_step_trash: 'העברת {type} לאשפה',
  op_trash_note: 'אפשר לשחזר מהאשפה במשך 30 יום.',
  op_type_clients: 'לקוח',
  op_field_delivery_days: 'ימי משלוח',
  op_field_lead_time_days: 'זמן אספקה',
  op_day_0: 'ראשון',
  op_day_3: 'רביעי',
  op_unit_days: '{n} ימים',
  op_confirm: 'אישור',
  op_undone: 'בוטל: {name}',
  op_link_go: 'לעבור ל{label}',
  why_busy: 'הפעולה רצה כרגע'
}

const CREATE: OperatorProposal = {
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל', phone: '0501234567' }
}

const planOf = (...steps: OperatorProposal[]): OperatorPlan => ({ planId: 'plan-0001', steps })
const TRASH: OperatorProposal = {
  id: 'proposal-3',
  action: 'C3.trash',
  kind: 'trash',
  type: 'suppliers',
  targetId: 's1',
  label: 'ירקות הגליל',
  fields: {}
}
const PLAN = planOf(
  { ...CREATE, fields: { nameHebrew: 'ירקות הגליל', deliveryDays: [0, 3], leadTimeDays: 2 } },
  {
    id: 'proposal-2',
    action: 'F2',
    kind: 'update',
    type: 'clients',
    targetId: 'c1',
    label: 'דנה כהן',
    fields: { phone: '052' },
    before: { phone: '050' }
  },
  TRASH
)
const RESULT: OperatorResult = {
  lines: (['ok', 'ok', 'failed', 'skipped'] as const).map((state, i) => ({
    id: `proposal-${i}`,
    number: i + 1,
    state,
    name: `שם ${i}`,
    text: `שורה ${i}`
  })),
  undoIndex: 1,
  undone: false,
  stoppedAt: 3,
  undoCard: null
}

describe('OperatorWidgetComponent (plan 1009)', () => {
  let fixture: ComponentFixture<OperatorWidgetComponent>
  const messages = signal<OperatorChatLine[]>([])
  const isSending = signal(false)
  const isConfirming = signal(false)
  const errorKey = signal<string | null>(null)
  const isUnavailable = signal(false)
  const pending = signal<OperatorPlan | null>(null)
  const result = signal<OperatorResult | null>(null)
  const isUndoing = signal(false)
  const links = signal<NonNullable<OperatorTurnResponse['links']>>([])
  const canRetry = signal(false)
  const draft = signal('')
  const modelSwitch = signal<GeminiModelSwitch | null>(null)
  let chat: jasmine.SpyObj<
    Pick<OperatorChatService, 'send' | 'retry' | 'confirm' | 'cancel' | 'clear' | 'setDraft' | 'undo'>
  >
  let acceptModelSwitch: jasmine.Spy

  beforeEach(async () => {
    messages.set([])
    isSending.set(false)
    isConfirming.set(false)
    errorKey.set(null)
    isUnavailable.set(false)
    pending.set(null)
    result.set(null)
    isUndoing.set(false)
    links.set([])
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
      'undo'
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
            isSending,
            isConfirming,
            errorKey,
            isUnavailable,
            pending,
            result,
            isUndoing,
            links,
            canRetry,
            draft
          }
        },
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

  const texts = (id: string): string[] => all(id).map((element) => element.textContent!.trim())
  const show = (plan: OperatorPlan | null): void => {
    pending.set(plan)
    fixture.detectChanges()
  }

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
    pending.set(planOf(CREATE))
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
    pending.set(planOf(CREATE))
    fixture.detectChanges()
    expect(document.activeElement).toBe(q('op-confirm'))
    pending.set(null)
    messages.set([{ id: '1', role: 'assistant', text: 'בוטל', at: 1 }])
    fixture.detectChanges()
    expect(document.activeElement).toBe(box())
  })

  it('shows the card with every value', () => {
    pending.set(planOf(CREATE))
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

    pending.set(
      planOf({
        id: 'proposal-2',
        action: 'C2',
        kind: 'update',
        type: 'suppliers',
        targetId: 's1',
        label: 'א',
        fields: { phone: '052' },
        before: { phone: '050' }
      })
    )
    fixture.detectChanges()
    expect(q('op-card-before')!.textContent!.trim()).toBe('050')
  })

  it('shows a plan of steps in words', () => {
    show(PLAN)
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('לבצע 3 שלבים?')
    expect(all('op-step').length).toBe(3)
    expect(texts('op-step-number')).toEqual(['1', '2', '3'])
    const chips = Array.from(all('op-step')[0].querySelectorAll('[data-testid="op-chip"]'))
    expect(chips.map((chip) => chip.textContent!.trim())).toEqual(['ראשון', 'רביעי'])
    expect(all('op-step')[0].textContent).toContain('2 ימים')
    expect(texts('op-confirm')).toEqual(['אישור'])
  })

  it('one step looks like the single card of plan 1009', () => {
    show(planOf(CREATE))
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('להוסיף ספק?')
    expect(q('op-step-number')).toBeNull()
    expect(texts('op-step-title')).toEqual(['ירקות הגליל'])
    expect(texts('op-card-after')).toEqual(['ירקות הגליל', '0501234567'])
  })

  it('an update shows the old value', () => {
    show(planOf(PLAN.steps[1]))
    expect(texts('op-card-before')).toEqual(['050'])
    expect(texts('op-card-after')).toEqual(['052'])
  })

  it('a trash step names the item and the 30 days', () => {
    show(planOf(TRASH))
    expect(q('op-card')!.querySelector('h3')!.textContent!.trim()).toBe('להעביר ספק לאשפה?')
    expect(q('op-step-title')!.textContent).toContain('ירקות הגליל')
    expect(texts('op-step-note')).toEqual(['אפשר לשחזר מהאשפה במשך 30 יום.'])
  })

  it('shows a line per step after the confirm', () => {
    result.set(RESULT)
    fixture.detectChanges()
    expect(all('op-result-line').map((line) => line.getAttribute('data-state'))).toEqual([
      'ok',
      'ok',
      'failed',
      'skipped'
    ])
    expect(all('op-result-line')[0].closest('[role="status"]')).not.toBeNull()
  })

  it('undo is on the last done line only', () => {
    result.set(RESULT)
    fixture.detectChanges()
    expect(all('op-undo').length).toBe(1)
    expect(all('op-result-line')[1].querySelector('[data-testid="op-undo"]')).not.toBeNull()
    q('op-undo')!.click()
    expect(chat.undo).toHaveBeenCalledTimes(1)

    isUndoing.set(true)
    fixture.detectChanges()
    expect(why('op-undo')).toBe('הפעולה רצה כרגע')
    q('op-undo')!.click()
    expect(chat.undo).toHaveBeenCalledTimes(1)

    result.set({ ...RESULT, undoIndex: null, undone: true })
    fixture.detectChanges()
    expect(all('op-result-line')[1].getAttribute('data-undone')).toBe('true')
    expect(all('op-result-line')[1].textContent).toContain('בוטל: שם 1')
    expect(q('op-undo')).toBeNull()
  })

  it('has five starter questions and the last asks what was done', () => {
    expect(all('op-starter').length).toBe(5)
    all('op-starter')[4].click()
    expect(chat.send).toHaveBeenCalledOnceWith('מה עשית היום?')
  })

  it('a link for an action that is off opens its page and the widget stays', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true)
    const closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    links.set([{ label: 'שליחת הזמנה לספק', page: '/suppliers/list' }])
    fixture.detectChanges()
    expect(texts('op-link')).toEqual(['לעבור לשליחת הזמנה לספק'])
    q('op-link')!.click()
    expect(navigate).toHaveBeenCalledOnceWith('/suppliers/list')
    expect(closed).not.toHaveBeenCalled()
  })

  it('the card buttons call confirm and cancel', () => {
    pending.set(planOf(CREATE))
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

  // The test window has one size: the widget is laid out in an iframe of the wanted size, with the page's styles.
  for (const [width, height] of [
    [360, 640],
    [1440, 900]
  ]) {
    it(`twenty steps keep the box in view at ${width}x${height}`, () => {
      messages.set(Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, role: 'user', text: `שורה ${i}`, at: i })))
      pending.set(planOf(...Array.from({ length: 20 }, (_, i) => ({ ...CREATE, id: `proposal-${i}` }))))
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
})
