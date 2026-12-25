import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import {
  OPERATOR_CONFIRM_ERRORS,
  OPERATOR_MAX_MESSAGES,
  OPERATOR_TEXT_MAX,
  type OperatorConfirmError,
  type OperatorPlan,
  type OperatorProposal,
  type OperatorTurnResponse
} from '@schemas/ai-operator.schema'
import { aiCapErrorKey } from '../utils/ai-error.util'
import {
  fillWords,
  lastDoneIndex,
  operatorErrorTextKey,
  savedText,
  toResultLines,
  type OperatorConfirmAnswer,
  type OperatorResultLine
} from '../utils/operator-card-format.util'
import { GeminiService } from './gemini.service'
import { TranslationService } from './translation.service'
import { UserService } from './user.service'

export interface OperatorChatLine {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: number
}

/** What the last confirmed plan did. */
export interface OperatorResult {
  lines: OperatorResultLine[]
  /** The line with the undo button; `null` when there is none. */
  undoIndex: number | null
  /** The last done step was taken back. */
  undone: boolean
  /** The number of the step that failed, from 1. */
  stoppedAt: number | null
  /** The server's card for the undo. */
  undoCard: OperatorProposal | null
}

/** Refusals after which the proposal can never be saved as it is, so the card goes. */
const DROP_PROPOSAL_ERRORS: readonly OperatorConfirmError[] = [
  'changed_since',
  'not_found',
  'already_exists',
  'already_used'
]

/**
 * Plan 1007: the one conversation with the operator assistant. It lives in memory only (a reload starts a new one)
 * and, with the typed line, survives closing the widget and moving to another page (plan 1009). Nothing is written without `confirm()`.
 * Plan 1014: the card is a plan of steps; its result and the undo are kept here too.
 */
@Injectable({ providedIn: 'root' })
export class OperatorChatService {
  private readonly gemini_ = inject(GeminiService)
  private readonly translation_ = inject(TranslationService)
  private readonly user_ = inject(UserService)

  private readonly messages_ = signal<OperatorChatLine[]>([])
  readonly messages = this.messages_.asReadonly()
  private readonly isSending_ = signal(false)
  readonly isSending = this.isSending_.asReadonly()
  private readonly isConfirming_ = signal(false)
  readonly isConfirming = this.isConfirming_.asReadonly()
  private readonly errorKey_ = signal<string | null>(null)
  readonly errorKey = this.errorKey_.asReadonly()
  private readonly isUnavailable_ = signal(false)
  readonly isUnavailable = this.isUnavailable_.asReadonly()
  private readonly pending_ = signal<OperatorPlan | null>(null)
  readonly pending = this.pending_.asReadonly()
  private readonly result_ = signal<OperatorResult | null>(null)
  readonly result = this.result_.asReadonly()
  private readonly isUndoing_ = signal(false)
  readonly isUndoing = this.isUndoing_.asReadonly()
  private readonly links_ = signal<NonNullable<OperatorTurnResponse['links']>>([])
  /** Pages the last answer offers for what the assistant may not do. */
  readonly links = this.links_.asReadonly()

  private readonly draft_ = signal('')
  /** The typed line that was not sent yet. */
  readonly draft = this.draft_.asReadonly()

  readonly canRetry = computed(() => {
    const list = this.messages_()
    return !!this.errorKey_() && list[list.length - 1]?.role === 'user'
  })

  private lineCount_ = 0
  /** Raised by `clear()`, so an answer to the old conversation is dropped. */
  private generation_ = 0

  constructor() {
    // The conversation of one account never shows to the next one on the same device.
    let account = untracked(() => this.user_.user_()?._id)
    effect(() => {
      const id = this.user_.user_()?._id
      if (id === account) return
      account = id
      untracked(() => this.clear())
    })
  }

  setDraft(text: string): void {
    this.draft_.set(text)
  }

  async send(text: string): Promise<void> {
    const trimmed = text.trim().slice(0, OPERATOR_TEXT_MAX)
    if (!trimmed || this.isSending_()) return
    this.draft_.set('')
    this.pending_.set(null)
    this.links_.set([])
    this.errorKey_.set(null)
    this.addLine_('user', trimmed)
    await this.turn_()
  }

  /** Sends the same history again; no line is added. */
  async retry(): Promise<void> {
    if (this.isSending_() || !this.canRetry()) return
    this.errorKey_.set(null)
    await this.turn_()
  }

  /** Sends the whole plan once; the server runs its steps and stops at the first failure. */
  async confirm(): Promise<void> {
    const plan = this.pending_()
    if (!plan || this.isConfirming_() || this.isUndoing_()) return
    const generation = this.generation_
    this.isConfirming_.set(true)
    this.errorKey_.set(null)
    try {
      const saved = await this.gemini_.operatorConfirm(plan)
      if (generation !== this.generation_) return
      this.showResult_(plan, saved, saved.undo)
    } catch (err) {
      if (generation !== this.generation_) return
      const body = err instanceof HttpErrorResponse ? err.error : null
      const code: unknown = body?.error
      const known = OPERATOR_CONFIRM_ERRORS.find((e) => e === code)
      // A plan that stopped on the way says what each step did; one step that failed keeps the card of plan 1007.
      if (known && typeof body.failedStep === 'number' && plan.steps.length > 1) {
        this.showResult_(plan, body, body.undo)
        return
      }
      this.errorKey_.set(operatorErrorTextKey(known))
      if (known && DROP_PROPOSAL_ERRORS.includes(known) && this.pending_() === plan) this.pending_.set(null)
    } finally {
      if (generation === this.generation_) this.isConfirming_.set(false)
    }
  }

