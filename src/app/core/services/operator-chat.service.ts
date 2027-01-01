import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import {
  OPERATOR_MAX_MESSAGES,
  OPERATOR_TEXT_MAX,
  type OperatorConfirmError,
  type OperatorConfirmFailure,
  type OperatorImage,
  type OperatorPlan,
  type OperatorTurnLink,
  type OperatorTurnResponse
} from '@schemas/ai-operator.schema'
import { aiCapErrorKey } from '../utils/ai-error.util'
import {
  operatorConfirmErrorKey,
  operatorResultSummary,
  toResultLines,
  undoIndexOf,
  type OperatorConfirmAnswer,
  type OperatorResultLine
} from '../utils/operator-card-format.util'
import { routeLiveChange } from './base-entity-data.service'
import { GeminiService } from './gemini.service'
import { TranslationService } from './translation.service'
import { UserService } from './user.service'

export interface OperatorChatLine {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: number
}

/** Plan 1026: the server names the fallback AI provider when it answered in place of the main one. */
interface OperatorAnswer extends OperatorTurnResponse {
  fallbackProvider?: string
}

/** The photo that waits to be sent, as the widget shows it. */
export interface OperatorAttachment {
  name: string
  mimeType: string
}

/** What became of the last confirmed plan. */
export interface OperatorPlanResult {
  lines: OperatorResultLine[]
  /** The line with the undo button; `null` when nothing can be taken back (any more). */
  undoIndex: number | null
  /** The last done line was taken back. */
  undone: boolean
  /** The number of the step that failed, from 1; `null` when all were done. */
  stoppedAt: number | null
}

/** Refusals after which the plan can never be saved as it is, so the card goes. */
const DROP_PLAN_ERRORS: readonly OperatorConfirmError[] = [
  'changed_since',
  'not_found',
  'already_exists',
  'already_used'
]

/** Refusals of the undo with a line of their own. */
const UNDO_ERRORS_WITH_TEXT: readonly string[] = ['changed_since', 'nothing_to_undo']

/** Why a photo was refused; anything else is a file that could not be read. */
const ATTACH_ERROR_KEYS: Readonly<Record<string, string>> = {
  image_type: 'op_attach_err_type',
  image_too_large: 'op_attach_err_size'
}

/** Plan 1027: the page that shows what the app recorded, by the type of the step. */
const RECORD_PAGES: Readonly<Record<string, { labelKey: string; page: string }>> = {
  wasteEntries: { labelKey: 'waste_title', page: '/inventory/waste' },
  menuEvents: { labelKey: 'menu_library', page: '/menu-library' }
}

/** The plan of an answer; one proposal alone is a plan of one step. */
function planOf({ plan, proposal }: OperatorTurnResponse): OperatorPlan | null {
  return plan ?? (proposal ? { planId: proposal.id, steps: [proposal] } : null)
}

/**
 * Plan 1007: the one conversation with the operator assistant. It lives in memory only (a reload starts a new one)
 * and, with the typed line, survives closing the widget and moving to another page (plan 1009). Nothing is written
 * without `confirm()`. Plan 1014: it keeps the whole plan, what became of it and its undo, and another account on the
 * same device starts empty. Plan 1018: it holds one attached photo, which rides with the next turn only.
 */
@Injectable({ providedIn: 'root' })
export class OperatorChatService {
  private readonly gemini_ = inject(GeminiService)
  private readonly translation_ = inject(TranslationService)
  private readonly user_ = inject(UserService).user_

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
  /** The plan that waits for the member's confirm. */
  readonly pending = this.pending_.asReadonly()
  private readonly result_ = signal<OperatorPlanResult | null>(null)
  readonly result = this.result_.asReadonly()
  private readonly isUndoing_ = signal(false)
  readonly isUndoing = this.isUndoing_.asReadonly()
  private readonly links_ = signal<OperatorTurnLink[]>([])
  /** Where the member does by hand what the last answer said is switched off, or sees what was just recorded. */
  readonly links = this.links_.asReadonly()

