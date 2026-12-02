import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop'
import { LucideAngularModule } from 'lucide-angular'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { ScrollRailComponent } from 'src/app/shared/scroll-rail/scroll-rail.component'
import { ReorderKeysDirective } from 'src/app/core/directives/reorder-keys.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { UserMsgService } from '@services/user-msg.service'
import { MissingItem } from 'src/app/core/engine/event-plan.types'
import { NumberBoxDirective } from 'src/app/core/directives/number-box.directive'
import { TabChipsComponent } from 'src/app/core/components/tab-chips/tab-chips.component'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { CustomMultiSelectComponent } from 'src/app/shared/custom-multi-select/custom-multi-select.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EditGateComponent } from 'src/app/shared/edit-gate/edit-gate.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'

interface SampleOption {
  value: string
  label: string
}

/**
 * Plan 535: dev-only catalog. Renders every shared UI family with the real components and static sample
 * data. No data service, no server call, nothing persists. Registered only when `environment.localDev`.
 */
@Component({
  selector: 'app-dev-catalog-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    NumberBoxDirective,
    TabChipsComponent,
    SearchComboboxComponent,
    CustomSelectComponent,
    CustomMultiSelectComponent,
    ModalShellComponent,
    PageHeaderComponent,
    ListShellComponent,
    ...COLUMN_CAROUSEL,
    EmptyStateComponent,
    FormFieldComponent,
    DateFieldComponent,
    InputClearComponent,
    CounterComponent,
    LoaderComponent,
    EditGateComponent,
    PartialCostBadgeComponent,
    ScrollAreaComponent,
    ScrollRailComponent,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    ReorderKeysDirective,
    TooltipDirective,
    DisabledWhyDirective,
    LucideAngularModule
  ],
  templateUrl: './dev-catalog.page.html',
  styleUrl: './dev-catalog.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DevCatalogPage {
  private readonly userMsg_ = inject(UserMsgService)
  private readonly document_ = inject(DOCUMENT)

  /** The family ids, in page order (the link bar and the section headings). */
  protected readonly families_ = [
    'search-combobox',
    'multi-pick',
    'modal-shell',
    'list-page',
    'falling-columns',
    'empty-state',
    'form-field',
    'number-box',
    'stepper',
    'chip',
    'feedback',
    'edit-gate',
    'cost-badge',
    'scroll-area',
    'sideways-row',
    'drag-list',
    'tooltip',
    'engine-classes',
    'style-pieces'
  ] as const

  protected readonly options_: SampleOption[] = [
    { value: 'recipes', label: 'recipes' },
    { value: 'products', label: 'products' },
    { value: 'suppliers', label: 'suppliers' }
  ]
  protected readonly rows_ = ['recipes', 'products', 'suppliers']
  protected readonly missing_: MissingItem[] = [
    { kind: 'unpriced', name: 'products', recipeIds: [] },
    { kind: 'unlinked', name: 'suppliers', recipeIds: [] }
  ]
  protected readonly labelOf_ = (o: SampleOption): string => o.label
  protected readonly keyOf_ = (o: SampleOption): string => o.value

  // style-pieces
  protected readonly items_ = [
    { id: 1, name: 'recipes', qty: 12 },
    { id: 2, name: 'products', qty: 48 },
    { id: 3, name: 'suppliers', qty: 7 }
  ]
  protected readonly selectedId_ = signal(2)
  protected readonly stat_ = { label: 'recipes', value: '1,240', note: 'products' }

  // falling-columns (plan 745)
  protected readonly fallColumns_: readonly ListColumn[] = [
    { id: 'name', track: '1fr', min: '6rem', stay: true },
    { id: 'a', track: '1fr', min: '5rem', fall: 3 },
    { id: 'b', track: '1fr', min: '5rem', fall: 2 },
    { id: 'c', track: '1fr', min: '5rem', fall: 1 },
    { id: 'price', track: '4rem', min: '4rem' }
  ]

  // search-combobox
  protected readonly queryEmpty_ = signal('')
  protected readonly queryWith_ = signal('')
  protected readonly queryNone_ = signal('zzzz')
  protected readonly openEmpty_ = signal(false)
  protected readonly openWith_ = signal(true)
  protected readonly openNone_ = signal(true)
  protected readonly selectedValue_ = signal('products')

  // multi-pick
  protected readonly picked_ = signal<string[]>(['recipes', 'products', 'suppliers'])

  // modal-shell
  protected readonly isModalOpen_ = signal(false)

  // form-field
  protected readonly text_ = signal('')
  protected readonly dateEmpty_ = signal('')
  protected readonly dateWith_ = signal('2026-11-08')
  protected readonly dateInvalidValue_ = signal('')
  protected readonly dateInvalid_ = signal(true)
  protected readonly dateDisabled_ = signal('2026-11-08')

  // number-box / stepper
  protected readonly counterValue_ = signal(5)

  // scroll-area
  protected readonly lines_ = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`)

  // sideways-row (plan 743)
  protected readonly chips_ = Array.from({ length: 12 }, (_, i) => `chip ${i + 1}`)

  // drag-list
  protected readonly dragRows_ = signal(['first', 'second', 'third', 'fourth'])

  // tooltip: disabled with a reason (plan 747) — the counter would go up if the blocked click ran.
  protected readonly disabledClicks_ = signal(0)

  protected countDisabledClick(): void {
    this.disabledClicks_.update((n) => n + 1)
  }

  /**
   * A top chip scrolls the page to its section and moves focus to the section's heading. It is not a link: with
   * the app's `<base href>` a `#id` link would leave the catalog.
   */
  protected jumpTo(id: string): void {
    const section = this.document_.getElementById(id)
    if (!section) return
    const view = this.document_.defaultView
    const reduced =
      !!view && typeof view.matchMedia === 'function' && view.matchMedia('(prefers-reduced-motion: reduce)').matches
    section.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
    section.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }

  protected onDrop(event: CdkDragDrop<string[]>): void {
    this.moveRow_(event.previousIndex, event.currentIndex)
  }

  protected onReorder(index: number, step: -1 | 1): void {
    this.moveRow_(index, index + step)
  }

  private moveRow_(from: number, to: number): void {
    if (from === to) return
    this.dragRows_.update((rows) => {
      const copy = [...rows]
      moveItemInArray(copy, from, to)
      return copy
    })
  }

  protected onText(event: Event): void {
    this.text_.set((event.target as HTMLInputElement).value)
  }

  protected toast(kind: 'success' | 'error' | 'warning'): void {
    if (kind === 'success') this.userMsg_.onSetSuccessMsg('recipes')
    else if (kind === 'error') this.userMsg_.onSetErrorMsg('recipes')
    else this.userMsg_.onSetWarningMsg('recipes')
  }

  protected toastUndo(): void {
    this.userMsg_.onSetSuccessMsgWithUndo('recipes', () => undefined)
  }
}
