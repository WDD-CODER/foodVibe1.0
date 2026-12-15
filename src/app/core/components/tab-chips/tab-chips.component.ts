import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router'
import { filter } from 'rxjs/operators'
import { LucideAngularModule } from 'lucide-angular'
import type { ModuleKey } from '@schemas/modules-pure'
import { ModuleService } from '@services/module.service'
import { PermissionService } from '@services/permission.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { FrontDeskBadgeService } from '@services/front-desk-badge.service'
import { InboxBadgeService } from '@services/inbox-badge.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ScrollRailComponent } from 'src/app/shared/scroll-rail/scroll-rail.component'

/** One contextual sub-nav destination under a top-level tab. */
interface TabChip {
  id: string
  labelKey: string
  icon: string
  path: string
  /** Extra query params to match/apply — only the metadata chip uses this today. */
  queryParams?: Record<string, string>
  /** The "back to dashboard overview" chip (plan 367) — never shown as active, styled as `.c-chip--home`. */
  home?: boolean
  /** Shows the waiting-requests count (plan 552). */
  badge?: boolean
  /** Plan 677: shows the count of conversations waiting for a person. */
  inboxBadge?: boolean
  /** Plan 620: shown only when the business has any one of these modules. */
  modules?: readonly ModuleKey[]
  /** Plan 727: a money chip — shown only to a role that may `editMoney` (owner, consultant), never to staff. */
  money?: boolean
}

type TabGroup = 'dashboard' | 'inventory' | 'recipes' | 'menus' | 'frontdesk' | 'restaurant'

/** Longest-prefix-wins route → tab-group map. Mirrors `UI refactor/shell.js` PARENT. */
const GROUP_BY_PATH_PREFIX: ReadonlyArray<[string, TabGroup]> = [
  ['/dashboard', 'dashboard'],
  ['/venues', 'dashboard'],
  ['/suppliers', 'dashboard'],
  ['/monthly-plan', 'dashboard'],
  ['/trash', 'dashboard'],
  ['/inventory', 'inventory'],
  ['/diagnosis', 'inventory'],
  ['/recipe-book', 'recipes'],
  ['/recipe-builder', 'recipes'],
  ['/cook', 'recipes'],
  ['/menu-library', 'menus'],
  ['/events-calendar', 'menus'],
  ['/day-schedule', 'menus'],
  ['/menu-intelligence', 'menus'],
  ['/prep-sheets', 'menus'],
  ['/restaurant-menu', 'restaurant'],
  ['/daily-prep', 'restaurant'],
  ['/requests', 'frontdesk'],
  ['/bookings', 'frontdesk'],
  ['/inbox', 'frontdesk'],
  ['/clients', 'frontdesk'],
  ['/frontdesk', 'frontdesk']
]

