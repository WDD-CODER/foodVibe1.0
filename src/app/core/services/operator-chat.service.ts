import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Router } from '@angular/router'
import {
  OPERATOR_JOB_IDLE_MS,
  OPERATOR_MAX_MESSAGES,
  OPERATOR_STEPS,
  OPERATOR_TEXT_MAX,
  type OperatorChoice,
  type OperatorConfirmError,
  type OperatorConfirmFailure,
  type OperatorImage,
  type OperatorPage,
  type OperatorPlan,
  type OperatorRecentItem,
  type OperatorStep,
  type OperatorStepNotice,
  type OperatorTurnLink,
  type OperatorTurnResponse
} from '@schemas/ai-operator.schema'
import { aiCapErrorKey } from '../utils/ai-error.util'
import {
  editedPlan,
  editProblem,
  operatorConfirmErrorKey,
  operatorResultSummary,
  toResultLines,
  undoIndexOf,
  type OperatorConfirmAnswer,
  type OperatorEdits,
  type OperatorResultLine
} from '../utils/operator-card-format.util'
import { routeLiveChange } from './base-entity-data.service'
import { GeminiService } from './gemini.service'
import { LiveService } from './live.service'
import { TranslationService } from './translation.service'
import { UserService } from './user.service'

export interface OperatorChatLine {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: number
}

/** Plan 1055: `answered` is a question nobody followed up on. */
export type OperatorJobState = 'open' | 'saved' | 'cancelled' | 'expired' | 'answered'

