import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { RouterLink } from '@angular/router'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import {
  buildDataQualityReport,
  type DataQualityGroup,
  type DataQualityGroupKey
} from 'src/app/core/utils/data-quality.util'

const GROUP_KEYS: Record<DataQualityGroupKey, { title: string; hint: string }> = {
  unpriced: { title: 'data_quality_group_unpriced', hint: 'data_quality_hint_unpriced' },
  unlinked: { title: 'data_quality_group_unlinked', hint: 'data_quality_hint_unlinked' },
  deleted: { title: 'data_quality_group_deleted', hint: 'data_quality_hint_deleted' },
  unit: { title: 'data_quality_group_unit', hint: 'data_quality_hint_unit' },
  zeroQty: { title: 'data_quality_group_zero_qty', hint: 'data_quality_hint_zero_qty' }
}

/**
 * Plan 827 — one read-only screen listing every gap in the catalog: unpriced products, free-text ingredients,
 * deleted references, unrecognised units and zero quantities. Each row links to the page where it is fixed.
 */
@Component({
  selector: 'app-data-quality',
  standalone: true,
  imports: [RouterLink, TranslatePipe, PageHeaderComponent, LoaderComponent, EmptyStateComponent, TooltipDirective],
  templateUrl: './data-quality.component.html',
  styleUrl: './data-quality.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataQualityComponent {
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly productData_ = inject(ProductDataService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly translation_ = inject(TranslationService)

  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)

  /** Plan 896: the page loads its own data; the report waits for products, recipes and dishes, so no row reads as missing early. */
  protected readonly loadState_ = computed(() => {
    const states = [this.productData_.loadState_(), this.recipeData_.loadState_(), this.dishData_.loadState_()]
    return (['failed', 'loading', 'idle'] as const).find((state) => states.includes(state)) ?? 'ready'
  })
  protected readonly isLoading_ = computed(() => this.loadState_() === 'idle' || this.loadState_() === 'loading')

  constructor() {
    void Promise.all([this.productData_.ensureLoaded(), this.recipeData_.ensureLoaded(), this.dishData_.ensureLoaded()])
  }

  private readonly report_ = computed(() =>
    buildDataQualityReport(this.kitchenState_.recipes_(), this.kitchenState_.products_(), (rows, id) =>
      this.recipeCost_.findMissing(rows, id)
    )
  )

  /** Only the groups that hold something. */
  protected readonly groups_ = computed<DataQualityGroup[]>(() => this.report_().groups.filter((g) => g.items.length))
  protected readonly total_ = computed(() => this.report_().total)

  protected readonly summary_ = computed(() => {
    const parts = this.groups_().map(
      (g) => `${this.translation_.translate(GROUP_KEYS[g.key].title)}: ${g.items.length}`
    )
    return `${this.translation_.translate('data_quality_summary').replace('{{n}}', String(this.total_()))} (${parts.join(' · ')})`
  })

  protected titleKey(g: DataQualityGroup): string {
    return GROUP_KEYS[g.key].title
  }

  protected hintKey(g: DataQualityGroup): string {
    return GROUP_KEYS[g.key].hint
  }

  protected recipeNames(names: { name: string }[]): string {
    return names.map((r) => r.name).join(', ')
  }

  protected onRetry(): void {
    void this.productData_.retryLoad()
    void this.recipeData_.retryLoad()
    void this.dishData_.retryLoad()
  }
}
