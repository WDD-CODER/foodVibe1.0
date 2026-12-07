import { aiCapErrorKey } from '@utils/ai-error.util'
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core'
import { TextareaAutoGrowDirective } from 'src/app/core/directives/textarea-auto-grow.directive'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { HttpErrorResponse } from '@angular/common/http'
import { LucideAngularModule } from 'lucide-angular'
import { formatPctInt } from 'src/app/core/engine/rounding'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LoaderComponent } from '../loader/loader.component'
import { AiProductModalService } from './ai-product-modal.service'
import { GeminiService } from '@services/gemini.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { resolveDraftMetadata } from 'src/app/pages/inventory/services/ai-draft-metadata.util'
import {
  getGeminiUsage,
  geminiModelAvailability,
  geminiUsageStatus,
  geminiBudgetUsedPercent,
  aiCallsLeftLine
} from '../../core/utils/gemini-usage.util'
import type { AiProductDraft, AiProductPatch } from '@models/ai-product-draft.model'
import { ModalShellComponent } from '../modal-shell/modal-shell.component'
import { DisabledWhyDirective } from '../tooltip/disabled-why.directive'
import { CustomSelectComponent } from '../custom-select/custom-select.component'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { NumberBoxDirective } from '@directives/number-box.directive'

type GenerationStatus = 'idle' | 'sending' | 'done' | 'error'
type InputMode = 'text' | 'image'

const CANONICAL_UNITS = [
  'gram',
  'ml',
  'kg',
  'liter',
  'unit',
  'tablespoon',
  'teaspoon',
  'cup',
  'pinch',
  'portion'
] as const

