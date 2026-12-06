import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { CrewMember, LabourLine, MenuEvent } from '@models/menu-event.model'
import { BusinessService } from '@services/business.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import {
  crewByRole,
  crewScheduleAll,
  crewScheduleLink,
  feedLabourFromCrew,
  type CrewRoleCount
} from 'src/app/core/utils/crew-schedule.util'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TimeFieldComponent } from 'src/app/shared/time-field/time-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import type { MoneyForm } from '../../menu-money-form.util'

/** The event schema's limit on crew rows. */
const CREW_MAX = 60

type CrewTextField = 'name' | 'phone' | 'note'

/**
 * Plan 852: the crew roster of an event ("צוות באירוע"). Owner-only (the editor shows it inside the money check).
 * It saves nothing itself: every change writes a new list into the editor's money form (`crew`, and `labour` for
 * the head-count feed), which the editor saves with the event. A row is a name, a role, a phone, a call time and
 * a note — never pay.
 */
@Component({
  selector: 'app-event-crew-panel',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    EmptyStateComponent,
    TimeFieldComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './event-crew-panel.component.html',
  styleUrl: './event-crew-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventCrewPanelComponent {
  // 1. INJECTED
  private readonly business_ = inject(BusinessService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  // 2. INPUTS
  /** The editor's money form: the panel edits its `crew` and `labour` controls. */
  readonly moneyForm = input.required<MoneyForm>()
  /** The live event built from the form (name, date, times, labour and crew follow every change). */
  readonly event = input.required<Omit<MenuEvent, '_id'>>()

  // 5. COMPUTED
  /** The rows as typed (unsaved, nameless rows included): the live event drops nameless rows. */
  protected readonly rows_ = computed<CrewMember[]>(() => {
    this.event()
    return this.moneyForm().controls.crew.value
  })
  private readonly labour_ = computed<LabourLine[]>(() => this.event().labour ?? [])
  protected readonly roles_ = computed(() => this.business_.business_()?.settings?.labourRates ?? [])
  protected readonly summary_ = computed(() => crewByRole(this.rows_(), this.labour_()))
  /** The labour lines the feed button would write. */
  private readonly fed_ = computed(() => feedLabourFromCrew(this.rows_(), this.labour_(), this.roles_()))
  protected readonly feedWhy_ = computed<string | null>(() =>
    JSON.stringify(this.fed_()) === JSON.stringify(this.labour_())
      ? this.translation_.translate('crew_feed_why_none')
      : null
  )
  protected readonly copyWhy_ = computed<string | null>(() =>
    this.summary_().assignedTotal === 0 ? this.translation_.translate('crew_empty') : null
  )
  protected readonly isFull_ = computed(() => this.rows_().length >= CREW_MAX)

  // 6. UI HANDLERS
  /** Picker options: the business roles, plus the row's own role when it left the list. */
  protected roleOptions_(row: CrewMember): { value: string; label: string }[] {
    const options = this.roles_().map((role) => ({ value: role.key, label: role.name }))
    return !row.roleKey || options.some((o) => o.value === row.roleKey)
      ? options
      : [...options, { value: row.roleKey, label: row.roleName ?? row.roleKey }]
  }

  protected roleLine_(role: CrewRoleCount): string {
    const t = (key: string): string => this.translation_.translate(key)
    return `${t('crew_role')}: ${role.roleName} — ${t('crew_planned')} ${role.planned} · ${t('crew_assigned')} ${role.assigned}`
  }

  protected roleWarning_(role: CrewRoleCount): string | null {
    if (role.assigned < role.planned)
      return `${this.translation_.translate('crew_short')} ${role.planned - role.assigned}`
    if (role.assigned > role.planned)
      return `${this.translation_.translate('crew_extra')}: ${role.assigned - role.planned}`
    return null
  }

  protected isNameMissing_(row: CrewMember): boolean {
    return row.name.trim() === ''
  }

  protected waLink_(row: CrewMember): string | null {
    if (this.isNameMissing_(row)) return null
    return crewScheduleLink(row, this.event(), (key) => this.translation_.translate(key))
  }

  protected inputValue_(event: Event): string {
    return (event.target as HTMLInputElement).value
  }

  protected add_(): void {
    if (this.isFull_()) return
    this.writeCrew([...this.rows_(), { id: crypto.randomUUID(), name: '' }])
  }

  protected setText_(id: string, field: CrewTextField, value: string): void {
    this.patch(id, (row) => ({ ...row, [field]: value }))
  }

  protected setCallTime_(id: string, value: string): void {
    this.patch(id, (row) => ({ ...row, callTime: value }))
  }

  /** Copies the role's key and name (a key the business does not have keeps the row as it is). */
  protected setRole_(id: string, key: string): void {
    const role = this.roles_().find((r) => r.key === key)
    this.patch(id, (row) => {
      if (!role) return row
      return { ...row, roleKey: role.key, roleName: role.name }
    })
  }

  /** No confirmation: the form is unsaved and the row is added back the same way. */
  protected remove_(id: string): void {
    this.writeCrew(this.rows_().filter((row) => row.id !== id))
  }

  /** Writes the crew's head-counts into the labour lines; the pricing meter follows at once. */
  protected feed_(): void {
    if (this.feedWhy_()) return
    const control = this.moneyForm().controls.labour
    control.setValue(this.fed_())
    control.markAsDirty()
  }

  protected openWa_(row: CrewMember): void {
    const url = this.waLink_(row)
    if (url) window.open(url, '_blank', 'noopener')
  }

  /** Every named person's message on the clipboard; on a clipboard error nothing is copied. */
  protected async copyAll_(): Promise<void> {
    const text = crewScheduleAll(this.rows_(), this.event(), (key) => this.translation_.translate(key))
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('crew_copied'))
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('logistics_copy_failed'))
    }
  }

  // 7. PRIVATE
  private patch(id: string, change: (row: CrewMember) => CrewMember): void {
    this.writeCrew(this.rows_().map((row) => (row.id === id ? change(row) : row)))
  }

  private writeCrew(next: CrewMember[]): void {
    const control = this.moneyForm().controls.crew
    control.setValue(next)
    control.markAsDirty()
  }
}
