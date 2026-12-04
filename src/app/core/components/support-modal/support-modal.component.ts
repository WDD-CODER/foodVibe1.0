import { ChangeDetectionStrategy, Component, computed, inject, OnInit, output, signal } from '@angular/core'
import { Router } from '@angular/router'
import { DatePipe } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { SUPPORT_MESSAGE_MIN, type SupportReport, type SupportReportStatus } from '@schemas/support-report.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { SupportService } from '@services/support.service'

type Tab = 'send' | 'inbox'
type SendState = 'form' | 'sending' | 'thanks' | 'failed' | 'rate_limited'
type InboxFilter = 'all' | SupportReportStatus

const FILTERS: readonly InboxFilter[] = ['all', 'new', 'seen', 'done']

/**
 * Plan 840: "Report a problem or an idea" popup opened from the top bar. Any signed-in user sends a message (the server
 * adds the person, the business and the recent errors); the platform admin also gets a second tab that lists, marks and
 * deletes every report. A failed send keeps the typed text.
 */
@Component({
  selector: 'app-support-modal',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    ModalShellComponent,
    TooltipDirective,
    DisabledWhyDirective,
    EmptyStateComponent,
    LoaderComponent
  ],
  templateUrl: './support-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupportModalComponent implements OnInit {
  private readonly support = inject(SupportService)
  private readonly router = inject(Router)
  private readonly userService = inject(UserService)
  private readonly translation = inject(TranslationService)
  private readonly confirmModal = inject(ConfirmModalService)

  readonly closed = output<void>()

  protected readonly min = SUPPORT_MESSAGE_MIN
  protected readonly filters = FILTERS
  protected readonly isPlatformAdmin_ = this.userService.isPlatformAdmin_
  protected readonly whatsappUrl_ = this.support.whatsappUrl_

  protected readonly tab_ = signal<Tab>('send')
  protected readonly kind_ = signal<'problem' | 'idea'>('problem')
  protected readonly message_ = signal('')
  protected readonly state_ = signal<SendState>('form')

  protected readonly inboxRows_ = signal<SupportReport[]>([])
  protected readonly inboxFilter_ = signal<InboxFilter>('all')
  protected readonly isInboxLoading_ = signal(false)
  protected readonly hasInboxError_ = signal(false)
  protected readonly openLogsId_ = signal<string | null>(null)

  /** The current screen path, without any query or hash. */
  private readonly screen_ = computed(() => this.router.url.split(/[?#]/)[0])

  protected readonly isShort_ = computed(() => this.message_().trim().length < SUPPORT_MESSAGE_MIN)
  protected readonly isSending_ = computed(() => this.state_() === 'sending')
  /** Why the send button cannot be used (translated); null when it can. */
  protected readonly sendWhy_ = computed<string | null>(() =>
    this.isShort_() || this.isSending_() ? this.translation.translate('support_message_short') : null
  )

  /** The WhatsApp link with the text and the screen filled in; null when the host has no number. */
  protected readonly whatsappHref_ = computed<string | null>(() => {
    const base = this.whatsappUrl_()
    if (!base) return null
    const text = this.translation.translate('support_whatsapp_text').replace('{screen}', this.screen_())
    return `${base}?text=${encodeURIComponent(text)}`
  })

  ngOnInit(): void {
    void this.support.config()
  }

  protected setTab(tab: Tab): void {
    this.tab_.set(tab)
    if (tab === 'inbox') void this.loadInbox()
  }

  protected setKind(kind: 'problem' | 'idea'): void {
    this.kind_.set(kind)
  }

  protected onMessage(value: string): void {
    this.message_.set(value)
    if (this.state_() === 'failed' || this.state_() === 'rate_limited') this.state_.set('form')
  }

  protected async send(): Promise<void> {
    if (this.isShort_() || this.isSending_()) return
    this.state_.set('sending')
    const result = await this.support.send({
      kind: this.kind_(),
      message: this.message_().trim(),
      page: this.screen_()
    })
    if (result.ok) {
      this.message_.set('')
      this.state_.set('thanks')
    } else {
      this.state_.set(result.reason === 'rate_limited' ? 'rate_limited' : 'failed')
    }
  }

  protected async loadInbox(): Promise<void> {
    this.isInboxLoading_.set(true)
    this.hasInboxError_.set(false)
    try {
      const filter = this.inboxFilter_()
      this.inboxRows_.set(await this.support.list(filter === 'all' ? undefined : filter))
    } catch {
      this.hasInboxError_.set(true)
    } finally {
      this.isInboxLoading_.set(false)
    }
  }

  protected setFilter(filter: InboxFilter): void {
    this.inboxFilter_.set(filter)
    void this.loadInbox()
  }

  protected toggleLogs(id: string): void {
    this.openLogsId_.update((current) => (current === id ? null : id))
  }

  protected async mark(row: SupportReport, status: SupportReportStatus): Promise<void> {
    try {
      await this.support.setStatus(row._id, status)
      await this.loadInbox()
    } catch {
      this.hasInboxError_.set(true)
    }
  }

  protected async remove(row: SupportReport): Promise<void> {
    const ok = await this.confirmModal.open('support_delete_confirm')
    if (!ok) return
    try {
      await this.support.remove(row._id)
      await this.loadInbox()
    } catch {
      this.hasInboxError_.set(true)
    }
  }

  protected close(): void {
    this.closed.emit()
  }
}