@Component({
  selector: 'app-ai-product-modal',
  standalone: true,
  imports: [
    TextareaAutoGrowDirective,
    NumberBoxDirective,
    CommonModule,
    FormsModule,
    LucideAngularModule,
    CustomSelectComponent,
    TranslatePipe,
    LoaderComponent,
    ModalShellComponent,
    SelectOnFocusDirective,
    DisabledWhyDirective
  ],
  templateUrl: './ai-product-modal.component.html',
  styleUrl: './ai-product-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiProductModalComponent implements OnInit {
  /** Percent display goes through the engine rounding rule. */
  protected readonly pctInt = formatPctInt

  protected readonly modalService = inject(AiProductModalService)
  private readonly gemini_ = inject(GeminiService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly translation_ = inject(TranslationService)
  private readonly destroyRef_ = inject(DestroyRef)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)

  /** Fixed list, so the picker has no add-option row. */
  protected readonly unitOptions = CANONICAL_UNITS.map((unit) => ({ value: unit, label: unit }))
  protected readonly newCategory_ = signal('')
  protected readonly newAllergen_ = signal('')

  // Create mode
  protected readonly inputMode_ = signal<InputMode>('text')
  protected readonly prompt_ = signal('')
  protected readonly imageFile_ = signal<File | null>(null)
  protected readonly imagePreviewUrl_ = signal<string | null>(null)
  protected readonly imageHint_ = signal('')
  protected readonly draft_ = signal<AiProductDraft | null>(null)
  /** Plan 885: the picture the draft was read from; none for a typed description. */
  private draftPhoto_: File | undefined

  // Edit mode
  protected readonly instruction = signal('')
  protected readonly patch_ = signal<AiProductPatch | null>(null)

  // Shared
  protected readonly isLoading_ = signal(false)
  protected readonly status_ = signal<GenerationStatus>('idle')
  protected readonly errorKey_ = signal('ai_product_error')
  protected readonly geminiUsage_ = signal(getGeminiUsage())

  protected readonly usageColor_ = computed(() => geminiUsageStatus(this.geminiUsage_()))
  protected readonly usageFillPercent_ = computed(() => geminiBudgetUsedPercent(this.geminiUsage_()))
  /** Button text for the model switch the server offered ("עבור ל-<model>"); empty when none. */
  protected readonly modelSwitchLabel_ = computed(() => {
    const offer = this.gemini_.modelSwitch()
    return offer ? this.translation_.translate('ai_model_switch_to').replace('{model}', offer.to) : ''
  })
  /** Plan 736: «נשארו לך X מתוך Y קריאות AI» (or the unlimited line) under the daily bar; '' when signed out. */
  protected readonly callsLeftLine_ = computed(() => aiCallsLeftLine(this.geminiUsage_(), this.translation_))
  /** "נותרו X" — calls left today across the model chain (shared by all users). */
  protected readonly budgetLeftLabel_ = computed(() =>
    this.translation_.translate('ai_budget_left').replace('{n}', String(this.geminiUsage_().remaining))
  )
  /** "N מתוך M מודלים זמינים" once any model is out of its daily quota; empty otherwise. */
  protected readonly modelsAvailableLabel_ = computed(() => {
    const { available, total } = geminiModelAvailability(this.geminiUsage_())
    if (total === 0 || available === total) return ''
    return this.translation_
      .translate('ai_models_available')
      .replace('{available}', String(available))
      .replace('{total}', String(total))
  })

  protected readonly canGenerate_ = computed(() =>
    this.inputMode_() === 'image' ? !!this.imageFile_() : !!this.prompt_().trim()
  )
  /** Why the create button cannot be used (a translation key), or null when it can. */
  protected readonly generateWhy_ = computed<string | null>(() => {
    if (this.canGenerate_()) return null
    return this.inputMode_() === 'image' ? 'why_ai_photo_first' : 'why_write_first'
  })

  protected readonly diffEntries_ = computed(() => {
    const patch = this.patch_()
    const current = this.modalService.getEditContext()
    if (!patch || !current) return []
    const entries: { label: string; from: string; to: string }[] = []
    if ('nameHebrew' in patch)
      entries.push({
        label: this.translation_.translate('name'),
        from: current.nameHebrew ?? '—',
        to: String(patch.nameHebrew ?? '—')
      })
    if ('baseUnit' in patch)
      entries.push({
        label: this.translation_.translate('base_unit'),
        from: current.baseUnit ?? '—',
        to: String(patch.baseUnit ?? '—')
      })
    if ('yieldFactor' in patch)
      entries.push({
        label: this.translation_.translate('ai_patch_yield_unit'),
        from: String(current.yieldFactor),
        to: String(patch.yieldFactor ?? '—')
      })
    if ('categories' in patch)
      entries.push({
        label: this.translation_.translate('ai_product_categories_label'),
        from: this.labels_(current.categories),
        to: this.labels_(patch.categories)
      })
    if ('allergens' in patch)
      entries.push({
        label: this.translation_.translate('allergens'),
        from: this.labels_(current.allergens),
        to: this.labels_(patch.allergens)
      })
    if ('minStockLevel' in patch)
      entries.push({
        label: this.translation_.translate('ai_patch_min_stock'),
        from: String(current.minStockLevel),
        to: String(patch.minStockLevel ?? '—')
      })
    if ('expiryDaysDefault' in patch)
      entries.push({
        label: this.translation_.translate('ai_patch_expiry_days'),
        from: String(current.expiryDaysDefault),
        to: String(patch.expiryDaysDefault ?? '—')
      })
    return entries
  })

  ngOnInit(): void {
    this.refreshUsage_()
  }

  private refreshUsage_(): void {
    this.geminiUsage_.set(getGeminiUsage())
    this.gemini_.fetchUsage().then((usage) => this.geminiUsage_.set(usage))
  }

  // ─── Draft editing ───────────────────────────────────────────────

  protected setDraftField<K extends keyof AiProductDraft>(key: K, value: AiProductDraft[K]): void {
    this.draft_.update((d) => (d ? { ...d, [key]: value } : d))
  }

  protected async addCategory(): Promise<void> {
    const raw = this.newCategory_().trim()
    if (!raw) return
    this.newCategory_.set('')
    const [cat] = (await resolveDraftMetadata({ categories: [raw] }, this.metadataRegistry_)).categories
    if (!cat) return
    this.draft_.update((d) => (d && !d.categories.includes(cat) ? { ...d, categories: [...d.categories, cat] } : d))
  }

  protected removeCategory(cat: string): void {
    const index = this.draft_()?.categories.indexOf(cat) ?? -1
    this.draft_.update((d) => (d ? { ...d, categories: d.categories.filter((c) => c !== cat) } : d))
    if (index < 0) return
    this.userMsg_.onLineRemoved(
      this.translation_.translate('line_removed'),
      () =>
        this.draft_.update((d) =>
          d && !d.categories.includes(cat) ? { ...d, categories: this.insertAt_(d.categories, index, cat) } : d
        ),
      this.destroyRef_
    )
  }

  protected async addAllergen(): Promise<void> {
    const raw = this.newAllergen_().trim()
    if (!raw) return
    this.newAllergen_.set('')
    const [al] = (await resolveDraftMetadata({ allergens: [raw] }, this.metadataRegistry_)).allergens
    if (!al) return
    this.draft_.update((d) => (d && !d.allergens.includes(al) ? { ...d, allergens: [...d.allergens, al] } : d))
  }

  protected removeAllergen(al: string): void {
    const index = this.draft_()?.allergens.indexOf(al) ?? -1
    this.draft_.update((d) => (d ? { ...d, allergens: d.allergens.filter((a) => a !== al) } : d))
    if (index < 0) return
    this.userMsg_.onLineRemoved(
      this.translation_.translate('line_removed'),
      () =>
        this.draft_.update((d) =>
          d && !d.allergens.includes(al) ? { ...d, allergens: this.insertAt_(d.allergens, index, al) } : d
        ),
      this.destroyRef_
    )
  }

  private insertAt_(list: string[], index: number, value: string): string[] {
    const next = [...list]
    next.splice(Math.min(index, next.length), 0, value)
    return next
  }

  // ─── Create mode ─────────────────────────────────────────────────

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    input.value = ''
    this.imageFile_.set(file)
    this.imagePreviewUrl_.set(null)
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => this.imagePreviewUrl_.set(reader.result as string)
    reader.readAsDataURL(file)
  }

  onClearImage(): void {
    this.imageFile_.set(null)
    this.imagePreviewUrl_.set(null)
  }

  async onGenerate(): Promise<void> {
    if (!this.canGenerate_()) return
    const file = this.imageFile_()
    const text = this.prompt_().trim()
    this.isLoading_.set(true)
    this.status_.set('sending')
    this.errorKey_.set('ai_product_error')
    try {
      const photo = this.inputMode_() === 'image' && file ? file : undefined
      const draft = photo
        ? await this.gemini_.generateProductFromImage(photo, this.imageHint_())
        : await this.gemini_.generateProduct(text)
      this.draftPhoto_ = photo
      this.draft_.set(draft)
      this.status_.set('done')
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage_()
    }
  }

  onGenerateAgain(): void {
    this.draft_.set(null)
    this.status_.set('idle')
    this.errorKey_.set('ai_product_error')
  }

  onApply(): void {
    const draft = this.draft_()
    if (!draft) return
    this.modalService.deliverResult(draft, this.draftPhoto_)
    this.resetLocalState_()
  }

  // ─── Edit mode ───────────────────────────────────────────────────

  async onEdit(): Promise<void> {
    const currentProduct = this.modalService.getEditContext()
    if (!currentProduct) return
    this.isLoading_.set(true)
    this.status_.set('sending')
    this.errorKey_.set('ai_product_error')
    try {
      const changes = await this.gemini_.patchProduct(currentProduct, this.instruction())
      this.patch_.set(changes)
      this.status_.set('done')
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage_()
    }
  }

  onEditAgain(): void {
    this.patch_.set(null)
    this.status_.set('idle')
  }

  onApplyPatch(): void {
    const patch = this.patch_()
    if (!patch) return
    this.modalService.deliverPatch(patch)
    this.patch_.set(null)
    this.instruction.set('')
    this.status_.set('idle')
  }

  // ─── Shared ──────────────────────────────────────────────────────

  /** Plan 498: typed input or an unsaved AI draft (Escape / backdrop then ask). */
  protected hasChanges(): boolean {
    return !!this.prompt_().trim() || !!this.imageHint_().trim() || !!this.imageFile_() || this.draft_() !== null
  }

  onClose(): void {
    this.modalService.close()
    this.resetLocalState_()
  }

  private labels_(values: string[] | undefined): string {
    return (values ?? []).map((v) => this.translation_.translate(v)).join(', ') || '—'
  }

  /** The user's explicit switch to the offered model; they send the request again themselves. */
  onSwitchModel(): void {
    this.gemini_.acceptModelSwitch()
    this.status_.set('idle')
  }

  private resolveErrorKey_(err: unknown): string {
    const capKey = aiCapErrorKey(err)
    if (capKey) return capKey
    if (this.gemini_.offerModelSwitch(err)) return 'ai_model_exhausted_prompt'
    if (err instanceof HttpErrorResponse) {
      const msg: string = err.error?.error ?? ''
      const status = err.status
      if (status === 429 || msg.includes('daily_limit_reached')) return 'ai_daily_limit_reached_all'
    }
    return 'ai_product_error'
  }

  private resetLocalState_(): void {
    this.inputMode_.set('text')
    this.prompt_.set('')
    this.imageFile_.set(null)
    this.imagePreviewUrl_.set(null)
    this.imageHint_.set('')
    this.draft_.set(null)
    this.draftPhoto_ = undefined
    this.newCategory_.set('')
    this.newAllergen_.set('')
    this.instruction.set('')
    this.patch_.set(null)
    this.isLoading_.set(false)
    this.status_.set('idle')
    this.errorKey_.set('ai_product_error')
  }
}