/** Plan 1055: one thing the member came to do: its lines, and what became of it. */
export interface OperatorJob {
  id: string
  lines: OperatorChatLine[]
  state: OperatorJobState
  /** The one line of a finished job; empty while it is open. */
  summary: string
  /** The confirmed proposal of the job saved just before this one; sent with every turn of this job. */
  lastStepId?: string
  /** Plan 1058: the steps this job saved, so an undo from the recent list marks this job's line. */
  stepIds?: string[]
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

/** Plan 1056: the addresses whose open item a turn names; a recipe page also shows dishes, the server tells which. */
const OPEN_PAGES: readonly (readonly [RegExp, OperatorPage['route']])[] = [
  [/^\/inventory\/(?:edit|price-history)\/([\w-]{1,64})$/, 'product'],
  [/^\/suppliers\/edit\/([\w-]{1,64})$/, 'supplier'],
  [/^\/clients\/([\w-]{1,64})$/, 'client'],
  [/^\/(?:recipe-builder|cook)\/([\w-]{1,64})$/, 'recipe'],
  [/^\/menu-intelligence\/([\w-]{1,64})$/, 'event'],
  [/^\/receiving\/([\w-]{1,64})$/, 'order']
]

/** The route name and id of an address; the query and the rest of the address are never sent. */
function openPageOf(url: string): OperatorPage | undefined {
  const path = url.split(/[?#]/)[0]
  for (const [pattern, route] of OPEN_PAGES) {
    const id = pattern.exec(path)?.[1]
    if (id) return { route, id }
  }
  return undefined
}

/** The plan of an answer; one proposal alone, or an undo card, is a plan of one step. */
function planOf({ plan, proposal, undo }: OperatorTurnResponse): OperatorPlan | null {
  const single = proposal ?? undo
  return plan ?? (single ? { planId: single.id, steps: [single] } : null)
}

/** Is this the card that takes the last change back? It is confirmed by another route. */
const isUndoPlan = (plan: OperatorPlan): boolean => plan.steps[0].action === 'L1'

/**
 * Plan 1055: the conversation is divided into jobs. A job ends when its card is saved or cancelled, or after ten idle
 * minutes; only the open job is sent to the model.
 *
 * Plan 1007: the one conversation with the operator assistant. It lives in memory only (a reload starts a new one)
 * and, with the typed line, survives closing the widget and moving to another page (plan 1009). Nothing is written
 * without `confirm()`. Plan 1014: it keeps the whole plan, what became of it and its undo, and another account on the
 * same device starts empty. Plan 1018: it holds one attached photo, which rides with the next turn only.
 * Plan 1059: it keeps the working steps of the running turn, what the member typed on the card and the answer buttons.
 */
@Injectable({ providedIn: 'root' })
export class OperatorChatService {
  private readonly gemini_ = inject(GeminiService)
  private readonly router_ = inject(Router)
  private readonly translation_ = inject(TranslationService)
  private readonly user_ = inject(UserService).user_

  private readonly jobs_ = signal<OperatorJob[]>([])
  readonly jobs = this.jobs_.asReadonly()
  private readonly openJob_ = computed(() => this.jobs_().find((job) => job.state === 'open') ?? null)
  /** The lines of the open job. */
  readonly messages = computed<OperatorChatLine[]>(() => this.openJob_()?.lines ?? [])
  private readonly isCardExpired_ = signal(false)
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
  /** The waiting card is too old to confirm. A save already on its way is not called expired. */
  readonly isCardExpired = computed(() => this.isCardExpired_() && !this.isConfirming_())
  private readonly result_ = signal<OperatorPlanResult | null>(null)
  readonly result = this.result_.asReadonly()
  private readonly isUndoing_ = signal(false)
  readonly isUndoing = this.isUndoing_.asReadonly()
  private readonly links_ = signal<OperatorTurnLink[]>([])
  /** Where the member does by hand what the last answer said is switched off, or sees what was just recorded. */
  readonly links = this.links_.asReadonly()

  private readonly steps_ = signal<OperatorStep[]>([])
  /** Plan 1059: the working steps of the running turn; empty when none arrived. */
  readonly steps = this.steps_.asReadonly()
  /** The id of the running turn; a step of any other is dropped. */
  private turnId_: string | null = null
  private turnCount_ = 0
  private readonly edits_ = signal<OperatorEdits>({})
  /** Plan 1059: what the member typed on the waiting card. */
  readonly edits = this.edits_.asReadonly()
  private readonly refusedField_ = signal<{ stepId: string; field: string } | null>(null)
  /** The field the server refused; `errorKey` says why. */
  readonly refusedField = this.refusedField_.asReadonly()
  private readonly choices_ = signal<OperatorChoice[]>([])
  /** Plan 1059: the answer buttons of the last question. */
  readonly choices = this.choices_.asReadonly()

  private readonly fallbackProvider_ = signal<string | null>(null)
  /** The fallback AI provider, when it gave the newest line of the conversation. */
  readonly fallbackProvider = this.fallbackProvider_.asReadonly()

  private readonly recent_ = signal<OperatorRecentItem[] | null>(null)
  /** Plan 1058: the member's recent actions, as last read; `null` before the first read. */
  readonly recent = this.recent_.asReadonly()
  private readonly isRecentLoading_ = signal(false)
  readonly isRecentLoading = this.isRecentLoading_.asReadonly()
  private readonly isRecentFailed_ = signal(false)
  readonly isRecentFailed = this.isRecentFailed_.asReadonly()
  /** Raised by every read, so an older answer is dropped. */
  private recentCount_ = 0
  private readonly changes_ = signal(0)
  /** Goes up with every save and undo: an open recent list is read again. */
  readonly changes = this.changes_.asReadonly()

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
    const list = this.messages()
    return !!this.errorKey_() && list[list.length - 1]?.role === 'user'
  })

  private lineCount_ = 0
  private jobCount_ = 0
  /** The id the next job sends: the first confirmed proposal of the job just saved. */
  private nextStepId_: string | null = null
  private readonly resultJob_ = signal<string | null>(null)
  /** The job of `result()`: its card's result and undo stand inside it. */
  readonly resultJobId = this.resultJob_.asReadonly()
  private expiryTimer_: ReturnType<typeof setTimeout> | null = null
  /** Raised by `clear()`, so an answer to the old conversation is dropped. */
  private generation_ = 0

  constructor() {
    inject(LiveService)
      .operatorSteps$.pipe(takeUntilDestroyed())
      .subscribe((notice) => this.addStep(notice))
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

  /** Plan 1059: a working step from the live channel. A late one, or one of another turn, is dropped. */
  addStep({ turnId, step }: OperatorStepNotice): void {
    if (!this.turnId_ || turnId !== this.turnId_ || !OPERATOR_STEPS.includes(step)) return
    this.steps_.update((steps) => (steps.at(-1) === step ? steps : [...steps, step]))
  }

  /** Plan 1059: a value typed or chosen on the card. Nothing is saved before the confirm. */
  edit(stepId: string, field: string, value: string): void {
    this.edits_.update((edits) => ({ ...edits, [stepId]: { ...edits[stepId], [field]: value } }))
    const refused = this.refusedField_()
    if (refused?.stepId === stepId && refused.field === field) {
      this.refusedField_.set(null)
      this.errorKey_.set(null)
    }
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
    this.closeStaleJob_()
    this.setPending_(null)
    this.result_.set(null)
    this.links_.set([])
    this.choices_.set([])
    this.errorKey_.set(null)
    if (!this.openJob_()) this.startJob_()
    this.addLine_('user', trimmed)
    await this.turn_()
  }

  /** The widget opened: a job that waited too long is closed, and a card that did shows as expired. */
  refresh(): void {
    if (!this.isStale_() || this.isSending_() || this.isConfirming_()) return
    if (this.pending_()) this.isCardExpired_.set(true)
    else this.closeStaleJob_()
  }

  /** Sends the same history again; no line is added. */
  async retry(): Promise<void> {
    if (this.isSending_() || !this.canRetry()) return
    this.errorKey_.set(null)
    await this.turn_()
  }

  async confirm(): Promise<void> {
    const plan = this.pending_()
    const jobId = this.openJob_()?.id
    if (!plan || !jobId || this.isConfirming_() || this.isUndoing_() || this.isCardExpired_()) return
    if (editProblem(plan, this.edits_())) return
    const generation = this.generation_
    // Plan 1059: what is sent is the card as it stands; `plan` stays the waiting card.
    const sent = editedPlan(plan, this.edits_())
    this.refusedField_.set(null)
    this.isConfirming_.set(true)
    this.errorKey_.set(null)
    try {
      if (isUndoPlan(plan)) {
        await this.gemini_.operatorUndoCard(plan.steps[0])
        if (generation === this.generation_) this.showUndone_(plan, jobId)
      } else {
        const saved = await this.gemini_.operatorConfirm(sent)
        if (generation === this.generation_) this.showResult_(plan, sent, saved, jobId)
      }
    } catch (err) {
      if (generation !== this.generation_) return
      if (isUndoPlan(plan)) this.showUndoRefusal_(plan, jobId, err)
      else this.showRefusal_(plan, sent, jobId, err)
    } finally {
      if (generation === this.generation_) this.isConfirming_.set(false)
    }
  }

  /**
   * Takes one saved step back: the last done step of the last plan, or the step of a recent action (plan 1058). It is
   * the same undo: the job that saved the step and the result line show it.
   */
  async undo(recent?: Pick<OperatorRecentItem, 'stepId' | 'label'>): Promise<void> {
    if (this.isUndoing_() || this.isConfirming_()) return
    const result = this.result_()
    const line = result && result.undoIndex !== null ? result.lines[result.undoIndex] : null
    const id = recent?.stepId ?? line?.id
    if (!id) return
    const isResultLine = line?.id === id
    const name = isResultLine ? line.name : (recent?.label ?? '')
    const jobId = isResultLine ? this.resultJob_() : this.jobs_().find((job) => job.stepIds?.includes(id))?.id
    const generation = this.generation_
    this.isUndoing_.set(true)
    this.errorKey_.set(null)
    try {
      await this.gemini_.operatorUndo(id)
      if (generation !== this.generation_) return
      // A message sent meanwhile folded the result away: it does not come back.
      if (isResultLine && this.result_() === result) this.result_.set({ ...result!, undoIndex: null, undone: true })
      const text = this.undoneText_(name)
      if (jobId) {
        this.addLine_('assistant', text, jobId)
        this.changeJob_(jobId, (job) => (job.state === 'open' ? job : { ...job, state: 'cancelled', summary: text }))
      }
      // What was taken back is no fact about the next job any more.
      if (this.nextStepId_ === id) this.nextStepId_ = null
      // The open list shows it at once: on a slow line the old row would offer the same undo again.
      this.recent_.update(
        (items) =>
          items?.map((item) =>
            item.stepId === id ? { ...item, undone: true, canUndo: false, page: undefined } : item
          ) ?? null
      )
      this.changes_.update((count) => count + 1)
    } catch (err) {
      if (generation !== this.generation_) return
      const code: unknown = err instanceof HttpErrorResponse ? err.error?.error : null
      const known = UNDO_ERRORS_WITH_TEXT.find((error) => error === code)
      this.errorKey_.set(`op_undo_err_${known ?? 'unavailable'}`)
      if (known === 'nothing_to_undo' && isResultLine && this.result_() === result) {
        this.result_.set({ ...result!, undoIndex: null })
      }
      // The list offered an undo the server refuses: read it again.
      if (recent && known) this.changes_.update((count) => count + 1)
    } finally {
      if (generation === this.generation_) this.isUndoing_.set(false)
    }
  }

  /** Plan 1058: reads the recent actions; the list already read stays until the new one arrives. */
  async loadRecent(): Promise<void> {
    const generation = this.generation_
    const count = ++this.recentCount_
    const isStale = (): boolean => generation !== this.generation_ || count !== this.recentCount_
    this.isRecentLoading_.set(true)
    this.isRecentFailed_.set(false)
    try {
      const { items } = await this.gemini_.operatorActions()
      if (!isStale()) this.recent_.set(items)
    } catch {
      if (!isStale()) this.isRecentFailed_.set(true)
    } finally {
      if (!isStale()) this.isRecentLoading_.set(false)
    }
  }

  cancel(): void {
    // A save already on its way cannot be called back, so it is never reported as cancelled.
    const jobId = this.openJob_()?.id
    if (!this.pending_() || !jobId || this.isConfirming_()) return
    const expired = this.isCardExpired_()
    this.setPending_(null)
    this.choices_.set([])
    this.errorKey_.set(null)
    if (expired) {
      this.finishJob_(jobId, 'expired', this.translation_.translate('op_card_expired'))
      return
    }
    const text = this.translation_.translate('op_cancelled')
    this.addLine_('assistant', text, jobId)
    this.finishJob_(jobId, 'cancelled', text)
  }

  clear(): void {
    this.generation_++
    this.detach()
    this.jobs_.set([])
    this.nextStepId_ = null
    this.resultJob_.set(null)
    this.recent_.set(null)
    this.isRecentLoading_.set(false)
    this.isRecentFailed_.set(false)
    this.draft_.set('')
    this.setPending_(null)
    this.result_.set(null)
    this.links_.set([])
    this.choices_.set([])
    this.turnId_ = null
    this.steps_.set([])
    this.fallbackProvider_.set(null)
    this.errorKey_.set(null)
    this.isSending_.set(false)
    this.isConfirming_.set(false)
    this.isUndoing_.set(false)
    this.isUnavailable_.set(false)
  }

  private async turn_(): Promise<void> {
    const generation = this.generation_
    const job = this.openJob_()
    if (!job) return
    this.isSending_.set(true)
    const history = job.lines
      .slice(-OPERATOR_MAX_MESSAGES)
      // The server's text limit holds for the history too; the thread still shows a long reply in full.
      .map(({ role, text }) => ({ role, text: text.slice(0, OPERATOR_TEXT_MAX) }))
    // The model refuses a history that starts with its own line.
    while (history.length && history[0].role === 'assistant') history.shift()
    // A failed turn keeps the photo, so the retry sends it again.
    const photo = this.photo_
    const turnId = globalThis.crypto?.randomUUID?.() ?? `turn-${Date.now()}-${++this.turnCount_}`
    this.turnId_ = turnId
    this.steps_.set([])
    try {
      const answer: OperatorAnswer = await this.ask_(history, photo ?? undefined, job.lastStepId, turnId)
      if (generation !== this.generation_) return
      if (photo && photo === this.photo_) this.detach()
      this.addLine_('assistant', answer.reply, job.id)
      this.fallbackProvider_.set(answer.fallbackProvider ?? null)
      this.setPending_(planOf(answer))
      this.links_.set(answer.links ?? [])
      this.choices_.set(answer.choices ?? [])
    } catch (err) {
      if (generation !== this.generation_) return
      this.errorKey_.set(this.operatorErrorKey_(err))
    } finally {
      if (generation === this.generation_) this.isSending_.set(false)
      // The answer is here: a step that arrives now is late.
      if (this.turnId_ === turnId) {
        this.turnId_ = null
        this.steps_.set([])
      }
    }
  }

  /** The history with the photo, the last job's step, the open page and this turn's id, where there are such. */
  private ask_(
    history: Parameters<GeminiService['operatorTurn']>[0],
    photo: OperatorImage | undefined,
    lastStepId: string | undefined,
    turnId: string
  ): Promise<OperatorTurnResponse> {
    return this.gemini_.operatorTurn(history, photo, lastStepId, openPageOf(this.router_.url), turnId)
  }

  /** `plan` is the card that was waiting, `sent` the same card with the member's changes. */
  private showResult_(plan: OperatorPlan, sent: OperatorPlan, answer: OperatorConfirmAnswer, jobId: string): void {
    const translate = (key: string): string => this.translation_.translate(key)
    const lines = toResultLines(sent, answer, translate)
    const failed = lines.findIndex((line) => line.state === 'failed')
    // A message sent while the save ran keeps its job open.
    const isSameCard = this.pending_() === plan
    this.dropPlan_(plan)
    this.resultJob_.set(jobId)
    const stepIds = lines.filter((line) => line.state === 'ok').map((line) => line.id)
    this.changeJob_(jobId, (job) => ({ ...job, stepIds: [...(job.stepIds ?? []), ...stepIds] }))
    if (stepIds.length) this.changes_.update((count) => count + 1)
    this.result_.set({
      lines,
      undoIndex: undoIndexOf(lines),
      undone: false,
      stoppedAt: failed === -1 ? null : failed + 1
    })
    this.links_.set(this.recordLinks_(sent, lines))
    this.refreshEvents_(sent, lines)
    const summary = operatorResultSummary(lines, translate)
    this.addLine_('assistant', summary, jobId)
    const saved = lines.find((line) => line.state === 'ok')?.id
    if (isSameCard) {
      this.finishJob_(jobId, saved ? 'saved' : 'cancelled', summary)
      this.nextStepId_ = saved ?? null
    } else if (saved) {
      this.changeJob_(jobId, (job) => ({ ...job, lastStepId: saved }))
    }
  }

  /** The undo card of a typed request went through. */
  private showUndone_(plan: OperatorPlan, jobId: string): void {
    const [step] = plan.steps
    const isSameCard = this.pending_() === plan
    this.dropPlan_(plan)
    const text = this.undoneText_(step.label)
    this.changes_.update((count) => count + 1)
    this.addLine_('assistant', text, jobId)
    if (isSameCard) this.finishJob_(jobId, 'saved', text)
    if (step.type === 'menuEvents' && step.targetId) routeLiveChange('menuEvents', [step.targetId], 'update')
  }

  private showUndoRefusal_(plan: OperatorPlan, jobId: string, err: unknown): void {
    const code: unknown = err instanceof HttpErrorResponse ? err.error?.error : null
    if (code === 'expired') {
      this.expireCard_(plan, jobId)
      return
    }
    const known = UNDO_ERRORS_WITH_TEXT.find((error) => error === code)
    this.errorKey_.set(`op_undo_err_${known ?? 'unavailable'}`)
    if (known || code === 'conflict' || code === 'not_found') this.dropPlan_(plan)
  }

  /** The server refused a card for its age: the job ends as expired. */
  private expireCard_(plan: OperatorPlan, jobId: string): void {
    this.errorKey_.set('op_err_expired')
    if (this.pending_() !== plan) return
    this.setPending_(null)
    this.finishJob_(jobId, 'expired', this.translation_.translate('op_card_expired'))
  }

  private undoneText_(name: string): string {
    return this.translation_.translate('op_undone').replace('{name}', () => name)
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
  private showRefusal_(plan: OperatorPlan, sent: OperatorPlan, jobId: string, err: unknown): void {
    const failure: OperatorConfirmFailure | null = err instanceof HttpErrorResponse ? err.error : null
    // Plan 1059: a refused value with nothing saved yet keeps the card, with the field marked and the typed text.
    const step = plan.steps[failure?.failedStep ?? 0]
    if (failure?.field && step?.editable?.[failure.field] && !failure.done?.length) {
      this.errorKey_.set(operatorConfirmErrorKey(failure.error))
      this.refusedField_.set({ stepId: step.id, field: failure.field })
      return
    }
    if (plan.steps.length > 1 && typeof failure?.failedStep === 'number') {
      this.showResult_(plan, sent, failure, jobId)
      return
    }
    if (failure?.error === 'expired') {
      this.expireCard_(plan, jobId)
      return
    }
    this.errorKey_.set(operatorConfirmErrorKey(failure?.error))
    if (failure && DROP_PLAN_ERRORS.includes(failure.error)) this.dropPlan_(plan)
  }

  /** A question asked meanwhile may have brought a newer card: that one stays. */
  private dropPlan_(plan: OperatorPlan): void {
    if (this.pending_() === plan) this.setPending_(null)
  }

  /** One timer for the waiting card: it expires ten minutes after the answer that brought it. */
  private setPending_(plan: OperatorPlan | null): void {
    if (this.expiryTimer_ !== null) clearTimeout(this.expiryTimer_)
    this.expiryTimer_ = null
    this.isCardExpired_.set(false)
    this.edits_.set({})
    this.refusedField_.set(null)
    this.pending_.set(plan)
    if (!plan) return
    this.expiryTimer_ = setTimeout(() => this.isCardExpired_.set(true), OPERATOR_JOB_IDLE_MS)
  }

  private isStale_(): boolean {
    const last = this.openJob_()?.lines.at(-1)
    return !!last && Date.now() - last.at >= OPERATOR_JOB_IDLE_MS
  }

  private closeStaleJob_(): void {
    const job = this.openJob_()
    if (!job || !this.isStale_()) return
    if (this.pending_()) {
      this.finishJob_(job.id, 'expired', this.translation_.translate('op_card_expired'))
      this.setPending_(null)
      return
    }
    // A question shows its first words.
    this.finishJob_(job.id, 'answered', job.lines[0].text)
  }

  private startJob_(): void {
    const job: OperatorJob = {
      id: `op-job-${++this.jobCount_}`,
      lines: [],
      state: 'open',
      summary: '',
      ...(this.nextStepId_ && { lastStepId: this.nextStepId_ })
    }
    this.nextStepId_ = null
    this.jobs_.update((list) => [...list, job])
  }

  private changeJob_(id: string, change: (job: OperatorJob) => OperatorJob): void {
    this.jobs_.update((list) => list.map((job) => (job.id === id ? change(job) : job)))
  }

  private finishJob_(id: string, state: OperatorJobState, summary: string): void {
    this.changeJob_(id, (job) => ({ ...job, state, summary }))
  }

  private addLine_(role: 'user' | 'assistant', text: string, jobId = this.openJob_()?.id): void {
    const line: OperatorChatLine = { id: `op-${++this.lineCount_}`, role, text, at: Date.now() }
    if (jobId) this.changeJob_(jobId, (job) => ({ ...job, lines: [...job.lines, line] }))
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
