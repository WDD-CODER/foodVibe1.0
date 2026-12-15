import { aiCapErrorKey } from '@utils/ai-error.util'
import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, signal } from '@angular/core'
import { CommonModule } from '@angular/common'
import { Router } from '@angular/router'
import { HttpErrorResponse } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LoaderComponent } from '../loader/loader.component'
import { AiRecipeModalService, type AiModalInputMode } from './ai-recipe-modal.service'
import { GeminiService } from '@services/gemini.service'
import type { AiRecipePatch } from '@services/gemini.service'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import {
  getGeminiUsage,
  geminiModelAvailability,
  geminiUsageStatus,
  geminiBudgetUsedPercent,
  aiCallsLeftLine
} from '../../core/utils/gemini-usage.util'
import { GeminiShotsService } from '@services/gemini-shots.service'
import { TranslationService } from '@services/translation.service'
import { AiDraftEditorComponent } from './ai-draft-editor/ai-draft-editor.component'
import { ScrollIndicatorsDirective } from '@directives/scroll-indicators.directive'
import { parsedResultToDraft } from '@utils/parsed-result-draft.util'
import { createUnitWordResolver } from '@utils/ingredient-line-parser.util'
import { UNIT_ALIASES } from '@utils/recipe-cost.constants'
import { UnitRegistryService } from '@services/unit-registry.service'
import { TextareaAutoGrowDirective } from '@directives/textarea-auto-grow.directive'
import { ModalShellComponent } from '../modal-shell/modal-shell.component'
import { DisabledWhyDirective } from '../tooltip/disabled-why.directive'

type GenerationStatus = 'idle' | 'sending' | 'done' | 'error'
type InputMode = AiModalInputMode

