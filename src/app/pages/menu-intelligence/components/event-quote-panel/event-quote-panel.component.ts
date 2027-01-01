import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core'
import { DatePipe, DecimalPipe } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { EventQuoteService, type EventQuoteRow } from '@services/event-quote.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { waLink } from 'src/app/core/utils/wa-link.util'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import type { MenuEvent } from '@models/menu-event.model'
import type { Recipe } from '@models/recipe.model'
import type { EventQuoteInput } from '@schemas/entities/event-quote.schema'
import type { EventPricing } from '../../../../core/engine/event-pricing'

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/** The three money figures of a quote. The server checks them with the same formulas, to the cent. */
export function quoteFigures(
  guestCount: number,
  pricePerGuest: number,
  vatRatePct: number
): { total: number; vatAmount: number; netTotal: number } {
  const total = round2(guestCount * pricePerGuest)
  const vatAmount = round2(total - total / (1 + vatRatePct / 100))
  return { total, vatAmount, netTotal: round2(total - vatAmount) }
}

const EMAIL_SHAPE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/
const DEFAULT_VALIDITY_DAYS = 14

/**
 * Plan 829: the price-quote card of a saved event. The owner creates a numbered version, and opens, copies, sends
 * (WhatsApp or email), downloads or withdraws it. Only the owner sees it; a cost is never part of what it sends.
 */
