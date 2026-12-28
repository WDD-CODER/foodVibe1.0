import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal
} from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'

import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { MENU_IMPORT_SAVED_NOTE, type MenuImportChange, type MenuImportRow } from '@models/menu-import.model'
import type { Recipe } from '@models/recipe.model'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { GeminiService, type MenuImportMime } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MenuImportDataService } from '@services/menu-import-data.service'
import { ModuleService } from '@services/module.service'
import { PermissionService } from '@services/permission.service'
import { ReturnToService } from '@services/return-to.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { isAiBudgetExhausted } from '@utils/ai-error.util'
import { aiCallsLeftLine, getGeminiUsage } from '@utils/gemini-usage.util'
import { MENU_IMPORT_MAX_BASE64, MENU_IMPORT_MIME_TYPES, readMenuPrice } from '@schemas/ai-menu-import.schema'
import { NAME_MAX_LENGTH } from '@schemas/base.schema'
import { MENU_IMPORT_LIMITS } from '@schemas/entities/menu-import.schema'
import {
  cleanDishNames,
  closestRecipeMatches,
  draftToRecipe,
  MENU_IMPORT_MAX_PER_ROUND,
  toStoredDraft,
  type DraftConversion,
  type RecipeMatch
} from './menu-import.util'

export type RowState = 'idle' | 'waiting' | 'drafting' | 'ready' | 'failed' | 'saved' | 'skipped' | 'sent'

export interface QueueRow {
  id: number
  name: string
  description: string
  /** The printed selling price, with VAT; the user can correct it until the dish is saved. */
  price?: number
  selected: boolean
  state: RowState
  open: boolean
  saving: boolean
  conversion?: DraftConversion
  draft?: AiRecipeDraft
  /** The user's own recipe or dish this row stands for; unset = create a new one. */
  linkedRecipeId?: string
  fixed?: boolean
  savedRecipeId?: string
}

type Pause = 'budget' | 'rate' | null

/** A row as it is kept: work in flight is `idle` again, and "sent to the builder" is still `ready`. */
function toStoredRow(row: QueueRow): MenuImportRow {
  const state =
    row.state === 'sent' ? 'ready' : row.state === 'waiting' || row.state === 'drafting' ? 'idle' : row.state
  return {
    id: row.id,
    name: row.name.slice(0, NAME_MAX_LENGTH),
    description: row.description.slice(0, MENU_IMPORT_LIMITS.description),
    ...(row.price && { price: row.price }),
    selected: row.selected,
    state,
    ...(row.draft && { draft: toStoredDraft(row.draft) }),
    ...(row.linkedRecipeId && { linkedRecipeId: row.linkedRecipeId }),
    ...(row.fixed && { fixed: true }),
    ...(row.savedRecipeId && { savedRecipeId: row.savedRecipeId })
  }
}

/** An import with nothing left to draft, check or retry is done and is not opened again. */
function isDone(rows: readonly MenuImportRow[]): boolean {
  return !rows.some((r) => r.state === 'idle' || r.state === 'ready' || r.state === 'failed')
}

