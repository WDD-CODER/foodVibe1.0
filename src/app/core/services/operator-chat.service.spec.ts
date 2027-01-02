import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import {
  OPERATOR_CONFIRM_ERRORS,
  operatorConfirmRequestSchema,
  operatorProposalSchema,
  type OperatorPlan,
  type OperatorProposal,
  type OperatorTurnResponse
} from '@schemas/ai-operator.schema'
import { GeminiService } from './gemini.service'
import { MenuEventDataService } from './menu-event-data.service'
import { MetadataRegistryService } from './metadata-registry.service'
import { OperatorChatService } from './operator-chat.service'
import { TranslationService } from './translation.service'
import { UserService } from './user.service'
import { environment } from '../../../environments/environment'

const TURN = `${environment.authApiUrl}/api/v1/ai/operator/turn`
const CONFIRM = `${environment.authApiUrl}/api/v1/ai/operator/confirm`

const UNDO = `${environment.authApiUrl}/api/v1/ai/operator/undo`
const ACTIONS = `${environment.authApiUrl}/api/v1/ai/operator/actions`

const WORDS: Record<string, string> = {
  op_saved_update: 'עודכן: {name}',
  op_step_failed: '{name} — {reason}',
  op_step_skipped: '{name} — לא בוצע',
  op_result_all: 'הכול בוצע ({count}).',
  op_result_stopped: 'נעצרתי בשלב {n} מתוך {total}.',
  op_undone: 'בוטל: {name}',
  op_saved_create: 'נוסף: {name}',
  op_cancelled: 'בוטל. שום דבר לא נשמר.',
  op_saved_sent: 'נשלח: {name}',
  op_photo_default_text: 'תסתכלו על התמונה.'
}

const PROPOSAL: OperatorProposal = {
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל' }
}

const step = (id: string, over: Partial<OperatorProposal> = {}): OperatorProposal => ({ ...PROPOSAL, id, ...over })
const UPDATE = { action: 'F2', kind: 'update', type: 'clients', targetId: 'c1', fields: { phone: '052' } } as const
const PLAN: OperatorPlan = {
  planId: 'plan-0001',
  steps: [
    step('proposal-1'),
    step('proposal-2', { ...UPDATE, label: 'דנה כהן' }),
    step('proposal-3', { label: 'הדגים של משה' }),
    step('proposal-4', { ...UPDATE, targetId: 'c2', label: 'אבי לוי' })
  ]
}
/** What `/confirm` says about the first `count` steps. */
const doneSteps = (count: number) =>
  PLAN.steps.slice(0, count).map(({ id, action, kind, type, label }) => ({ id, action, kind, type, label }))
const STOPPED = { error: 'already_exists', failedStep: 2, done: doneSteps(2) }

