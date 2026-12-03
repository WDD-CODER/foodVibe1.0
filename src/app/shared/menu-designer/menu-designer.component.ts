import { ScrollIndicatorsDirective } from 'src/app/core/directives/scroll-indicators.directive'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal
} from '@angular/core'
import { DOCUMENT, NgTemplateOutlet } from '@angular/common'
import { firstValueFrom } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import type { MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { SAMPLE_MENU_DOC } from '@schemas/menu-design/menu-doc'
import { MENU_FONT_CATALOG, catalogFont, type CatalogFont } from '@schemas/menu-design/menu-font-catalog'
import { CloudinaryService } from '@services/cloudinary.service'
import { LoggingService } from '@services/logging.service'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { downscaleImage } from '@utils/downscale-image.util'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import {
  BUSINESS_NAME_MAX,
  CONTACT_LINE_MAX,
  MENU_EDITABLE_COLOR_KEYS,
  VEIL_MAX,
  designFromForm,
  formFromDesign,
  isHexColor,
  type MenuColorKey,
  type MenuDesignForm
} from '@utils/menu-design-form.util'
import { addMenuFontsLink, menuFontFamily } from '@utils/menu-fonts-link.util'
import { FormFieldComponent } from '../form-field/form-field.component'
import { LoaderComponent } from '../loader/loader.component'
import { MenuPreviewComponent } from '../menu-preview/menu-preview.component'
import { SearchComboboxComponent, type SearchPick } from '../search-combobox/search-combobox.component'
import { MenuDesignAiPanelComponent } from './ai-panel/menu-design-ai-panel.component'
import { MenuDesignAiRefineComponent } from './ai-panel/menu-design-ai-refine.component'
import { BACKGROUND_MAX_EDGE } from './menu-design-picture'
import { MenuFontRowDirective } from './menu-font-row.directive'

/** The longest side of an uploaded logo, in pixels. */
export const LOGO_MAX_EDGE = 800

type UploadSlot = 'background' | 'logo'

type FontSlot = keyof MenuDesignDraft['fonts']

type LogoSize = MenuDesignDraft['logo']['size']

const LOGO_SIZES: readonly LogoSize[] = ['s', 'm', 'l']

/** One row of the font search: a catalog font and the CSS that writes its name in itself. */
interface FontOption extends CatalogFont {
  cssFamily: string
}

const FONT_OPTIONS: readonly FontOption[] = MENU_FONT_CATALOG.map((font) => ({
  ...font,
  cssFamily: menuFontFamily(font.family)
}))

let nextDesignerId = 0

/**
 * Plan 765: how a menu looks, beside the sample menu drawn in that look. It changes the `design` it is given and never
 * saves: its host (the design page, later others) decides what to do with it. Plan 775: the AI makes the picture; the
 * few controls for fine-tuning sit in one section that starts closed.
 */
@Component({
  selector: 'app-menu-designer',
  standalone: true,
  imports: [
    ScrollIndicatorsDirective,
    NgTemplateOutlet,
    LucideAngularModule,
    TranslatePipe,
    FormFieldComponent,
    LoaderComponent,
    MenuPreviewComponent,
    MenuDesignAiPanelComponent,
    MenuDesignAiRefineComponent,
    SearchComboboxComponent,
    MenuFontRowDirective
  ],
  templateUrl: './menu-designer.component.html',
  styleUrl: './menu-designer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuDesignerComponent {
  // 1. INJECTED
  private readonly cloudinary = inject(CloudinaryService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  private readonly document_ = inject(DOCUMENT)
  private readonly modules = inject(ModuleService)

  // 2. INPUTS
  readonly design = model.required<MenuDesignDraft>()
  readonly sampleDoc = input(SAMPLE_MENU_DOC)

  // 3. OUTPUTS
  /** True while a picture is on its way up, so the host can hold its save. */
  readonly uploading = output<boolean>()

  // 4. SIGNALS & CONSTANTS
  protected readonly uid = `menu-designer-${++nextDesignerId}`
  protected readonly veilMaxPct = VEIL_MAX * 100
  protected readonly businessNameMax = BUSINESS_NAME_MAX
  protected readonly contactLineMax = CONTACT_LINE_MAX
  /** Plan 774: one search of every catalog font per slot, the suggested fonts first. */
  protected readonly fontOptions = FONT_OPTIONS
  protected readonly fontLabelOf = (font: FontOption): string => font.family
  protected readonly fontGroupOf = (font: FontOption): string =>
    font.suggested ? 'menu_design_font_suggested' : 'menu_design_font_more'
  protected readonly fontSearches = (['title', 'section', 'dish'] as const).map((slot) => ({
    slot,
    query_: signal(''),
    isOpen_: signal(false),
    /** The slot's font, written in itself above the search. */
    chosen: computed(() => {
      const family = catalogFont(this.design().fonts[slot])?.family
      return FONT_OPTIONS.find((font) => font.family === family)
    })
  }))
  protected readonly isFineTuneOpen_ = signal(false)
  private readonly uploads_ = signal<readonly UploadSlot[]>([])
  /** Colour texts that are not a colour (yet), by field: shown with an error and not applied. */
  private readonly hexDrafts_ = signal<Partial<Record<MenuColorKey, string>>>({})
  /** The design from before the last AI change: one step back. */
  private readonly beforeAi_ = signal<MenuDesignDraft | null>(null)
  private isDestroyed_ = false

  // 5. COMPUTED
  /** The AI tools show only to a business with the menu design module (the server is the gate). */
  protected readonly hasAi = computed(() => this.modules.modules_().includes('menu_design'))
  protected readonly canUndoAi = computed(() => this.beforeAi_() !== null)
  /** The change-in-words box comes with a background picture, and stays while there is an AI change to undo. */
  protected readonly showsRefine = computed(() => this.design().background.kind === 'image' || this.canUndoAi())

  protected readonly isBackgroundUploading = computed(() => this.uploads_().includes('background'))
  protected readonly isLogoUploading = computed(() => this.uploads_().includes('logo'))

  protected readonly veilPct = computed(() => Math.round(this.design().background.veil * 100))

  protected readonly colorFields = computed(() => {
    const colors = this.design().colors
    const drafts = this.hexDrafts_()
    return MENU_EDITABLE_COLOR_KEYS.map((key) => ({
      key,
      labelKey: `menu_design_color_${key}`,
      picker: colors[key].toLowerCase(),
      text: drafts[key] ?? colors[key],
      isInvalid: drafts[key] !== undefined
    }))
  })

  protected readonly logoSizeOptions = computed(() => {
    const chosen = this.design().logo.size
    return LOGO_SIZES.map((value) => ({ value, labelKey: `menu_design_size_${value}`, checked: value === chosen }))
  })

  constructor() {
    // The chosen fonts are on screen from the start; the other rows load when they come into view.
    effect(() => addMenuFontsLink(this.document_, Object.values(this.design().fonts)))
    inject(DestroyRef).onDestroy(() => (this.isDestroyed_ = true))
  }

  // 6. METHODS
  protected onImagePicked(slot: UploadSlot, event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    // Emptied so picking the same file again is a change.
    input.value = ''
    if (file) void this.uploadImage(slot, file)
  }

  /** Shrinks the picture, uploads it and puts its address into the design. A failure is a message; nothing changes. */
  async uploadImage(slot: UploadSlot, file: File): Promise<void> {
    if (this.uploads_().includes(slot)) return
    this.setUploads_([...this.uploads_(), slot])
    try {
      const small = await downscaleImage(file, slot === 'background' ? BACKGROUND_MAX_EDGE : LOGO_MAX_EDGE)
      const url = await firstValueFrom(this.cloudinary.upload(small))
      if (this.isDestroyed_) return
      if (slot === 'logo') {
        // An uploaded logo is meant to be seen, also on a design that was hiding its logo.
        this.update_({ logo: { ...this.design().logo, url, placement: 'top' } })
      } else {
        // A ready background is used as it is: over the whole page, never repeated.
        this.updateBackground_({ kind: 'image', imageUrl: url, imageFit: 'cover' })
      }
    } catch (err) {
      this.logging.error({
        event: 'menu_design.upload_error',
        message: 'Menu design picture upload failed',
        context: { err }
      })
      this.userMsg.onSetErrorMsg(this.translation.translate('image_upload_failed'))
    } finally {
      this.setUploads_(this.uploads_().filter((s) => s !== slot))
    }
  }

  protected onAiDesign(design: MenuDesignDraft): void {
    this.beforeAi_.set(this.design())
    this.showDesign_(design)
  }

  protected onAiUndo(): void {
    const before = this.beforeAi_()
    if (!before) return
    this.beforeAi_.set(null)
    this.showDesign_(before)
  }

  protected onLogoRemove(): void {
    const { url: _url, ...logo } = this.design().logo
    this.update_({ logo })
  }

  protected onLogoSizePick(size: LogoSize): void {
    this.update_({ logo: { ...this.design().logo, size } })
  }

  protected onFontPick(slot: FontSlot, pick: SearchPick<FontOption>): void {
    // Emptied so the next search starts from the whole list.
    this.fontSearches.find((search) => search.slot === slot)?.query_.set('')
    this.update_({ fonts: { ...this.design().fonts, [slot]: pick.option.family } })
  }

  /** A tap on a font search that already has the focus (after a pick or Escape) shows its list again. */
  protected onFontSearchClick(event: Event, slot: FontSlot): void {
    if (!(event.target instanceof HTMLInputElement)) return
    this.fontSearches.find((search) => search.slot === slot)?.isOpen_.set(true)
  }

  protected onColorPick(key: MenuColorKey, event: Event): void {
    this.applyColor_(key, (event.target as HTMLInputElement).value)
  }

  protected onColorType(key: MenuColorKey, event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim()
    if (isHexColor(value)) {
      this.applyColor_(key, value)
    } else {
      this.hexDrafts_.update((drafts) => ({ ...drafts, [key]: value }))
    }
  }

  protected onVeilInput(event: Event): void {
    this.updateBackground_({ veil: Number((event.target as HTMLInputElement).value) / 100 })
  }

  protected onTextInput(key: keyof MenuDesignDraft['fixedTexts'], event: Event): void {
    const value = (event.target as HTMLInputElement).value
    this.update_({ fixedTexts: { ...this.design().fixedTexts, [key]: value } })
  }

  /** A whole other design: what was half typed belonged to the old one. */
  private showDesign_(design: MenuDesignDraft): void {
    this.hexDrafts_.set({})
    this.design.set(design)
  }

  private applyColor_(key: MenuColorKey, value: string): void {
    this.hexDrafts_.update(({ [key]: _dropped, ...rest }) => rest)
    this.update_({ colors: { ...this.design().colors, [key]: value } })
  }

  private update_(patch: Partial<MenuDesignForm>): void {
    this.design.update((current) => designFromForm({ ...formFromDesign(current), ...patch }, current))
  }

  private updateBackground_(patch: Partial<MenuDesignForm['background']>): void {
    this.update_({ background: { ...this.design().background, ...patch } })
  }

  private setUploads_(uploads: readonly UploadSlot[]): void {
    this.uploads_.set(uploads)
    if (!this.isDestroyed_) this.uploading.emit(uploads.length > 0)
  }
}
