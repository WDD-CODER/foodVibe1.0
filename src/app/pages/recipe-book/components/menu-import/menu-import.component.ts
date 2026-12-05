import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'

import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { GeminiService, type MenuImportMime } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { isAiBudgetExhausted } from '@utils/ai-error.util'
import { aiCallsLeftLine, getGeminiUsage } from '@utils/gemini-usage.util'
import { warnBeforeUnload } from '@utils/leave-warning.util'
import { MENU_IMPORT_MAX_BASE64, MENU_IMPORT_MIME_TYPES } from '@schemas/ai-menu-import.schema'
import {
  cleanDishNames,
  draftToRecipe,
  findExistingRecipe,
  MENU_IMPORT_MAX_PER_ROUND,
  type DraftConversion
} from './menu-import.util'

export type RowState = 'idle' | 'waiting' | 'drafting' | 'ready' | 'failed' | 'saved' | 'skipped' | 'sent'

export interface QueueRow {
  id: number
  name: string
  description: string
  exists: boolean
  selected: boolean
  state: RowState
  open: boolean
  saving: boolean
  conversion?: DraftConversion
  draft?: AiRecipeDraft
}

type Pause = 'budget' | 'rate' | null

/** Plan 841: menu photo (or pasted text) → list of dishes → draft recipes → approve one by one or all. */
@Component({
  selector: 'app-menu-import',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    PageHeaderComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './menu-import.component.html',
  styleUrl: './menu-import.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuImportComponent {
  private readonly gemini_ = inject(GeminiService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly translation_ = inject(TranslationService)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly aiDraft_ = inject(AiRecipeDraftService)
  private readonly router_ = inject(Router)

  protected readonly maxPerRound_ = MENU_IMPORT_MAX_PER_ROUND

  // step 1
  protected readonly pasteMode_ = signal(false)
  protected readonly text_ = signal('')
  protected readonly file_ = signal<{ name: string; base64: string; mimeType: MenuImportMime } | null>(null)
  protected readonly fileError_ = signal<string | null>(null)
  protected readonly isReading_ = signal(false)
  protected readonly readFailed_ = signal(false)
  protected readonly hasRead_ = signal(false)
  protected readonly truncated_ = signal(false)

  // step 2
  protected readonly rows_ = signal<QueueRow[]>([])
  protected readonly isRunning_ = signal(false)
  protected readonly paused_ = signal<Pause>(null)
  protected readonly pausedText_ = signal('')
  protected readonly summary_ = signal<{ saved: number; gaps: number } | null>(null)
  /** Bumped after every AI call so the calls-left line re-reads the shared usage cache. */
  private readonly usageTick_ = signal(0)
  private stopRequested_ = false
  private nextId_ = 1

  constructor() {
    warnBeforeUnload(() => this.hasRealChanges())
  }

  /** True while a draft is ready and neither approved nor skipped (the leave guard asks first). */
  hasRealChanges(): boolean {
    return this.rows_().some((r) => r.state === 'ready' || r.state === 'drafting' || r.state === 'waiting')
  }

  protected readonly selectedCount_ = computed(() => this.rows_().filter((r) => r.selected).length)
  protected readonly readyCount_ = computed(() => this.rows_().filter((r) => r.state === 'ready').length)
  protected readonly anySelectable_ = computed(() => this.rows_().some((r) => r.state === 'idle' && r.selected))
  protected readonly callsLeftLine_ = computed(() => {
    this.usageTick_()
    return aiCallsLeftLine(getGeminiUsage(), this.translation_)
  })
  protected readonly canRead_ = computed(() =>
    this.pasteMode_() ? this.text_().trim().length > 0 : !!this.file_() && !this.fileError_()
  )
  protected readonly readWhy_ = computed(() => {
    if (this.isReading_()) return this.translation_.translate('menu_import_reading')
    return this.canRead_() ? null : this.translation_.translate('menu_import_read_why')
  })
  protected readonly draftWhy_ = computed(() => {
    if (this.isRunning_()) return this.translation_.translate('menu_import_running')
    return this.anySelectable_() ? null : this.translation_.translate('menu_import_draft_why')
  })
  protected readonly foundText_ = computed(() =>
    this.translation_.translate('menu_import_found').replace('{n}', String(this.rows_().length))
  )
  protected readonly selectedText_ = computed(() =>
    this.translation_
      .translate('menu_import_selected')
      .replace('{n}', String(this.selectedCount_()))
      .replace('{calls}', String(this.selectedCount_()))
  )
  protected readonly summaryText_ = computed(() => {
    const s = this.summary_()
    if (!s) return ''
    return this.translation_
      .translate('menu_import_summary')
      .replace('{n}', String(s.saved))
      .replace('{m}', String(s.gaps))
  })

  private readonly products_ = computed(() => this.kitchenState_.products_())
  private readonly recipes_ = computed(() => this.kitchenState_.recipes_())

  // ---- step 1 ----
  protected onTogglePaste(): void {
    this.pasteMode_.update((v) => !v)
    this.fileError_.set(null)
  }

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    input.value = ''
    this.fileError_.set(null)
    this.file_.set(null)
    if (!file) return
    const mimeType = file.type as MenuImportMime
    if (
      !(MENU_IMPORT_MIME_TYPES as readonly string[]).includes(mimeType) ||
      Math.ceil((file.size * 4) / 3) > MENU_IMPORT_MAX_BASE64
    ) {
      this.fileError_.set(this.translation_.translate('menu_import_too_large'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      this.file_.set({ name: file.name, base64: result.slice(result.indexOf(',') + 1), mimeType })
    }
    reader.readAsDataURL(file)
  }

  protected async onRead(): Promise<void> {
    if (!this.canRead_() || this.isReading_()) return
    this.isReading_.set(true)
    this.readFailed_.set(false)
    try {
      const file = this.file_()
      const answer = await this.gemini_.readMenuDishes(
        this.pasteMode_() || !file
          ? { text: this.text_().trim() }
          : { imageBase64: file.base64, mimeType: file.mimeType }
      )
      const dishes = cleanDishNames(answer.dishes)
      const recipes = this.recipes_()
      this.rows_.set(
        dishes.map((d) => {
          const exists = findExistingRecipe(recipes, d.nameHebrew)
          return {
            id: this.nextId_++,
            name: d.nameHebrew,
            description: d.description ?? '',
            exists,
            selected: false,
            state: 'idle' as RowState,
            open: false,
            saving: false
          }
        })
      )
      this.truncated_.set(answer.truncated)
      this.summary_.set(null)
      this.paused_.set(null)
      this.hasRead_.set(true)
    } catch {
      this.readFailed_.set(true)
    } finally {
      this.usageTick_.update((n) => n + 1)
      this.isReading_.set(false)
    }
  }

  // ---- queue ----
  private patch_(id: number, change: Partial<QueueRow>): void {
    this.rows_.update((rows) => rows.map((r) => (r.id === id ? { ...r, ...change } : r)))
  }

  protected checkboxWhy_(row: QueueRow): string | null {
    if (!row.selected && this.selectedCount_() >= MENU_IMPORT_MAX_PER_ROUND) {
      return this.translation_.translate('menu_import_max_ten')
    }
    return null
  }

  protected onToggle(row: QueueRow): void {
    if (row.state !== 'idle') return
    if (!row.selected && this.selectedCount_() >= MENU_IMPORT_MAX_PER_ROUND) return
    this.patch_(row.id, { selected: !row.selected })
  }

  protected onRename(row: QueueRow, value: string): void {
    const name = value.trim()
    if (!name) return
    this.patch_(row.id, { name, exists: findExistingRecipe(this.recipes_(), name) })
  }

  protected onToggleOpen(row: QueueRow): void {
    if (row.state === 'ready') this.patch_(row.id, { open: !row.open })
  }

  protected onStop(): void {
    this.stopRequested_ = true
  }

  protected async onDraftAll(): Promise<void> {
    if (this.isRunning_()) return
    const ids = this.rows_()
      .filter((r) => r.state === 'idle' && r.selected)
      .map((r) => r.id)
    if (!ids.length) return
    this.rows_.update((rows) => rows.map((r) => (ids.includes(r.id) ? { ...r, state: 'waiting' as RowState } : r)))
    await this.runQueue_(ids)
  }

  /** Drafts the given rows one after another, never in parallel. */
  private async runQueue_(ids: number[]): Promise<void> {
    this.isRunning_.set(true)
    this.stopRequested_ = false
    this.paused_.set(null)
    try {
      for (let i = 0; i < ids.length; i++) {
        if (this.stopRequested_) {
          this.backToWaiting_(ids.slice(i))
          break
        }
        const row = this.rows_().find((r) => r.id === ids[i])
        if (!row) continue
        this.patch_(row.id, { state: 'drafting' })
        try {
          const prompt = row.description ? `${row.name} — ${row.description}` : row.name
          const draft = await this.gemini_.generateRecipe(prompt)
          this.usageTick_.update((n) => n + 1)
          const conversion = draftToRecipe(draft, {
            products: this.products_(),
            recipes: this.recipes_(),
            units: { has: (k) => this.unitRegistry_.allUnitKeys_().includes(k) }
          })
          // The chef's own (edited) name wins over the model's.
          conversion.recipe.nameHebrew = row.name
          this.patch_(row.id, { state: 'ready', draft, conversion })
        } catch (err) {
          this.usageTick_.update((n) => n + 1)
          const pause = this.pauseOf_(err)
          if (pause) {
            this.paused_.set(pause)
            this.pausedText_.set(
              this.translation_.translate(pause === 'budget' ? 'menu_import_paused_budget' : 'menu_import_paused_rate')
            )
            this.backToWaiting_(ids.slice(i))
            break
          }
          this.patch_(row.id, { state: 'failed' })
        }
      }
    } finally {
      this.isRunning_.set(false)
    }
  }

  private pauseOf_(err: unknown): Pause {
    if (isAiBudgetExhausted(err)) return 'budget'
    if (err instanceof HttpErrorResponse && err.status === 429) return 'rate'
    if ((err as { status?: number } | null)?.status === 429) return 'rate'
    return null
  }

  private backToWaiting_(ids: number[]): void {
    this.rows_.update((rows) =>
      rows.map((r) =>
        ids.includes(r.id) && (r.state === 'drafting' || r.state === 'waiting')
          ? { ...r, state: 'waiting' as RowState }
          : r
      )
    )
  }

  protected async onRetry(row: QueueRow): Promise<void> {
    if (this.isRunning_() || row.state !== 'failed') return
    this.patch_(row.id, { state: 'waiting' })
    await this.runQueue_([row.id])
  }

  // ---- ready rows ----
  protected onSkip(row: QueueRow): void {
    if (row.state !== 'ready') return
    this.patch_(row.id, { state: 'skipped', open: false })
  }

  protected onOpenBuilder(row: QueueRow): void {
    if (row.state !== 'ready' || !row.draft) return
    this.aiDraft_.set({ ...row.draft, nameHebrew: row.name })
    this.patch_(row.id, { state: 'sent', open: false })
    void this.router_.navigate(['/recipe-builder'])
  }

  /** Saves one ready row; on a failed save the row stays ready with its draft (the shared toast already showed). */
  private async save_(row: QueueRow): Promise<boolean> {
    if (row.state !== 'ready' || !row.conversion || row.saving) return false
    this.patch_(row.id, { saving: true })
    try {
      await this.kitchenState_.saveRecipe({ _id: '', ...row.conversion.recipe })
      this.patch_(row.id, { state: 'saved', saving: false, open: false })
      return true
    } catch {
      this.patch_(row.id, { saving: false })
      return false
    }
  }

  protected async onApprove(row: QueueRow): Promise<void> {
    const ok = await this.save_(row)
    if (ok) this.addToSummary_(1, row.conversion!.gaps.unlinked + row.conversion!.gaps.unitUnknown)
  }

  protected async onApproveAll(): Promise<void> {
    let saved = 0
    let gaps = 0
    for (const row of this.rows_().filter((r) => r.state === 'ready')) {
      if (await this.save_(row)) {
        saved++
        gaps += row.conversion!.gaps.unlinked + row.conversion!.gaps.unitUnknown
      }
    }
    if (saved) this.addToSummary_(saved, gaps)
  }

  private addToSummary_(saved: number, gaps: number): void {
    const s = this.summary_()
    this.summary_.set({ saved: (s?.saved ?? 0) + saved, gaps: (s?.gaps ?? 0) + gaps })
  }

  protected gapsOf_(row: QueueRow): number {
    const g = row.conversion?.gaps
    return g ? g.unlinked + g.unitUnknown : 0
  }

  protected stateKey_(state: RowState): string {
    const map: Record<RowState, string> = {
      idle: '',
      waiting: 'menu_import_state_waiting',
      drafting: 'menu_import_state_drafting',
      ready: 'menu_import_state_ready',
      failed: 'menu_import_state_failed',
      saved: 'menu_import_state_saved',
      skipped: 'menu_import_state_skipped',
      sent: 'menu_import_state_sent'
    }
    return map[state]
  }

  protected badgeText_(line: { badge: string; linkedName?: string }): string {
    if (line.badge === 'linked') {
      return this.translation_.translate('menu_import_badge_linked').replace('{name}', line.linkedName ?? '')
    }
    return this.translation_.translate(line.badge === 'unit' ? 'menu_import_badge_unit' : 'menu_import_badge_unlinked')
  }

  protected onBack(): void {
    void this.router_.navigate(['/recipe-book'])
  }
}