const CHIPS_BY_GROUP: Readonly<Record<TabGroup, readonly TabChip[]>> = {
  dashboard: [
    { id: 'venues', labelKey: 'venues', icon: 'map-pin', path: '/venues', modules: ['events'] },
    {
      id: 'metadata',
      labelKey: 'metadata_manager',
      icon: 'tags',
      path: '/dashboard',
      queryParams: { tab: 'metadata' }
    },
    { id: 'suppliers', labelKey: 'suppliers', icon: 'truck', path: '/suppliers' },
    {
      id: 'monthly-plan',
      labelKey: 'mp_chip',
      icon: 'calendar-days',
      path: '/monthly-plan',
      modules: ['monthly_plan'],
      money: true
    },
    { id: 'trash', labelKey: 'trash', icon: 'trash-2', path: '/trash' }
  ],
  inventory: [
    { id: 'products', labelKey: 'products', icon: 'package', path: '/inventory/list' },
    { id: 'equipment', labelKey: 'equipment', icon: 'wrench', path: '/inventory/equipment' },
    { id: 'invoices', labelKey: 'invoices', icon: 'file-text', path: '/inventory/invoices' },
    { id: 'diagnosis', labelKey: 'diagnosis', icon: 'stethoscope', path: '/diagnosis', modules: ['consultant_diag'] },
    { id: 'stock-count', labelKey: 'stk_chip', icon: 'list-checks', path: '/inventory/count' },
    { id: 'par', labelKey: 'par_chip', icon: 'list-checks', path: '/inventory/par' },
    { id: 'reorder', labelKey: 'reorder_title', icon: 'shopping-cart', path: '/inventory/reorder' },
    { id: 'waste', labelKey: 'waste_chip', icon: 'trash-2', path: '/inventory/waste' }
  ],
  recipes: [
    { id: 'recipe-builder', labelKey: 'recipe_builder', icon: 'chef-hat', path: '/recipe-builder' },
    { id: 'cook-view', labelKey: 'cook_view', icon: 'flame', path: '/cook' }
  ],
  menus: [
    { id: 'menu-library', labelKey: 'menu_library', icon: 'library', path: '/menu-library', modules: ['events'] },
    {
      id: 'events-calendar',
      labelKey: 'events_calendar',
      icon: 'calendar-days',
      path: '/events-calendar',
      modules: ['events']
    },
    { id: 'day-schedule', labelKey: 'day_schedule', icon: 'clock', path: '/day-schedule', modules: ['events'] },
    {
      id: 'menu-intelligence',
      labelKey: 'menu_intelligence',
      icon: 'clipboard-list',
      path: '/menu-intelligence',
      modules: ['events']
    },
    { id: 'prep-sheets', labelKey: 'live_prep_chip', icon: 'list-checks', path: '/prep-sheets', modules: ['events'] }
  ],
  restaurant: [
    {
      id: 'restaurant-menu',
      labelKey: 'restaurant_menu_chip',
      icon: 'utensils',
      path: '/restaurant-menu',
      // An (empty) queryParams object makes the active match exact, so this chip is not lit on /restaurant-menu/sales.
      queryParams: {},
      modules: ['dish_analysis']
    },
    {
      id: 'dish-sales',
      labelKey: 'dish_sales',
      icon: 'calendar-days',
      path: '/restaurant-menu/sales',
      modules: ['dish_analysis']
    },
    // Plan 859: the daily prep sheet by station.
    {
      id: 'daily-prep',
      labelKey: 'daily_prep_chip',
      icon: 'list-checks',
      path: '/daily-prep',
      modules: ['dish_analysis']
    }
  ],
  frontdesk: [
    {
      id: 'requests',
      labelKey: 'fd_chip_requests',
      icon: 'clipboard-check',
      path: '/requests',
      badge: true,
      modules: ['frontdesk']
    },
    { id: 'bookings', labelKey: 'fd_chip_bookings', icon: 'calendar-days', path: '/bookings', modules: ['frontdesk'] },
    { id: 'inbox', labelKey: 'ibx_chip', icon: 'inbox', path: '/inbox', inboxBadge: true, modules: ['frontdesk'] },
    { id: 'clients', labelKey: 'clients', icon: 'users', path: '/clients', modules: ['events', 'frontdesk'] },
    {
      id: 'knowledge',
      labelKey: 'knowledge_chip',
      icon: 'book-open',
      path: '/frontdesk/knowledge',
      modules: ['frontdesk']
    },
    {
      id: 'settings',
      labelKey: 'fd_chip_settings',
      icon: 'settings',
      path: '/frontdesk/settings',
      modules: ['frontdesk']
    },
    {
      id: 'floor-plan',
      labelKey: 'fp_chip',
      icon: 'layout-grid',
      path: '/frontdesk/floor-plan',
      modules: ['tables']
    }
  ]
}

/** Replaces the current dashboard sub-page's chip, in the same position (plan 367). */
const DASHBOARD_HOME_CHIP: TabChip = {
  id: 'dashboard',
  labelKey: 'dashboard',
  icon: 'layout-dashboard',
  path: '/dashboard',
  home: true
}

/** `/dashboard?tab=<value>` → the dashboard-group chip that value belongs to. */
const DASHBOARD_CHIP_BY_TAB: Readonly<Record<string, string>> = {
  metadata: 'metadata',
  venues: 'venues',
  'add-venue': 'venues',
  trash: 'trash'
}

