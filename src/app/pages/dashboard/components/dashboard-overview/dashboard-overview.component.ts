import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core'
import { CommonModule } from '@angular/common'
import { Router } from '@angular/router'
import { ReturnToService } from '@services/return-to.service'
import { LucideAngularModule } from 'lucide-angular'

import { KitchenStateService } from '@services/kitchen-state.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { UserService } from '@services/user.service'
import { BusinessService } from '@services/business.service'
import { ModuleService } from '@services/module.service'
import { PermissionService } from '@services/permission.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import {
  ActivityLogService,
  ActivityEntry,
  ActivityChange,
  ActivityEntityType,
  ActivityAction
} from '@services/activity-log.service'
import { TranslationService } from '@services/translation.service'
import { ScrollIndicatorsDirective } from '@directives/scroll-indicators.directive'
import { ActivityValuePipe } from 'src/app/core/pipes/activity-value.pipe'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import type { DashboardTab } from '../../dashboard.page'
import { SetupChecklistCardComponent } from '../setup-checklist-card/setup-checklist-card.component'
import { FrontDeskWeekCardComponent } from '../frontdesk-week-card/frontdesk-week-card.component'
import { PriceRisesCardComponent } from '../price-rises-card/price-rises-card.component'
import { FrontDeskChecklistCardComponent } from '../front-desk-checklist-card/front-desk-checklist-card.component'
import { BusinessPerformanceComponent } from '../business-performance/business-performance.component'
import { FrontDeskStatusBannerComponent } from 'src/app/shared/front-desk-status-banner/front-desk-status-banner.component'
import { DiagnosisCardComponent } from '../diagnosis-card/diagnosis-card.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { OpeningDetailsBannerComponent } from '../opening-details-banner/opening-details-banner.component'

const ENTITY_TONES: Record<ActivityEntityType, string> = {
  product: 'c-chip--teal',
  recipe: 'c-chip--amber',
  dish: 'c-chip--green'
}

const ACTION_TONES: Record<ActivityAction, string> = {
  created: 'c-chip--green',
  updated: 'c-chip--amber',
  deleted: 'c-chip--red'
}

interface ActivityDayGroup {
  key: string
  label: string
  items: ActivityEntry[]
}

@Component({
  selector: 'app-dashboard-overview',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    ActivityValuePipe,
    ScrollIndicatorsDirective,
    PageHeaderComponent,
    EmptyStateComponent,
    SetupChecklistCardComponent,
    FrontDeskChecklistCardComponent,
    BusinessPerformanceComponent,
    FrontDeskWeekCardComponent,
    PriceRisesCardComponent,
    DiagnosisCardComponent,
    OpeningDetailsBannerComponent,
    FrontDeskStatusBannerComponent
  ],
  templateUrl: './dashboard-overview.component.html',
  styleUrl: './dashboard-overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:click)': 'collapseActivity()' }
})
export class DashboardOverviewComponent {
  readonly activeTab = input.required<DashboardTab>()
  readonly tabChange = output<DashboardTab>()

  private readonly kitchenState = inject(KitchenStateService)
  private readonly recipeData = inject(RecipeDataService)
  private readonly dishData = inject(DishDataService)
  private readonly router = inject(Router)
  private readonly returnTo = inject(ReturnToService)
  private readonly activityLog = inject(ActivityLogService)
  private readonly translation = inject(TranslationService)
  private readonly businessService = inject(BusinessService)
  private readonly permission = inject(PermissionService)
  /** Plan 620: the events and front desk cards belong to modules the business may not have. */
  protected readonly modules = inject(ModuleService)
  private readonly relativeTimeFormat = new Intl.RelativeTimeFormat('he', { numeric: 'auto', style: 'short' })
  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  /** Activity entry whose change chips are open (mobile only — desktop always shows them). */
  protected readonly expandedActivityId_ = signal<string | null>(null)

  // Recipe/dish counts via the lightweight /count endpoint (plan 301 M3 / 304 M2) — RecipeDataService
  // and DishDataService are now deferred, so reading kitchenState.recipes_() here would force a full
  // collection load (or show 0) just for these two badges.
  protected readonly totalRecipes_ = signal(0)
  protected readonly unapprovedCount_ = signal(0)

