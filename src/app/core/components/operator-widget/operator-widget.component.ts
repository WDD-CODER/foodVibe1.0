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
import { LucideAngularModule } from 'lucide-angular'
import { OPERATOR_TEXT_MAX, type OperatorProposal } from '@schemas/ai-operator.schema'
import type { Message } from '@models/conversation.model'
import { GeminiService } from '@services/gemini.service'
import { OperatorChatService } from '@services/operator-chat.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ChatThreadComponent } from 'src/app/shared/chat-thread/chat-thread.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

export interface OperatorCardRow {
  key: string
  label: string
  after: string
  before: string | null
}

/** The example questions of an empty chat. */
const STARTER_KEYS = ['op_starter_1', 'op_starter_2', 'op_starter_3', 'op_starter_4'] as const

const snakeCase = (value: string): string => value.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/** A JSON value of a proposal as the card shows it, until plan 1014 words lists and rows. */
function asText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map(asText).join(', ')
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/**
 * Plan 1009: the operator assistant as a small panel, opened from the floating button. It is created on open and
 * destroyed on close; the conversation and the typed line live in `OperatorChatService`. A proposed change shows as a
 * card and nothing is saved until the confirm button is pressed.
 */
@Component({
  selector: 'app-operator-widget',
  standalone: true,
  imports: [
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

  /** Sits higher, on the page whose bottom bar lifts the floating button. */
  readonly raised = input(false)

  /** The widget is done: its fade-out ended. */
  readonly closed = output<void>()

  protected readonly textMax = OPERATOR_TEXT_MAX
  protected readonly starterKeys = STARTER_KEYS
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

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.isDestroyed_ = true))

    afterNextRender(() => {
      const target = this.confirmButton_() ?? this.box_() ?? this.closeButton_()
      target.nativeElement.focus({ preventScroll: true })
    })

    // After a new message or card: show the newest line. A new card takes the focus, and gives it back to the box.
    let hadCard = false
    effect(() => {
      const count = this.chat.messages().length
      const card = this.chat.pending()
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

  protected cardTitle(proposal: OperatorProposal): string {
    const type = this.translation_.translate(`op_type_${snakeCase(proposal.type)}`)
    return this.translation_.translate(`op_card_title_${proposal.kind}`).replace('{type}', type)
  }

  protected cardRows(proposal: OperatorProposal): OperatorCardRow[] {
    return Object.entries(proposal.fields).map(([key, after]) => ({
      key,
      after: asText(after),
      label: this.fieldLabel_(key),
      before: proposal.before && Object.hasOwn(proposal.before, key) ? asText(proposal.before[key]) : null
    }))
  }

  private fieldLabel_(key: string): string {
    const dictionaryKey = `op_field_${key === 'nameHebrew' ? 'name' : snakeCase(key)}`
    const label = this.translation_.translate(dictionaryKey)
    return label === dictionaryKey ? key : label
  }

  private scrollToEnd_(): void {
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.end_()?.nativeElement.scrollIntoView({ block: 'end', behavior: reduced ? 'auto' : 'smooth' })
  }
}