/** Which dashboard-group chip the URL is on, or null on the overview. */
function currentDashboardChipId(url: string): string | null {
  const [path, query = ''] = url.split('?')
  if (path.startsWith('/venues')) return 'venues'
  if (path.startsWith('/suppliers')) return 'suppliers'
  if (path.startsWith('/monthly-plan')) return 'monthly-plan'
  if (path.startsWith('/trash')) return 'trash'
  if (path.startsWith('/dashboard')) {
    const tab = new URLSearchParams(query.split('#')[0]).get('tab')
    return tab ? (DASHBOARD_CHIP_BY_TAB[tab] ?? null) : null
  }
  return null
}

/**
 * Contextual sub-nav row under the top-level tabs — new in the design, no old-app equivalent.
 * Reads the current URL to pick which chip group applies; hides entirely off-map.
 * Plan 305 M3 Task 14.
 */
@Component({
  selector: 'app-tab-chips',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, LucideAngularModule, TranslatePipe, ScrollRailComponent],
  templateUrl: './tab-chips.component.html',
  styleUrl: './tab-chips.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TabChipsComponent {
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  private readonly permission = inject(PermissionService)
  private readonly modules = inject(ModuleService)
  private readonly kitchenState = inject(KitchenStateService)
  private readonly translation = inject(TranslationService)
  protected readonly waitingCount_ = inject(FrontDeskBadgeService).waitingCount_
  protected readonly countLabel_ = computed(() =>
    this.translation.translate('rq_waiting_count_label').replace('{count}', String(this.waitingCount_()))
  )

  protected readonly pendingCount_ = inject(InboxBadgeService).pendingCount_
  protected readonly pendingLabel_ = computed(() =>
    this.translation.translate('ibx_pending_count_label').replace('{count}', String(this.pendingCount_()))
  )

  private readonly currentUrl_ = signal(this.router.url)

  protected readonly chips_ = computed<readonly TabChip[]>(() => {
    const path = this.currentUrl_().split('?')[0]
    const group = GROUP_BY_PATH_PREFIX.find(([prefix]) => path.startsWith(prefix))?.[1]
    if (!group) return []
    const all = CHIPS_BY_GROUP[group]
    const chips = all.filter(
      (chip) => (!chip.modules || this.modules.has(chip.modules)) && (!chip.money || this.permission.can('editMoney'))
    )
    // Plan 620: a group the modules cut down to fewer than two chips has nothing to switch to.
    if (chips.length < all.length && chips.length < 2) return []
    if (group === 'dashboard') {
      const currentId = currentDashboardChipId(this.currentUrl_())
      return currentId ? chips.map((chip) => (chip.id === currentId ? DASHBOARD_HOME_CHIP : chip)) : chips
    }
    if (group !== 'recipes') return chips
    // Builder/cook chips act on one recipe — the recipe book list has none open.
    if (path.startsWith('/recipe-book')) return []

    // On a specific recipe's builder/cook page, carry its id across the two chips so
    // switching between them stays on the same recipe instead of dropping to the bare
    // "/recipe-builder" (new recipe) or "/cook" (last-viewed recipe) routes.
    const openRecipeId = path.match(/^\/(?:recipe-builder|cook)\/([^/]+)$/)?.[1]
    if (!openRecipeId) return chips
    // Staff on someone else's recipe cannot use the builder for it: that chip stays on a new recipe (plan 476).
    const readOnly = this.permission.isReadOnlyRecipe(this.kitchenState.recipesById_().get(openRecipeId) ?? null)
    return chips.map((chip) =>
      (chip.id === 'recipe-builder' && !readOnly) || chip.id === 'cook-view'
        ? { ...chip, path: `${chip.path}/${openRecipeId}` }
        : chip
    )
  })

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => this.currentUrl_.set(e.urlAfterRedirects))
  }

  /** Scrolls the pressed chip into view within this row's (horizontally-scrollable on mobile) container. */
  protected scrollChipIntoView(event: Event): void {
    const el = event.currentTarget as HTMLElement
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }
}
