import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router'
import { filter } from 'rxjs'
import { ScrollRailComponent } from '../../../shared/scroll-rail/scroll-rail.component'
import { LucideAngularModule, Sparkles } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { UserService } from '@services/user.service'
import { ModuleService } from '@services/module.service'
import { PermissionService } from '@services/permission.service'
import { BusinessService } from '@services/business.service'
import { AuthModalService, AuthMode } from '@services/auth-modal.service'
import { FrontDeskBadgeService } from '@services/front-desk-badge.service'
import { InboxBadgeService } from '@services/inbox-badge.service'
import { OpenBalanceBadgeService } from '@services/open-balance-badge.service'
import { formatMoney } from '../../engine/rounding'
import { TranslationService } from '@services/translation.service'
import { AccessService } from '@services/access.service'
import { UserMsgService } from '@services/user-msg.service'
import { AssistantPanelService } from '@services/assistant-panel.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { CustomSelectComponent } from '../../../shared/custom-select/custom-select.component'
import { NotificationBellComponent } from '../notification-bell/notification-bell.component'
import { SupportModalComponent } from '../support-modal/support-modal.component'
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive'
import { TourService } from '../../../shared/tour/tour.service'
import { useIsDesktop } from 'src/app/core/utils/desktop-detection.util'
import { authGuard } from '../../guards/auth.guard'

