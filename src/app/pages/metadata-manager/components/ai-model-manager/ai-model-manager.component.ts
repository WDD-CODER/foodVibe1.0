import { Component, inject, signal, computed, effect, ChangeDetectionStrategy } from '@angular/core'
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop'
import { LucideAngularModule } from 'lucide-angular'
import { ReorderKeysDirective } from 'src/app/core/directives/reorder-keys.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { GeminiService, type GeminiChainModel } from '@services/gemini.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/**
 * Admin-only: the Gemini model chain for all users (plan 395). Order decides which model
 * answers first; when one runs out of its free daily quota the user is offered the next one.
 * Reorder by drag & drop (grip handle); the dropped row flashes so it is easy to find among
 * the look-alike names. Edits stay local until Save. Models Google retired that an old saved
 * chain still names are listed read-only as removed and dropped on the next save (plan 412).
 */
@Component({
  selector: 'app-ai-model-manager',
  standalone: true,
  imports: [
    TooltipDirective,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    ReorderKeysDirective,
    LucideAngularModule,
    TranslatePipe,
    LoaderComponent,
    EmptyStateComponent,
    DisabledWhyDirective
  ],
  templateUrl: './ai-model-manager.component.html',
  styleUrl: './ai-model-manager.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiModelManagerComponent {
  private readonly gemini_ = inject(GeminiService)
  private readonly userService_ = inject(UserService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly translation_ = inject(TranslationService)
  private readonly confirmModal_ = inject(ConfirmModalService)

  protected readonly isAdmin_ = this.userService_.isAdmin_
  protected readonly isLoading_ = signal(false)
  protected readonly isSaving_ = signal(false)
  /** What the server holds — the baseline for "dirty". */
  private readonly saved_ = signal<GeminiChainModel[]>([])
  /** The admin's working copy — catalog models only. */
  protected readonly models_ = signal<GeminiChainModel[]>([])
  /** Retired models the saved chain still names: shown read-only, never sent back. */
  protected readonly removedModels_ = signal<GeminiChainModel[]>([])
  /** The row just dropped in a new place — highlighted briefly (see `.is-just-moved`). */
  protected readonly justMoved_ = signal<string | null>(null)
  private justMovedTimer_: ReturnType<typeof setTimeout> | null = null

  protected readonly isDirty_ = computed(() => this.chainKey_(this.models_()) !== this.chainKey_(this.saved_()))
  protected readonly enabledCount_ = computed(() => this.models_().filter((m) => m.enabled).length)
  /** Answer order among the enabled models (1 = asked first); off models have none. */
  protected readonly ranks_ = computed(() => {
    const ranks = new Map<string, number>()
    for (const m of this.models_()) if (m.enabled) ranks.set(m.name, ranks.size + 1)
    return ranks
  })

  constructor() {
    effect(() => {
      if (this.isAdmin_()) this.loadModels_()
    })
  }

  // ─── Read ────────────────────────────────────────────────────────

  private loadModels_(): void {
    this.isLoading_.set(true)
    this.gemini_.getModelChain().subscribe({
      next: (models) => {
        this.setModels_(models)
        this.isLoading_.set(false)
      },
      error: () => this.isLoading_.set(false)
    })
  }

  protected usageLabel(model: GeminiChainModel): string {
    if (model.dailyBudget === null) return String(model.used)
    return this.translation_
      .translate('ai_model_usage')
      .replace('{used}', String(model.used))
      .replace('{budget}', String(model.dailyBudget))
      .replace('{left}', String(model.remaining ?? 0))
  }

  // ─── Update ──────────────────────────────────────────────────────

  protected onToggle(name: string): void {
    const target = this.models_().find((m) => m.name === name)
    if (target?.enabled && this.enabledCount_() === 1) {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('ai_model_need_one'))
      return
    }
    this.models_.update((list) => list.map((m) => (m.name === name ? { ...m, enabled: !m.enabled } : m)))
  }

  protected onDrop(event: CdkDragDrop<GeminiChainModel[]>): void {
    this.moveModel_(event.previousIndex, event.currentIndex)
  }

  /** The arrow keys on a row's grip: one step up (-1) or down (1), the same move a drop makes. */
  protected onReorder(index: number, step: -1 | 1): void {
    this.moveModel_(index, index + step)
  }

  private moveModel_(from: number, to: number): void {
    if (from === to) return
    const name = this.models_()[from]?.name
    if (name === undefined) return
    this.models_.update((list) => {
      const copy = [...list]
      moveItemInArray(copy, from, to)
      return copy
    })
    this.flashMoved_(name)
  }

  protected onSave(): void {
    this.isSaving_.set(true)
    const payload = this.models_().map(({ name, enabled }) => ({ name, enabled }))
    this.gemini_.saveModelChain(payload).subscribe({
      next: (models) => this.onSaved_(models),
      error: () => this.onSaveFailed_()
    })
  }

  protected onReset(): void {
    this.isSaving_.set(true)
    this.gemini_.resetModelChain().subscribe({
      next: (models) => this.onSaved_(models),
      error: () => this.onSaveFailed_()
    })
  }

  /** True while the card holds an unsaved chain (the metadata page's leave check). */
  hasRealChanges(): boolean {
    return this.isDirty_()
  }

  /** True = leave (or drop the choices), false = stay; asks only while the chain is unsaved. */
  confirmLeave(): Promise<boolean> {
    if (!this.isDirty_()) return Promise.resolve(true)
    return this.confirmModal_.open('unsaved_changes_confirm', {
      variant: 'warning',
      saveLabel: 'leave_without_saving'
    })
  }

  /** «ביטול»: asks before the unsaved order and on/off choices are dropped (plan 783). */
  protected async onDiscard(): Promise<void> {
    if (!(await this.confirmLeave())) return
    this.models_.set(this.saved_())
  }

  private onSaved_(models: GeminiChainModel[]): void {
    this.setModels_(models)
    this.isSaving_.set(false)
    this.userMsg_.onSetSuccessMsg(this.translation_.translate('ai_model_saved'))
  }

  private onSaveFailed_(): void {
    this.isSaving_.set(false)
    this.userMsg_.onSetErrorMsg(this.translation_.translate('ai_model_save_failed'))
  }

  /** Re-triggers the highlight even when the same row is dropped twice in a row. */
  private flashMoved_(name: string): void {
    if (this.justMovedTimer_) clearTimeout(this.justMovedTimer_)
    this.justMoved_.set(null)
    queueMicrotask(() => this.justMoved_.set(name))
    this.justMovedTimer_ = setTimeout(() => this.justMoved_.set(null), 1600)
  }

  private setModels_(models: GeminiChainModel[]): void {
    const kept = models.filter((m) => !m.removed)
    this.saved_.set(kept)
    this.models_.set(kept)
    this.removedModels_.set(models.filter((m) => m.removed))
  }

  private chainKey_(models: GeminiChainModel[]): string {
    return models.map((m) => `${m.name}:${m.enabled ? 1 : 0}`).join(',')
  }
}
