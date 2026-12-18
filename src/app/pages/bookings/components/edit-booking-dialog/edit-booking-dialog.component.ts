import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal
} from '@angular/core'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { TimeFieldComponent } from 'src/app/shared/time-field/time-field.component'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { BookingDataService } from '@services/booking-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import type { Booking, BookingWhenChange } from '@models/booking.model'

const MAX_PARTY = 30

/**
 * Plan 954: change a confirmed booking's date, time and diners. Only the changed fields are sent; the server moves the
 * table (or refuses with `NO_TABLE`) for a business with table service.
 */
@Component({
  selector: 'app-edit-booking-dialog',
  standalone: true,
  imports: [
    TranslatePipe,
    ModalShellComponent,
    FormFieldComponent,
    DateFieldComponent,
    TimeFieldComponent,
    CounterComponent,
    DisabledWhyDirective
  ],
  templateUrl: './edit-booking-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditBookingDialogComponent {
  private readonly bookingData = inject(BookingDataService)
  private readonly translation = inject(TranslationService)
  private readonly userMsg = inject(UserMsgService)

  readonly booking = input.required<Booking>()
  readonly closed = output<void>()
  /** Emitted after a successful save, before `closed`. */
  readonly saved = output<void>()

  protected readonly maxParty = MAX_PARTY
  protected readonly date_ = linkedSignal(() => this.booking().date)
  protected readonly time_ = linkedSignal(() => this.booking().time)
  protected readonly party_ = linkedSignal(() => this.booking().partySize)

  protected readonly isSaving_ = signal(false)
  /** Translation key of the last refusal, shown in the dialog. */
  protected readonly errorKey_ = signal<string | null>(null)

  private readonly change_ = computed<BookingWhenChange>(() => {
    const b = this.booking()
    return {
      ...(this.date_() !== b.date && { date: this.date_() }),
      ...(this.time_() !== b.time && { time: this.time_() }),
      ...(this.party_() !== b.partySize && { partySize: this.party_() })
    }
  })
  protected readonly dirty_ = computed(() => Object.keys(this.change_()).length > 0)
  protected readonly blockedKey_ = computed(() => {
    if (this.isSaving_()) return 'why_busy'
    if (!this.date_() || !this.time_()) return 'why_fill_first'
    return this.dirty_() ? null : 'why_nothing_to_save'
  })

  protected setDate(value: string): void {
    this.date_.set(value)
    this.errorKey_.set(null)
  }

  protected setTime(value: string): void {
    this.time_.set(value)
    this.errorKey_.set(null)
  }

  protected setParty(value: number): void {
    this.party_.set(Math.min(MAX_PARTY, Math.max(1, Math.round(value))))
    this.errorKey_.set(null)
  }

  protected async onSave(): Promise<void> {
    if (this.blockedKey_()) return
    this.errorKey_.set(null)
    this.isSaving_.set(true)
    try {
      const res = await this.bookingData.setWhen(this.booking()._id, this.change_())
      if (res.ok) {
        this.userMsg.onSetSuccessMsg(this.translation.translate('bk_edit_saved'))
        this.saved.emit()
        this.closed.emit()
      } else if (res.code === 'NO_TABLE') {
        this.errorKey_.set('nb_no_table')
      } else {
        const key = res.code === 'BAD_STATUS' ? 'bk_bad_status' : 'nb_save_failed'
        this.errorKey_.set(key)
        this.userMsg.onSetErrorMsg(this.translation.translate(key))
      }
    } finally {
      this.isSaving_.set(false)
    }
  }
}
