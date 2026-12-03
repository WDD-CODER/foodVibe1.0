import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { ClickOutSideDirective } from '@directives/click-out-side'
import type { MenuDesign } from '@models/menu-design.model'
import { BASE_DESIGN_ID } from '@schemas/menu-design/menu-resolve'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { filterOptionsByLabel } from 'src/app/core/utils/option-filter.util'
import { revealBelow } from '@utils/viewport-placement.util'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** One row of the list: a design (`BASE_DESIGN_ID` = the plain look), or the way to the designer (`id` ''). */
export interface DesignSwitcherOption {
  id: string
  label: string
  isEdit: boolean
}

/**
 * Plan 769: the toolbar pill that names the menu's design and opens the shared search box with the business's
 * designs. The page owns what a pick does.
 */
@Component({
  selector: 'app-menu-design-switcher',
  standalone: true,
  imports: [TooltipDirective, LucideAngularModule, TranslatePipe, ClickOutSideDirective, SearchComboboxComponent],
  templateUrl: './menu-design-switcher.component.html',
  styleUrl: './menu-design-switcher.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuDesignSwitcherComponent {
  // 1. INJECTED
  private readonly translation = inject(TranslationService)
  private readonly injector = inject(Injector)

  // 2. INPUTS
  designs = input.required<readonly MenuDesign[]>()
  /** The design the sheet wears; null = the base design. */
  current = input<MenuDesign | null>(null)

  // 3. OUTPUTS
  /** A design was chosen: its id, or `BASE_DESIGN_ID` for the plain look. */
  picked = output<string>()
  editChosen = output<void>()

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger')
  private readonly searchBox = viewChild(SearchComboboxComponent)
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel')

  // 4. SIGNALS & CONSTANTS
  protected readonly isOpen_ = signal(false)
  protected readonly query_ = signal('')
  protected readonly labelOf_ = (option: DesignSwitcherOption): string => option.label
  protected readonly keyOf_ = (option: DesignSwitcherOption): string => (option.isEdit ? 'edit' : `design-${option.id}`)

  // 5. COMPUTED
  protected readonly currentName = computed(
    () => this.current()?.name ?? this.translation.translate('menu_design_base_name')
  )

  /** The plain look and the designs that match the search, then "edit designs". */
  protected readonly options = computed<DesignSwitcherOption[]>(() => {
    const plain = { id: BASE_DESIGN_ID, label: this.translation.translate('menu_design_base_name'), isEdit: false }
    const stored = this.designs().map((design) => ({ id: design._id, label: design.name, isEdit: false }))
    const list = [plain, ...stored]
    return [
      ...filterOptionsByLabel(list, this.query_(), this.labelOf_),
      { id: '', label: this.translation.translate('menu_design_edit_designs'), isEdit: true }
    ]
  })

  // 6. METHODS
  protected onPick(option: DesignSwitcherOption): void {
    this.close(true)
    if (option.isEdit) this.editChosen.emit()
    else this.picked.emit(option.id)
  }

  protected toggle(): void {
    if (this.isOpen_()) {
      this.close(true)
      return
    }
    this.query_.set('')
    this.isOpen_.set(true)
    afterNextRender(
      () => {
        this.searchBox()?.focus()
        const panel = this.panel()?.nativeElement
        // The list stays under the pill; the page scrolls so all of it shows.
        if (panel) revealBelow(panel, panel.querySelector<HTMLElement>('.c-dropdown__list') ?? panel)
      },
      { injector: this.injector }
    )
  }

  /** `refocus`: give focus back to the pill (keyboard close, pick); a click elsewhere keeps its own focus. */
  protected close(refocus: boolean): void {
    if (!this.isOpen_()) return
    this.isOpen_.set(false)
    if (refocus) this.trigger().nativeElement.focus()
  }
}