/** The top-level pages every signed-in or guest user can open (desktop pills and drawer). */
const NAV_LINKS = [
  { path: '/dashboard', key: 'dashboard', icon: 'layout-dashboard' },
  { path: '/inventory', key: 'inventory', icon: 'package' },
  { path: '/recipe-book', key: 'recipe_book', icon: 'book-open' },
  { path: '/menu-library', key: 'menu_library', icon: 'library' },
  { path: '/clients', key: 'frontdesk_section', icon: 'users' }
]
/** Plan 646: the consultant's tool, shown with the consultant_diag module (the home module while acting). */
const DIAGNOSIS_LINK = { path: '/diagnosis', key: 'diagnosis', icon: 'stethoscope' }
/** Plan 725: the restaurant's standing menu, for a signed-in member (plan 919: staff read it) of a business with dish_analysis. */
const RESTAURANT_MENU_LINK = { path: '/restaurant-menu', key: 'restaurant_menu', icon: 'utensils' }
/** Only the business owner gets this one (plan 428). */
const SETTINGS_LINK = { path: '/settings', key: 'settings', icon: 'sliders-vertical' }
/** Only the platform admin gets this one (plan 448). */
const PLATFORM_LINK = { path: '/platform', key: 'platform_dashboard', icon: 'activity' }

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    LucideAngularModule,
    TranslatePipe,
    FormsModule,
    CustomSelectComponent,
    NotificationBellComponent,
    SupportModalComponent,
    TooltipDirective,
    ScrollRailComponent
  ],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderComponent {
  private readonly userService = inject(UserService)
  private readonly businessService = inject(BusinessService)
  private readonly modules = inject(ModuleService)
  private readonly permission = inject(PermissionService)
  private readonly authModal = inject(AuthModalService)
  private readonly router = inject(Router)
  private readonly translation = inject(TranslationService)
  private readonly access = inject(AccessService)
  private readonly userMsg = inject(UserMsgService)
  private readonly confirmModal = inject(ConfirmModalService)
  protected readonly tour = inject(TourService)
  /** Plan 1058: one press opens the assistant from every page, and closes it. */
  protected readonly assistant = inject(AssistantPanelService)
  protected readonly assistantIcon = Sparkles
  private readonly navRail = viewChild(ScrollRailComponent)
  private readonly switcher_ = viewChild(CustomSelectComponent)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  isMobileMenuOpen = signal(false)
  isMobileAvatarOpen = signal(false)
  /** Plan 840: the "report a problem" dialog. */
  protected readonly isSupportOpen_ = signal(false)

  protected readonly isLoggedIn = this.userService.isLoggedIn
  protected readonly user_ = this.userService.user_
  protected readonly isPlatformAdmin_ = this.userService.isPlatformAdmin_
  protected readonly isOwner_ = this.userService.isOwner_
  /** Plan 552: requests waiting for a decision, shown on the front desk entry. */
  private readonly frontDeskBadge = inject(FrontDeskBadgeService)
  /** Plan 677: conversations a person must answer, added to the same number. */
  private readonly inboxBadge = inject(InboxBadgeService)
  protected readonly waitingCount_ = computed(
    () => this.frontDeskBadge.waitingCount_() + this.inboxBadge.pendingCount_()
  )
  protected readonly waitingLabel_ = computed(() =>
    this.translation.translate('rq_waiting_count_label').replace('{count}', String(this.waitingCount_()))
  )
  /** Plan 880: events that still owe money; zero (and so hidden) without the events module or the money permission. */
  private readonly openBalanceBadge = inject(OpenBalanceBadgeService)
  protected readonly openBalanceCount_ = this.openBalanceBadge.count_
  protected readonly openBalanceTip_ = computed(
    () => `${this.translation.translate('balances_open')}: ${formatMoney(this.openBalanceBadge.total_())}`
  )
  /** Plan 620: the events and clients entries follow the business's modules. */
  protected readonly showEvents_ = computed(() => this.modules.has('events'))
  protected readonly showClients_ = computed(() => this.modules.has(['events', 'frontdesk']))
  /** Plan 646: while acting the home modules decide (as the diagnosis guard does), else the business modules. */
  protected readonly showDiagnosis_ = computed(() =>
    this.userService.acting_()
      ? this.userService.homeModules_().includes('consultant_diag')
      : this.modules.has('consultant_diag')
  )
  /** Plan 725: any signed-in member (plan 919: staff read it, no money) and only with dish analysis switched on. */
  protected readonly showRestaurantMenu_ = computed(() => this.modules.has('dish_analysis') && this.isLoggedIn())
  protected readonly navLinks_ = computed(() => [
    ...NAV_LINKS.filter(
      (link) =>
        (link.path !== '/menu-library' || this.showEvents_()) && (link.path !== '/clients' || this.showClients_())
    ),
    ...(this.showDiagnosis_() ? [DIAGNOSIS_LINK] : []),
    ...(this.showRestaurantMenu_() ? [RESTAURANT_MENU_LINK] : []),
    ...(this.isLoggedIn() ? [SETTINGS_LINK] : []),
    ...(this.isPlatformAdmin_() ? [PLATFORM_LINK] : [])
  ])
  protected readonly business_ = this.businessService.business_
  protected readonly isDesktop_ = useIsDesktop()
  // Plan 974: on a tablet the avatar carries who is signed in and the active business (tooltip + accessible name).
  protected readonly userTipLabel_ = computed(() => {
    const user = this.user_()
    const name = user ? user.displayName || user.name : ''
    const business = this.business_()?.name
    return business ? `${name}, ${business}` : name
  })
  // Resets whenever the stored photo URL changes (new user, re-login, profile update).
  protected readonly imgFailed_ = linkedSignal({ source: () => this.user_()?.imgUrl, computation: () => false })
  protected readonly showAvatarImg = computed(() => !!this.user_()?.imgUrl && !this.imgFailed_())
  protected readonly userInitial = computed(() => {
    const name = this.user_()?.name
    return name ? name.charAt(0).toUpperCase() : ''
  })

  /** Plan 632: the switcher shows only when the user has another business to enter (or is inside one). */
  protected readonly canSwitch_ = this.access.canSwitch_
  protected readonly activeBusinessId_ = computed(() => this.user_()?.businessId ?? '')
  /** What the switcher shows: the active business until the server has answered a switch. */
  protected readonly selectedBusinessId_ = linkedSignal(() => this.activeBusinessId_())
  protected readonly businessOptions_ = computed(() => {
    const homeId = this.userService.homeBusinessId_()
    const active = this.activeBusinessId_()
    const rows = this.access.businesses_().map((b) => ({
      value: b.businessId,
      label: b.businessId === homeId ? `${b.name} · ${this.translation.translate('my_business')}` : b.name
    }))
    const activeName = this.business_()?.name
    if (active && !rows.some((r) => r.value === active) && activeName) rows.push({ value: active, label: activeName })
    return rows
  })
  /** The phone profile menu lists every business but the active one. */
  protected readonly otherBusinesses_ = computed(() =>
    this.businessOptions_().filter((b) => b.value !== this.activeBusinessId_())
  )

  constructor() {
    const userId_ = computed(() => this.user_()?._id ?? null)
    effect(() => {
      if (userId_()) untracked(() => void this.access.loadBusinesses())
    })
    // Plan 743: the active link is brought into view in the sideways row after each navigation.
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        // routerLinkActive sets `.active` after the same event; look once it has.
        setTimeout(() => {
          const active = (this.host.nativeElement as HTMLElement).querySelector<HTMLElement>(
            '.nav-pills a.nav-pill.active'
          )
          if (active) this.navRail()?.centerChild(active, { instant: true })
        })
      })
    if (this.userService.consumeAccessEndedNotice()) {
      this.userMsg.onSetSuccessMsg(this.translation.translate('access_ended'))
    }
  }

  /** Switches into the picked business (the home id goes as null); a failure keeps the user where he was. */
  protected async switchTo(businessId: string): Promise<void> {
    this.isMobileAvatarOpen.set(false)
    if (businessId === this.activeBusinessId_()) return
    // The select already shows the picked row by itself: put the active one back until the answer.
    this.switcher_()?.writeValue(this.activeBusinessId_())
    const target = businessId === this.userService.homeBusinessId_() ? null : businessId
    const ok = await this.userService.switchBusiness(target)
    if (!ok) {
      this.userMsg.onSetErrorMsg(this.translation.translate('switch_failed'))
      return
    }
    this.selectedBusinessId_.set(businessId)
    this.switcher_()?.writeValue(businessId)
  }

  openMobileMenu(): void {
    this.isMobileMenuOpen.set(true)
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false)
  }

  /** Plan 840: opens the report dialog (and closes the phone profile menu). */
  protected openSupport(): void {
    this.isMobileAvatarOpen.set(false)
    this.isSupportOpen_.set(true)
  }

  toggleMobileAvatar(): void {
    this.isMobileAvatarOpen.update((v) => !v)
  }

  protected openAuth(mode: AuthMode): void {
    this.closeMobileMenu()
    this.isMobileAvatarOpen.set(false)
    this.authModal.open(mode)
  }

  protected async logout(): Promise<void> {
    this.isMobileAvatarOpen.set(false)
    this.closeMobileMenu()
    if (!(await this._leaveProtectedPage())) return
    this.userService.logout().subscribe()
  }

  /** Plan 792: asks first, then ends every session of this person (this device at once, the others within 15 minutes). */
  protected async signOutEverywhere(): Promise<void> {
    this.isMobileAvatarOpen.set(false)
    this.closeMobileMenu()
    const ok = await this.confirmModal.open('sign_out_everywhere_confirm', { saveLabel: 'sign_out_everywhere' })
    if (!ok) return
    if (!(await this._leaveProtectedPage())) return
    this.userService.signOutEverywhere().subscribe({
      next: () => this.userMsg.onSetSuccessMsg(this.translation.translate('sign_out_everywhere_done')),
      error: () => this.userMsg.onSetErrorMsg(this.translation.translate('server_error'))
    })
  }

  /** Navigating lets unsaved-changes guards ask (false = stay); a same-URL navigation resolves false without running any guard, so it is skipped. */
  private async _leaveProtectedPage(): Promise<boolean> {
    if (this._isCurrentRouteProtected() && this.router.url !== '/dashboard') {
      const navigated = await this.router.navigate(['/dashboard'])
      if (navigated === false) return false
    }
    return true
  }

  private _isCurrentRouteProtected(): boolean {
    return this._snapshotHasAuthGuard(this.router.routerState.snapshot.root)
  }

  private _snapshotHasAuthGuard(snapshot: ActivatedRouteSnapshot): boolean {
    if (snapshot.routeConfig?.canActivate?.includes(authGuard)) return true
    return snapshot.children.some((child) => this._snapshotHasAuthGuard(child))
  }
}
