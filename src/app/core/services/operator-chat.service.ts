import { computed, inject, Injectable, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import {
  OPERATOR_CONFIRM_ERRORS,
  OPERATOR_MAX_MESSAGES,
  OPERATOR_TEXT_MAX,
  type OperatorConfirmError,
  type OperatorProposal
} from '@schemas/ai-operator.schema'
import { aiCapErrorKey } from '../utils/ai-error.util'
import { GeminiService } from './gemini.service'
import { TranslationService } from './translation.service'

export interface OperatorChatLine {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: number
}

/** Refusals after which the proposal can never be saved as it is, so the card goes. */
const DROP_PROPOSAL_ERRORS: readonly OperatorConfirmError[] = [
  'changed_since',
  'not_found',
  'already_exists',
  'already_used'
]

/** Refusals of plan 1011 with no line of their own until plan 1014: they read as "cannot be saved this way". */
const ERRORS_WITHOUT_TEXT: readonly OperatorConfirmError[] = [
  'action_off',
  'money_forbidden',
  'missing_fields',
  'unknown_key',
  'unknown_link',
  'already_used',
  'in_use',
  'not_restorable',
  'conflict'
]

/**
 * Plan 1007: the one conversation with the operator assistant. It lives in memory only (a reload starts a new one)
 * and, with the typed line, survives closing the widget and moving to another page (plan 1009). Nothing is written without `confirm()`.
 */
@Injectable({ providedIn: 'root' })
export class OperatorChatService {
  private readonly gemini_ = inject(GeminiService)
  private readonly translation_ = inject(TranslationService)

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
  private readonly pending_ = signal<OperatorProposal | null>(null)
  readonly pending = this.pending_.asReadonly()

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

  setDraft(text: string): void {
    this.draft_.set(text)
  }

  async send(text: string): Promise<void> {
    const trimmed = text.trim().slice(0, OPERATOR_TEXT_MAX)
    if (!trimmed || this.isSending_()) return
    this.draft_.set('')
    this.pending_.set(null)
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

  async confirm(): Promise<void> {
    const proposal = this.pending_()
    if (!proposal || this.isConfirming_()) return
    const generation = this.generation_
    this.isConfirming_.set(true)
    this.errorKey_.set(null)
    try {
      const saved = await this.gemini_.operatorConfirm(proposal)
      if (generation !== this.generation_) return
      // A question asked meanwhile may have brought a newer card: that one stays.
      if (this.pending_() === proposal) this.pending_.set(null)
      const key = saved.steps[0].kind === 'create' ? 'op_saved_create' : 'op_saved_update'
      const names = saved.steps.map((step) => step.label).join(', ')
      this.addLine_(
        'assistant',
        this.translation_.translate(key).replace('{name}', () => names)
      )
    } catch (err) {
      if (generation !== this.generation_) return
      const code: unknown = err instanceof HttpErrorResponse ? err.error?.error : null
      const known = OPERATOR_CONFIRM_ERRORS.find((e) => e === code)
      const shown = known && ERRORS_WITHOUT_TEXT.includes(known) ? 'invalid' : known
      this.errorKey_.set(`op_err_${shown ?? 'unavailable'}`)
      if (known && DROP_PROPOSAL_ERRORS.includes(known) && this.pending_() === proposal) this.pending_.set(null)
    } finally {
      this.isConfirming_.set(false)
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
    this.errorKey_.set(null)
    this.isSending_.set(false)
    this.isUnavailable_.set(false)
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
      this.pending_.set(answer.proposal ?? null)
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
    const code: unknown = err instanceof HttpErrorResponse ? err.error?.code : null
    if (status === 404) {
      this.isUnavailable_.set(true)
      return 'op_error_unavailable'
    }
    if (status === 429) return code === 'daily_limit_reached' ? 'ai_daily_limit_reached_all' : 'ai_limit_reached'
    if (status === 504) return 'op_error_timeout'
    if (status === 503) return 'ai_menu_error_not_configured'
    // The AI account itself has no credit: "busy, try again" would be wrong.
    if (err instanceof HttpErrorResponse && err.error?.geminiStatus === 402) return 'op_error_ai_unavailable'
    return code === 'ai_error' ? 'op_error_busy' : 'op_error_generic'
  }
}
