import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { AiCapabilitiesService } from '@services/ai-capabilities.service'
import {
  ActivatedRouteSnapshot,
  Router,
  RouterOutlet,
  NavigationStart,
  NavigationEnd,
  NavigationCancel,
  NavigationError
} from '@angular/router'
import { filter } from 'rxjs'
import { UserService } from '../core/services/user.service'
import { ServerHeartbeatService } from '../core/services/server-heartbeat.service'
import { LoadingService } from '../core/services/loading.service'
import { HeaderComponent } from '../core/components/header/header.component'
import { ActingBannerComponent } from '../core/components/acting-banner/acting-banner.component'
import { TabChipsComponent } from '../core/components/tab-chips/tab-chips.component'
import { UserMsg } from 'src/app/core/components/user-msg/user-msg.component'
import { UnitCreatorModal } from 'src/app/shared/unit-creator/unit-creator.component'
import { TranslationKeyModalComponent } from 'src/app/shared/translation-key-modal/translation-key-modal.component'
import { AddItemModalComponent } from 'src/app/shared/add-item-modal/add-item-modal.component'
import { QuickAddProductModalComponent } from 'src/app/shared/quick-add-product-modal/quick-add-product-modal.component'
import { QuickEditProductModalComponent } from 'src/app/shared/quick-edit-product-modal/quick-edit-product-modal.component'
import { GlobalSpecificModalComponent } from 'src/app/shared/global-specific-modal/global-specific-modal.component'
import { ConfirmModalComponent } from 'src/app/shared/confirm-modal/confirm-modal.component'
import { RestoreChoiceModalComponent } from 'src/app/shared/restore-choice-modal/restore-choice-modal.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { AddEquipmentModalComponent } from 'src/app/shared/add-equipment-modal/add-equipment-modal.component'
import { HeroFabComponent } from '../core/components/hero-fab/hero-fab.component'
import { LabelCreationModalComponent } from 'src/app/shared/label-creation-modal/label-creation-modal.component'
import { AuthModalComponent } from '../core/components/auth-modal/auth-modal.component'
import { TermsGateComponent } from '../core/components/terms-gate/terms-gate.component'
import { MustChangePasswordGateComponent } from '../core/components/must-change-password-gate/must-change-password-gate.component'
import { AiRecipeModalComponent } from '../shared/ai-recipe-modal/ai-recipe-modal.component'
import { AiMenuModalComponent } from '../shared/ai-menu-modal/ai-menu-modal.component'
import { AiProductModalComponent } from '../shared/ai-product-modal/ai-product-modal.component'
import { AiRecipeModalService } from '../shared/ai-recipe-modal/ai-recipe-modal.service'
import { AiMenuModalService } from '../shared/ai-menu-modal/ai-menu-modal.service'
import { AiProductModalService } from '../shared/ai-product-modal/ai-product-modal.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { TranslationKeyModalService } from '@services/translation-key-modal.service'
import { LabelCreationModalService } from '../shared/label-creation-modal/label-creation-modal.service'
import { AddItemModalService } from '@services/add-item-modal.service'
import { QuickAddProductModalService } from '@services/quick-add-product-modal.service'
import { QuickEditProductModalService } from '@services/quick-edit-product-modal.service'
import { AddEquipmentModalService } from '@services/add-equipment-modal.service'
import { GlobalSpecificModalService } from '@services/global-specific-modal.service'
import { RestoreChoiceModalService } from '@services/restore-choice-modal.service'
import { AuthModalService } from '@services/auth-modal.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserMsgService } from '@services/user-msg.service'
import { AppUpdateService } from '@services/app-update.service'
import { UpdateBannerComponent } from '../core/components/update-banner/update-banner.component'
import { ServerWakingBannerComponent } from '../core/components/server-waking-banner/server-waking-banner.component'
import { KeyboardInsetService } from '@services/keyboard-inset.service'
import { NumberSelectService } from '@services/number-select.service'
import { SignedOutRedirectService } from '../core/services/signed-out-redirect.service'
import { LayoutModeService } from '@services/layout-mode.service'
import { AssistantPanelService } from '@services/assistant-panel.service'
import { OperatorWidgetComponent } from '../core/components/operator-widget/operator-widget.component'

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    HeaderComponent,
    ActingBannerComponent,
    TabChipsComponent,
    UserMsg,
    UnitCreatorModal,
    TranslationKeyModalComponent,
    LabelCreationModalComponent,
    AddItemModalComponent,
    QuickAddProductModalComponent,
    QuickEditProductModalComponent,
    AddEquipmentModalComponent,
    GlobalSpecificModalComponent,
    ConfirmModalComponent,
    RestoreChoiceModalComponent,
    LoaderComponent,
    HeroFabComponent,
    AuthModalComponent,
    TermsGateComponent,
    MustChangePasswordGateComponent,
    AiRecipeModalComponent,
    AiMenuModalComponent,
    AiProductModalComponent,
    UpdateBannerComponent,
    ServerWakingBannerComponent,
    OperatorWidgetComponent
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent {
  title = 'foodVibe1.0'
  private readonly router = inject(Router)
  private readonly userService = inject(UserService)
  private readonly serverHeartbeat_ = inject(ServerHeartbeatService)
  private readonly keyboardInset_ = inject(KeyboardInsetService)
  private readonly numberSelect_ = inject(NumberSelectService)
  private readonly signedOutRedirect_ = inject(SignedOutRedirectService)
  protected readonly loading_ = inject(LoadingService)
  protected readonly layout = inject(LayoutModeService)
  protected readonly assistant = inject(AssistantPanelService)
  private readonly aiCapabilities_ = inject(AiCapabilitiesService)

  // Open signals for @defer (when …) — services stay root singletons; only the modal component chunks defer.
  protected readonly aiRecipeModal = inject(AiRecipeModalService)
  protected readonly aiMenuModal = inject(AiMenuModalService)
  protected readonly aiProductModal = inject(AiProductModalService)
  protected readonly unitRegistry = inject(UnitRegistryService)
  protected readonly translationKeyModal = inject(TranslationKeyModalService)
  protected readonly labelCreationModal = inject(LabelCreationModalService)
  protected readonly addItemModal = inject(AddItemModalService)
  protected readonly quickAddProductModal = inject(QuickAddProductModalService)
  protected readonly quickEditProductModal = inject(QuickEditProductModalService)
  protected readonly addEquipmentModal = inject(AddEquipmentModalService)
  protected readonly globalSpecificModal = inject(GlobalSpecificModalService)
  protected readonly restoreChoiceModal = inject(RestoreChoiceModalService)
  protected readonly authModal = inject(AuthModalService)
  protected readonly appUpdate = inject(AppUpdateService)
  protected readonly confirmModal = inject(ConfirmModalService)
  protected readonly userMsg = inject(UserMsgService)

  protected isRouteLoading = signal(false)
  protected isDataReloading_ = this.userService.isDataReloading_
  /** Plan 896: the open route marks itself `data.ownLoader` — its page loads its own data and shows its own loader. */
  protected readonly ownLoader_ = signal(false)
  /**
   * The app overlay shows for a navigation, a data reload, or the global loading flag — but not for the global flag
   * while the open page shows its own loader (a reload then shows the page frame with the loader inside it).
   */
  protected readonly showOverlay_ = computed(
    () => this.isRouteLoading() || this.isDataReloading_() || (this.loading_.isLoading_() && !this.ownLoader_())
  )

  private hasOwnLoader_(): boolean {
    for (let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root; r; r = r.firstChild) {
      if (r.data?.['ownLoader'] === true) return true
    }
    return false
  }

  constructor() {
    this.serverHeartbeat_.start()
    this.keyboardInset_.start()
    this.numberSelect_.start()
    this.router.events
      .pipe(
        filter(
          (e): e is NavigationStart | NavigationEnd | NavigationCancel | NavigationError =>
            e instanceof NavigationStart ||
            e instanceof NavigationEnd ||
            e instanceof NavigationCancel ||
            e instanceof NavigationError
        )
      )
      .subscribe((event) => {
        this.isRouteLoading.set(event instanceof NavigationStart)
        if (event instanceof NavigationEnd) this.ownLoader_.set(this.hasOwnLoader_())
      })
    // Plan 1020: what the AI provider can do is read once a member is signed in, and forgotten at sign-out.
    effect(() => {
      const signedIn = !!this.userService.user_()
      untracked(() => {
        if (signedIn) void this.aiCapabilities_.load()
        else this.aiCapabilities_.reset()
      })
    })
  }
}
