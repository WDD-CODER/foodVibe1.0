import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { CrewMember, LabourLine, MenuEvent } from '@models/menu-event.model'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import {
  crewByRole,
  crewScheduleLink,
  crewScheduleText,
  feedLabourFromCrew,
  type CrewRoleCount
} from 'src/app/core/utils/crew-schedule.util'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { TimeFieldComponent } from 'src/app/shared/time-field/time-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import type { MoneyForm } from '../../menu-money-form.util'

const MAX_CREW = 60

/** One line of the planned-versus-assigned list. */
interface RoleLine extends CrewRoleCount {
  short: number
  extra: number
  unplanned: boolean
}

/**
 * Plan 852: who works the event. A roster only (no pay): the rows live in the money form's `crew` control and are
 * saved with the event; the button "feed" copies the head-counts into the form's `labour` control.
 */
@Component({
  selector: 'app-event-crew-panel',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    TimeFieldComponent,
    DisabledWhyDirective,
    EmptyStateComponent
  ],
  templateUrl: './event-crew-panel.component.html',
  styleUrl: './event-crew-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventCrewPanelComponent {
  // 1. INJECTED
  private readonly business_ = inject(BusinessService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  // 2. INPUTS
  readonly moneyForm = input.required<MoneyForm>()
  readonly event = input.required<Omit<MenuEvent, '_id'>>()
  readonly eventId = input<string | null>(null)

  // 4. SIGNALS & CONSTANTS
  protected readonly crew_ = signal<CrewMember[]>([])
  private readonly labour_ = signal<LabourLine[]>([])

  // 5. COMPUTED
  /** Plan 919: staff see the team block too (names, roles, call times), with every control locked and no pay rate. */
  protected readonly isStaff_ = this.permission_.isStaff_
  protected readonly canEdit_ = computed(() =>
    this.permission_.can('editMoney', {
      type: 'menuEvents',
      doc: this.eventId() ? { _id: this.eventId() as string } : undefined
    })
  )
  /** The roles: the business's own rates for the owner; for staff the event's labour lines (they never get the rates). */
  protected readonly roles_ = computed<{ key: string; name: string }[]>(() => {
    if (!this.isStaff_()) return this.business_.business_()?.settings?.labourRates ?? []
    const seen = new Map<string, string>()
    for (const line of this.labour_())
      if (line.roleKey && !seen.has(line.roleKey)) seen.set(line.roleKey, line.roleName)
    return [...seen].map(([key, name]) => ({ key, name }))
  })
  protected readonly roleOptions_ = computed(() => this.roles_().map((r) => ({ value: r.key, label: r.name })))
  protected readonly assignedCount_ = computed(() => this.crew_().filter((m) => m.name.trim()).length)
  protected readonly byRole_ = computed(() => crewByRole(this.crew_(), this.labour_()))
  protected readonly roleLines_ = computed<RoleLine[]>(() => {
    const { roles, unplanned } = this.byRole_()
    return [
      ...roles.map((r) => ({
        ...r,
        short: Math.max(0, r.planned - r.assigned),
        extra: Math.max(0, r.assigned - r.planned),
        unplanned: false
      })),
      ...unplanned.map((r) => ({ ...r, short: 0, extra: 0, unplanned: true }))
    ]
  })
  /** «planned · assigned · short» over all roles, or '' while no labour line plans anyone. */
  protected readonly totalLine_ = computed(() => {
    const planned = this.byRole_().roles.reduce((sum, r) => sum + r.planned, 0)
    if (planned === 0) return ''
    const assigned = this.crew_().filter((m) => m.name.trim() && m.roleKey).length
    return this.translation_
      .translate('crew_total_line')
      .replace('{planned}', String(planned))
      .replace('{assigned}', String(assigned))
      .replace('{short}', String(Math.max(0, planned - assigned)))
  })
  private readonly fed_ = computed(() =>
    feedLabourFromCrew(this.crew_(), this.labour_(), this.business_.business_()?.settings?.labourRates ?? [])
  )
  protected readonly feedWhy_ = computed<string | null>(() => {
    if (!this.canEdit_()) return this.translation_.translate('money_locked_hint')
    return JSON.stringify(this.fed_()) === JSON.stringify(this.labour_())
      ? this.translation_.translate('crew_feed_why_none')
      : null
  })

  constructor() {
    // The panel reads the form's own controls: an added row with no name yet stays visible.
    effect((onCleanup) => {
      const form = this.moneyForm()
      this.crew_.set(form.controls.crew.value ?? [])
      this.labour_.set(form.controls.labour.value ?? [])
      const crewSub = form.controls.crew.valueChanges.subscribe((v) => this.crew_.set(v ?? []))
      const labourSub = form.controls.labour.valueChanges.subscribe((v) => this.labour_.set(v ?? []))
      onCleanup(() => {
        crewSub.unsubscribe()
        labourSub.unsubscribe()
      })
    })
  }

  // 6. UI HANDLERS
  protected add_(): void {
    if (!this.canEdit_() || this.crew_().length >= MAX_CREW) return
    this.write_([...this.crew_(), { id: crypto.randomUUID(), name: '' }])
  }

  protected remove_(id: string): void {
    if (!this.canEdit_()) return
    this.write_(this.crew_().filter((m) => m.id !== id))
  }

  protected setName_(id: string, name: string): void {
    this.patch_(id, { name })
  }

  protected setPhone_(id: string, phone: string): void {
    this.patch_(id, { phone })
  }

  protected setNote_(id: string, note: string): void {
    this.patch_(id, { note })
  }

  protected setCall_(id: string, callTime: string): void {
    this.patch_(id, { callTime })
  }

  protected setRole_(id: string, key: string): void {
    const role = this.roles_().find((r) => r.key === key)
    if (!role) return
    this.patch_(id, { roleKey: role.key, roleName: role.name })
  }

  protected roleOptionsFor_(member: CrewMember): { value: string; label: string }[] {
    const options = this.roleOptions_()
    return !member.roleKey || options.some((o) => o.value === member.roleKey)
      ? options
      : [...options, { value: member.roleKey, label: member.roleName ?? '' }]
  }

  protected feed_(): void {
    if (this.feedWhy_()) return
    const control = this.moneyForm().controls.labour
    control.setValue(this.fed_())
    control.markAsDirty()
  }

  protected waLink_(member: CrewMember): string | null {
    return crewScheduleLink(member, this.event(), this.t_)
  }

  protected openWa_(member: CrewMember): void {
    const url = this.waLink_(member)
    if (url) window.open(url, '_blank', 'noopener')
  }

  protected async copyAll_(): Promise<void> {
    const named = this.crew_().filter((m) => m.name.trim())
    if (named.length === 0) return
    const text = named.map((m) => crewScheduleText(m, this.event(), this.t_)).join('\n\n')
    try {
      await navigator.clipboard.writeText(text)
      this.userMsg_.onSetSuccessMsg(this.t_('crew_copied'))
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('server_error'))
    }
  }

  protected inputValue_(event: Event): string {
    return (event.target as HTMLInputElement).value
  }

  protected trackId_(_index: number, member: CrewMember): string {
    return member.id
  }

  private readonly t_ = (key: string): string => this.translation_.translate(key)

  private patch_(id: string, change: Partial<CrewMember>): void {
    if (!this.canEdit_()) return
    this.write_(this.crew_().map((m) => (m.id === id ? { ...m, ...change } : m)))
  }

  private write_(next: CrewMember[]): void {
    const control = this.moneyForm().controls.crew
    control.setValue(next)
    control.markAsDirty()
  }
}
