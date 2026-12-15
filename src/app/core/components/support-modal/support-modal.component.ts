import { ChangeDetectionStrategy, Component, computed, inject, OnInit, output, signal } from '@angular/core'
import { DatePipe } from '@angular/common'
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { SupportReport, SupportReportStatus } from '@schemas/support-report.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { SupportService, supportPage, type SupportKind } from '@services/support.service'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

const MESSAGE_MIN = 5
const MESSAGE_MAX = 2000

type SendState = 'idle' | 'sending' | 'sent' | 'failed' | 'rate_limited'
type InboxState = 'loading' | 'error' | 'ready'
type Tab = 'send' | 'inbox'
type InboxFilter = 'all' | SupportReportStatus

/**
 * Plan 840: "Report a problem". Every signed-in person sends a problem or an idea; the server adds the person, the
 * business and the recent errors. The platform admin also gets a second tab with every report received.
 */
@Component({
  selector: 'app-support-modal',
  standalone: true,
  imports: [
    DatePipe,
    LucideAngularModule,
    TranslatePipe,
    ModalShellComponent,
    EmptyStateComponent,
    LoaderComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './support-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupportModalComponent implements OnInit {
  private readonly support = inject(SupportService)
  private readonly userService = inject(UserService)
  private readonly translation = inject(TranslationService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly router = inject(Router)

  readonly closed = output<void>()

  protected readonly messageMax = MESSAGE_MAX
  protected readonly filters: readonly InboxFilter[] = ['all', 'new', 'seen', 'done']
  protected readonly isPlatformAdmin_ = this.userService.isPlatformAdmin_
  protected readonly whatsappUrl_ = this.support.whatsappUrl_

  protected readonly tab_ = signal<Tab>('send')
  protected readonly kind_ = signal<SupportKind>('problem')
  protected readonly message_ = signal('')
  protected readonly sendState_ = signal<SendState>('idle')

  protected readonly inboxState_ = signal<InboxState>('loading')
  protected readonly filter_ = signal<InboxFilter>('all')
  protected readonly rows_ = signal<SupportReport[]>([])
  protected readonly openLogs_ = signal<ReadonlySet<string>>(new Set())

  /** The screen the dialog was opened on: no query, no hash. */
  private readonly page_ = supportPage(this.router.url)

  protected readonly tooShort_ = computed(() => this.message_().trim().length < MESSAGE_MIN)
  protected readonly sendWhy_ = computed(() => {
    if (this.sendState_() === 'sending') return this.translation.translate('support_sending')
    if (this.tooShort_()) return this.translation.translate('support_message_short')
    return null
  })
  /** The WhatsApp link with the help text already filled, or null when there is no number. */
  protected readonly whatsappHref_ = computed(() => {
    const url = this.whatsappUrl_()
    if (!url) return null
    const text = this.translation.translate('support_whatsapp_text').replace('{screen}', this.page_)
    return `${url}?text=${encodeURIComponent(text)}`
  })

  ngOnInit(): void {
    void this.support.config()
  }

  protected setMessage(value: string): void {
    this.message_.set(value)
    if (this.sendState_() === 'failed' || this.sendState_() === 'rate_limited') this.sendState_.set('idle')
  }

  protected async send(): Promise<void> {
    if (this.sendWhy_()) return
    this.sendState_.set('sending')
    const result = await this.support.send({ kind: this.kind_(), message: this.message_().trim(), page: this.page_ })
    if (result.ok) {
      this.message_.set('')
      this.kind_.set('problem')
      this.sendState_.set('sent')
      return
    }
    this.sendState_.set(result.reason === 'rate_limited' ? 'rate_limited' : 'failed')
  }

  protected openTab(tab: Tab): void {
    this.tab_.set(tab)
    if (tab === 'inbox' && this.isPlatformAdmin_()) void this.loadInbox()
  }

  protected setFilter(filter: InboxFilter): void {
    this.filter_.set(filter)
    void this.loadInbox()
  }

  protected async loadInbox(): Promise<void> {
    if (!this.isPlatformAdmin_()) return
    this.inboxState_.set('loading')
    try {
      const filter = this.filter_()
      this.rows_.set(await this.support.list(filter === 'all' ? undefined : filter))
      this.inboxState_.set('ready')
    } catch {
      this.inboxState_.set('error')
    }
  }

  protected toggleLogs(id: string): void {
    this.openLogs_.update((open) => {
      const next = new Set(open)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  protected async mark(row: SupportReport, status: SupportReportStatus): Promise<void> {
    try {
      await this.support.setStatus(row._id, status)
      await this.loadInbox()
    } catch {
      this.inboxState_.set('error')
    }
  }

  protected async remove(row: SupportReport): Promise<void> {
    const ok = await this.confirmModal.open('support_delete_confirm', { variant: 'danger', saveLabel: 'delete' })
    if (!ok) return
    try {
      await this.support.remove(row._id)
      await this.loadInbox()
    } catch {
      this.inboxState_.set('error')
    }
  }
}
