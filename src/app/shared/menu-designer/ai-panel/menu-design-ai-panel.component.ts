import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { firstValueFrom } from 'rxjs'
import {
  MENU_DESIGN_NOTE_MAX,
  MENU_DESIGN_TEXT_MAX,
  MENU_DESIGN_URL_MAX,
  type MenuDesignAiResult
} from '@schemas/ai-menu-design.schema'
import type { MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { SAMPLE_MENU_DOC } from '@schemas/menu-design/menu-doc'
import { CloudinaryService } from '@services/cloudinary.service'
import { LoggingService } from '@services/logging.service'
import { MenuDesignAiService, type MenuDesignAiReference } from '@services/menu-design-ai.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { downscaleImage } from '@utils/downscale-image.util'
import { formFromDesign } from '@utils/menu-design-form.util'
import { TextareaAutoGrowDirective } from 'src/app/core/directives/textarea-auto-grow.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { FormFieldComponent } from '../../form-field/form-field.component'
import { LoaderComponent } from '../../loader/loader.component'
import { MenuPreviewComponent } from '../../menu-preview/menu-preview.component'
import { ModalShellComponent } from '../../modal-shell/modal-shell.component'
import { BACKGROUND_MAX_EDGE, pictureFile } from '../menu-design-picture'
import { menuDesignAiErrorKey } from './menu-design-ai-error'

type ReferenceKind = MenuDesignAiReference['kind']
/** A reference to take inspiration from, or `menu`: the chef's own menu picture, whose look is kept (plan 773). */
type ChoiceKind = ReferenceKind | 'menu'

const CHOICES: readonly { value: ChoiceKind; icon: string; labelKey: string }[] = [
  { value: 'image', icon: 'image', labelKey: 'menu_design_ai_ref_image' },
  { value: 'url', icon: 'link', labelKey: 'menu_design_ai_ref_url' },
  { value: 'text', icon: 'sparkles', labelKey: 'menu_design_ai_ref_text' },
  { value: 'menu', icon: 'book-open', labelKey: 'menu_design_ai_from_my_menu' }
]

let nextPanelId = 0

/**
 * Plan 766: the chef shows the AI a picture, a link or a few words, gets three designs on the sample menu and picks
 * one. Plan 773: or gives a picture of their own menu and gets one design with that picture, without its text, as the
 * background. It saves nothing: the design is handed to the designer.
 */
@Component({
  selector: 'app-menu-design-ai-panel',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    TextareaAutoGrowDirective,
    FormFieldComponent,
    LoaderComponent,
    MenuPreviewComponent,
    ModalShellComponent
  ],
  templateUrl: './menu-design-ai-panel.component.html',
  styleUrl: './menu-design-ai-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuDesignAiPanelComponent {
  // 1. INJECTED
  private readonly ai = inject(MenuDesignAiService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  private readonly cloudinary = inject(CloudinaryService)

  // 2. INPUTS
  /** The designer's draft: a picked design keeps its logo and its texts. */
  readonly design = input.required<MenuDesignDraft>()

  // 3. OUTPUTS
  readonly picked = output<MenuDesignDraft>()

  // 4. SIGNALS & CONSTANTS
  protected readonly uid = `menu-design-ai-${++nextPanelId}`
  protected readonly noteMax = MENU_DESIGN_NOTE_MAX
  protected readonly urlMax = MENU_DESIGN_URL_MAX
  protected readonly textMax = MENU_DESIGN_TEXT_MAX
  protected readonly sampleDoc = SAMPLE_MENU_DOC
  protected readonly kinds = CHOICES.map((choice) => ({
    ...choice,
    hintKey: `${choice.labelKey}_hint`,
    hintId: `${this.uid}-hint-${choice.value}`
  }))
  protected readonly kind_ = signal<ChoiceKind>('image')
  protected readonly file_ = signal<File | null>(null)
  protected readonly note_ = signal('')
  protected readonly url_ = signal('')
  protected readonly text_ = signal('')
  protected readonly isBusy_ = signal(false)
  /** The chef's own menu picture is being cleaned and uploaded. */
  protected readonly isCleaning_ = signal(false)
  protected readonly errorKey_ = signal<string | null>(null)
  /** The offered designs while the popup is open. */
  protected readonly variants_ = signal<MenuDesignAiResult[] | null>(null)
  /** Sends the failed request again. */
  private retry_: () => Promise<void> = () => this.onSuggest()
  private isDestroyed_ = false

  // 5. COMPUTED
  /** What would be sent now; null while the picked kind is still empty. */
  protected readonly reference = computed<MenuDesignAiReference | null>(() => {
    const kind = this.kind_()
    if (kind === 'image') {
      const file = this.file_()
      const note = this.note_().trim()
      return file ? { kind, file, ...(note && { note }) } : null
    }
    if (kind === 'url') {
      const url = this.url_().trim()
      return url ? { kind, url } : null
    }
    // The chef's own menu is sent as soon as its picture is picked.
    if (kind === 'menu') return null
    const text = this.text_().trim()
    return text ? { kind, text } : null
  })

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.isDestroyed_ = true))
  }

  // 6. METHODS
  protected onKindPick(kind: ChoiceKind): void {
    this.kind_.set(kind)
    this.errorKey_.set(null)
  }

  protected onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    // Emptied so picking the same file again is a change.
    input.value = ''
    if (file) this.file_.set(file)
  }

  protected onOwnMenuPicked(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) void this.fromOwnMenu(file)
  }

  protected onRetry(): void {
    void this.retry_()
  }

  protected onNoteInput(event: Event): void {
    this.note_.set((event.target as HTMLInputElement).value)
  }

  protected onUrlInput(event: Event): void {
    this.url_.set((event.target as HTMLInputElement).value)
  }

  protected onTextInput(event: Event): void {
    this.text_.set((event.target as HTMLTextAreaElement).value)
  }

  async onSuggest(): Promise<void> {
    const reference = this.reference()
    if (!reference || this.isBusy_()) return
    this.retry_ = () => this.onSuggest()
    this.isBusy_.set(true)
    this.errorKey_.set(null)
    try {
      const variants = await this.ai.variants(reference)
      if (!this.isDestroyed_) this.variants_.set(variants)
    } catch (err) {
      this.logging.warn({
        event: 'menu_design.ai_variants_failed',
        message: 'The AI designs could not be made',
        context: { err, kind: reference.kind }
      })
      this.showFailure_(menuDesignAiErrorKey(err, 'menu_design_ai_failed'))
    } finally {
      this.isBusy_.set(false)
    }
  }

  /**
   * Plan 773: the chef's menu picture comes back without its text, goes up like any background picture and becomes the
   * design's background. A failure is a message; the design stays as it is.
   */
  async fromOwnMenu(file: File): Promise<void> {
    if (this.isBusy_()) return
    this.retry_ = () => this.fromOwnMenu(file)
    this.isBusy_.set(true)
    this.isCleaning_.set(true)
    this.errorKey_.set(null)
    let step: 'clean' | 'upload' = 'clean'
    try {
      const { image, draft } = await this.ai.fromImage(file)
      if (this.isDestroyed_) return
      step = 'upload'
      const small = await downscaleImage(pictureFile(image), BACKGROUND_MAX_EDGE)
      const imageUrl = await firstValueFrom(this.cloudinary.upload(small))
      if (this.isDestroyed_) return
      this.applyLook_({
        ...draft,
        background: { kind: 'image', imageUrl, imageFit: 'cover', veil: 0 },
        frame: { ...draft.frame, style: 'none' },
        divider: 'none'
      })
    } catch (err) {
      this.logging.warn({
        event: 'menu_design.ai_from_image_failed',
        message: 'A design could not be made from the menu picture',
        context: { err, step }
      })
      this.showFailure_(step === 'upload' ? 'image_upload_failed' : menuDesignAiErrorKey(err, 'menu_design_ai_failed'))
    } finally {
      this.isBusy_.set(false)
      this.isCleaning_.set(false)
    }
  }

  protected onPick({ design }: MenuDesignAiResult): void {
    this.applyLook_(design)
    this.variants_.set(null)
  }

  protected onVariantsClose(): void {
    this.variants_.set(null)
  }

  /** Hands the designer this look, with the draft's own logo and texts. */
  private applyLook_(design: MenuDesignDraft): void {
    const { logo, fixedTexts } = this.design()
    this.picked.emit({
      ...formFromDesign(design),
      logo: { ...logo },
      fixedTexts: { ...fixedTexts },
      origin: 'ai'
    })
  }

  private showFailure_(key: string): void {
    if (this.isDestroyed_) return
    this.errorKey_.set(key)
    this.userMsg.onSetErrorMsg(this.translation.translate(key))
  }
}
