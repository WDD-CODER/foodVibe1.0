import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { Router } from '@angular/router'
import { LucideAngularModule, Paperclip } from 'lucide-angular'
import { OPERATOR_TEXT_MAX } from '@schemas/ai-operator.schema'
import type { Message } from '@models/conversation.model'
import { GeminiService } from '@services/gemini.service'
import { OperatorChatService, type OperatorChatLine, type OperatorJobState } from '@services/operator-chat.service'
import { TranslationService } from '@services/translation.service'
import { buildStepViews, operatorCardTitle, undoIndexOf } from 'src/app/core/utils/operator-card-format.util'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ChatThreadComponent } from 'src/app/shared/chat-thread/chat-thread.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/** The example questions of an empty chat. */
const STARTER_KEYS = ['op_starter_1', 'op_starter_2', 'op_starter_3', 'op_starter_4', 'op_starter_5'] as const

/** Plan 1055: the icon of a finished job's line. */
const JOB_ICONS: Readonly<Record<Exclude<OperatorJobState, 'open'>, string>> = {
  saved: 'circle-check',
  cancelled: 'circle-x',
  expired: 'clock',
  answered: 'message-circle'
}

function toMessage(line: OperatorChatLine): Message {
  return {
    _id: line.id,
    businessId: '',
    conversationId: '',
    providerMessageId: '',
    direction: line.role === 'user' ? 'in' : 'out',
    author: line.role === 'user' ? 'guest' : 'ai',
    kind: 'text',
    status: 'sent',
    text: line.text,
    at: line.at
  }
}

/**
 * Plan 1009: the operator assistant as a small panel, opened from the floating button. It is created on open and
 * destroyed on close; the conversation and the typed line live in `OperatorChatService`. A proposed change shows as a
 * card and nothing is saved until the confirm button is pressed. Plan 1014: the card holds a plan of steps in words
 * after the confirm every step has a line, and the last done one can be taken back.
 */