  constructor() {
    // Sync in-memory signal when dashboard opens (e.g. after navigating here)
    this.activityLog.syncFromStorage()

    void Promise.all([this.recipeData.getCount(), this.dishData.getCount()]).then(([recipes, dishes]) =>
      this.totalRecipes_.set(recipes + dishes)
    )
    void Promise.all([this.recipeData.getCount('unapproved'), this.dishData.getCount('unapproved')]).then(
      ([recipes, dishes]) => this.unapprovedCount_.set(recipes + dishes)
    )
  }

  /** Owner whose opening details were never answered (`undefined`; `{}` = skipped): a banner stands where the performance area would be. */
  protected readonly needsOpeningDetails_ = computed(
    () =>
      this.permission.can('editSettings') &&
      this.businessService.business_()?.baseline === undefined &&
      this.businessService.business_() !== null
  )

  protected readonly totalProducts_ = computed(() => this.kitchenState.products_().length)

  protected readonly lowStockCount_ = computed(() => this.kitchenState.lowStockProducts_().length)

  /** Recent activity: read directly from localStorage so the list always reflects current storage (not in-memory cache). */
  protected getRecentActivity(): ActivityEntry[] {
    return this.activityLog.getRecentEntriesFromStorage(10)
  }

  /** Recent activity grouped by calendar day, newest first. Day headers render only when there are 2+ groups. */
  protected activityGroups(): ActivityDayGroup[] {
    const groups: ActivityDayGroup[] = []
    for (const entry of this.getRecentActivity()) {
      const key = this.dayKey(entry.timestamp)
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.items.push(entry)
      else groups.push({ key, label: this.dayLabel(entry.timestamp), items: [entry] })
    }
    return groups
  }

  protected entityTone(type: ActivityEntityType): string {
    return ENTITY_TONES[type] ?? 'c-chip--teal'
  }

  protected actionTone(action: ActivityAction): string {
    return ACTION_TONES[action] ?? 'c-chip--glass'
  }

  /** Changes worth showing — drops entries recorded with identical before/after (no real change). */
  protected realChanges(item: ActivityEntry): ActivityChange[] {
    return (item.changes ?? []).filter((c) => c.from !== c.to)
  }

  protected isoTime(timestamp: number): string {
    return new Date(timestamp).toISOString()
  }

  /** "לפני רגע" under a minute, then minutes / hours / days via Intl.RelativeTimeFormat('he'). */
  protected relativeTime(timestamp: number, now = Date.now()): string {
    const diffSec = Math.round((timestamp - now) / 1000)
    const abs = Math.abs(diffSec)
    if (abs < 60) return this.translation.translate('activity_just_now')
    if (abs < 3600) return this.relativeTimeFormat.format(Math.round(diffSec / 60), 'minute')
    if (abs < 86400) return this.relativeTimeFormat.format(Math.round(diffSec / 3600), 'hour')
    return this.relativeTimeFormat.format(Math.round(diffSec / 86400), 'day')
  }

  protected toggleActivity(id: string, event: Event): void {
    event.stopPropagation()
    this.expandedActivityId_.update((current) => (current === id ? null : id))
  }

  protected collapseActivity(): void {
    if (this.expandedActivityId_() !== null) this.expandedActivityId_.set(null)
  }

  protected goToInventory(): void {
    void this.router.navigate(['/inventory'])
  }

  protected goToAddProduct(): void {
    void this.returnTo.leaveFor(['/inventory', 'add'], {})
  }

  protected goToRecipeBook(): void {
    void this.router.navigate(['/recipe-book'])
  }

  protected goToRecipeBookUnapproved(): void {
    void this.router.navigate(['/recipe-book'], {
      queryParams: { filters: 'Approved:false' },
      queryParamsHandling: 'merge'
    })
  }

  protected goToInventoryLowStock(): void {
    void this.router.navigate(['/inventory'], {
      queryParams: { lowStock: '1' },
      queryParamsHandling: 'merge'
    })
  }

  private dayKey(timestamp: number): string {
    const d = new Date(timestamp)
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  }

  private dayLabel(timestamp: number): string {
    const today = new Date()
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
    const key = this.dayKey(timestamp)
    if (key === this.dayKey(today.getTime())) return this.translation.translate('activity_today')
    if (key === this.dayKey(yesterday.getTime())) return this.translation.translate('activity_yesterday')
    return new Date(timestamp).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' })
  }
}