/**
 * Plan 841: menu photo (or pasted text) → list of dishes → draft recipes → approve one by one or all.
 * Plan 882: each dish offers the user's closest recipes, and the import is kept until it is done, so the user can leave
 * for the recipe builder and come back to the same row.
 */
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
    SourceFileButtonComponent,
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
  private readonly data_ = inject(MenuImportDataService)
  private readonly menuDishes_ = inject(MenuDishDataService)
  private readonly modules_ = inject(ModuleService)
  private readonly permission_ = inject(PermissionService)
  private readonly files_ = inject(SourceFileService)
  private readonly returnTo_ = inject(ReturnToService)
  private readonly router_ = inject(Router)
  private readonly route_ = inject(ActivatedRoute)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector_ = inject(Injector)

  protected readonly maxPerRound_ = MENU_IMPORT_MAX_PER_ROUND

  // step 1
  protected readonly pasteMode_ = signal(false)
  protected readonly text_ = signal('')
  protected readonly file_ = signal<{ name: string; base64: string; mimeType: MenuImportMime; raw: File } | null>(null)
  protected readonly fileError_ = signal<string | null>(null)
  protected readonly isReading_ = signal(false)
  protected readonly readFailed_ = signal(false)
  protected readonly hasRead_ = signal(false)
  protected readonly truncated_ = signal(false)

  // step 2
  protected readonly rows_ = signal<QueueRow[]>([])
  protected readonly isRestoring_ = signal(false)
  protected readonly isRunning_ = signal(false)
  protected readonly paused_ = signal<Pause>(null)
  protected readonly pausedText_ = signal('')
  protected readonly summary_ = signal<{ saved: number; gaps: number } | null>(null)
  /** ADR 0041: dishes put on the restaurant menu in this visit, and the names of saved ones that were not. */
  protected readonly onMenuCount_ = signal(0)
  protected readonly notOnMenu_ = signal<string[]>([])
  /** The kept menu picture of the open import. */
  protected readonly sourceFileId_ = signal<string | null>(null)
  /** Bumped after every AI call so the calls-left line re-reads the shared usage cache. */
  private readonly usageTick_ = signal(0)
  private stopRequested_ = false
  private nextId_ = 1

  // the kept import
  private importId_: string | null = null
  private createdAt_ = 0
  private fileName_ = ''
  private lastKept_ = ''
  private isLeaving_ = false
  private isDestroyed_ = false

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.isDestroyed_ = true
      // Nobody watches the queue any more: no further AI call is made. The rows stay selected in the kept import.
      this.stopRequested_ = true
    })
    void this.restore_()
  }

  /** The route's leave guard never asks here: the import is saved as it goes. */
  hasRealChanges(): boolean {
    return false
  }

  protected readonly selectedCount_ = computed(() => this.rows_().filter((r) => r.selected).length)
  protected readonly readyCount_ = computed(() => this.rows_().filter((r) => r.state === 'ready').length)
  /** A saved dish with a price also goes on the restaurant menu: the module is on, and this user may write there. */
  protected readonly putsOnMenu_ = computed(
    () => this.modules_.has('dish_analysis') && this.permission_.can('create', { type: 'menuDishes' })
  )
  protected readonly onMenuText_ = computed(() =>
    this.onMenuCount_()
      ? this.translation_.translate('menu_import_on_menu').replace('{n}', String(this.onMenuCount_()))
      : ''
  )
  protected readonly notOnMenuText_ = computed(() =>
    this.notOnMenu_().length
      ? this.translation_.translate('menu_import_not_on_menu').replace('{names}', this.notOnMenu_().join(', '))
      : ''
  )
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
  /** Matches per dish name; emptied whenever the recipe book changes. */
  private readonly matchCache_ = computed(() => {
    this.recipes_()
    return new Map<string, RecipeMatch[]>()
  })

  // ---- matches ----
  protected matchesOf_(name: string): RecipeMatch[] {
    const cache = this.matchCache_()
    let found = cache.get(name)
    if (!found) {
      found = closestRecipeMatches(this.recipes_(), name)
      cache.set(name, found)
    }
    return found
  }

  /** A recipe or dish with this very name is already in the book. */
  protected isExisting_(row: QueueRow): boolean {
    return this.matchesOf_(row.name)[0]?.score === 1
  }

  private defaultLink_(name: string): string | undefined {
    const best = this.matchesOf_(name)[0]
    return best?.score === 1 ? best.recipeId : undefined
  }

  protected percentOf_(match: RecipeMatch): number {
    return Math.round(match.score * 100)
  }

  protected linkedText_(row: QueueRow): string {
    const name = this.recipes_().find((r) => r._id === row.linkedRecipeId)?.nameHebrew
    return name ? this.translation_.translate('menu_import_linked_to').replace('{name}', name) : ''
  }

  protected onChooseMatch(row: QueueRow, recipeId: string | null): void {
    if (row.state !== 'idle') return
    this.patch_(row.id, recipeId ? { linkedRecipeId: recipeId, selected: false } : { linkedRecipeId: undefined })
  }

  // ---- the kept import ----
  private async restore_(): Promise<void> {
    this.isRestoring_.set(true)
    const kept = await this.data_.loadOpen().catch(() => null)
    this.isRestoring_.set(false)
    // A menu read while the kept one was loading wins.
    if (!kept || this.isDestroyed_ || this.hasRead_() || this.isReading_()) return
    this.importId_ = kept._id
    this.createdAt_ = kept.createdAt
    this.fileName_ = kept.fileName
    this.sourceFileId_.set(kept.sourceFileId ?? null)
    this.rows_.set(kept.rows.map((row) => this.fromStoredRow_(row)))
    this.nextId_ = Math.max(0, ...kept.rows.map((r) => r.id)) + 1
    this.lastKept_ = JSON.stringify(this.snapshot_())
    this.hasRead_.set(true)
    this.applyReturn_()
  }

  private fromStoredRow_(row: MenuImportRow): QueueRow {
    const draft = row.draft as AiRecipeDraft | undefined
    const recipes = this.recipes_()
    // A linked recipe that was deleted since no longer holds the row.
    const isGone = !!recipes.length && !recipes.some((r) => r._id === row.linkedRecipeId)
    return {
      ...row,
      draft,
      linkedRecipeId: isGone ? undefined : row.linkedRecipeId,
      state: row.state === 'ready' && !draft ? 'idle' : row.state,
      conversion: draft ? this.convert_(draft, row.name) : undefined,
      open: false,
      saving: false
    }
  }

  private convert_(draft: AiRecipeDraft, name: string): DraftConversion {
    const conversion = draftToRecipe(draft, {
      products: this.products_(),
      recipes: this.recipes_(),
      units: { has: (k) => this.unitRegistry_.allUnitKeys_().includes(k) }
    })
    // The chef's own (edited) name wins over the model's.
    conversion.recipe.nameHebrew = name
    return conversion
  }

  /** Back from the recipe builder: a saved row is marked fixed, and the page goes to the row it left. */
  private applyReturn_(): void {
    const query = this.route_.snapshot.queryParamMap
    const returned = Number(query.get('row'))
    for (const row of this.rows_().filter((r) => r.state === 'ready')) {
      const noted = this.returnTo_.takeDraft<string>(MENU_IMPORT_SAVED_NOTE + row.id)
      const savedId = (row.id === returned && query.get('saved')) || noted
      if (!savedId) continue
      this.patch_(row.id, { state: 'saved', fixed: true, savedRecipeId: savedId })
      void this.putOnMenu_(
        row,
        this.recipes_().find((r) => r._id === savedId)
      )
    }
    if (!query.has('row') && !query.has('saved')) return
    // The address is cleaned, so a reload or the next way back does not repeat the return.
    void this.router_.navigate([], { relativeTo: this.route_, queryParams: {}, replaceUrl: true })
    if (returned) this.focusRow_(returned)
  }

  private focusRow_(id: number): void {
    afterNextRender(
      () => {
        const element = this.host_.nativeElement.querySelector<HTMLElement>(`[data-row-id="${id}"]`)
        element?.scrollIntoView({ block: 'center' })
        element?.focus({ preventScroll: true })
      },
      { injector: this.injector_ }
    )
  }

  private snapshot_(): MenuImportChange {
    const rows = this.rows_().map(toStoredRow)
    const sourceFileId = this.sourceFileId_()
    return {
      _id: this.importId_ ?? '',
      createdAt: this.createdAt_,
      fileName: this.fileName_,
      rows,
      done: isDone(rows),
      ...(sourceFileId && { sourceFileId })
    }
  }

  /** Keeps the import after a change; `rowId` names the one row that changed. */
  private keep_(rowId?: number): void {
    if (!this.importId_) return
    if (this.isDestroyed_) {
      // The page is closed and a later visit may have changed other rows: only this row is written.
      const row = this.rows_().find((r) => r.id === rowId)
      if (row) this.patchKept_(this.importId_, (kept) => this.withRow_(kept, toStoredRow(row)))
      return
    }
    const snapshot = this.snapshot_()
    const text = JSON.stringify(snapshot)
    if (text === this.lastKept_) return
    this.lastKept_ = text
    this.data_.change(snapshot)
  }

  private withRow_(kept: MenuImportChange, row: MenuImportRow): MenuImportChange {
    const rows = kept.rows.map((r) => (r.id === row.id ? row : r))
    return { ...kept, rows, done: isDone(rows) }
  }

  private patchKept_(importId: string, change: (kept: MenuImportChange) => MenuImportChange): void {
    const copy = this.data_.localCopy(importId)
    if (!copy) return
    const { _id, createdAt, fileName, rows, done, sourceFileId } = copy
    this.data_.change(change({ _id, createdAt, fileName, rows, done, ...(sourceFileId && { sourceFileId }) }))
  }

  /** Marks the open import done: it is not opened again. */
  private closeImport_(): void {
    if (this.importId_) this.data_.change({ ...this.snapshot_(), done: true })
    this.importId_ = null
    this.lastKept_ = ''
    this.fileName_ = ''
    this.sourceFileId_.set(null)
  }

  private openImport_(fileName: string): string {
    this.importId_ = 'mi_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
    this.createdAt_ = Date.now()
    this.fileName_ = fileName.slice(0, MENU_IMPORT_LIMITS.fileName)
    this.keep_()
    return this.importId_
  }

  /** Keeps the menu picture and links it to the import. A failed upload never blocks the import. */
  private async keepPicture_(file: File, importId: string): Promise<void> {
    const fileId = await this.files_.upload(file, 'menu')
    if (!fileId) return
    if (this.importId_ === importId && !this.isDestroyed_) {
      this.sourceFileId_.set(fileId)
      this.keep_()
      return
    }
    this.patchKept_(importId, (kept) => ({ ...kept, sourceFileId: fileId }))
  }

  protected onNewMenu(): void {
    if (this.isRunning_() || this.isReading_()) return
    this.closeImport_()
    this.rows_.set([])
    this.file_.set(null)
    this.fileError_.set(null)
    this.text_.set('')
    this.hasRead_.set(false)
    this.readFailed_.set(false)
    this.truncated_.set(false)
    this.summary_.set(null)
    this.onMenuCount_.set(0)
    this.notOnMenu_.set([])
    this.paused_.set(null)
  }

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
      this.file_.set({ name: file.name, base64: result.slice(result.indexOf(',') + 1), mimeType, raw: file })
    }
    reader.readAsDataURL(file)
  }

  protected async onRead(): Promise<void> {
    if (!this.canRead_() || this.isReading_()) return
    this.isReading_.set(true)
    this.readFailed_.set(false)
    try {
      const file = this.pasteMode_() ? null : this.file_()
      const answer = await this.gemini_.readMenuDishes(
        file ? { imageBase64: file.base64, mimeType: file.mimeType } : { text: this.text_().trim() }
      )
      const dishes = cleanDishNames(answer.dishes)
      this.closeImport_()
      this.rows_.set(
        dishes.map((d) => ({
          id: this.nextId_++,
          name: d.nameHebrew,
          description: d.description ?? '',
          ...(d.price && { price: d.price }),
          linkedRecipeId: this.defaultLink_(d.nameHebrew),
          selected: false,
          state: 'idle' as RowState,
          open: false,
          saving: false
        }))
      )
      this.truncated_.set(answer.truncated)
      this.summary_.set(null)
      this.paused_.set(null)
      this.hasRead_.set(true)
      if (dishes.length) {
        const importId = this.openImport_(file?.name ?? '')
        if (file) void this.keepPicture_(file.raw, importId)
      }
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
    this.keep_(id)
  }

  protected checkboxWhy_(row: QueueRow): string | null {
    if (row.linkedRecipeId) return this.translation_.translate('menu_import_linked_why')
    if (!row.selected && this.selectedCount_() >= MENU_IMPORT_MAX_PER_ROUND) {
      return this.translation_.translate('menu_import_max_ten')
    }
    return null
  }

  protected onToggle(row: QueueRow): void {
    if (row.state !== 'idle' || row.linkedRecipeId) return
    if (!row.selected && this.selectedCount_() >= MENU_IMPORT_MAX_PER_ROUND) return
    this.patch_(row.id, { selected: !row.selected })
  }

  protected onRename(row: QueueRow, value: string): void {
    const name = value.trim()
    if (!name || name === row.name || row.state !== 'idle') return
    const linkedRecipeId = this.defaultLink_(name)
    this.patch_(row.id, { name, linkedRecipeId, ...(linkedRecipeId && { selected: false }) })
  }

  /** A corrected price; an empty box takes the price off, and text that is no price puts the old one back. */
  protected onPrice(row: QueueRow, box: HTMLInputElement): void {
    const price = readMenuPrice(box.value)
    if (price === undefined && box.value.trim()) box.value = row.price ? String(row.price) : ''
    else if (price !== row.price) this.patch_(row.id, { price })
  }

  protected isPriceOpen_(row: QueueRow): boolean {
    return row.state !== 'saved' && row.state !== 'skipped' && row.state !== 'sent'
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
          this.patch_(row.id, { state: 'ready', draft, conversion: this.convert_(draft, row.name) })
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

  /** Saves the import, then leaves for the builder with the way back to this row. */
  protected async onOpenBuilder(row: QueueRow): Promise<void> {
    if (row.state !== 'ready' || !row.draft || this.isLeaving_) return
    this.isLeaving_ = true
    try {
      this.keep_()
      await this.data_.flush()
      this.aiDraft_.set({ ...row.draft, nameHebrew: row.name }, undefined, undefined, this.sourceFileId_() ?? undefined)
      const hasLeft = await this.returnTo_
        .leaveFor(['/recipe-builder'], { queryParams: { row: row.id } })
        .catch(() => false)
      if (hasLeft) this.patch_(row.id, { state: 'sent', open: false })
      else this.aiDraft_.consume()
    } finally {
      this.isLeaving_ = false
    }
  }

  /** Saves one ready row; on a failed save the row stays ready with its draft (the shared toast already showed). */
  private async save_(row: QueueRow): Promise<boolean> {
    if (row.state !== 'ready' || !row.conversion || row.saving) return false
    this.patch_(row.id, { saving: true })
    try {
      const saved = await this.kitchenState_.saveRecipe({ _id: '', ...row.conversion.recipe })
      this.patch_(row.id, { state: 'saved', saving: false, open: false, savedRecipeId: saved?._id })
      await this.putOnMenu_(row, saved)
      return true
    } catch {
      this.patch_(row.id, { saving: false })
      return false
    }
  }

  /**
   * ADR 0041: a saved dish with a price goes on the restaurant menu. A preparation has no serving size, so it does not:
   * its cost per plate would be a guess. The recipe is saved either way; what was left out is told by name.
   */
  private async putOnMenu_(row: QueueRow, saved: Recipe | null | undefined): Promise<void> {
    if (!row.price || !this.putsOnMenu_()) return
    let isAdded = false
    if (saved?._id && saved.recipeType === 'dish') {
      isAdded = await this.menuDishes_.addFromRecipe(saved, row.price).catch(() => false)
    }
    if (isAdded) this.onMenuCount_.update((n) => n + 1)
    else this.notOnMenu_.update((names) => [...names, row.name])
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
}