  /** Takes the last done step of the result back. */
  async undo(): Promise<void> {
    const result = this.result_()
    if (!result?.undoCard || result.undoIndex === null || this.isUndoing_() || this.isConfirming_()) return
    const generation = this.generation_
    const { name } = result.lines[result.undoIndex]
    this.isUndoing_.set(true)
    this.errorKey_.set(null)
    try {
      await this.gemini_.operatorUndo(result.undoCard)
      if (generation !== this.generation_) return
      this.result_.set({ ...result, undoIndex: null, undone: true })
      this.addLine_('assistant', fillWords(this.translate_, 'op_undone', { name }))
    } catch (err) {
      if (generation !== this.generation_) return
      const code: unknown = err instanceof HttpErrorResponse ? err.error?.error : null
      if (code === 'nothing_to_undo') this.result_.set({ ...result, undoIndex: null })
      const known = code === 'changed_since' || code === 'nothing_to_undo'
      this.errorKey_.set(`op_undo_err_${known ? code : 'unavailable'}`)
    } finally {
      if (generation === this.generation_) this.isUndoing_.set(false)
    }
  }

  cancel(): void {
    // A save already on its way cannot be called back, so it is never reported as cancelled.
    if (!this.pending_() || this.isConfirming_()) return
    this.pending_.set(null)
    this.errorKey_.set(null)
    this.addLine_('assistant', this.translation_.translate('op_cancelled'))
  }

  clear(): void {
    this.generation_++
    this.messages_.set([])
    this.draft_.set('')
    this.pending_.set(null)
    this.result_.set(null)
    this.links_.set([])
    this.errorKey_.set(null)
    this.isSending_.set(false)
    this.isConfirming_.set(false)
    this.isUndoing_.set(false)
    this.isUnavailable_.set(false)
  }

  private readonly translate_ = (key: string): string => this.translation_.translate(key)

  private showResult_(plan: OperatorPlan, answer: OperatorConfirmAnswer, undoCard: OperatorProposal | undefined): void {
    const lines = toResultLines(plan, answer, this.translate_)
    const failed = lines.findIndex((line) => line.state === 'failed')
    const stoppedAt = failed < 0 ? null : failed + 1
    // A question asked meanwhile may have brought a newer card: that one stays.
    if (this.pending_() === plan) this.pending_.set(null)
    this.result_.set({
      lines,
      undoIndex: undoCard ? lastDoneIndex(lines) : null,
      undone: false,
      stoppedAt,
      undoCard: undoCard ?? null
    })
    this.addLine_('assistant', this.summary_(plan, lines, stoppedAt))
  }

  /** The thread's line: what was saved for one step, else how far the plan got. */
  private summary_(plan: OperatorPlan, lines: OperatorResultLine[], stoppedAt: number | null): string {
    const total = lines.length
    if (stoppedAt !== null) return fillWords(this.translate_, 'op_result_stopped', { n: stoppedAt, total })
    if (total > 1) return fillWords(this.translate_, 'op_result_all', { count: total })
    return savedText(plan.steps[0].kind, lines[0].name, this.translate_)
  }

  private async turn_(): Promise<void> {
    const generation = this.generation_
    this.isSending_.set(true)
    const history = this.messages_()
      .slice(-OPERATOR_MAX_MESSAGES)
      // The server's text limit holds for the history too; the thread still shows a long reply in full.
      .map(({ role, text }) => ({ role, text: text.slice(0, OPERATOR_TEXT_MAX) }))
    // The model refuses a history that starts with its own line.
    while (history.length && history[0].role === 'assistant') history.shift()
    try {
      const answer = await this.gemini_.operatorTurn(history)
      if (generation !== this.generation_) return
      this.addLine_('assistant', answer.reply)
      const { plan, proposal } = answer
      this.pending_.set(plan ?? (proposal ? { planId: proposal.id, steps: [proposal] } : null))
      this.links_.set(answer.links ?? [])
    } catch (err) {
      if (generation !== this.generation_) return
      this.errorKey_.set(this.operatorErrorKey_(err))
    } finally {
      if (generation === this.generation_) this.isSending_.set(false)
    }
  }

  private addLine_(role: 'user' | 'assistant', text: string): void {
    const line: OperatorChatLine = { id: `op-${++this.lineCount_}`, role, text, at: Date.now() }
    this.messages_.update((list) => [...list, line])
  }

  private operatorErrorKey_(err: unknown): string {
    const cap = aiCapErrorKey(err)
    if (cap) return cap
    if (this.gemini_.offerModelSwitch(err)) return 'ai_model_exhausted_prompt'
    const status = err instanceof HttpErrorResponse ? err.status : 0
    const body = err instanceof HttpErrorResponse ? err.error : null
    const code: unknown = body?.code
    if (status === 404) {
      this.isUnavailable_.set(true)
      return 'op_error_unavailable'
    }
    if (status === 429) return code === 'daily_limit_reached' ? 'ai_daily_limit_reached_all' : 'ai_limit_reached'
    if (status === 504) return 'op_error_timeout'
    if (status === 503) return 'ai_menu_error_not_configured'
    // The AI account itself has no credit or hit its spending cap: "busy, try again" would be wrong.
    if (body?.geminiStatus === 402 || (body?.geminiStatus === 429 && body.spendCap)) return 'op_error_ai_unavailable'
    return code === 'ai_error' ? 'op_error_busy' : 'op_error_generic'
  }
}
