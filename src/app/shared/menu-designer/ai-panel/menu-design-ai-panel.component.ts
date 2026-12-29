import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { Router } from '@angular/router'
import { AiCapabilitiesService } from '@services/ai-capabilities.service'
import { LucideAngularModule } from 'lucide-angular'
import { firstValueFrom } from 'rxjs'
import { MENU_DESIGN_WORDS_MAX, type MenuDesignFromImageResponse } from '@schemas/ai-menu-design.schema'
import type { MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { CloudinaryService } from '@services/cloudinary.service'
import { LoggingService } from '@services/logging.service'
import { MenuDesignAiService } from '@services/menu-design-ai.service'
import { SupportService } from '@services/support.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { downscaleImage } from '@utils/downscale-image.util'
import { formFromDesign } from '@utils/menu-design-form.util'
import { TextareaAutoGrowDirective } from 'src/app/core/directives/textarea-auto-grow.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LoaderComponent } from '../../loader/loader.component'
import { BACKGROUND_MAX_EDGE, pictureFile } from '../menu-design-picture'
import { menuDesignAiErrorKey } from './menu-design-ai-error'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/** `menu`: the chef's own menu picture, whose look is kept (plan 773). `words`: a described look (plan 775). */
type ChoiceKind = 'menu' | 'words'

/** One drawn picture to pick from, with the address that shows it before it is uploaded. */
interface PictureChoice extends MenuDesignFromImageResponse {
  src: string
}

const CHOICES: readonly { value: ChoiceKind; icon: string; labelKey: string }[] = [
  { value: 'menu', icon: 'book-open', labelKey: 'menu_design_ai_from_my_menu' },
  { value: 'words', icon: 'sparkles', labelKey: 'menu_design_ai_from_words' }
]

let nextPanelId = 0

/**
 * The AI box of the designer. Plan 773: the chef gives a picture of their own menu and gets one design with that
 * picture, without its text, as the background. Plan 775: or describes a look in a few words, gets up to two empty menu
 * pictures and picks one. It saves nothing: the design is handed to the designer.
 */
@Component({
  selector: 'app-menu-design-ai-panel',
  standalone: true,
  imports: [
    TooltipDirective,
    DisabledWhyDirective,
    LucideAngularModule,
    TranslatePipe,
    TextareaAutoGrowDirective,
    LoaderComponent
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
  private readonly capabilities = inject(AiCapabilitiesService)
  /** The support service and the router are read only when the chef asks for AI pictures. */
  private readonly injector = inject(Injector)

  // 2. INPUTS
  /** The designer's draft: a picked design keeps its logo and its texts. */
  readonly design = input.required<MenuDesignDraft>()

  // 3. OUTPUTS
  readonly picked = output<MenuDesignDraft>()

  // 4. SIGNALS & CONSTANTS
  protected readonly uid = `menu-design-ai-${++nextPanelId}`
  protected readonly wordsMax = MENU_DESIGN_WORDS_MAX
  protected readonly kinds = CHOICES.map((choice) => ({
    ...choice,
    hintKey: `${choice.labelKey}_hint`,
    hintId: `${this.uid}-hint-${choice.value}`
  }))
  /** Plan 1020: the AI provider makes no pictures, so both picture actions are blocked and say why. */
  protected readonly noPictures_ = computed(() => this.capabilities.lacks('imageOutput'))
  protected readonly kind_ = signal<ChoiceKind>('menu')
  protected readonly words_ = signal('')
  protected readonly isBusy_ = signal(false)
  /** The chef's own menu picture is being cleaned and uploaded. */
  protected readonly isCleaning_ = signal(false)
  /** The pictures are being drawn from the words. */
  protected readonly isDrawing_ = signal(false)
  protected readonly errorKey_ = signal<string | null>(null)
  /** The request to turn AI pictures on, sent once per opening of the panel. */
  protected readonly ask_ = signal<'idle' | 'sending' | 'sent'>('idle')
  /** What became of the last request. */
  protected readonly askNoteKey_ = signal<string | null>(null)
  /** The drawn pictures still waiting for a pick. */
  protected readonly choices_ = signal<readonly PictureChoice[]>([])
  /** The picture being uploaded after its pick. */
  protected readonly picking_ = signal<PictureChoice | null>(null)
  /** Sends the failed request again. */
  private retry_: () => Promise<void> = () => this.fromWords()
  private isDestroyed_ = false

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.isDestroyed_ = true))
  }

  // 5. METHODS
  protected onKindPick(kind: ChoiceKind): void {
    this.kind_.set(kind)
    this.errorKey_.set(null)
  }

  protected onOwnMenuPicked(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    // Emptied so picking the same file again is a change.
    input.value = ''
    if (file) void this.fromOwnMenu(file)
  }

  protected onRetry(): void {
    void this.retry_()
  }

  /** Plan 936: AI pictures are off for this business — tell the platform admin through the support reports. */
  protected async onAsk(): Promise<void> {
    if (this.ask_() !== 'idle') return
    this.ask_.set('sending')
    this.askNoteKey_.set(null)
    const result = await this.injector.get(SupportService).send({
      kind: 'idea',
      message: this.translation.translate('menu_design_ai_ask_message'),
      page: this.injector.get(Router).url
    })
    this.ask_.set(result.ok ? 'sent' : 'idle')
    if (result.ok) this.askNoteKey_.set('menu_design_ai_ask_sent')
    else {
      this.askNoteKey_.set(result.reason === 'rate_limited' ? 'menu_design_ai_ask_limit' : 'menu_design_ai_ask_failed')
    }
  }

  protected onWordsInput(event: Event): void {
    this.words_.set((event.target as HTMLTextAreaElement).value)
  }

  /** Plan 775: asks for pictures in the style of the words. A failure is a message; the design stays as it is. */
  async fromWords(): Promise<void> {
    const words = this.words_().trim()
    if (!words || this.isBusy_() || this.noPictures_()) return
    this.retry_ = () => this.fromWords()
    this.isBusy_.set(true)
    this.isDrawing_.set(true)
    this.errorKey_.set(null)
    this.choices_.set([])
    try {
      const choices = await this.ai.fromWords(words)
      if (this.isDestroyed_) return
      this.choices_.set(
        choices.map((choice) => ({ ...choice, src: `data:${choice.image.mimeType};base64,${choice.image.base64}` }))
      )
    } catch (err) {
      this.logging.warn({
        event: 'menu_design.ai_from_words_failed',
        message: 'Menu pictures could not be made from the words',
        context: { err }
      })
      const key = menuDesignAiErrorKey(err, 'menu_design_ai_failed')
      // `no_image` speaks of cleaning the chef's own picture; here nothing was sent but words.
      this.showFailure_(key === 'menu_design_ai_no_image' ? 'menu_design_ai_failed' : key)
    } finally {
      this.isBusy_.set(false)
      this.isDrawing_.set(false)
    }
  }

  /** Uploads the picked picture and makes it the background. A failure keeps the design and the pictures. */
  async onPick(choice: PictureChoice): Promise<void> {
    if (this.isBusy_()) return
    this.retry_ = () => this.onPick(choice)
    this.isBusy_.set(true)
    this.picking_.set(choice)
    this.errorKey_.set(null)
    try {
      await this.applyPicture_(choice)
      this.choices_.set([])
    } catch (err) {
      this.logging.warn({
        event: 'menu_design.ai_picture_upload_failed',
        message: 'The picked menu picture could not be uploaded',
        context: { err }
      })
      this.showFailure_('image_upload_failed')
    } finally {
      this.isBusy_.set(false)
      this.picking_.set(null)
    }
  }

  /**
   * Plan 773: the chef's menu picture comes back without its text, goes up like any background picture and becomes the
   * design's background. A failure is a message; the design stays as it is.
   */
  async fromOwnMenu(file: File): Promise<void> {
    if (this.isBusy_() || this.noPictures_()) return
    this.retry_ = () => this.fromOwnMenu(file)
    this.isBusy_.set(true)
    this.isCleaning_.set(true)
    this.errorKey_.set(null)
    let step: 'clean' | 'upload' = 'clean'
    try {
      const answer = await this.ai.fromImage(file)
      if (this.isDestroyed_) return
      step = 'upload'
      await this.applyPicture_(answer)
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

  /** Uploads the AI's picture and hands the designer its design with that picture behind it. */
  private async applyPicture_({ image, draft }: MenuDesignFromImageResponse): Promise<void> {
    const small = await downscaleImage(pictureFile(image), BACKGROUND_MAX_EDGE)
    const imageUrl = await firstValueFrom(this.cloudinary.upload(small))
    if (this.isDestroyed_) return
    this.applyLook_({
      ...draft,
      background: { kind: 'image', imageUrl, imageFit: 'cover', veil: 0 },
      frame: { ...draft.frame, style: 'none' },
      divider: 'none'
    })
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