describe('OperatorChatService (plan 1007)', () => {
  const user = signal<{ _id: string } | null>({ _id: 'u1' })
  let chat: OperatorChatService
  let gemini: GeminiService
  let http: HttpTestingController

  beforeEach(() => {
    user.set({ _id: 'u1' })
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MetadataRegistryService, useValue: {} },
        { provide: UserService, useValue: { user_: user } },
        { provide: TranslationService, useValue: { translate: (key: string) => WORDS[key] ?? key } }
      ]
    })
    chat = TestBed.inject(OperatorChatService)
    gemini = TestBed.inject(GeminiService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  /** Sends one question and answers it. */
  async function ask(text: string, extra: Partial<OperatorTurnResponse> = {}): Promise<void> {
    const sent = chat.send(text)
    http.expectOne(TURN).flush({ reply: 'כן', steps: [], model: 'm', ...extra })
    await sent
  }

  async function failTurn(run: Promise<void>, status: number, body: object): Promise<void> {
    http.expectOne(TURN).flush(body, { status, statusText: 'error' })
    await run
  }

  /** The lines of every job, the finished ones too. */
  const allLines = () => chat.jobs().flatMap((job) => job.lines)

  const picture = (name = 'a.png', type = 'image/png'): File => new File(['abc'], name, { type })
  const sentImage = { mimeType: 'image/png', base64: btoa('abc') }

  it('names the fallback AI provider under its own answer only (plan 1026)', async () => {
    const sent = chat.send('כמה ספקים יש לי?')
    http.expectOne(TURN).flush({ reply: 'שניים', steps: [], model: 'm', fallbackProvider: 'gemini' })
    await sent
    expect(chat.fallbackProvider()).toBe('gemini')

    await ask('ועוד?')
    expect(chat.fallbackProvider()).toBeNull()

    const again = chat.send('כמה?')
    http.expectOne(TURN).flush({ reply: 'שניים', steps: [], model: 'm', fallbackProvider: 'gemini' })
    await again
    chat.clear()
    expect(chat.fallbackProvider()).toBeNull()
  })

  it('keeps one photo and sends it once', async () => {
    await chat.attach(picture())
    expect(chat.attachment()).toEqual({ name: 'a.png', mimeType: 'image/png' })
    await chat.attach(picture('b.png'))
    expect(chat.attachment()?.name).toBe('b.png')
    const sent = chat.send('מה זה?')
    const req = http.expectOne(TURN)
    expect(req.request.body.image).toEqual(sentImage)
    req.flush({ reply: 'כן', steps: [], model: 'm' })
    await sent
    expect(chat.attachment()).toBeNull()

    const next = chat.send('ועוד?')
    const second = http.expectOne(TURN)
    expect('image' in second.request.body).toBeFalse()
    second.flush({ reply: 'כן', steps: [], model: 'm' })
    await next
  })

  it('retry sends the same photo again', async () => {
    await chat.attach(picture())
    await failTurn(chat.send('מה זה?'), 500, { error: 'Server error' })
    expect(chat.attachment()).not.toBeNull()
    const again = chat.retry()
    const req = http.expectOne(TURN)
    expect(req.request.body.image).toEqual(sentImage)
    req.flush({ reply: 'כן', steps: [], model: 'm' })
    await again
    expect(chat.attachment()).toBeNull()
  })

  it('sends a default text when the box is empty', async () => {
    await chat.attach(picture())
    const sent = chat.send('')
    const req = http.expectOne(TURN)
    expect(req.request.body.messages).toEqual([{ role: 'user', text: 'תסתכלו על התמונה.' }])
    req.flush({ reply: 'כן', steps: [], model: 'm' })
    await sent
  })

  it('shows why a photo was refused', async () => {
    await chat.attach(picture('a.gif', 'image/gif'))
    expect(chat.errorKey()).toBe('op_attach_err_type')
    expect(chat.attachment()).toBeNull()

    const encode = spyOn(gemini, 'encodeOperatorImage')
    encode.and.rejectWith(new Error('image_too_large'))
    await chat.attach(picture())
    expect(chat.errorKey()).toBe('op_attach_err_size')
    encode.and.rejectWith(new ProgressEvent('error'))
    await chat.attach(picture())
    expect(chat.errorKey()).toBe('op_attach_err_read')
    expect(chat.attachment()).toBeNull()

    encode.and.resolveTo({ mimeType: 'image/png', base64: 'QUJD' })
    await chat.attach(picture())
    expect(chat.errorKey()).toBeNull()
  })

  it('a new conversation drops the photo', async () => {
    await chat.attach(picture())
    chat.clear()
    expect(chat.attachment()).toBeNull()
    await chat.send('')
    http.expectNone(TURN)
  })

  it('reports a send', async () => {
    const send = step('proposal-send', {
      action: 'C5',
      kind: 'special',
      type: 'purchaseOrders',
      targetId: 'po1',
      fields: {},
      preview: { channel: 'email', to: 'a@b.co', subject: 's', text: 't' }
    })
    const failures = [
      'not_sent',
      'no_recipient',
      'too_soon',
      'send_failed',
      'window_closed',
      'do_not_contact',
      'not_live',
      'conflict'
    ]
    for (const error of failures) {
      await ask('שלח', { proposal: send })
      const refused = chat.confirm()
      http.expectOne(CONFIRM).flush({ error, failedStep: 0, done: [] }, { status: 409, statusText: 'error' })
      await refused
      expect(chat.errorKey()).toBe(`op_err_${error}`)
      expect(chat.pending()).not.toBeNull()
    }
    const confirmed = chat.confirm()
    const { id, action, kind, type, label } = send
    http.expectOne(CONFIRM).flush({ ok: true, planId: id, steps: [{ id, action, kind, type, label }] })
    await confirmed
    expect(allLines().at(-1)?.text).toBe('נשלח: ירקות הגליל')
    expect(chat.result()?.undoIndex).toBeNull()
  })

  it('links to the page of what it recorded, once per page', async () => {
    const waste = { action: 'D1', kind: 'special', type: 'wasteEntries', label: 'עגבניות שרי' } as const
    const steps = [
      step('w-1', {
        ...waste,
        targetId: 'p1',
        fields: { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' }
      }),
      step('w-2', {
        ...waste,
        targetId: 'p2',
        fields: { kind: 'product', quantity: 1, unit: 'kg', reason: 'spoiled' }
      }),
      step('w-3', {
        action: 'E3',
        kind: 'special',
        type: 'menuEvents',
        targetId: 'e1',
        label: 'יום הולדת',
        fields: { stage: 'deposit_paid' }
      })
    ]
    const wastePage = { label: 'waste_title', page: '/inventory/waste' }
    await ask('זרקתי', { plan: { planId: 'plan-0009', steps } })
    expect(chat.links()).toEqual([])
    const saved = chat.confirm()
    http.expectOne(CONFIRM).flush({ ok: true, steps: steps.map((one) => ({ id: one.id, label: one.label })) })
    await saved
    expect(chat.links()).toEqual([wastePage, { label: 'menu_library', page: '/menu-library' }])

    // The stage move failed: only the page of what was done.
    await ask('שוב', { plan: { planId: 'plan-0010', steps } })
    expect(chat.links()).toEqual([])
    const stopped = chat.confirm()
    http.expectOne(CONFIRM).flush(
      {
        error: 'changed_since',
        failedStep: 2,
        done: steps.slice(0, 2).map((one) => ({ id: one.id, label: one.label }))
      },
      { status: 409, statusText: 'error' }
    )
    await stopped
    expect(chat.links()).toEqual([wastePage])
  })

  it('a stage move refreshes the event in the list on this screen', async () => {
    const refresh = spyOn(TestBed.inject(MenuEventDataService), 'onRemoteChange')
    const move = step('m-1', {
      action: 'E3',
      kind: 'special',
      type: 'menuEvents',
      targetId: 'e1',
      label: 'יום הולדת',
      fields: { stage: 'deposit_paid' }
    })
    const plan = { planId: 'plan-0011', steps: [move] }
    await ask('תעביר', { plan })
    const refused = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'unavailable', failedStep: 1 }, { status: 502, statusText: 'error' })
    await refused
    expect(refresh).not.toHaveBeenCalled()

    const saved = chat.confirm()
    http.expectOne(CONFIRM).flush({ ok: true, steps: [{ id: 'm-1', label: 'יום הולדת' }] })
    await saved
    expect(refresh).toHaveBeenCalledOnceWith(['e1'], 'update')
  })

  it('sends the history and shows the reply', async () => {
    const sent = chat.send('יש לי עגבניות?')
    const req = http.expectOne(TURN)
    expect(req.request.body).toEqual({
      messages: [{ role: 'user', text: 'יש לי עגבניות?' }],
      turnId: jasmine.any(String)
    })
    req.flush({ reply: 'כן, יש עגבנייה אחת', steps: [], model: 'm' })
    await sent
    expect(chat.messages().map((m) => [m.role, m.text])).toEqual([
      ['user', 'יש לי עגבניות?'],
      ['assistant', 'כן, יש עגבנייה אחת']
    ])
    expect(chat.isSending()).toBeFalse()
  })

  it('keeps at most 12 messages of the open job and starts with a user line', async () => {
    for (let i = 0; i < 8; i++) await ask(`q${i}`)
    expect(chat.messages().length).toBe(16)
    const sent = chat.send('last')
    const req = http.expectOne(TURN)
    const messages = req.request.body.messages
    expect(messages.length).toBeLessThanOrEqual(12)
    expect(messages[0].role).toBe('user')
    expect(messages[messages.length - 1]).toEqual({ role: 'user', text: 'last' })
    req.flush({ reply: 'כן', steps: [], model: 'm' })
    await sent
  })

  it('sends the model the user switched to', async () => {
    await failTurn(chat.send('שאלה'), 429, { error: 'model_exhausted', model: 'a', nextModel: 'b' })
    gemini.acceptModelSwitch()
    const again = chat.retry()
    const req = http.expectOne(TURN)
    expect(req.request.body.model).toBe('b')
    req.flush({ reply: 'כן', steps: [], model: 'b' })
    await again
  })

  it('a failed turn keeps the question and retry sends it once', async () => {
    await failTurn(chat.send('שאלה'), 500, { error: 'Server error' })
    expect(chat.errorKey()).toBe('op_error_generic')
    expect(chat.canRetry()).toBeTrue()
    const again = chat.retry()
    const req = http.expectOne(TURN)
    expect(req.request.body).toEqual({ messages: [{ role: 'user', text: 'שאלה' }], turnId: jasmine.any(String) })
    req.flush({ reply: 'כן', steps: [], model: 'm' })
    await again
    expect(chat.messages().filter((m) => m.role === 'user').length).toBe(1)
    expect(chat.errorKey()).toBeNull()
  })

  it('answers 404 as not switched on', async () => {
    await failTurn(chat.send('שאלה'), 404, { error: 'Not found' })
    expect(chat.isUnavailable()).toBeTrue()
    expect(chat.errorKey()).toBe('op_error_unavailable')
  })

  it('offers the model switch', async () => {
    await failTurn(chat.send('שאלה'), 429, { error: 'model_exhausted', model: 'a', nextModel: 'b' })
    expect(chat.errorKey()).toBe('ai_model_exhausted_prompt')
    expect(gemini.modelSwitch()).toEqual({ from: 'a', to: 'b' })
  })

  it('answers a depleted AI account with its own line', async () => {
    const cases: [object, string][] = [
      [{ code: 'ai_error', geminiStatus: 402 }, 'op_error_ai_unavailable'],
      [{ code: 'ai_error' }, 'op_error_busy'],
      [{ code: 'ai_error', geminiStatus: 503 }, 'op_error_busy']
    ]
    for (const [body, key] of cases) {
      await failTurn(chat.send('שאלה'), 502, body)
      expect(chat.errorKey()).toBe(key)
      expect(chat.canRetry()).toBeTrue()
    }
  })

  it('keeps the typed draft until it is sent', async () => {
    chat.setDraft('יש לי')
    expect(chat.draft()).toBe('יש לי')
    await ask('יש לי עגבניות?')
    expect(chat.draft()).toBe('')
    chat.setDraft('עוד')
    chat.clear()
    expect(chat.draft()).toBe('')
  })

  it('a proposal waits for the card', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    expect(chat.pending()?.steps).toEqual([PROPOSAL])
    http.expectNone(CONFIRM)
  })

  it('confirm writes once', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const first = chat.confirm()
    const second = chat.confirm()
    const req = http.expectOne(CONFIRM)
    expect(req.request.body).toEqual({ plan: { planId: 'proposal-1', steps: [PROPOSAL] } })
    expect(operatorConfirmRequestSchema.safeParse(req.request.body).success).toBeTrue()
    req.flush({
      ok: true,
      planId: 'plan-0001',
      steps: [
        { id: 'proposal-1', action: 'C1', kind: 'create', type: 'suppliers', targetId: 's1', label: 'ירקות הגליל' }
      ]
    })
    await Promise.all([first, second])
    expect(chat.pending()).toBeNull()
    const last = allLines()[allLines().length - 1]
    expect([last.role, last.text]).toEqual(['assistant', 'נוסף: ירקות הגליל'])
  })

  it('cancel writes nothing', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    chat.cancel()
    http.expectNone(CONFIRM)
    expect(chat.pending()).toBeNull()
    const last = allLines()[allLines().length - 1]
    expect([last.role, last.text]).toEqual(['assistant', 'בוטל. שום דבר לא נשמר.'])
  })

  it('a new question drops the card', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const sent = chat.send('ומה עוד?')
    expect(chat.pending()).toBeNull()
    http.expectOne(TURN).flush({ reply: 'כן', steps: [], model: 'm' })
    await sent
  })

  it("confirm shows the server's refusal", async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const refused = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'forbidden' }, { status: 403, statusText: 'error' })
    await refused
    expect(chat.errorKey()).toBe('op_err_forbidden')
    expect(chat.pending()?.steps).toEqual([PROPOSAL])

    const stale = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'changed_since' }, { status: 409, statusText: 'error' })
    await stale
    expect(chat.errorKey()).toBe('op_err_changed_since')
    expect(chat.pending()).toBeNull()
  })

  it('a refusal with no line of its own never shows its key, and a used card goes', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const off = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'action_off' }, { status: 403, statusText: 'error' })
    await off
    expect(chat.errorKey()).toBe('op_err_invalid')
    expect(chat.pending()?.steps).toEqual([PROPOSAL])

    const usedUp = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'already_used' }, { status: 409, statusText: 'error' })
    await usedUp
    expect(chat.errorKey()).toBe('op_err_invalid')
    expect(chat.pending()).toBeNull()
  })

  /** Asks for a plan and confirms it; the answer is `/confirm`'s. */
  async function confirmPlan(body: object, status = 200): Promise<void> {
    await ask('תעשה הכול', { plan: PLAN })
    const run = chat.confirm()
    http.expectOne(CONFIRM).flush(body, { status, statusText: status === 200 ? 'OK' : 'error' })
    await run
  }
  const lastLine = (): string => allLines()[allLines().length - 1].text

  it('a new account starts with an empty chat', async () => {
    for (const next of [{ _id: 'u2' }, null]) {
      user.set({ _id: 'u1' })
      TestBed.flushEffects()
      await ask('שאלה', { plan: PLAN })
      const confirming = chat.confirm()
      const late = chat.send('עוד שאלה')
      chat.setDraft('טיוטה')
      const [turn, confirm] = [http.expectOne(TURN), http.expectOne(CONFIRM)]
      expect(chat.isConfirming()).toBeTrue()
      user.set(next)
      TestBed.flushEffects()
      const isEmpty = (): void => {
        expect(chat.messages()).toEqual([])
        expect(chat.pending()).toBeNull()
        expect(chat.result()).toBeNull()
        expect(chat.draft()).toBe('')
        expect(chat.isConfirming()).toBeFalse()
      }
      isEmpty()
      turn.flush({ reply: 'סוד', steps: [], model: 'm', plan: PLAN })
      confirm.flush({ ok: true, planId: PLAN.planId, steps: doneSteps(4) })
      await Promise.all([late, confirming])
      isEmpty()
    }
  })

  it('the same account keeps its chat when its details change', async () => {
    await ask('שאלה')
    user.set({ _id: 'u1' })
    TestBed.flushEffects()
    expect(chat.messages().length).toBe(2)
  })

  it('a plan waits for the card', async () => {
    const plan = { ...PLAN, steps: PLAN.steps.slice(0, 3) }
    await ask('תעשה הכול', { plan })
    expect(chat.pending()).toEqual(plan)
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    expect(chat.pending()?.steps).toEqual([PROPOSAL])
    http.expectNone(CONFIRM)
  })

  it('confirm sends the whole plan once', async () => {
    await ask('תעשה הכול', { plan: PLAN })
    const first = chat.confirm()
    const second = chat.confirm()
    expect(chat.isConfirming()).toBeTrue()
    const req = http.expectOne(CONFIRM)
    expect(req.request.body).toEqual({ plan: PLAN })
    req.flush({ ok: true, planId: PLAN.planId, steps: doneSteps(4) })
    await Promise.all([first, second])
    expect(chat.isConfirming()).toBeFalse()
  })

  it('reports each step after the confirm', async () => {
    await confirmPlan(STOPPED, 409)
    expect(chat.result()?.lines.map((line) => line.state)).toEqual(['ok', 'ok', 'failed', 'skipped'])
    expect(chat.result()?.stoppedAt).toBe(3)
    expect(chat.pending()).toBeNull()
    expect(chat.errorKey()).toBeNull()
    expect(allLines().filter((m) => m.role === 'assistant').length).toBe(2)
    expect(lastLine()).toBe('נעצרתי בשלב 3 מתוך 4.')

    await confirmPlan({ ok: true, planId: PLAN.planId, steps: doneSteps(4) })
    expect(chat.result()?.stoppedAt).toBeNull()
    expect(lastLine()).toBe('הכול בוצע (4).')
  })

  it('undo sits on the last done line only', async () => {
    await confirmPlan(STOPPED, 409)
    expect(chat.result()?.undoIndex).toBe(1)
    await confirmPlan({ error: 'forbidden', failedStep: 0, done: [] }, 403)
    expect(chat.result()?.lines[0].state).toBe('failed')
    expect(chat.result()?.undoIndex).toBeNull()
  })

  it('undo calls the route once and marks the line', async () => {
    await confirmPlan(STOPPED, 409)
    const first = chat.undo()
    const second = chat.undo()
    expect(chat.isUndoing()).toBeTrue()
    const req = http.expectOne(UNDO)
    expect(req.request.body).toEqual({ stepId: 'proposal-2' })
    req.flush({ ok: true, undone: { kind: 'update', type: 'clients', targetId: 'c1', label: 'דנה כהן' } })
    await Promise.all([first, second])
    expect(chat.result()?.undone).toBeTrue()
    expect(chat.result()?.undoIndex).toBeNull()
    expect(chat.isUndoing()).toBeFalse()
    expect(lastLine()).toBe('בוטל: דנה כהן')
  })

  it("undo shows the server's refusal", async () => {
    await confirmPlan(STOPPED, 409)
    const cases: [number, object, string, number | null][] = [
      [409, { error: 'changed_since' }, 'op_undo_err_changed_since', 1],
      [502, { error: 'unavailable' }, 'op_undo_err_unavailable', 1],
      [500, {}, 'op_undo_err_unavailable', 1],
      [404, { error: 'nothing_to_undo' }, 'op_undo_err_nothing_to_undo', null]
    ]
    for (const [status, body, key, undoIndex] of cases) {
      const run = chat.undo()
      http.expectOne(UNDO).flush(body, { status, statusText: 'error' })
      await run
      expect(chat.errorKey()).toBe(key)
      expect(chat.result()?.undoIndex).toBe(undoIndex)
      expect(chat.result()?.undone).toBeFalse()
    }
  })

  it('a new conversation drops the plan and the result', async () => {
    await confirmPlan(STOPPED, 409)
    await ask('ועוד', { plan: PLAN, links: [{ label: 'קבלת סחורה', page: '/inventory' }] })
    expect(chat.pending()).not.toBeNull()
    // The result of the finished job folded away with the new message (plan 1055).
    expect(chat.result()).toBeNull()
    chat.clear()
    expect(chat.pending()).toBeNull()
    expect(chat.result()).toBeNull()
    expect(chat.links()).toEqual([])
  })

  it('keeps the links of the last answer only', async () => {
    const links = [{ label: 'שליחת הזמנה לספק', page: '/suppliers/list' }]
    await ask('תשלח הזמנה', { links })
    expect(chat.links()).toEqual(links)
    await ask('תודה')
    expect(chat.links()).toEqual([])
  })

  it('answers a spending-cap 429 with its own line', async () => {
    const cases: [object, string][] = [
      [{ code: 'ai_error', geminiStatus: 429, spendCap: true }, 'op_error_ai_unavailable'],
      [{ code: 'ai_error', geminiStatus: 429 }, 'op_error_busy'],
      [{ code: 'ai_error', geminiStatus: 402 }, 'op_error_ai_unavailable']
    ]
    for (const [body, key] of cases) {
      await failTurn(chat.send('שאלה'), 502, body)
      expect(chat.errorKey()).toBe(key)
      expect(chat.canRetry()).toBeTrue()
    }
  })

  /** Saves the waiting card of one change. */
  async function save(proposal: OperatorProposal = PROPOSAL): Promise<void> {
    await ask('תוסיף ספק', { proposal })
    const saved = chat.confirm()
    const { id, action, kind, type, label } = proposal
    http.expectOne(CONFIRM).flush({ ok: true, planId: id, steps: [{ id, action, kind, type, label }] })
    await saved
  }

  /** Sends a line and gives back what the server got. */
  async function sentBy(line: string): Promise<{ messages: { text: string }[]; lastStepId?: string; page?: unknown }> {
    const sent = chat.send(line)
    const req = http.expectOne(TURN)
    req.flush({ reply: 'כן', steps: [], model: 'm' })
    await sent
    return req.request.body
  }

  const states = (): string[] => chat.jobs().map((job) => job.state)

  /** The page the member is looking at when he sends. */
  async function sentFrom(url: string): Promise<unknown> {
    // One spy per test: a second call only changes what it answers.
    const router = TestBed.inject(Router)
    const own = Object.getOwnPropertyDescriptor(router, 'url')
    Object.defineProperty(router, 'url', { configurable: true, get: () => url })
    const body = await sentBy('כמה יש ממנו?')
    if (own) Object.defineProperty(router, 'url', own)
    else Reflect.deleteProperty(router, 'url')
    return body.page
  }

  it('names the item open on the screen, without the query of the address (plan 1056)', async () => {
    expect(await sentFrom('/inventory/edit/prod-1?from=list#top')).toEqual({ route: 'product', id: 'prod-1' })
  })

  it('names each page of the closed list (plan 1056)', async () => {
    const pages: [string, string][] = [
      ['/inventory/price-history/p1', 'product'],
      ['/suppliers/edit/s1', 'supplier'],
      ['/clients/c1', 'client'],
      ['/recipe-builder/r1', 'recipe'],
      ['/cook/r1', 'recipe'],
      ['/menu-intelligence/e1', 'event'],
      ['/receiving/o1', 'order']
    ]
    for (const [url, route] of pages) {
      expect(await sentFrom(url)).toEqual({ route, id: url.split('/').pop() })
    }
  })

  it('sends nothing from a page that is not in the list (plan 1056)', async () => {
    for (const url of ['/dashboard', '/inventory/list', '/settings', '/clients', '/trash/x1']) {
      expect(await sentFrom(url)).toBeUndefined()
    }
  })

  it('starts a new job after a save, and names the saved card in every turn of it (plan 1055)', async () => {
    await save()
    expect(chat.jobs()[0]).toEqual(jasmine.objectContaining({ state: 'saved', summary: 'נוסף: ירקות הגליל' }))
    expect(chat.messages()).toEqual([])

    const first = await sentBy('לא, 3 קילו')
    expect(first.messages).toEqual([jasmine.objectContaining({ text: 'לא, 3 קילו' })])
    expect(first.lastStepId).toBe('proposal-1')
    expect(chat.result()).toBeNull()
    expect((await sentBy('ועוד')).lastStepId).toBe('proposal-1')
  })

  it('starts a new job after a cancel, with no saved card (plan 1055)', async () => {
    await save()
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    chat.cancel()
    expect(states()).toEqual(['saved', 'cancelled'])
    const next = await sentBy('משהו אחר')
    expect(next.messages.length).toBe(1)
    expect(next.lastStepId).toBeUndefined()
  })

  it('a job goes stale after ten idle minutes (plan 1055)', async () => {
    const at = Date.now()
    const now = spyOn(Date, 'now').and.returnValue(at)
    await ask('כמה ספקים יש לי?')
    now.and.returnValue(at + 9 * 60 * 1000)
    expect((await sentBy('ועוד?')).messages.length).toBe(3)
    now.and.returnValue(at + 20 * 60 * 1000)
    expect((await sentBy('שאלה חדשה')).messages.length).toBe(1)
    expect(chat.jobs()[0]).toEqual(jasmine.objectContaining({ state: 'answered', summary: 'כמה ספקים יש לי?' }))
  })

  it('closing and opening keeps a job, and opening late closes it (plan 1055)', async () => {
    const at = Date.now()
    const now = spyOn(Date, 'now').and.returnValue(at)
    await ask('כמה ספקים יש לי?')
    chat.refresh()
    expect((await sentBy('ועוד?')).messages.length).toBe(3)
    now.and.returnValue(at + 11 * 60 * 1000)
    chat.refresh()
    expect(states()).toEqual(['answered'])
    expect(chat.messages()).toEqual([])
  })

  it('a card expires by its timer, writes nothing and ends its job (plan 1055)', async () => {
    jasmine.clock().install()
    jasmine.clock().mockDate(new Date())
    try {
      await ask('תוסיף ספק', { proposal: PROPOSAL })
      expect(chat.isCardExpired()).toBeFalse()
      jasmine.clock().tick(10 * 60 * 1000 + 1)
      expect(chat.isCardExpired()).toBeTrue()
      await chat.confirm()
      http.expectNone(CONFIRM)
      expect((await sentBy('שוב')).messages.length).toBe(1)
      expect(states()).toEqual(['expired', 'open'])
    } finally {
      jasmine.clock().uninstall()
    }
  })

  it('a card the server calls expired ends its job (plan 1055)', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const refused = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'expired', done: [] }, { status: 409, statusText: 'error' })
    await refused
    expect(chat.errorKey()).toBe('op_err_expired')
    expect(chat.pending()).toBeNull()
    expect(states()).toEqual(['expired'])
  })

  const UNDO_CARD = step('undo-card-1', {
    action: 'L1',
    kind: 'special',
    type: 'wasteEntries',
    targetId: 'w1',
    label: 'עגבניות',
    fields: {}
  })

  it('confirms the undo card of a typed request through the undo route (plan 1055)', async () => {
    await ask('תבטל', { undo: UNDO_CARD })
    expect(chat.pending()?.steps).toEqual([UNDO_CARD])
    const run = chat.confirm()
    const req = http.expectOne(UNDO)
    expect(req.request.body).toEqual({ proposal: UNDO_CARD })
    req.flush({ ok: true, undone: { kind: 'special', type: 'wasteEntries', targetId: 'w1', label: 'עגבניות' } })
    await run
    expect(chat.pending()).toBeNull()
    expect(chat.jobs()[0]).toEqual(jasmine.objectContaining({ state: 'saved', summary: 'בוטל: עגבניות' }))
    expect((await sentBy('עוד')).lastStepId).toBeUndefined()
  })

  it('a cancelled undo card writes nothing, and a refused one says why (plan 1055)', async () => {
    await ask('תבטל', { undo: UNDO_CARD })
    chat.cancel()
    http.expectNone(UNDO)
    expect(states()).toEqual(['cancelled'])

    await ask('תבטל', { undo: UNDO_CARD })
    const run = chat.confirm()
    http.expectOne(UNDO).flush({ error: 'changed_since' }, { status: 409, statusText: 'error' })
    await run
    expect(chat.errorKey()).toBe('op_undo_err_changed_since')
    expect(chat.pending()).toBeNull()
  })

  it('offers the undo of a waste entry, not of the cancelling of one (plan 1055)', async () => {
    const waste = step('waste-new-1', {
      action: 'D1',
      kind: 'special',
      type: 'wasteEntries',
      targetId: 'p1',
      fields: { kind: 'product', quantity: 3, unit: 'kg', reason: 'spoiled' }
    })
    await save(waste)
    expect(chat.result()?.undoIndex).toBe(0)
    await save(step('waste-gone-1', { ...waste, action: 'D1.void', fields: {} }))
    expect(chat.result()?.undoIndex).toBeNull()
  })

  it('the proposal contract holds', () => {
    const create = {
      id: 'proposal-1',
      action: 'C1',
      kind: 'create',
      type: 'suppliers',
      label: 'א',
      fields: { nameHebrew: 'א' }
    }
    const { fields: _fields, ...noFields } = create
    const many = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`f${i}`, 'x']))
    const deep = [[[[[['x']]]]]]
    for (const good of [
      create,
      { ...create, fields: { deliveryDays: [0, 3], minOrderMov: 150, rows: [{ a: [{ b: 1 }] }] } },
      { ...create, kind: 'trash', targetId: 's1', fields: {} }
    ]) {
      expect(operatorProposalSchema.safeParse(good).success).toBeTrue()
    }
    for (const bad of [
      { ...create, kind: 'update' },
      { ...create, targetId: 's1' },
      { ...create, kind: 'trash', targetId: 's1' },
      { ...create, id: 'short' },
      noFields,
      { ...create, fields: many },
      { ...create, fields: { nameHebrew: 'x'.repeat(2001) } },
      { ...create, fields: { list: Array.from({ length: 5 }, () => 'x'.repeat(1900)) } },
      { ...create, fields: { list: deep } }
    ]) {
      expect(operatorProposalSchema.safeParse(bad).success).toBeFalse()
    }
    expect([...OPERATOR_CONFIRM_ERRORS]).toEqual([
      'module_off',
      'forbidden',
      'not_found',
      'changed_since',
      'already_exists',
      'invalid',
      'unavailable',
      'action_off',
      'money_forbidden',
      'missing_fields',
      'unknown_key',
      'unknown_link',
      'already_used',
      'in_use',
      'not_restorable',
      'conflict',
      'not_sent',
      'no_recipient',
      'too_soon',
      'send_failed',
      'window_closed',
      'do_not_contact',
      'not_live',
      'unit_not_convertible',
      'expired'
    ])
    expect(operatorConfirmRequestSchema.safeParse({ proposal: create }).success).toBeTrue()
    expect(operatorConfirmRequestSchema.safeParse({ proposal: create, extra: 1 }).success).toBeFalse()
    const steps = (count: number) => Array.from({ length: count }, (_, i) => ({ ...create, id: `proposal-${i}` }))
    const planOf = (list: object[]) =>
      operatorConfirmRequestSchema.safeParse({ plan: { planId: 'plan-0001', steps: list } })
    expect(planOf(steps(20)).success).toBeTrue()
    expect(planOf(steps(21)).success).toBeFalse()
    expect(planOf([create, create]).success).toBeFalse()
    expect(planOf([]).success).toBeFalse()
  })

  describe('plan 1059', () => {
    const WASTE: OperatorProposal = {
      id: 'proposal-w',
      action: 'D1',
      kind: 'special',
      type: 'wasteEntries',
      targetId: 'p1',
      label: 'חזה עוף',
      fields: { kind: 'product', quantity: 12, unit: 'kg', reason: 'spoiled', eventId: 'e1' },
      share: { percent: 40, base: 30, unit: 'kg', source: 'received' },
      shareNote: '40% מתוך 30',
      editable: {
        quantity: { kind: 'number', min: Number.MIN_VALUE },
        unit: { kind: 'choice', options: ['kg', 'gram'] }
      }
    }

    it('keeps the steps of the running turn only, one line for the same step twice', async () => {
      const sent = chat.send('כמה זרקנו?')
      const req = http.expectOne(TURN)
      const turnId: string = req.request.body.turnId
      expect(chat.steps()).toEqual([])
      chat.addStep({ type: 'operator-step', turnId: 'another-turn', step: 'item' })
      for (const step of ['event', 'item', 'item', 'card'] as const) {
        chat.addStep({ type: 'operator-step', turnId, step })
      }
      expect(chat.steps()).toEqual(['event', 'item', 'card'])
      req.flush({ reply: 'כן', steps: [], model: 'm' })
      await sent
      chat.addStep({ type: 'operator-step', turnId, step: 'stock' })
      expect(chat.steps()).toEqual([])
    })

    it('confirms the card as it stands: a changed amount goes, and the percent with it', async () => {
      await ask('40 אחוז', { plan: { planId: 'plan-0001', steps: [WASTE] } })
      chat.edit('proposal-w', 'quantity', '10')
      const done = chat.confirm()
      const req = http.expectOne(CONFIRM)
      const [step] = req.request.body.plan.steps
      expect(step.fields).toEqual({ ...WASTE.fields, quantity: 10 })
      expect('share' in step).toBeFalse()
      expect('shareNote' in step).toBeFalse()
      expect(operatorConfirmRequestSchema.safeParse(req.request.body).success).toBeTrue()
      req.flush({ ok: true, planId: 'plan-0001', steps: [] })
      await done
    })

    it('does not confirm an empty amount', async () => {
      await ask('פחת', { plan: { planId: 'plan-0001', steps: [WASTE] } })
      chat.edit('proposal-w', 'quantity', '')
      await chat.confirm()
      http.expectNone(CONFIRM)
      expect(chat.pending()).not.toBeNull()
    })

    it('a refusal keeps the card and what was typed, and marks the field until it is typed again', async () => {
      await ask('פחת', { plan: { planId: 'plan-0001', steps: [WASTE] } })
      chat.edit('proposal-w', 'unit', 'gram')
      const done = chat.confirm()
      http
        .expectOne(CONFIRM)
        .flush(
          { error: 'unit_not_convertible', failedStep: 0, done: [], field: 'unit' },
          { status: 400, statusText: 'x' }
        )
      await done
      expect(chat.refusedField()).toEqual({ stepId: 'proposal-w', field: 'unit' })
      expect(chat.edits()['proposal-w']).toEqual({ unit: 'gram' })
      expect(chat.errorKey()).toBe('op_err_unit_not_convertible')
      chat.edit('proposal-w', 'unit', 'kg')
      expect(chat.refusedField()).toBeNull()
      expect(chat.errorKey()).toBeNull()
    })

    it('holds the answer buttons until the next message', async () => {
      await ask('מהאירוע', { choices: [{ label: 'חתונה', detail: 'לוי · 19:00', text: 'חתונה' }] })
      expect(chat.choices().length).toBe(1)
      await ask('חתונה')
      expect(chat.choices()).toEqual([])
    })
  })
})

