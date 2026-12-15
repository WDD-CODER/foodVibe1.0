import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { MenuDesign } from '@schemas/entities/menu-design.schema'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { catalogFont } from '@schemas/menu-design/menu-font-catalog'
import { BASE_DESIGN_ID } from '@schemas/menu-design/menu-resolve'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { LoggingService } from '@services/logging.service'
import { BusinessService } from '@services/business.service'
import { MENU_DESIGN_NAME_MAX, MenuDesignDataService } from '@services/menu-design-data.service'
import { PermissionService } from '@services/permission.service'
import { ReturnToService } from '@services/return-to.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { useListControls, matchesSearch } from '@utils/list-controls.util'
import { MENU_COLOR_KEYS } from '@utils/menu-design-form.util'
import { refusalShownToUser } from '@utils/server-refusal.util'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { InlineRenameFieldComponent } from 'src/app/shared/inline-rename-field/inline-rename-field.component'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** A design's colour dots, in the order of the colour keys. */
const dotsOf = (colors: MenuDesign['colors']) => MENU_COLOR_KEYS.map((key) => ({ key, value: colors[key] }))
const titleFontOf = (fonts: MenuDesign['fonts']): string => catalogFont(fonts.title)?.family ?? ''

/**
 * Plan 765: the business's menu designs — start a new one, rename, copy, delete, or make one the default.
 * Plan 777: the built-in plain look is the first row; it can only be made the default.
 */
@Component({
  selector: 'app-menu-design-list-page',
  standalone: true,
  imports: [
    TooltipDirective,
    LucideAngularModule,
    TranslatePipe,
    ListShellComponent,
    RowActionsMenuComponent,
    EmptyStateComponent,
    InlineRenameFieldComponent,
    InputClearComponent,
    LoaderComponent
  ],
  templateUrl: './menu-design-list.page.html',
  styleUrl: './menu-design-list.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuDesignListPage {
  // 1. INJECTED
  private readonly designs = inject(MenuDesignDataService)
  private readonly business = inject(BusinessService)
  private readonly permission = inject(PermissionService)
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly returnTo = inject(ReturnToService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  /** Only the owner may set the default: the server refuses everyone else. */
  protected readonly isOwner_ = inject(UserService).isOwner_

  // 4. SIGNALS & CONSTANTS
  protected readonly baseId = BASE_DESIGN_ID
  protected readonly searchQuery_ = signal('')
  protected readonly listControls = useListControls<never>({ search: this.searchQuery_ })
  protected readonly renamingId_ = signal<string | null>(null)
  /** The design whose rename, copy, default or delete is on its way to the server. */
  protected readonly busyId_ = signal<string | null>(null)

  // 5. COMPUTED
  protected readonly isLoadFailed = computed(() => this.designs.loadFailed_())
  /** Plan 896: the page loads its own designs (the route no longer blocks); the cards wait for the load. */
  protected readonly isLoading = computed(() => this.designs.loadState_() === 'loading')
  /** Every row of the list: the plain look and the stored designs. */
  protected readonly total = computed(() => this.designs.allDesigns_().length + 1)
  protected readonly resultCount = computed(() => this.cards().length + (this.plainCard() ? 1 : 0))

  /** The built-in plain look's row; null when the search leaves it out. */
  protected readonly plainCard = computed(() => {
    if (!matchesSearch(this.searchQuery_(), this.translation.translate('menu_design_base_name'))) return null
    const look = baseDesign('classic')
    return {
      colors: dotsOf(look.colors),
      titleFont: titleFontOf(look.fonts),
      // No stored design is the default one: menus wear the plain look.
      isDefault: this.designs.defaultDesign_() === null
    }
  })

  protected readonly cards = computed(() => {
    const defaultId = this.designs.defaultDesign_()?._id
    return this.designs
      .allDesigns_()
      .filter((design) => matchesSearch(this.searchQuery_(), design.name))
      .map((design) => ({
        design,
        colors: dotsOf(design.colors),
        titleFont: titleFontOf(design.fonts),
        isDefault: design._id === defaultId,
        canEdit: this.permission.can('edit', { type: 'menuDesigns', doc: design }),
        canDelete: this.permission.can('delete', { type: 'menuDesigns', doc: design })
      }))
  })

  constructor() {
    void this.designs.ensureLoaded()
  }

  // 6. METHODS
  protected onNew(): void {
    this.openDesigner_(['/menu-design/new'])
  }

  protected onDuplicate(design: MenuDesign): Promise<void> {
    return this.act_(design._id, 'duplicate', () => this.designs.duplicateDesign(design._id), 'menu_design_saved')
  }

  protected onRetry(): void {
    void this.designs.ensureLoaded()
  }

  protected async onDelete(design: MenuDesign): Promise<void> {
    const question = this.translation.translate('menu_design_delete_confirm').replace('{name}', () => design.name)
    const isConfirmed = await this.confirmModal.open(question, { variant: 'danger', saveLabel: 'menu_design_confirm' })
    if (!isConfirmed) return
    await this.act_(
      design._id,
      'delete',
      () => this.designs.deleteDesign(design._id),
      'menu_design_deleted',
      'menu_design_delete_failed'
    )
  }

  protected onEdit(design: MenuDesign): void {
    this.openDesigner_(['/menu-design', design._id])
  }

  protected async onRename(design: MenuDesign, name: string): Promise<void> {
    await this.act_(
      design._id,
      'rename',
      async () => {
        await this.designs.updateDesign({ ...design, name: name.slice(0, MENU_DESIGN_NAME_MAX).trim() })
        // Closed only on success: a refused name stays in the field.
        this.renamingId_.set(null)
      },
      'menu_design_saved'
    )
  }

  /** `id`: a design's id, or `BASE_DESIGN_ID` for the plain look. */
  protected onSetDefault(id: string): Promise<void> {
    return this.act_(id, 'set_default', () => this.business.setMenuDesignDefault(id), 'menu_design_saved')
  }

  /** Plan 782: the page that sent the person to this list is where the designer's save, cancel and back lead. */
  private openDesigner_(commands: string[]): void {
    const returnUrl = this.returnTo.backUrl(this.route, '')
    void this.router.navigate(commands, returnUrl ? { queryParams: { returnUrl } } : {})
  }

  /** One action on one card at a time, answered by a message. */
  private async act_(
    id: string,
    action: string,
    run: () => Promise<unknown>,
    doneKey: string,
    failedKey = 'save_failed'
  ): Promise<void> {
    if (this.busyId_()) return
    this.busyId_.set(id)
    try {
      await run()
      this.userMsg.onSetSuccessMsg(this.translation.translate(doneKey))
    } catch (err) {
      this.logging.error({
        event: `menu_design.${action}_error`,
        message: 'Menu design action failed',
        context: { err, id }
      })
      if (!refusalShownToUser(err)) this.userMsg.onSetErrorMsg(this.translation.translate(failedKey))
    } finally {
      this.busyId_.set(null)
    }
  }
}
