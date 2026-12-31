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
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { belowMinimum } from 'src/app/core/utils/stock-count.util'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import {
  ActivityLogService,
  ActivityEntry,
  ActivityChange,
  ActivityEntityType,
  ActivityAction
} from '@services/activity-log.service'
import { ScrollIndicatorsDirective } from '@directives/scroll-indicators.directive'
import { ActivityValuePipe } from 'src/app/core/pipes/activity-value.pipe'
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

const ENTITY_ICONS: Record<ActivityEntityType, string> = {
  product: 'package',
  recipe: 'book-open',
  dish: 'utensils'
}

const ENTITY_LABELS: Record<ActivityEntityType, string> = {
  product: 'product',
  recipe: 'preparation',
  dish: 'dish'
}

const ACTION_TONES: Record<ActivityAction, string> = {
  created: 'c-chip--green',
  updated: 'c-chip--amber',
  deleted: 'c-chip--red'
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
  private readonly businessService = inject(BusinessService)
  private readonly permission = inject(PermissionService)
  private readonly stockCount = inject(StockCountService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  /** Plan 620: the events and front desk cards belong to modules the business may not have. */
  protected readonly modules = inject(ModuleService)
  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  /** Activity entry whose change lines are open (a click opens and closes them, at every width). */
  protected readonly expandedActivityId_ = signal<string | null>(null)

  // Recipe/dish counts via the lightweight /count endpoint (plan 301 M3 / 304 M2) — RecipeDataService
  // and DishDataService are now deferred, so reading kitchenState.recipes_() here would force a full
  // collection load (or show 0) just for these two badges.
  protected readonly totalRecipes_ = signal(0)
  protected readonly unapprovedCount_ = signal(0)

  /** Plan 1038: the stock on hand by the last closed counts; null until it is known. */
  private readonly onHand_ = signal<OnHandRow[] | null>(null)
  private readonly onHandFailed_ = signal(false)

  constructor() {
    // Sync in-memory signal when dashboard opens (e.g. after navigating here)
    this.activityLog.syncFromStorage()

    void Promise.all([this.recipeData.getCount(), this.dishData.getCount()]).then(([recipes, dishes]) =>
      this.totalRecipes_.set(recipes + dishes)
    )
    void Promise.all([this.recipeData.getCount('unapproved'), this.dishData.getCount('unapproved')]).then(
      ([recipes, dishes]) => this.unapprovedCount_.set(recipes + dishes)
    )
    void this.loadOnHand()
  }

  private async loadOnHand(): Promise<void> {
    try {
      this.onHand_.set(await this.stockCount.loadOnHand())
    } catch (err) {
      this.onHandFailed_.set(true)
      this.logging.warn({
        event: 'dashboard.on_hand_failed',
        message: 'Stock on hand could not be loaded',
        context: { status: String((err as { status?: number }).status) }
      })
    }
  }

  /** Owner whose opening details were never answered (`undefined`; `{}` = skipped): a banner stands where the performance area would be. */
  protected readonly needsOpeningDetails_ = computed(
    () =>
      this.permission.can('editSettings') &&
      this.businessService.business_()?.baseline === undefined &&
      this.businessService.business_() !== null
  )

  protected readonly totalProducts_ = computed(() => this.kitchenState.products_().length)

  /** Plan 1038: the products whose stock on hand is under their minimum, and how many were never counted. */
  protected readonly below_ = computed(() => {
    const rows = this.onHand_()
    return rows ? belowMinimum(this.kitchenState.products_(), rows) : null
  })

  protected readonly lowStockText_ = computed(() => {
    const below = this.below_()
    return below ? String(below.rows.length) : '—'
  })

  protected readonly lowStockNote_ = computed(() => {
    if (this.onHandFailed_()) return this.translation.translate('kpi_low_stock_unknown')
    const uncounted = this.below_()?.uncounted ?? 0
    return uncounted > 0
      ? this.translation.translate('kpi_low_stock_below_uncounted').replace('{n}', String(uncounted))
      : this.translation.translate('kpi_low_stock_below')
  })

  /** Recent activity: read directly from localStorage so the list always reflects current storage (not in-memory cache). */
  protected getRecentActivity(): ActivityEntry[] {
    return this.activityLog.getRecentEntriesFromStorage(10)
  }

  protected entityIcon(type: ActivityEntityType): string {
    return ENTITY_ICONS[type] ?? 'package'
  }

  protected entityLabelKey(type: ActivityEntityType): string {
    return ENTITY_LABELS[type] ?? 'preparation'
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

  protected toggleActivity(id: string, event: Event): void {
    event.stopPropagation()
    event.preventDefault()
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

  protected goToBelowMinimum(): void {
    void this.router.navigate(['/inventory/count'], { queryParams: { view: 'below' } })
  }
}