@Component({
  selector: 'app-operator-widget',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    LucideAngularModule,
    TranslatePipe,
    ChatThreadComponent,
    EmptyStateComponent,
    LoaderComponent,
    ScrollAreaComponent,
    DisabledWhyDirective
  ],
  templateUrl: './operator-widget.component.html',
  styleUrl: './operator-widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OperatorWidgetComponent {
  protected readonly chat = inject(OperatorChatService)
  private readonly gemini_ = inject(GeminiService)
  private readonly translation_ = inject(TranslationService)
  private readonly router_ = inject(Router)
  private readonly injector_ = inject(Injector)

  /** Sits higher, on the page whose bottom bar lifts the floating button. */
  readonly raised = input(false)

  /** The widget is done: its fade-out ended. */
  readonly closed = output<void>()

  protected readonly textMax = OPERATOR_TEXT_MAX
  protected readonly attachIcon = Paperclip
  protected readonly starterKeys = STARTER_KEYS
  protected readonly closing_ = signal(false)
  private isDestroyed_ = false

  private readonly panel_ = viewChild.required<ElementRef<HTMLElement>>('panel')
  private readonly closeButton_ = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton')
  private readonly box_ = viewChild<ElementRef<HTMLTextAreaElement>>('box')
  private readonly end_ = viewChild<ElementRef<HTMLElement>>('end')
  private readonly confirmButton_ = viewChild<ElementRef<HTMLButtonElement>>('confirmButton')

  protected readonly thread = computed<Message[]>(() => this.chat.messages().map(toMessage))

  /** The ids of the finished jobs the member opened. */
  private readonly expanded_ = signal<ReadonlySet<string>>(new Set())

  /** Plan 1055: the finished jobs, one line each; an opened one with its messages. */
  protected readonly finishedJobs = computed(() => {
    const expanded = this.expanded_()
    return this.chat.jobs().flatMap((job) =>
      job.state === 'open'
        ? []
        : [
            {
              id: job.id,
              state: job.state,
              icon: JOB_ICONS[job.state],
              summary: job.summary,
              label: `${job.summary} — ${this.translate_('op_job_open')}`,
              isExpanded: expanded.has(job.id),
              thread: job.lines.map(toMessage)
            }
          ]
    )
  })

  protected readonly now = computed(() => {
    this.chat.jobs()
    return Date.now()
  })

  protected readonly modelSwitch = computed(() => this.gemini_.modelSwitch())

  private readonly translate_ = (key: string): string => this.translation_.translate(key)

  /** The plan that waits, in words. */
  protected readonly card = computed(() => {
    const plan = this.chat.pending()
    return plan && { title: operatorCardTitle(plan, this.translate_), steps: buildStepViews(plan, this.translate_) }
  })

  /** The line that was taken back, once the undo went through. */
  protected readonly undoneIndex = computed(() => {
    const result = this.chat.result()
    return result?.undone ? undoIndexOf(result.lines) : null
  })

  /** Why the card and the undo wait: a save or an undo is on its way. */
  protected readonly busyWhy = computed(() =>
    this.chat.isConfirming() || this.chat.isUndoing() ? this.translate_('why_busy') : null
  )

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.isDestroyed_ = true))
    this.chat.refresh()

    afterNextRender(() => {
      const target = this.confirmButton_() ?? this.box_() ?? this.closeButton_()
      target.nativeElement.focus({ preventScroll: true })
    })

    // After a new message or card: show the newest line. A new card takes the focus; the box takes it back when the card or
    // the undo button goes.
    let hadCard = false
    let wasUndone = false
    let wasExpired = false
    effect(() => {
      const count = this.chat.jobs().length + this.chat.messages().length
      const card = this.chat.pending()
      const isExpired = this.chat.isCardExpired()
      this.chat.links()
      const isUndone = !!this.chat.result()?.undone
      const buttonGone = (hadCard && !card) || (isUndone && !wasUndone) || (isExpired && !wasExpired)
      hadCard = !!card
      wasUndone = isUndone
      wasExpired = isExpired
      if (!count && !card) return
      afterNextRender(
        () => {
          this.scrollToEnd_()
          const confirm = card ? this.confirmButton_() : undefined
          if (confirm) confirm.nativeElement.focus()
          else if (buttonGone && document.activeElement === document.body) this.box_()?.nativeElement.focus()
        },
        { injector: this.injector_ }
      )
    })
  }

  protected sendDisabledWhy(): string | null {
    if (this.chat.isSending()) return this.translation_.translate('op_why_sending')
    return this.chat.draft().trim() || this.chat.attachment() ? null : this.translation_.translate('op_why_empty')
  }

  protected attachDisabledWhy(): string | null {
    return this.chat.isSending() ? this.translation_.translate('op_why_sending') : null
  }

  protected onFile(input: HTMLInputElement): void {
    const file = input.files?.[0]
    // Emptied, so choosing the same file again is a change too.
    input.value = ''
    if (file) void this.chat.attach(file)
  }

  protected removePhoto(): void {
    this.chat.detach()
    // The button goes with the photo: the box takes the focus.
    this.box_()?.nativeElement.focus()
  }

  protected newChatDisabledWhy(): string | null {
    return this.chat.jobs().length ? null : this.translation_.translate('op_why_no_chat')
  }

  protected toggleJob(id: string): void {
    this.expanded_.update((open) => {
      const next = new Set(open)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent
    if (key.shiftKey || key.isComposing) return
    key.preventDefault()
    this.submit()
  }

  protected onEscape(event: Event): void {
    // Escape goes one step back: nothing on the page behind reacts to the same press.
    event.stopPropagation()
    this.close()
  }

  protected cancelCard(event: Event): void {
    event.stopPropagation()
    this.chat.cancel()
  }

  /** Opens the page where the member does it by hand; the widget stays open. */
  protected openPage(page: string): void {
    void this.router_.navigateByUrl(page)
  }

  protected linkText(label: string): string {
    return this.translate_('op_link').replace('{label}', () => label)
  }

  /** Says who answered when it was not the main AI provider: `gemini` is shown as "Gemini". */
  protected fallbackText(provider: string): string {
    const name = provider.charAt(0).toUpperCase() + provider.slice(1)
    return this.translate_('ai_answered_by_fallback').replace('{{provider}}', () => name)
  }

  protected undoneText(name: string): string {
    return this.translate_('op_undone').replace('{name}', () => name)
  }

  protected close(): void {
    if (this.closing_()) return
    this.closing_.set(true)
    afterNextRender(
      () => {
        // The fade-out; under reduced motion there is none and the list is empty.
        const fades = this.panel_().nativeElement.getAnimations()
        void Promise.allSettled(fades.map((fade) => fade.finished)).then(() => {
          if (!this.isDestroyed_) this.closed.emit()
        })
      },
      { injector: this.injector_ }
    )
  }

  protected submit(event?: Event): void {
    event?.preventDefault()
    const text = this.chat.draft()
    if ((!text.trim() && !this.chat.attachment()) || this.chat.isSending()) return
    this.ask_(text)
  }

  protected askStarter(key: string): void {
    this.ask_(this.translation_.translate(key))
  }

  private ask_(text: string): void {
    const box = this.box_()?.nativeElement
    if (box) {
      box.value = ''
      box.focus()
    }
    void this.chat.send(text)
  }

  protected retry(): void {
    void this.chat.retry()
  }

  protected switchModel(): void {
    this.gemini_.acceptModelSwitch()
    this.retry()
  }

  protected switchLabel(to: string): string {
    return this.translation_.translate('ai_model_switch_to').replace('{model}', to)
  }

  private scrollToEnd_(): void {
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.end_()?.nativeElement.scrollIntoView({ block: 'end', behavior: reduced ? 'auto' : 'smooth' })
  }
}
