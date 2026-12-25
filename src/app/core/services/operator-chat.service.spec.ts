import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import {
  OPERATOR_CONFIRM_ERRORS,
  operatorConfirmRequestSchema,
  operatorProposalSchema,
  type OperatorPlan,
  type OperatorProposal
} from '@schemas/ai-operator.schema'
import { GeminiService } from './gemini.service'
import { MetadataRegistryService } from './metadata-registry.service'
import { OperatorChatService } from './operator-chat.service'
import { TranslationService } from './translation.service'
import { UserService } from './user.service'
import { environment } from '../../../environments/environment'

const TURN = `${environment.authApiUrl}/api/v1/ai/operator/turn`
const CONFIRM = `${environment.authApiUrl}/api/v1/ai/operator/confirm`
const UNDO = `${environment.authApiUrl}/api/v1/ai/operator/undo`

const WORDS: Record<string, string> = {
  op_saved_create: 'נוסף: {name}',
  op_cancelled: 'בוטל. שום דבר לא נשמר.',
  op_result_all: 'הכול בוצע ({count}).',
  op_result_stopped: 'נעצרתי בשלב {n} מתוך {total}.',
  op_undone: 'בוטל: {name}'
}

const PROPOSAL: OperatorProposal = {
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל' }
}

const THREE: OperatorPlan = {
  planId: 'plan-0003',
  steps: [PROPOSAL, { ...PROPOSAL, id: 'proposal-2' }, { ...PROPOSAL, id: 'proposal-3' }]
}
const FOUR: OperatorPlan = { planId: 'plan-0004', steps: [...THREE.steps, { ...PROPOSAL, id: 'proposal-4' }] }
const done = (id: string, label: string) => ({
  id,
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  targetId: `t-${id}`,
  label
})
const CARD: OperatorProposal = {
  id: 'undo-card-1',
  action: 'L1',
  kind: 'special',
  type: 'suppliers',
  targetId: 't-proposal-2',
  label: 'ב',
  fields: {}
}
/** Ok, ok, failed: the fourth step of FOUR did not run. */
const STOPPED = {
  error: 'already_exists',
  failedStep: 2,
  done: [done('proposal-1', 'א'), done('proposal-2', 'ב')],
  undo: CARD
}

