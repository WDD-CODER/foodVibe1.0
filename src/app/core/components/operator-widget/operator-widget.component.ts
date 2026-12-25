import { NgTemplateOutlet } from '@angular/common'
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
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { OPERATOR_TEXT_MAX } from '@schemas/ai-operator.schema'
import type { Message } from '@models/conversation.model'
import { GeminiService } from '@services/gemini.service'
import { OperatorChatService } from '@services/operator-chat.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import {
  buildStepViews,
  cardTitleOf,
  fillWords,
  lastDoneIndex,
  type OperatorCardValue
} from 'src/app/core/utils/operator-card-format.util'
import { ChatThreadComponent } from 'src/app/shared/chat-thread/chat-thread.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/** The example questions of an empty chat. */
const STARTER_KEYS = ['op_starter_1', 'op_starter_2', 'op_starter_3', 'op_starter_4', 'op_starter_5'] as const

const RESULT_ICONS = { ok: 'circle-check', failed: 'circle-x', skipped: 'minus' } as const

/**
 * Plan 1009: the operator assistant as a small panel, opened from the floating button. It is created on open and
 * destroyed on close; the conversation and the typed line live in `OperatorChatService`. Proposed changes show as a
 * card of one or more steps and nothing is saved until the confirm button is pressed (plan 1014).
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
  private readonly injector_ = inject(Injector)
  private readonly router_ = inject(Router)

  /** Sits higher, on the page whose bottom bar lifts the floating button. */
  readonly raised = input(false)

  /** The widget is done: its fade-out ended. */
  readonly closed = output<void>()

  protected readonly textMax = OPERATOR_TEXT_MAX
  protected readonly starterKeys = STARTER_KEYS
  protected readonly resultIcons = RESULT_ICONS
  protected readonly closing_ = signal(false)
  private isDestroyed_ = false

  private readonly panel_ = viewChild.required<ElementRef<HTMLElement>>('panel')
  private readonly closeButton_ = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton')
  private readonly box_ = viewChild<ElementRef<HTMLTextAreaElement>>('box')
  private readonly end_ = viewChild<ElementRef<HTMLElement>>('end')
  private readonly confirmButton_ = viewChild<ElementRef<HTMLButtonElement>>('confirmButton')

  protected readonly thread = computed<Message[]>(() =>
    this.chat.messages().map((line) => ({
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
    }))
  )

  protected readonly now = computed(() => {
    this.chat.messages()
    return Date.now()
  })

  protected readonly modelSwitch = computed(() => this.gemini_.modelSwitch())

  private readonly translate_ = (key: string): string => this.translation_.translate(key)

  protected readonly card = computed(() => {
    const plan = this.chat.pending()
    return plan && { title: cardTitleOf(plan, this.translate_), steps: buildStepViews(plan, this.translate_) }
  })

  /** The line that was taken back. */
  protected readonly undoneIndex = computed(() => {
    const result = this.chat.result()
    return result?.undone ? lastDoneIndex(result.lines) : null
  })

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.isDestroyed_ = true))

    afterNextRender(() => {
      const target = this.confirmButton_() ?? this.box_() ?? this.closeButton_()
      target.nativeElement.focus({ preventScroll: true })
    })

    // After a new message, card or result: show the newest line. A new card takes the focus, and gives it back to the box.
    let hadCard = false
    effect(() => {
      const count = this.chat.messages().length
      const card = this.chat.pending()
      this.chat.result()
      this.chat.links()
      const cardGone = hadCard && !card
      hadCard = !!card
      if (!count && !card) return
      afterNextRender(
        () => {
          this.scrollToEnd_()
          if (card) this.confirmButton_()?.nativeElement.focus()
          else if (cardGone && document.activeElement === document.body) this.box_()?.nativeElement.focus()
        },
        { injector: this.injector_ }
      )
    })
  }

  protected sendDisabledWhy(): string | null {
    if (this.chat.isSending()) return this.translation_.translate('op_why_sending')
    return this.chat.draft().trim() ? null : this.translation_.translate('op_why_empty')
  }

  protected newChatDisabledWhy(): string | null {
    return this.chat.messages().length ? null : this.translation_.translate('op_why_no_chat')
  }

  /** Why the card and the undo buttons wait. */
  protected busyWhy(): string | null {
    return this.chat.isConfirming() || this.chat.isUndoing() ? this.translation_.translate('why_busy') : null
  }

  protected asList(value: OperatorCardValue): string[] | null {
    return Array.isArray(value) ? value : null
  }

  protected words(key: string, values: Record<string, string>): string {
    return fillWords(this.translate_, key, values)
  }

  protected openPage(page: string): void {
    void this.router_.navigateByUrl(page)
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
    if (!text.trim() || this.chat.isSending()) return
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