@Component({
  selector: 'app-event-quote-panel',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    NumberBoxDirective,
    LoaderComponent,
    EmptyStateComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './event-quote-panel.component.html',
  styleUrl: './event-quote-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventQuotePanelComponent {
  private readonly quotes_ = inject(EventQuoteService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly userService_ = inject(UserService)
  private readonly eventData_ = inject(MenuEventDataService)

  readonly eventId = input<string | null>(null)
  /** The live event: name, date, type, client, sections, guest count. */
  readonly event = input.required<Omit<MenuEvent, '_id'>>()
  readonly recipes = input<Recipe[]>([])
  /** The page's computed pricing (the price per guest includes VAT). */
  readonly pricing = input.required<EventPricing>()
  readonly vatRatePct = input<number>(0)
  /** True while the form has unsaved changes. */
  readonly dirty = input<boolean>(false)
  readonly quoteSent = output<void>()

  protected readonly rows_ = signal<EventQuoteRow[]>([])
  protected readonly loading_ = signal(false)
  protected readonly loadFailed_ = signal(false)
  protected readonly busy_ = signal(false)
  protected readonly inclusions_ = signal('')
  protected readonly paymentTerms_ = signal('')
  protected readonly validityDays_ = signal(DEFAULT_VALIDITY_DAYS)
  protected readonly contactLine_ = signal('')
  protected readonly note_ = signal('')
  protected readonly emailFor_ = signal<string | null>(null)
  protected readonly emailTo_ = signal('')

  /** The saved copy of the event: the client name and phone are saved by the stage bar, not held in the live form. */
  private readonly stored_ = computed(
    () => this.eventData_.allMenuEvents_().find((e) => e._id === this.eventId()) ?? null
  )

  /** Plan 1040: the server refuses every role but the owner; a consultant may edit money but not send quotes. */
  protected readonly visible_ = computed(
    () => !!this.eventId() && this.permission_.can('editMoney') && this.userService_.user_()?.businessRole === 'owner'
  )

  /** The price per guest the client pays (including VAT): the stored price when there is one, else the computed one. */
  protected readonly price_ = computed(() => {
    const stored = this.event().pricePerGuest
    return typeof stored === 'number' ? stored : round2(this.pricing().pricePerGuest)
  })
  protected readonly figures_ = computed(() => quoteFigures(this.event().guestCount, this.price_(), this.vatRatePct()))

  /** Why the create button is off (a translation key), or null. */
  protected readonly disabledWhyKey_ = computed(() => {
    if (this.dirty()) return 'event_quote_why_save_first'
    const guests = this.event().guestCount
    if (!(guests >= 1) || !(this.price_() > 0) || !(this.figures_().total > 0)) return 'event_quote_why_no_price'
    return null
  })

  constructor() {
    effect(() => {
      const id = this.eventId()
      if (id && this.visible_()) untracked(() => void this.load(id))
    })
  }

  /** Dish names exactly as the menu list shows them. */
  private nameOf(item: MenuEvent['sections'][number]['items'][number]): string {
    if (item.unlinkedName) return item.unlinkedName
    return this.recipes().find((r) => r._id === item.recipeId)?.nameHebrew ?? ''
  }

  /** What the browser sends: the whitelisted fields only. */
  buildInput(): EventQuoteInput {
    const event = this.event()
    const price = this.price_()
    const figures = this.figures_()
    const text = (value: string): string | undefined => value.trim() || undefined
    const input: EventQuoteInput = {
      eventName: event.name,
      guestCount: event.guestCount,
      pricePerGuest: price,
      vatRatePct: this.vatRatePct(),
      ...figures,
      sections: [...event.sections]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((section) => ({
          title: (section.unlinkedName || section.name).slice(0, 80),
          dishes: section.items.map((item) => this.nameOf(item).slice(0, 120)).filter(Boolean)
        })),
      validityDays: this.validityDays_()
    }
    if (event.eventDate) input.eventDate = event.eventDate
    if (event.eventType) input.eventType = event.eventType.slice(0, 80)
    const clientName = (this.stored_()?.clientName || event.clientName || '').trim()
    if (clientName) input.clientName = clientName.slice(0, 200)
    const inclusions = text(this.inclusions_())
    const paymentTerms = text(this.paymentTerms_())
    const contactLine = text(this.contactLine_())
    const note = text(this.note_())
    if (inclusions) input.inclusions = inclusions
    if (paymentTerms) input.paymentTerms = paymentTerms
    if (contactLine) input.contactLine = contactLine
    if (note) input.note = note
    return input
  }

  protected async load(id: string): Promise<void> {
    this.loading_.set(true)
    this.loadFailed_.set(false)
    try {
      this.rows_.set(await this.quotes_.list(id))
    } catch {
      this.loadFailed_.set(true)
    } finally {
      this.loading_.set(false)
    }
  }

  protected retry(): void {
    const id = this.eventId()
    if (id) void this.load(id)
  }

  protected async create(): Promise<void> {
    const id = this.eventId()
    if (!id || this.busy_() || this.disabledWhyKey_()) return
    this.busy_.set(true)
    try {
      const doc = await this.quotes_.create(id, this.buildInput())
      this.inclusions_.set(doc.snapshot.inclusions ?? '')
      this.paymentTerms_.set(doc.snapshot.paymentTerms ?? '')
      this.contactLine_.set(doc.snapshot.contactLine ?? '')
      await this.load(id)
    } catch (err) {
      this.showError(err)
    } finally {
      this.busy_.set(false)
    }
  }

  protected linkOf(row: EventQuoteRow): string {
    return this.quotes_.linkOf(row.token)
  }

  protected open(row: EventQuoteRow): void {
    window.open(this.linkOf(row), '_blank', 'noopener')
  }

  protected download(row: EventQuoteRow): void {
    window.open(`${this.linkOf(row)}/pdf`, '_blank', 'noopener')
  }

  protected async copy(row: EventQuoteRow): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.linkOf(row))
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('event_quote_link_copied'))
      await this.markSent(row, 'link')
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('server_error'))
    }
  }

  protected async whatsapp(row: EventQuoteRow): Promise<void> {
    const greeting = this.translation_.translate('event_quote_whatsapp_text')
    const message = `${greeting} ${this.linkOf(row)}`
    const phone = this.stored_()?.clientPhone || this.event().clientPhone
    window.open(waLink(phone, message) ?? `https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
    await this.markSent(row, 'whatsapp')
  }

  private async markSent(row: EventQuoteRow, via: 'whatsapp' | 'link'): Promise<void> {
    const id = this.eventId()
    if (!id) return
    try {
      await this.quotes_.markSent(id, row._id, via)
      await this.load(id)
      this.quoteSent.emit()
    } catch (err) {
      this.showError(err)
    }
  }

  protected openEmail(row: EventQuoteRow): void {
    this.emailFor_.set(row._id)
    this.emailTo_.set('')
  }

  protected closeEmail(): void {
    this.emailFor_.set(null)
  }

  protected emailValid(): boolean {
    return EMAIL_SHAPE.test(this.emailTo_().trim())
  }

  protected async sendEmail(row: EventQuoteRow): Promise<void> {
    const id = this.eventId()
    if (!id || this.busy_() || !this.emailValid()) return
    this.busy_.set(true)
    try {
      await this.quotes_.sendEmail(id, row._id, this.emailTo_().trim())
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('event_quote_email_sent'))
      this.emailFor_.set(null)
      await this.load(id)
      this.quoteSent.emit()
    } catch (err) {
      this.showError(err)
    } finally {
      this.busy_.set(false)
    }
  }

  protected async withdraw(row: EventQuoteRow): Promise<void> {
    const id = this.eventId()
    if (!id) return
    const ok = await this.confirm_.open(this.translation_.translate('event_quote_withdraw_confirm'), {
      variant: 'danger',
      saveLabel: 'event_quote_withdraw'
    })
    if (!ok) return
    try {
      await this.quotes_.withdraw(id, row._id)
      await this.load(id)
    } catch (err) {
      this.showError(err)
    }
  }

  protected sentKey(row: EventQuoteRow): string {
    if (!row.sentAt) return 'event_quote_not_sent'
    return row.sentVia === 'email'
      ? 'event_quote_sent_email'
      : row.sentVia === 'whatsapp'
        ? 'event_quote_sent_whatsapp'
        : 'event_quote_sent_link'
  }

  private showError(err: unknown): void {
    const code = err instanceof HttpErrorResponse ? (err.error as { error?: string } | null)?.error : undefined
    const key =
      code === 'EVENT_CHANGED'
        ? 'event_quote_event_changed'
        : code === 'MAIL_NOT_CONFIGURED'
          ? 'event_quote_mail_not_configured'
          : 'server_error'
    this.userMsg_.onSetErrorMsg(this.translation_.translate(key))
  }
}