@Component({
  selector: 'app-ai-recipe-modal',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    TranslatePipe,
    LoaderComponent,
    AiDraftEditorComponent,
    ScrollIndicatorsDirective,
    TextareaAutoGrowDirective,
    ModalShellComponent,
    DisabledWhyDirective
  ],
  templateUrl: './ai-recipe-modal.component.html',
  styleUrl: './ai-recipe-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiRecipeModalComponent implements OnInit {
  protected readonly modalService = inject(AiRecipeModalService)
  protected readonly gemini = inject(GeminiService)
  private readonly aiDraft = inject(AiRecipeDraftService)
  private readonly router = inject(Router)
  private readonly shots = inject(GeminiShotsService)
  private readonly translation = inject(TranslationService)
  private readonly unitRegistry = inject(UnitRegistryService)
  private readonly pastedUnitResolver_ = createUnitWordResolver({
    aliases: UNIT_ALIASES,
    translate: (token) => this.translation.resolveUnit(token),
    knownKeys: () => this.unitRegistry.allUnitKeys_()
  })

  // Create mode
  protected readonly inputMode_ = signal<InputMode>('text')
  protected readonly prompt_ = signal('')
  protected readonly imageFile_ = signal<File | null>(null)
  protected readonly imagePreviewUrl_ = signal<string | null>(null)
  protected readonly urlInput_ = signal('')
  protected readonly draft_ = signal<AiRecipeDraft | null>(null)
  /** Plan 885: the picture the draft was read from; none for the other tabs. */
  private draftPhoto_: File | undefined

  // Edit mode
  protected readonly instruction = signal('')
  protected readonly patch_ = signal<AiRecipePatch | null>(null)

  // Shot quality warnings
  protected readonly shotWarnings_ = signal<string[]>([])
  protected readonly isAwaitingWarningConfirm_ = signal(false)
  private readonly pendingApprovedDraft_ = signal<AiRecipeDraft | null>(null)

  // Shared
  protected readonly isLoading_ = signal(false)
  protected readonly status_ = signal<GenerationStatus>('idle')
  protected readonly errorKey_ = signal('ai_recipe_error')
  protected readonly geminiUsage_ = signal(getGeminiUsage())
  protected readonly usageColor_ = computed(() => geminiUsageStatus(this.geminiUsage_()))
  protected readonly usageFillPercent_ = computed(() => geminiBudgetUsedPercent(this.geminiUsage_()))
  /** Button text for the model switch the server offered ("עבור ל-<model>"); empty when none. */
  protected readonly modelSwitchLabel_ = computed(() => {
    const offer = this.gemini.modelSwitch()
    return offer ? this.translation.translate('ai_model_switch_to').replace('{model}', offer.to) : ''
  })
  /** Why the create button cannot be used (a translation key), or null when it can. A running call is not a reason. */
  protected readonly generateWhy_ = computed<string | null>(() => {
    const mode = this.inputMode_()
    if (mode === 'image') return this.imageFile_() ? null : 'why_ai_photo_first'
    if (mode === 'url') return this.urlInput_().trim() ? null : 'why_ai_link_first'
    if (mode === 'text' || mode === 'paste') return this.prompt_().trim() ? null : 'why_write_first'
    return null
  })
  /** Plan 736: «נשארו לך X מתוך Y קריאות AI» (or the unlimited line) in the usage bar; '' when signed out. */
  protected readonly callsLeftLine_ = computed(() => aiCallsLeftLine(this.geminiUsage_(), this.translation))
  /** Plan 761: the all-users daily budget is the platform admin's only (the server's `unlimited` flag). */
  protected readonly isPlatformAdmin_ = computed(() => this.geminiUsage_().mine?.unlimited === true)
  /** "נותרו X" — calls left today across the model chain (shared by all users). */
  protected readonly budgetLeftLabel_ = computed(() =>
    this.translation.translate('ai_budget_left').replace('{n}', String(this.geminiUsage_().remaining))
  )
  /** "N מתוך M מודלים זמינים" once any model is out of its daily quota; empty otherwise. */
  protected readonly modelsAvailableLabel_ = computed(() => {
    const { available, total } = geminiModelAvailability(this.geminiUsage_())
    if (total === 0 || available === total) return ''
    return this.translation
      .translate('ai_models_available')
      .replace('{available}', String(available))
      .replace('{total}', String(total))
  })

  protected readonly patchSummary_ = computed(() => {
    const p = this.patch_()
    if (!p) return []
    const items: string[] = []
    if (p.nameHebrew !== undefined)
      items.push(this.translation.translate('ai_patch_name_value').replace('{value}', p.nameHebrew))
    if (p.ingredients !== undefined)
      items.push(this.translation.translate('ai_patch_ingredients_count').replace('{n}', String(p.ingredients.length)))
    if (p.steps !== undefined)
      items.push(this.translation.translate('ai_patch_steps_count').replace('{n}', String(p.steps.length)))
    if (p.yield_amount !== undefined || p.yield_unit !== undefined) {
      items.push(
        this.translation
          .translate('ai_patch_yield_value')
          .replace('{value}', `${p.yield_amount ?? ''} ${p.yield_unit ?? ''}`)
          .trim()
      )
    }
    if (p.equipment !== undefined)
      items.push(this.translation.translate('ai_patch_equipment_count').replace('{n}', String(p.equipment.length)))
    return items
  })

  constructor() {
    // The window opens on the tab the caller asks for (default: describe).
    effect(() => {
      if (this.modalService.isOpen()) this.inputMode_.set(this.modalService.initialInputMode())
    })
  }

  ngOnInit(): void {
    this.refreshUsage()
  }

  refreshUsage(): void {
    this.geminiUsage_.set(getGeminiUsage()) // show local cache instantly
    this.gemini.fetchUsage().then((usage) => {
      // then update with real server count
      this.geminiUsage_.set(usage)
    })
  }

  // ─── Create mode ─────────────────────────────────────────────────

  async onGenerate(): Promise<void> {
    this.isLoading_.set(true)
    this.status_.set('sending')
    try {
      const draft = await this.gemini.generateRecipe(this.prompt_())
      this.draftPhoto_ = undefined
      this.draft_.set(draft)
      this.status_.set('done')
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage()
    }
  }

  /** Pasted recipe text goes through the server parser (`parse-text`); nothing readable → an error line, no draft. */
  async onParsePasted(): Promise<void> {
    const text = this.prompt_().trim()
    if (!text) return
    this.isLoading_.set(true)
    this.status_.set('sending')
    this.errorKey_.set('ai_recipe_error')
    try {
      const draft = parsedResultToDraft(await firstValueFrom(this.gemini.parseText(text)), this.pastedUnitResolver_)
      if (draft) {
        this.draftPhoto_ = undefined
        this.draft_.set(draft)
        this.status_.set('done')
      } else {
        this.errorKey_.set('paste_recipe_not_recognized')
        this.status_.set('error')
      }
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage()
    }
  }

  /** Few-shot curation applies to AI-written drafts only; pasted recipes are the chef's own text (INV-6 plan 439). */
  private saveShot_(draft: AiRecipeDraft, status: 'pending' | 'rejected', shotKey?: string): void {
    const mode = this.inputMode_()
    if (mode === 'paste') return
    this.shots.saveShot(this.prompt_(), draft, status, mode, shotKey).subscribe({
      error: () => {
        /* non-blocking */
      }
    })
  }

  onGenerateAgain(): void {
    const draft = this.draft_()
    if (draft) {
      this.saveShot_(draft, 'rejected')
    }
    this.draft_.set(null)
    this.shotWarnings_.set([])
    this.isAwaitingWarningConfirm_.set(false)
    this.status_.set('idle')
    this.errorKey_.set('ai_recipe_error')
    this.imageFile_.set(null)
    this.imagePreviewUrl_.set(null)
    this.urlInput_.set('')
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    this.imageFile_.set(file)
    if (file) {
      const reader = new FileReader()
      reader.onload = () => this.imagePreviewUrl_.set(reader.result as string)
      reader.readAsDataURL(file)
    } else {
      this.imagePreviewUrl_.set(null)
    }
  }

  async onGenerateFromImage(): Promise<void> {
    const file = this.imageFile_()
    if (!file) return
    this.isLoading_.set(true)
    this.status_.set('sending')
    try {
      const draft = await this.gemini.generateFromImage(file)
      this.draftPhoto_ = file
      this.draft_.set(draft)
      this.status_.set('done')
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage()
    }
  }

  async onGenerateFromUrl(): Promise<void> {
    const url = this.urlInput_().trim()
    if (!url) return
    this.isLoading_.set(true)
    this.status_.set('sending')
    this.errorKey_.set('ai_recipe_error')
    try {
      const draft = await this.gemini.generateFromUrl(url)
      this.draftPhoto_ = undefined
      this.draft_.set(draft)
      this.status_.set('done')
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage()
    }
  }

  /** The user's explicit switch to the offered model; they send the request again themselves. */
  onSwitchModel(): void {
    this.gemini.acceptModelSwitch()
    this.status_.set('idle')
  }

  private resolveErrorKey_(err: unknown): string {
    const capKey = aiCapErrorKey(err)
    if (capKey) return capKey
    if (this.gemini.offerModelSwitch(err)) return 'ai_model_exhausted_prompt'
    if (err instanceof HttpErrorResponse) {
      const msg: string = err.error?.error ?? ''
      const status = err.status

      if (status === 429 || msg.includes('daily_limit_reached')) return 'ai_daily_limit_reached_all'
      if (status === 504 || msg.includes('timed out')) return 'ai_recipe_timeout'
      if (status === 503 && msg.includes('not configured')) return 'ai_recipe_not_configured'
      if (status === 0) return 'ai_recipe_network_error'

      // URL-fetch specific
      if (msg.includes('not found (404)')) return 'ai_recipe_url_not_found'
      if (msg.includes('access denied') || msg.includes('bot protection')) return 'ai_recipe_url_blocked'
      if (msg.includes('server error')) return 'ai_recipe_url_server_error'
      if (msg.includes('Could not fetch') || msg.includes('resolves to a disallowed'))
        return 'ai_recipe_url_fetch_failed'
      if (msg.includes('No usable text')) return 'ai_recipe_url_no_content'

      // Gemini response issues
      if (msg.includes('Gemini returned') || msg.includes('Gemini API error')) return 'ai_recipe_invalid_response'
    }
    return 'ai_recipe_error'
  }

  onDraftApproved(draft: AiRecipeDraft): void {
    this.pendingApprovedDraft_.set(draft)
    // Shot curation is fire-and-forget — reaching the recipe builder must never
    // depend on (or wait for) whether the background shot save succeeds.
    // Plan 600: saved as 'pending'; it becomes an approved example only once the recipe is saved.
    // Pasted recipes are never saved as examples, so they carry no key.
    const shotKey = this.inputMode_() === 'paste' ? undefined : crypto.randomUUID()
    this.pendingShotKey_ = shotKey
    this.saveShot_(draft, 'pending', shotKey)
    const warnings = this.shots.computeWarnings(draft)
    if (warnings.length) {
      this.shotWarnings_.set(warnings)
      this.isAwaitingWarningConfirm_.set(true)
    } else {
      this.navigateToBuilder_(draft, shotKey)
    }
  }

  onConfirmWarnings(): void {
    const draft = this.pendingApprovedDraft_()
    if (!draft) return
    this.navigateToBuilder_(draft, this.pendingShotKey_)
  }

  onBackFromWarnings(): void {
    this.isAwaitingWarningConfirm_.set(false)
    this.shotWarnings_.set([])
    this.pendingApprovedDraft_.set(null)
  }

  /** Plan 600: the key of the pending example saved for the draft awaiting the warning confirmation. */
  private pendingShotKey_: string | undefined

  private navigateToBuilder_(draft: AiRecipeDraft, shotKey?: string): void {
    this.aiDraft.set(draft, shotKey, this.draftPhoto_)
    void this.router.navigate(['/recipe-builder'])
    this.resetLocalState_()
    this.modalService.close()
  }

  onClearInput(): void {
    this.prompt_.set('')
    this.imageFile_.set(null)
    this.imagePreviewUrl_.set(null)
    this.urlInput_.set('')
  }

  // ─── Edit mode ───────────────────────────────────────────────────

  async onEdit(): Promise<void> {
    const currentRecipe = this.modalService.getEditContext()
    if (!currentRecipe) return
    this.isLoading_.set(true)
    this.status_.set('sending')
    try {
      const patch = await this.gemini.patchRecipe(currentRecipe, this.instruction())
      this.patch_.set(patch)
      this.status_.set('done')
    } catch (err) {
      this.errorKey_.set(this.resolveErrorKey_(err))
      this.status_.set('error')
    } finally {
      this.isLoading_.set(false)
      this.refreshUsage()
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
    return !!this.prompt_().trim() || !!this.urlInput_().trim() || !!this.imageFile_() || this.draft_() !== null
  }

  onClose(): void {
    const draft = this.draft_()
    if (draft) {
      this.saveShot_(draft, 'rejected')
    }
    this.modalService.close()
    this.resetLocalState_()
  }

  private resetLocalState_(): void {
    this.draft_.set(null)
    this.draftPhoto_ = undefined
    this.patch_.set(null)
    this.shotWarnings_.set([])
    this.isAwaitingWarningConfirm_.set(false)
    this.pendingApprovedDraft_.set(null)
    this.prompt_.set('')
    this.instruction.set('')
    this.imageFile_.set(null)
    this.imagePreviewUrl_.set(null)
    this.urlInput_.set('')
    this.inputMode_.set('text')
    this.isLoading_.set(false)
    this.status_.set('idle')
    this.errorKey_.set('ai_recipe_error')
  }
}