describe('OperatorChatService: the recent actions (plan 1058)', () => {
  let chat: OperatorChatService
  let http: HttpTestingController
  const item = {
    stepId: 'proposal-1',
    at: 1,
    kind: 'create',
    type: 'suppliers',
    label: 'ספק',
    undone: false,
    canUndo: true
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MetadataRegistryService, useValue: {} },
        { provide: UserService, useValue: { user_: signal({ _id: 'u1' }) } },
        { provide: TranslationService, useValue: { translate: (key: string) => WORDS[key] ?? key } }
      ]
    })
    chat = TestBed.inject(OperatorChatService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('reads the list and says when it could not', async () => {
    const first = chat.loadRecent()
    expect(chat.isRecentLoading()).toBeTrue()
    http.expectOne(ACTIONS).flush({ items: [item] })
    await first
    expect(chat.recent()!.map((row) => row.stepId)).toEqual(['proposal-1'])
    expect(chat.isRecentLoading()).toBeFalse()

    const second = chat.loadRecent()
    http.expectOne(ACTIONS).flush({ error: 'unavailable' }, { status: 503, statusText: 'down' })
    await second
    expect(chat.isRecentFailed()).toBeTrue()
  })

  it('undo from the list marks the line of the job that saved it', async () => {
    const asked = chat.send('תוסיף ספק')
    http
      .expectOne(TURN)
      .flush({ reply: 'לאשר?', steps: [], model: 'm', plan: { planId: 'plan-0001', steps: [PROPOSAL] } })
    await asked
    const saved = chat.confirm()
    http.expectOne(CONFIRM).flush({
      ok: true,
      planId: 'plan-0001',
      steps: [{ id: 'proposal-1', action: 'C1', kind: 'create', type: 'suppliers', label: PROPOSAL.label }]
    })
    await saved
    const job = chat.resultJobId()
    expect(job).toBeTruthy()
    const before = chat.changes()

    const undone = chat.undo({ stepId: 'proposal-1', label: PROPOSAL.label })
    http.expectOne(UNDO).flush({ ok: true, undone: { kind: 'trash', type: 'suppliers', targetId: 's', label: 'x' } })
    await undone

    const [line] = chat.jobs()
    expect(line.id).toBe(job!)
    expect(line.state).toBe('cancelled')
    expect(line.summary).toBe(`בוטל: ${PROPOSAL.label}`)
    expect(chat.result()!.undone).toBeTrue()
    expect(chat.result()!.undoIndex).toBeNull()
    expect(chat.changes()).toBe(before + 1)
  })

  it('an undone row offers no second undo while the list is read again', async () => {
    const first = chat.loadRecent()
    http.expectOne(ACTIONS).flush({ items: [item, { ...item, stepId: 'proposal-0', canUndo: false }] })
    await first
    const undone = chat.undo({ stepId: 'proposal-1', label: 'ספק' })
    http.expectOne(UNDO).flush({ ok: true, undone: { kind: 'trash', type: 'suppliers', targetId: 's', label: 'x' } })
    await undone
    expect(chat.recent()!.map(({ undone: isUndone, canUndo }) => [isUndone, canUndo])).toEqual([
      [true, false],
      [false, false]
    ])
  })
})
