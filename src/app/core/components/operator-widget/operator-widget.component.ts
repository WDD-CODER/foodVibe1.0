import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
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

const snakeCase = (value: string): string => value.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/**
 * Plan 1009: the operator assistant's chat as a small widget over the page (it was plan 1007's page). The conversation
 * and the typed draft live in `OperatorChatService`; a proposed change shows as a card and nothing is saved until the
 * confirm button is pressed.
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

  /** True on a page whose floating button sits higher (a bottom bar). */
  readonly raised = input(false)
  readonly closed = output<void>()

  protected readonly textMax = OPERATOR_TEXT_MAX
  protected readonly starterKeys = ['op_starter_1', 'op_starter_2', 'op_starter_3', 'op_starter_4']

  private readonly box_ = viewChild<ElementRef<HTMLTextAreaElement>>('box')
  private readonly end_ = viewChild<ElementRef<HTMLElement>>('end')
  private readonly confirmButton_ = viewChild<ElementRef<HTMLButtonElement>>('confirmButton')
  private readonly closeButton_ = viewChild<ElementRef<HTMLButtonElement>>('closeButton')

  protected readonly thread_ = computed<Message[]>(() =>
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

  protected readonly now_ = computed(() => {
    this.chat.messages()
    return Date.now()
  })

  protected readonly modelSwitch_ = computed(() => this.gemini_.modelSwitch())

  constructor() {
    // On open: the box, or the confirm button when a card waits (the close button when there is neither).
    afterNextRender(() => (this.confirmButton_() ?? this.box_() ?? this.closeButton_())?.nativeElement.focus())

    // After a new message or card: show the newest line; a new card also takes the focus.
    effect(() => {
      const count = this.chat.messages().length
      const card = this.chat.pending()
      if (!count && !card) return
      afterNextRender(
        () => {
          this.scrollToEnd_()
          if (card) this.confirmButton_()?.nativeElement.focus()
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

  protected close(): void {
    this.closed.emit()
  }

  protected onKeydown(event: Event): void {
    const key = event as KeyboardEvent
    if (key.shiftKey || key.isComposing) return
    key.preventDefault()
    this.submit()
  }

  protected submit(event?: Event): void {
    event?.preventDefault()
    const text = this.chat.draft()
    if (!text.trim() || this.chat.isSending()) return
    const box = this.box_()?.nativeElement
    if (box) box.value = ''
    this.focusBox_()
    void this.chat.send(text)
  }

  protected sendStarter(key: string): void {
    this.focusBox_()
    void this.chat.send(this.translation_.translate(key))
  }

  // The pressed control goes away with the card or the error line: the focus goes to the box, so Escape still works.
  protected async confirm(): Promise<void> {
    await this.chat.confirm()
    if (!this.chat.pending()) this.focusBox_()
  }

  protected cancel(event?: Event): void {
    // Escape in the card cancels the card only, never the widget.
    event?.stopPropagation()
    this.chat.cancel()
    this.focusBox_()
  }

  protected retry(): void {
    this.focusBox_()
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
    return this.translation_.translate(`op_card_title_${proposal.action}`).replace('{type}', type)
  }

  protected cardRows(proposal: OperatorProposal): OperatorCardRow[] {
    return Object.entries(proposal.fields).map(([key, after]) => ({
      key,
      after,
      label: this.fieldLabel_(key),
      before: proposal.before && Object.hasOwn(proposal.before, key) ? proposal.before[key] : null
    }))
  }

  private fieldLabel_(key: string): string {
    const dictionaryKey = `op_field_${key === 'nameHebrew' ? 'name' : snakeCase(key)}`
    const label = this.translation_.translate(dictionaryKey)
    return label === dictionaryKey ? key : label
  }

  private focusBox_(): void {
    this.box_()?.nativeElement.focus()
  }

  private scrollToEnd_(): void {
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.end_()?.nativeElement.scrollIntoView({ block: 'end', behavior: reduced ? 'auto' : 'smooth' })
  }
}