  private readonly fallbackProvider_ = signal<string | null>(null)
  /** The fallback AI provider, when it gave the newest line of the conversation. */
  readonly fallbackProvider = this.fallbackProvider_.asReadonly()

  private readonly draft_ = signal('')
  /** The typed line that was not sent yet. */
  readonly draft = this.draft_.asReadonly()
  private readonly attachment_ = signal<OperatorAttachment | null>(null)
  readonly attachment = this.attachment_.asReadonly()
  /** The data of `attachment()`; no view reads it. */
  private photo_: OperatorImage | null = null
  /** The number of the last `attach` or `detach`, so a slower read of an earlier file is dropped. */
  private attachCount_ = 0

  readonly canRetry = computed(() => {
    const list = this.messages_()
    return !!this.errorKey_() && list[list.length - 1]?.role === 'user'
  })

  private lineCount_ = 0
  /** Raised by `clear()`, so an answer to the old conversation is dropped. */
  private generation_ = 0

  constructor() {
    // The conversation of one account never shows to the next one on the same device.
    let accountId = this.user_()?._id
    effect(() => {
      const id = this.user_()?._id
      if (id === accountId) return
      accountId = id
      untracked(() => this.clear())
    })
  }

  setDraft(text: string): void {
    this.draft_.set(text)
  }

  async attach(file: File): Promise<void> {
    const count = ++this.attachCount_
    // Only the line of an earlier photo goes: a failed turn keeps its own, with its retry.
    if (this.errorKey_()?.startsWith('op_attach_err_')) this.errorKey_.set(null)
    try {
      const photo = await this.gemini_.encodeOperatorImage(file)
      if (count !== this.attachCount_) return
      this.photo_ = photo
      this.attachment_.set({ name: file.name, mimeType: photo.mimeType })
    } catch (err) {
      if (count !== this.attachCount_) return
      const reason = err instanceof Error ? err.message : ''
      this.errorKey_.set(ATTACH_ERROR_KEYS[reason] ?? 'op_attach_err_read')
    }
  }

  detach(): void {
    this.attachCount_++
    this.photo_ = null
    this.attachment_.set(null)
  }