describe('OperatorChatService (plan 1007)', () => {
  let chat: OperatorChatService
  let gemini: GeminiService
  let http: HttpTestingController

  const user = signal<{ _id: string } | null>({ _id: 'u1' })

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
  async function ask(
    text: string,
    extra: { reply?: string; proposal?: OperatorProposal; plan?: OperatorPlan } = {}
  ): Promise<void> {
    const sent = chat.send(text)
    http.expectOne(TURN).flush({ reply: 'כן', steps: [], model: 'm', ...extra })
    await sent
  }

  /** Asks for FOUR and confirms it with the answer that stopped at the third step. */
  async function confirmStopped(): Promise<void> {
    await ask('ארבעה', { plan: FOUR })
    const run = chat.confirm()
    http.expectOne(CONFIRM).flush(STOPPED, { status: 409, statusText: 'error' })
    await run
  }

  const lastLine = (): string => chat.messages()[chat.messages().length - 1].text

  async function failTurn(run: Promise<void>, status: number, body: object): Promise<void> {
    http.expectOne(TURN).flush(body, { status, statusText: 'error' })
    await run
  }

  it('sends the history and shows the reply', async () => {
    const sent = chat.send('יש לי עגבניות?')
    const req = http.expectOne(TURN)
    expect(req.request.body).toEqual({ messages: [{ role: 'user', text: 'יש לי עגבניות?' }] })
    req.flush({ reply: 'כן, יש עגבנייה אחת', steps: [], model: 'm' })
    await sent
    expect(chat.messages().map((m) => [m.role, m.text])).toEqual([
      ['user', 'יש לי עגבניות?'],
      ['assistant', 'כן, יש עגבנייה אחת']
    ])
    expect(chat.isSending()).toBeFalse()
  })

  it('keeps at most 40 messages and starts with a user line', async () => {
    for (let i = 0; i < 22; i++) await ask(`q${i}`)
    // A cancel adds an assistant line of its own: 45 earlier messages.
    await ask('q22', { proposal: PROPOSAL })
    chat.cancel()
    expect(chat.messages().length).toBe(47)
    const sent = chat.send('last')
    const req = http.expectOne(TURN)
    const messages = req.request.body.messages
    expect(messages.length).toBeLessThanOrEqual(40)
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
    expect(req.request.body).toEqual({ messages: [{ role: 'user', text: 'שאלה' }] })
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

  it('a plan waits for the card', async () => {
    await ask('שלושה', { plan: THREE })
    expect(chat.pending()).toEqual(THREE)
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    expect(chat.pending()?.steps).toEqual([PROPOSAL])
    http.expectNone(CONFIRM)
  })

  it('confirm writes once', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const first = chat.confirm()
    const second = chat.confirm()
    const req = http.expectOne(CONFIRM)
    expect(req.request.body).toEqual({ plan: { planId: PROPOSAL.id, steps: [PROPOSAL] } })
    req.flush({
      ok: true,
      planId: 'plan-0001',
      steps: [
        { id: 'proposal-1', action: 'C1', kind: 'create', type: 'suppliers', targetId: 's1', label: 'ירקות הגליל' }
      ]
    })
    await Promise.all([first, second])
    expect(chat.pending()).toBeNull()
    const last = chat.messages()[chat.messages().length - 1]
    expect([last.role, last.text]).toEqual(['assistant', 'נוסף: ירקות הגליל'])
  })

  it('cancel writes nothing', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    chat.cancel()
    http.expectNone(CONFIRM)
    expect(chat.pending()).toBeNull()
    const last = chat.messages()[chat.messages().length - 1]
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

  it('confirm sends the whole plan once', async () => {
    await ask('שלושה', { plan: THREE })
    const first = chat.confirm()
    expect(chat.isConfirming()).toBeTrue()
    const second = chat.confirm()
    const req = http.expectOne(CONFIRM)
    expect(req.request.body).toEqual({ plan: THREE })
    req.flush({ ok: true, planId: 'plan-0003', steps: THREE.steps.map((s) => done(s.id, 'א')) })
    await Promise.all([first, second])
    expect(chat.isConfirming()).toBeFalse()
    expect(lastLine()).toBe('הכול בוצע (3).')
  })

  it('reports each step after the confirm', async () => {
    await confirmStopped()
    expect(chat.result()?.lines.map((l) => l.state)).toEqual(['ok', 'ok', 'failed', 'skipped'])
    expect(chat.pending()).toBeNull()
    expect(lastLine()).toBe('נעצרתי בשלב 3 מתוך 4.')
    expect(chat.errorKey()).toBeNull()
  })

  it('undo sits on the last done line only', async () => {
    await confirmStopped()
    expect(chat.result()?.undoIndex).toBe(1)

    await ask('ארבעה', { plan: FOUR })
    const none = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'forbidden', failedStep: 0, done: [] }, { status: 403, statusText: 'error' })
    await none
    expect(chat.result()?.undoIndex).toBeNull()
  })

  it('undo calls the route once and marks the line', async () => {
    await confirmStopped()
    const first = chat.undo()
    expect(chat.isUndoing()).toBeTrue()
    const second = chat.undo()
    const req = http.expectOne(UNDO)
    expect(req.request.body).toEqual({ proposal: CARD })
    req.flush({ ok: true })
    await Promise.all([first, second])
    expect(chat.result()?.undone).toBeTrue()
    expect(chat.result()?.undoIndex).toBeNull()
    expect(lastLine()).toBe('בוטל: ב')
  })

  it("undo shows the server's refusal", async () => {
    await confirmStopped()
    const refuse = async (status: number, error: string): Promise<void> => {
      const run = chat.undo()
      http.expectOne(UNDO).flush({ error }, { status, statusText: 'error' })
      await run
    }
    await refuse(409, 'changed_since')
    expect(chat.errorKey()).toBe('op_undo_err_changed_since')
    expect(chat.result()?.undoIndex).toBe(1)
    await refuse(502, 'unavailable')
    expect(chat.errorKey()).toBe('op_undo_err_unavailable')
    await refuse(404, 'nothing_to_undo')
    expect(chat.errorKey()).toBe('op_undo_err_nothing_to_undo')
    expect(chat.result()?.undoIndex).toBeNull()
  })

  it('a new conversation drops the plan and the result', async () => {
    await confirmStopped()
    await ask('שלושה', { plan: THREE })
    chat.clear()
    expect(chat.pending()).toBeNull()
    expect(chat.result()).toBeNull()
  })

  it('a new account starts with an empty chat', async () => {
    for (const next of [{ _id: 'u2' }, null]) {
      user.set({ _id: 'u1' })
      TestBed.flushEffects()
      await ask('שלושה', { plan: THREE })
      chat.setDraft('עוד')
      void chat.confirm()
      const confirming = http.expectOne(CONFIRM)
      expect(chat.isConfirming()).toBeTrue()
      const asking = chat.send('ומה עוד?')
      const turn = http.expectOne(TURN)

      user.set(next)
      TestBed.flushEffects()
      expect(chat.messages()).toEqual([])
      expect(chat.pending()).toBeNull()
      expect(chat.draft()).toBe('')
      expect(chat.isConfirming()).toBeFalse()

      turn.flush({ reply: 'כן', steps: [], model: 'm', plan: THREE })
      confirming.flush({ ok: true, planId: 'plan-0003', steps: THREE.steps.map((s) => done(s.id, 'א')) })
      await asking
      await Promise.resolve()
      expect(chat.messages()).toEqual([])
      expect(chat.pending()).toBeNull()
      expect(chat.result()).toBeNull()
    }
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
      'conflict'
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
})
