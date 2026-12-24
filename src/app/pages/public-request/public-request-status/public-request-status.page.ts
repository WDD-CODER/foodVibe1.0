import { DOCUMENT } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, NgZone, signal } from '@angular/core'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { waLink } from 'src/app/core/utils/wa-link.util'
import { PublicRequestService, type PublicRequestStatus, type StatusResult } from '../services/public-request.service'
import { PublicBrandComponent } from '../components/public-brand/public-brand.component'
import { bookingIcs, downloadIcs } from '../services/booking-calendar.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

const DEFAULT_MINUTES = 120

type PageState = 'loading' | 'ready' | 'not_found' | 'failed'

const WAITING: readonly string[] = ['new', 'qualified', 'needs_info']
/** Plan 961: the statuses a reply can still arrive in; the page asks again only in these. */
const OPEN: readonly string[] = [...WAITING, 'approved']
const REFRESH_MS = 30_000

/**
 * Plan 555 (C-PUBLIC): the guest's own status page, `/book/:slug/r/:token`. The token is the only key; the page shows
 * the status, never the phone or the answers. A waiting request can be cancelled after a confirm.
 * Plan 961: while a reply can still arrive the page asks again every 30 seconds, silently.
 */
@Component({
  selector: 'app-public-request-status-page',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    PublicBrandComponent,
    DisabledWhyDirective
  ],
  providers: [PublicRequestService],
  templateUrl: './public-request-status.page.html',
  styleUrl: '../public-request.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PublicRequestStatusPage {
  private readonly route = inject(ActivatedRoute)
  private readonly api = inject(PublicRequestService)
  private readonly confirm = inject(ConfirmModalService)
  private readonly translation = inject(TranslationService)
  private readonly userMsg = inject(UserMsgService)
  private readonly document = inject(DOCUMENT)
  private readonly zone = inject(NgZone)
  private readonly destroyRef = inject(DestroyRef)
  private isRefreshing_ = false

  protected readonly slug = this.route.snapshot.paramMap.get('slug') ?? ''
  private readonly token = this.route.snapshot.paramMap.get('token') ?? ''
  protected readonly state_ = signal<PageState>('loading')
  protected readonly status_ = signal<PublicRequestStatus | null>(null)
  protected readonly isCancelling_ = signal(false)
  protected readonly isConfirming_ = signal(false)
  protected readonly tooLate_ = signal(false)
  protected readonly arrivalConfirmed_ = signal(false)

  protected readonly isBookingConfirmed_ = computed(() => this.status_()?.booking?.status === 'confirmed')
  protected readonly canConfirmArrival_ = computed(
    () => this.isBookingConfirmed_() && this.status_()?.booking?.guestConfirmed === false && !this.arrivalConfirmed_()
  )
  protected readonly showArrivalConfirmed_ = computed(
    () => this.isBookingConfirmed_() && (this.status_()?.booking?.guestConfirmed === true || this.arrivalConfirmed_())
  )
  protected readonly canCancelBooking_ = computed(() => this.status_()?.booking?.canCancel === true && !this.tooLate_())
  protected readonly showTooLate_ = computed(
    () => this.tooLate_() || (this.isBookingConfirmed_() && this.status_()?.booking?.canCancel === false)
  )

  protected readonly waiting_ = computed(() => WAITING.includes(this.status_()?.status ?? ''))
  protected readonly isOpen_ = computed(() => OPEN.includes(this.status_()?.status ?? ''))
  protected readonly showRepliesWaiting_ = computed(() => this.isOpen_() && !this.status_()?.replies?.length)
  protected readonly wantedLine_ = computed(() => {
    const s = this.status_()
    if (!s) return ''
    const kind = this.translation.translate(`fd_kind_${s.kind}`)
    const wanted = s.wanted
    const party = wanted.partySize ? `${wanted.partySize} ${this.translation.translate('fd_q_party_size')}` : ''
    return [kind, wanted.date, wanted.time, party].filter(Boolean).join(' · ')
  })
  protected readonly bookingLine_ = computed(() => {
    const b = this.status_()?.booking
    return b ? `${b.date} · ${b.time} · ${b.partySize} ${this.translation.translate('fd_q_party_size')}` : ''
  })
  protected readonly referenceText_ = computed(() =>
    this.translation.translate('pb_reference').replace('{ref}', this.status_()?.reference ?? '')
  )
  protected readonly repliesTitle_ = computed(() =>
    this.translation.translate('pb_replies_title').replace('{name}', this.status_()?.displayName ?? '')
  )
  protected readonly declinedText_ = computed(() =>
    this.translation.translate('pb_status_declined').replace('{name}', this.status_()?.displayName ?? '')
  )
  protected readonly eventText_ = computed(() =>
    this.translation.translate('pb_status_event_opened').replace('{name}', this.status_()?.displayName ?? '')
  )
  protected readonly phone_ = computed(() => this.status_()?.phone ?? null)
  protected readonly telLink_ = computed(() => {
    const phone = this.phone_()
    return phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : null
  })
  protected readonly whatsappLink_ = computed(() => {
    const s = this.status_()
    return s ? waLink(s.phone, `בקשה ${s.reference} · ${this.slug}`) : null
  })

  constructor() {
    void this.load()
    this.startRefreshing()
  }

  protected async load(): Promise<void> {
    this.state_.set('loading')
    this.apply(await this.api.getStatus(this.slug, this.token))
  }

  protected async cancel(): Promise<void> {
    if (this.isCancelling_() || !(await this.confirm.open('pb_cancel_confirm', { saveLabel: 'pb_cancel' }))) return
    this.isCancelling_.set(true)
    const res = await this.api.cancel(this.slug, this.token)
    this.isCancelling_.set(false)
    if (res.ok) {
      this.apply(res)
    } else if (res.code === 'ALREADY_DECIDED') {
      await this.load()
    } else if (res.code === 'NOT_FOUND') {
      this.state_.set('not_found')
    } else {
      this.userMsg.onSetErrorMsg(this.translation.translate('pb_cancel_failed'))
    }
  }

  protected async confirmArrival(): Promise<void> {
    if (this.isConfirming_()) return
    this.isConfirming_.set(true)
    const res = await this.api.confirm(this.slug, this.token)
    this.isConfirming_.set(false)
    if (res.ok) {
      this.arrivalConfirmed_.set(true)
      this.apply(res)
    } else if (res.code === 'NOT_FOUND') {
      this.state_.set('not_found')
    } else {
      this.userMsg.onSetErrorMsg(this.translation.translate('pb_send_failed'))
    }
  }

  protected async cancelBooking(): Promise<void> {
    if (
      this.isCancelling_() ||
      !(await this.confirm.open('pb_cancel_booking_confirm', { saveLabel: 'pb_cancel_booking' }))
    )
      return
    this.isCancelling_.set(true)
    const res = await this.api.cancel(this.slug, this.token)
    this.isCancelling_.set(false)
    if (res.ok) {
      this.apply(res)
    } else if (res.code === 'TOO_LATE') {
      this.tooLate_.set(true)
    } else if (res.code === 'NOT_FOUND') {
      this.state_.set('not_found')
    } else {
      this.userMsg.onSetErrorMsg(this.translation.translate('pb_cancel_failed'))
    }
  }

  protected async addToCalendar(): Promise<void> {
    const s = this.status_()
    const b = s?.booking
    if (!s || !b) return
    const text = await bookingIcs({
      title: this.translation.translate('pb_calendar_title').replace('{name}', s.displayName),
      date: b.date,
      time: b.time,
      minutes: DEFAULT_MINUTES
    })
    if (text) downloadIcs(text)
    else this.userMsg.onSetErrorMsg(this.translation.translate('calendar_add_failed'))
  }

  /** The timer runs outside the zone so it never keeps the app (or a spec's `whenStable`) unstable. */
  private startRefreshing(): void {
    const tick = () => this.zone.run(() => void this.refresh())
    this.zone.runOutsideAngular(() => {
      const timer = setInterval(tick, REFRESH_MS)
      this.document.addEventListener('visibilitychange', tick)
      this.destroyRef.onDestroy(() => {
        clearInterval(timer)
        this.document.removeEventListener('visibilitychange', tick)
      })
    })
  }

  /** No loader and no error: a failed refresh keeps the screen as it is. */
  private async refresh(): Promise<void> {
    if (this.isRefreshing_ || this.document.visibilityState === 'hidden' || !this.isOpen_()) return
    const shown = this.status_()
    this.isRefreshing_ = true
    const res = await this.api.getStatus(this.slug, this.token)
    this.isRefreshing_ = false
    // A cancel or confirm that answered meanwhile is newer than this read.
    if (res.ok && this.status_() === shown) this.apply(res)
  }

  private apply(res: StatusResult): void {
    if (res.ok) {
      this.status_.set(res.status)
      this.state_.set('ready')
    } else {
      this.state_.set(res.code === 'NOT_FOUND' ? 'not_found' : 'failed')
    }
  }
}
