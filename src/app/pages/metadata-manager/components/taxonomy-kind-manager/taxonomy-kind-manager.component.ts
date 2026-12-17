import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { TranslationService } from '@services/translation.service'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { UserService } from '@services/user.service'
import { TaxonomyStore } from '@services/taxonomy-store.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { InlineRenameFieldComponent } from 'src/app/shared/inline-rename-field/inline-rename-field.component'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** What an add asks for: the typed text and the input, so the owner can clear it on success. */
export interface TaxonomyAddEvent {
  value: string
  input: HTMLInputElement
}

/** An inline rename: the chip's item and the text the user left in the field. */
export interface TaxonomyRenameEvent {
  item: string
  value: string
}

/**
 * Plan 321 Phase 3 — one Metadata Manager card for any taxonomy kind: add field, tap chips
 * (edit / delete menu, plan 340), read-only locked chips, optional inline rename. It owns no
 * data rules; the parent decides what add / edit / rename / delete mean for its kind. The one rule every kind shares is
 * here: staff change no term (plan 918), so the add field and button lock and every locked chip says why.
 */
@Component({
  selector: 'app-taxonomy-kind-manager',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    RowActionsMenuComponent,
    InlineRenameFieldComponent,
    EmptyStateComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './taxonomy-kind-manager.component.html',
  styleUrl: './taxonomy-kind-manager.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TaxonomyKindManagerComponent {
  //INJECTED
  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly translation = inject(TranslationService)
  private readonly taxonomy = inject(TaxonomyStore)

  //INPUTS
  readonly items = input.required<string[]>()
  readonly titleKey = input.required<string>()
  readonly icon = input.required<string>()
  readonly iconClass = input('icon-primary')
  readonly descKey = input<string | null>(null)
  /** Defaults to "<add> <title>...". */
  readonly placeholderKey = input<string | null>(null)
  readonly addLabelKey = input('add')
  /** Defaults to "<no items prefix> <title> <suffix>". */
  readonly emptyKey = input<string | null>(null)
  /** Dictionary key explaining why a chip is read-only, or null when it can be tapped. */
  readonly lockReason = input<(item: string) => string | null>(() => null)
  /** Color for a dot before the chip text (labels), or null for none. */
  readonly dotColor = input<((item: string) => string) | null>(null)
  /** Whether the tap menu offers edit at all (units: delete only). */
  readonly canEdit = input(true)
  /** Edit opens an in-place text field (emits `renamed`) instead of emitting `editRequested`.
   *  Signed out, edit still emits `editRequested` so the parent can ask the user to sign in. */
  readonly inlineRename = input(false)
  /** Initial text of the inline rename field. */
  readonly renameValue = input<(item: string) => string>((item) => item)

  //OUTPUTS
  readonly added = output<TaxonomyAddEvent>()
  readonly editRequested = output<string>()
  readonly renamed = output<TaxonomyRenameEvent>()
  readonly removeRequested = output<string>()

  //SIGNALS
  /** Chip whose tap menu is open. */
  protected readonly menuItem_ = signal<string | null>(null)
  /** The empty text: the given key, or "<prefix> <title> <suffix>" already translated (the pipe leaves it as is). */
  protected readonly emptyMessage_ = computed(
    () =>
      this.emptyKey() ??
      `${this.translation.translate('metadata_no_items_prefix')} ${this.translation.translate(this.titleKey())} ${this.translation.translate('metadata_no_items_suffix')}`
  )
  /** Plan 918: true for staff, who may not add, change or delete a term of any kind. */
  protected readonly staffLocked_ = computed(() => this.isLoggedIn() && !this.taxonomy.canAdd())
  /** Dictionary key explaining why the add button is locked, or null when it works. */
  protected readonly addWhy_ = computed<string | null>(() => {
    if (!this.isLoggedIn()) return 'sign_in_to_use'
    return this.staffLocked_() ? 'no_permission' : null
  })
  /** Chip being renamed in place. */
  protected readonly editingItem_ = signal<string | null>(null)

  private readonly itemMenu = viewChild.required(RowActionsMenuComponent)
  private readonly newInput_ = viewChild<ElementRef<HTMLInputElement>>('newInput')
  private readonly renameField_ = viewChild(InlineRenameFieldComponent, { read: ElementRef })

  //LEAVING (plan 785)
  /** True while the add field holds text that was not added, or the open rename field holds a new name. */
  hasRealChanges(): boolean {
    if (this.newInput_()?.nativeElement.value.trim()) return true
    const item = this.editingItem_()
    const field = (this.renameField_()?.nativeElement as HTMLElement | undefined)?.querySelector('input')
    if (item === null || !field) return false
    const text = field.value.trim()
    return text !== '' && text !== this.renameValue()(item)
  }

  /** True = leave, false = stay; asks only while the card holds unsaved text. */
  confirmLeave(): Promise<boolean> {
    if (!this.hasRealChanges()) return Promise.resolve(true)
    return this.confirmModal.open('unsaved_changes_confirm', {
      variant: 'warning',
      saveLabel: 'leave_without_saving'
    })
  }

  //CREATE
  protected onAdd(inputEl: HTMLInputElement): void {
    // Enter in the locked field still reaches here (its keyup is not swallowed).
    if (this.staffLocked_()) return
    this.added.emit({ value: inputEl.value, input: inputEl })
  }

  //READ
  /** The parent's lock reason for a chip; for staff it is always the missing permission. */
  protected chipLockKey(item: string): string | null {
    const key = this.lockReason()(item)
    return key && this.staffLocked_() ? 'no_permission' : key
  }

  protected onOpenMenu(event: MouseEvent, item: string): void {
    this.menuItem_.set(item)
    this.itemMenu().open(event.currentTarget as HTMLElement)
  }

  //DELETE
  protected onMenuDelete(item: string): void {
    this.itemMenu().close()
    this.removeRequested.emit(item)
  }

  //UPDATE
  protected onMenuEdit(item: string): void {
    this.itemMenu().close()
    if (!this.canEdit()) return
    if (!this.inlineRename() || !this.isLoggedIn()) {
      this.editRequested.emit(item)
      return
    }
    this.editingItem_.set(item)
  }

  /** Save pressed (or Enter): close the field and hand the new text to the parent. Cancel and blur never get here. */
  protected onRenameSaved(item: string, value: string): void {
    this.editingItem_.set(null)
    this.renamed.emit({ item, value })
  }
}