  async send(text: string): Promise<void> {
    const typed = text.trim().slice(0, OPERATOR_TEXT_MAX)
    const trimmed = typed || (this.photo_ ? this.translation_.translate('op_photo_default_text') : '')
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

  async confirm(): Promise<void> {
    const plan = this.pending_()
    if (!plan || this.isConfirming_() || this.isUndoing_()) return
    const generation = this.generation_
    this.isConfirming_.set(true)
    this.errorKey_.set(null)
    try {
      const saved = await this.gemini_.operatorConfirm(plan)
      if (generation === this.generation_) this.showResult_(plan, saved)
    } catch (err) {
      if (generation === this.generation_) this.showRefusal_(plan, err)
    } finally {
      if (generation === this.generation_) this.isConfirming_.set(false)
    }
  }

  /** Takes the last done step of the last plan back. */
  async undo(): Promise<void> {
    const result = this.result_()
    if (!result || result.undoIndex === null || this.isUndoing_() || this.isConfirming_()) return
    const { id, name } = result.lines[result.undoIndex]
    const generation = this.generation_
    this.isUndoing_.set(true)
    this.errorKey_.set(null)
    try {
      await this.gemini_.operatorUndo(id)
      if (generation !== this.generation_) return
      this.result_.set({ ...result, undoIndex: null, undone: true })
      this.addLine_(
        'assistant',
        this.translation_.translate('op_undone').replace('{name}', () => name)
      )
    } catch (err) {
      if (generation !== this.generation_) return
      const code: unknown = err instanceof HttpErrorResponse ? err.error?.error : null
      const known = UNDO_ERRORS_WITH_TEXT.find((error) => error === code)
      this.errorKey_.set(`op_undo_err_${known ?? 'unavailable'}`)
      if (known === 'nothing_to_undo') this.result_.set({ ...result, undoIndex: null })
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
    this.detach()
    this.messages_.set([])
    this.draft_.set('')
    this.pending_.set(null)
    this.result_.set(null)
    this.links_.set([])
    this.fallbackProvider_.set(null)
    this.errorKey_.set(null)
    this.isSending_.set(false)
    this.isConfirming_.set(false)
    this.isUndoing_.set(false)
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
    // A failed turn keeps the photo, so the retry sends it again.
    const photo = this.photo_
    try {
      const answer: OperatorAnswer = await (photo
        ? this.gemini_.operatorTurn(history, photo)
        : this.gemini_.operatorTurn(history))
      if (generation !== this.generation_) return
      if (photo && photo === this.photo_) this.detach()
      this.addLine_('assistant', answer.reply)
      this.fallbackProvider_.set(answer.fallbackProvider ?? null)
      this.pending_.set(planOf(answer))
      this.links_.set(answer.links ?? [])
    } catch (err) {
      if (generation !== this.generation_) return
      this.errorKey_.set(this.operatorErrorKey_(err))
    } finally {
      if (generation === this.generation_) this.isSending_.set(false)
    }
  }

  private showResult_(plan: OperatorPlan, answer: OperatorConfirmAnswer): void {
    const translate = (key: string): string => this.translation_.translate(key)
    const lines = toResultLines(plan, answer, translate)
    const failed = lines.findIndex((line) => line.state === 'failed')
    this.dropPlan_(plan)
    this.result_.set({
      lines,
      undoIndex: undoIndexOf(lines),
      undone: false,
      stoppedAt: failed === -1 ? null : failed + 1
    })
    this.links_.set(this.recordLinks_(plan, lines))
    this.refreshEvents_(plan, lines)
    this.addLine_('assistant', operatorResultSummary(lines, translate))
  }

  /**
   * The event list of this tab is told here, so it also updates while the live channel is down. The server's own
   * notice (plan 1048) reaches this tab too; both join into one reload.
   */
  private refreshEvents_(plan: OperatorPlan, lines: readonly OperatorResultLine[]): void {
    const moved = plan.steps.filter((step, index) => lines[index].isRecord && step.type === 'menuEvents')
    const ids = moved.flatMap((step) => step.targetId ?? [])
    if (ids.length) routeLiveChange('menuEvents', ids, 'update')
  }

  /** One link per page that now shows something the plan recorded. */
  private recordLinks_(plan: OperatorPlan, lines: readonly OperatorResultLine[]): OperatorTurnLink[] {
    const types = plan.steps.filter((_, index) => lines[index].isRecord).map((step) => step.type)
    return [...new Set(types)]
      .filter((type) => Object.hasOwn(RECORD_PAGES, type))
      .map((type) => ({
        label: this.translation_.translate(RECORD_PAGES[type].labelKey),
        page: RECORD_PAGES[type].page
      }))
  }

  /** A plan that stopped on the way shows its lines; one change that was refused keeps its card, with the reason. */
  private showRefusal_(plan: OperatorPlan, err: unknown): void {
    const failure: OperatorConfirmFailure | null = err instanceof HttpErrorResponse ? err.error : null
    if (plan.steps.length > 1 && typeof failure?.failedStep === 'number') {
      this.showResult_(plan, failure)
      return
    }
    this.errorKey_.set(operatorConfirmErrorKey(failure?.error))
    if (failure && DROP_PLAN_ERRORS.includes(failure.error)) this.dropPlan_(plan)
  }

  /** A question asked meanwhile may have brought a newer card: that one stays. */
  private dropPlan_(plan: OperatorPlan): void {
    if (this.pending_() === plan) this.pending_.set(null)
  }

  private addLine_(role: 'user' | 'assistant', text: string): void {
    const line: OperatorChatLine = { id: `op-${++this.lineCount_}`, role, text, at: Date.now() }
    this.messages_.update((list) => [...list, line])
    this.fallbackProvider_.set(null)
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
    // The AI account itself has no credit, or hit its spending cap: "busy, try again" would be wrong.
    const { geminiStatus, spendCap } = (err instanceof HttpErrorResponse && err.error) || {}
    if (geminiStatus === 402 || (geminiStatus === 429 && spendCap)) return 'op_error_ai_unavailable'
    return code === 'ai_error' ? 'op_error_busy' : 'op_error_generic'
  }
}
