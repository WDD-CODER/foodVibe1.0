import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import {
  OPERATOR_CONFIRM_ERRORS,
  operatorConfirmRequestSchema,
  operatorProposalSchema,
  type OperatorProposal
} from '@schemas/ai-operator.schema'
import { GeminiService } from './gemini.service'
import { MetadataRegistryService } from './metadata-registry.service'
import { OperatorChatService } from './operator-chat.service'
import { TranslationService } from './translation.service'
import { environment } from '../../../environments/environment'

const TURN = `${environment.authApiUrl}/api/v1/ai/operator/turn`
const CONFIRM = `${environment.authApiUrl}/api/v1/ai/operator/confirm`

const WORDS: Record<string, string> = {
  op_saved_create: 'נוסף: {name}',
  op_cancelled: 'בוטל. שום דבר לא נשמר.'
}

const PROPOSAL: OperatorProposal = {
  id: 'proposal-1',
  action: 'C1',
  kind: 'create',
  type: 'suppliers',
  label: 'ירקות הגליל',
  fields: { nameHebrew: 'ירקות הגליל' }
}

describe('OperatorChatService (plan 1007)', () => {
  let chat: OperatorChatService
  let gemini: GeminiService
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MetadataRegistryService, useValue: {} },
        { provide: TranslationService, useValue: { translate: (key: string) => WORDS[key] ?? key } }
      ]
    })
    chat = TestBed.inject(OperatorChatService)
    gemini = TestBed.inject(GeminiService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  /** Sends one question and answers it. */
  async function ask(text: string, extra: { reply?: string; proposal?: OperatorProposal } = {}): Promise<void> {
    const sent = chat.send(text)
    http.expectOne(TURN).flush({ reply: 'כן', steps: [], model: 'm', ...extra })
    await sent
  }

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

  it('a proposal waits for the card', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    expect(chat.pending()).toEqual(PROPOSAL)
    http.expectNone(CONFIRM)
  })

  it('confirm writes once', async () => {
    await ask('תוסיף ספק', { proposal: PROPOSAL })
    const first = chat.confirm()
    const second = chat.confirm()
    const req = http.expectOne(CONFIRM)
    expect(req.request.body).toEqual({ proposal: PROPOSAL })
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
    expect(chat.pending()).toEqual(PROPOSAL)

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
    expect(chat.pending()).toEqual(PROPOSAL)

    const usedUp = chat.confirm()
    http.expectOne(CONFIRM).flush({ error: 'already_used' }, { status: 409, statusText: 'error' })
    await usedUp
    expect(chat.errorKey()).toBe('op_err_invalid')
    expect(chat.pending()).toBeNull()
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
