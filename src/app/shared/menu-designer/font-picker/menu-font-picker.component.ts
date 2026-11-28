import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { MENU_FONT_CATALOG, catalogFont, type CatalogFont } from '@schemas/menu-design/menu-font-catalog'
import { addMenuFontsLink, menuFontFamily } from '@utils/menu-fonts-link.util'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { SearchComboboxComponent, type SearchPick } from '../../search-combobox/search-combobox.component'
import { MenuFontRowDirective } from './menu-font-row.directive'

interface FontOption extends CatalogFont {
  cssFamily: string
}

const OPTIONS: readonly FontOption[] = MENU_FONT_CATALOG.map((font) => ({
  ...font,
  cssFamily: menuFontFamily(font.family)
}))

/**
 * Plan 774: one font of a menu design — the chosen family, written in itself, over a search of every Google font that
 * writes Hebrew. The suggested fonts come first. It saves nothing: the host takes `(picked)`.
 */
@Component({
  selector: 'app-menu-font-picker',
  standalone: true,
  imports: [TranslatePipe, SearchComboboxComponent, MenuFontRowDirective],
  templateUrl: './menu-font-picker.component.html',
  styleUrl: './menu-font-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuFontPickerComponent {
  // 1. INJECTED
  private readonly document_ = inject(DOCUMENT)

  // 2. INPUTS
  /** The design's font: a family name, or the id an older design holds. */
  readonly value = input.required<string>()
  readonly labelKey = input.required<string>()
  readonly inputId = input.required<string>()

  // 3. OUTPUTS
  /** The family name of the picked font. */
  readonly picked = output<string>()

  // 4. SIGNALS & CONSTANTS
  protected readonly options = OPTIONS
  protected readonly query_ = signal('')
  protected readonly isOpen_ = signal(false)
  protected readonly labelOf = (font: FontOption): string => font.family
  protected readonly groupOf = (font: FontOption): string =>
    font.suggested ? 'menu_design_font_suggested' : 'menu_design_font_more'

  // 5. COMPUTED
  protected readonly selected = computed(() => {
    const family = catalogFont(this.value())?.family
    return OPTIONS.find((font) => font.family === family) ?? null
  })

  constructor() {
    // The chosen font is on screen from the start.
    effect(() => addMenuFontsLink(this.document_, [this.value()]))
  }

  // 6. METHODS
  /** A tap on the search that already has the focus (after a pick or Escape) shows the list again. */
  protected onSearchClick(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.isOpen_.set(true)
  }

  protected onPicked(pick: SearchPick<FontOption>): void {
    // Emptied so the next search starts from the whole list.
    this.query_.set('')
    this.picked.emit(pick.option.family)
  }
}
