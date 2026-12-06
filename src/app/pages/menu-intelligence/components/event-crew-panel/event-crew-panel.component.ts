import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { CrewMember, MenuEvent } from '@models/menu-event.model'
import { BusinessService } from '@services/business.service'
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
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import type { MoneyForm } from '../../menu-money-form.util'

const MAX_CREW = 60

/** One role line of the summary: its counts and the warning (translated) that goes with them. */
interface RoleLine extends CrewRoleCount {
  warning: string
}

/**
 * Plan 852: who works the event. A roster only (name, role, phone, call time, note); it holds no pay. Every change is
 * written into the editor's money form (`crew`) and saved with the event by the editor. Owner-only (the page shows it
 * inside the money check).
 */
@Component({
  selector: 'app-event-crew-panel',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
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
  /** The editor's money form: `crew` and `labour` live there. */
  readonly moneyForm = input.required<MoneyForm>()
  /** The live event (name, date, times and the labour lines of the form). */
  readonly event = input.required<Omit<MenuEvent, '_id'>>()

  // 4. SIGNALS & CONSTANTS
  protected readonly maxHint_ = signal(false)

  // 5. COMPUTED
  protected readonly roles_ = computed(() => this.business_.business_()?.settings?.labourRates ?? [])
  protected readonly crew_ = computed<CrewMember[]>(() => this.event().crew ?? [])
  protected readonly roleOptions_ = computed(() => this.roles_().map((role) => ({ value: role.key, label: role.name })))
  protected readonly byRole_ = computed(() => crewByRole(this.crew_(), this.event().labour ?? []))
  protected readonly roleLines_ = computed<RoleLine[]>(() =>
    this.byRole_().roles.map((line) => ({ ...line, warning: this.warningOf_(line) }))
  )
  protected readonly unplanned_ = computed(() => this.byRole_().unplanned)
  protected readonly assignedCount_ = computed(() => this.crew_().filter((m) => m.name.trim() !== '').length)
  private readonly fed_ = computed(() => feedLabourFromCrew(this.crew_(), this.event().labour ?? [], this.roles_()))
  /** Why the feed button cannot be used (translated), or null. */
  protected readonly feedWhy_ = computed<string | null>(() => {
    const current = this.event().labour ?? []
    const next = this.fed_()
    const same =
      next.length === current.length &&
      next.every((line, i) => line.roleKey === current[i].roleKey && line.count === current[i].count)
    return same ? this.translation_.translate('crew_feed_why_none') : null
  })

  protected addMember_(): void {
    if (this.crew_().length >= MAX_CREW) {
      this.maxHint_.set(true)
      return
    }
    this.maxHint_.set(false)
    this.write_([...this.crew_(), { id: crypto.randomUUID(), name: '' }])
  }

  protected remove_(id: string): void {
    this.maxHint_.set(false)
    this.write_(this.crew_().filter((m) => m.id !== id))
  }

  protected setField_(id: string, field: 'name' | 'phone' | 'note' | 'callTime', value: string): void {
    this.write_(this.crew_().map((m) => (m.id === id ? { ...m, [field]: value } : m)))
  }

  protected setRole_(id: string, key: string): void {
    const role = this.roles_().find((r) => r.key === key)
    this.write_(
      this.crew_().map((m) => (m.id === id ? { ...m, roleKey: role?.key ?? '', roleName: role?.name ?? '' } : m))
    )
  }

  protected feed_(): void {
    if (this.feedWhy_()) return
    const control = this.moneyForm().controls.labour
    control.setValue(this.fed_())
    control.markAsDirty()
  }

  protected link_(member: CrewMember): string | null {
    return crewScheduleLink(member, this.event(), (key) => this.translation_.translate(key))
  }

  protected whatsapp_(member: CrewMember): void {
    const url = this.link_(member)
    if (url) window.open(url, '_blank', 'noopener')
  }

  protected async copyAll_(): Promise<void> {
    const t = (key: string): string => this.translation_.translate(key)
    const text = this.crew_()
      .filter((m) => m.name.trim() !== '')
      .map((m) => crewScheduleText(m, this.event(), t))
      .join('\n\n')
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      this.userMsg_.onSetSuccessMsg(t('crew_copied'))
    } catch {
      this.userMsg_.onSetErrorMsg(t('server_error'))
    }
  }

  protected inputValue_(event: Event): string {
    return (event.target as HTMLInputElement).value
  }

  private warningOf_(line: CrewRoleCount): string {
    const gap = line.planned - line.assigned
    if (gap > 0) return `${this.translation_.translate('crew_short')} ${gap}`
    if (gap < 0) return `${this.translation_.translate('crew_extra')} ${-gap}`
    return ''
  }

  private write_(next: CrewMember[]): void {
    const control = this.moneyForm().controls.crew
    control.setValue(next)
    control.markAsDirty()
  }
}
