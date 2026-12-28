import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChildren
} from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { TranslationService } from '@services/translation.service'
import { dishComponentsOf, type DishComponent, type MenuDish } from '@models/menu-dish.model'
import type { Recipe } from '@models/recipe.model'
import type { Product } from '@models/product.model'
import { normalizeHebrew } from 'src/app/core/utils/recipe-match.util'
import { recipeUnitsOf } from 'src/app/core/utils/recipe-units.util'
import { readServerRefusal, saveRefusalMessage } from 'src/app/core/utils/server-refusal.util'
import { formatMoney, formatPct1 } from 'src/app/core/engine/rounding'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { SearchComboboxComponent, type SearchPick } from 'src/app/shared/search-combobox/search-combobox.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

const NAME_MAX = 120
const NOTE_MAX = 200
const NO_COURSE_VALUE = ''
/** The four choices on screen: two independent chips (recipe, product) and two exclusive single options. */
const SOURCE_CHIPS = ['recipe', 'product', 'typed', 'units'] as const

type ItemKind = DishComponent['kind']
type SourceChip = (typeof SOURCE_CHIPS)[number]
type CostMode = 'components' | 'typed' | 'units'

/** One added recipe or product in the draft. */
interface ItemRow {
  key: number
  kind: ItemKind
  id: string
  amount: number | null
  unit: string
}

/** Plan 725: add or edit one standing-menu dish — a centred popup, the cost sources, a live cost line. */
@Component({
  selector: 'app-menu-dish-dialog',
  standalone: true,
  imports: [
    TooltipDirective,
    DisabledWhyDirective,
    FormsModule,
    LucideAngularModule,
    NumberBoxDirective,
    TranslatePipe,
    ModalShellComponent,
    FormFieldComponent,
    CustomSelectComponent,
    SearchComboboxComponent
  ],
  templateUrl: './menu-dish-dialog.component.html',
  styleUrl: './menu-dish-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuDishDialogComponent {
  private readonly data = inject(MenuDishDataService)
  private readonly cost = inject(MenuDishCostService)
  private readonly kitchen = inject(KitchenStateService)
  private readonly metadata = inject(MetadataRegistryService)
  private readonly translation = inject(TranslationService)
  private readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  /** The dish being edited; null adds a new one. */
  readonly dish = input<MenuDish | null>(null)
  readonly closed = output<void>()

  protected readonly sources = SOURCE_CHIPS
  protected readonly kinds: readonly ItemKind[] = ['recipe', 'product']
  protected readonly nameMax = NAME_MAX
  protected readonly noteMax = NOTE_MAX

  protected readonly name_ = signal('')
  protected readonly course_ = signal(NO_COURSE_VALUE)
  protected readonly price_ = signal<number | null>(null)
  protected readonly mode_ = signal<CostMode>('components')
  protected readonly recipeOn_ = signal(true)
  protected readonly productOn_ = signal(false)
  protected readonly recipeRows_ = signal<ItemRow[]>([])
  protected readonly productRows_ = signal<ItemRow[]>([])
  /** The search boxes only add: what is typed in them is never part of the dish. */
  protected readonly queries_ = signal<Record<ItemKind, string>>({ recipe: '', product: '' })
  protected readonly opened_ = signal<Record<ItemKind, boolean>>({ recipe: false, product: false })
  protected readonly typedCost_ = signal<number | null>(null)
  protected readonly note_ = signal('')
  protected readonly touched_ = signal(false)
  protected readonly isBusy_ = signal(false)
  protected readonly serverError_ = signal<string | null>(null)

  private readonly searches_ = viewChildren<SearchComboboxComponent<Recipe | Product>>(SearchComboboxComponent)

  private initial_ = ''
  private nextKey_ = 0

  protected readonly searchOptions_ = computed<Record<ItemKind, readonly (Recipe | Product)[]>>(() => ({
    recipe: this.kitchen.recipes_(),
    product: this.kitchen.products_()
  }))
  protected readonly itemLabel = (item: Recipe | Product) => item.nameHebrew
  protected readonly itemKey = (item: Recipe | Product) => item._id

  protected readonly courseOptions_ = computed(() => [
    { value: NO_COURSE_VALUE, label: 'menu_dish_no_course' },
    ...this.metadata.courses_().map((c) => ({ value: c.key, label: c.key }))
  ])

  protected readonly rows_ = computed(() => [...this.recipeRows_(), ...this.productRows_()])

  /** Each row as the template shows it: its name, whether it is gone, and the units it can be measured in. */
  protected readonly rowViews_ = computed(() => {
    const view = (row: ItemRow) => {
      const { name, units } = this.itemOf_(row.kind, row.id)
      const offered = row.unit && !units.includes(row.unit) ? [...units, row.unit] : units
      return {
        row,
        name: name ?? row.id,
        gone: name === null,
        unitOptions: offered.map((u) => ({ value: u, label: u })),
        removeLabel: this.translation.translate('menu_dish_component_remove').replace('{{name}}', name ?? row.id)
      }
    }
    return { recipe: this.recipeRows_().map(view), product: this.productRows_().map(view) }
  })

  protected readonly nameError_ = computed<string | null>(() => {
    const name = this.name_().trim()
    if (!name) return this.touched_() ? 'field_required' : null
    const key = normalizeHebrew(name)
    const self = this.dish()?._id
    const taken = this.data
      .allDishes_()
      .some((d) => d.active !== false && !d.deletedAt && d._id !== self && normalizeHebrew(d.name) === key)
    return taken ? 'menu_dish_name_taken' : null
  })

  /** Why the dish cannot be saved yet (translated); null when it can. The server checks it all again. */
  protected readonly saveWhy_ = computed<string | null>(() => {
    const t = (key: string) => this.translation.translate(key)
    const required = (key: string) => `${t(key)}: ${t('field_required')}`
    if (!this.name_().trim()) return required('menu_dish_name')
    const nameError = this.nameError_()
    if (nameError) return t(nameError)
    const price = this.price_()
    if (price != null && price < 0) return `${t('menu_dish_price_with_vat')}: ${t('server_field_invalid')}`
    if (this.mode_() === 'typed') {
      const typed = this.typedCost_()
      return typed != null && typed >= 0 ? null : required('menu_dish_typed_cost')
    }
    if (this.mode_() === 'units') return null
    const rows = this.rows_()
    if (!rows.length) return t('menu_dish_components_empty')
    if (rows.some((r) => !((r.amount ?? 0) > 0))) return required('menu_dish_product_amount')
    if (rows.some((r) => r.kind === 'product' && !r.unit)) return required('menu_dish_product_unit')
    return null
  })

  protected readonly isValid_ = computed(() => !this.saveWhy_())

  protected readonly hasChanges_ = computed(() => this.snapshot_() !== this.initial_)

  /** What the row will show for the typed values. */
  protected readonly live_ = computed(() => {
    const draft = this.toDoc_()
    const foodPct = this.cost.foodCostPct(draft)
    return {
      net: this.cost.netPrice(draft),
      cost: this.cost.costOf(draft),
      left: this.cost.leftPerDish(draft),
      foodPct: foodPct == null ? null : formatPct1(foodPct),
      overTargetTip: this.cost.isOverTarget(draft) ? this.overTargetTip_(foodPct ?? 0) : ''
    }
  })

  constructor() {
    queueMicrotask(() => this.fill_())
  }

  private fill_(): void {
    const d = this.dish()
    if (d) {
      this.name_.set(d.name)
      this.course_.set(d.course ?? NO_COURSE_VALUE)
      this.price_.set(d.priceWithVat ?? null)
      this.mode_.set(d.costSource === 'typed' || d.costSource === 'units' ? d.costSource : 'components')
      const rows = dishComponentsOf(d).map((c) => this.newRow_(c.kind, c.id, c.amount, c.unit))
      const recipes = rows.filter((r) => r.kind === 'recipe')
      const products = rows.filter((r) => r.kind === 'product')
      this.recipeRows_.set(recipes)
      this.productRows_.set(products)
      this.recipeOn_.set(recipes.length > 0)
      this.productOn_.set(products.length > 0)
      this.typedCost_.set(d.typedCost ?? null)
      this.note_.set(d.note ?? '')
    }
    this.initial_ = this.snapshot_()
  }

  /** A recipe row with no unit (an old recipe dish) takes the recipe's own yield unit. */
  private newRow_(kind: ItemKind, id: string, amount: number, unit: string): ItemRow {
    const own = kind === 'recipe' && !unit ? (this.itemOf_(kind, id).units[0] ?? '') : unit
    return { key: ++this.nextKey_, kind, id, amount, unit: own }
  }

  /** The recipe's or product's name (null when it is gone) and the units it declares. */
  private itemOf_(kind: ItemKind, id: string): { name: string | null; units: string[] } {
    if (kind === 'recipe') {
      const recipe = this.kitchen.recipesById_().get(id)
      return recipe ? { name: recipe.nameHebrew, units: recipeUnitsOf(recipe) } : { name: null, units: [] }
    }
    const product = this.kitchen.productsById_().get(id)
    if (!product) return { name: null, units: [] }
    const symbols = [product.baseUnit, ...(product.purchaseOptions ?? []).map((o) => o.unitSymbol)]
    return { name: product.nameHebrew, units: [...new Set(symbols.filter(Boolean))] }
  }

  private snapshot_(): string {
    return JSON.stringify([
      this.name_(),
      this.course_(),
      this.price_(),
      this.mode_(),
      this.recipeOn_(),
      this.productOn_(),
      this.rows_().map((r) => [r.kind, r.id, r.amount, r.unit]),
      this.typedCost_(),
      this.note_()
    ])
  }

  /** The form as a dish: only the chosen source's fields are set. */
  private toDoc_(): MenuDish {
    const base = this.dish()
    const {
      recipeId: _r,
      productId: _p,
      productAmount: _a,
      productUnit: _u,
      typedCost: _t,
      components: _m,
      course: _c,
      priceWithVat: _v,
      note: _n,
      ...rest
    } = (base ?? {}) as MenuDish
    const mode = this.mode_()
    const doc = {
      ...rest,
      _id: base?._id ?? 'draft',
      name: this.name_().trim(),
      costSource: mode,
      active: base?.active ?? true,
      ...(this.course_() ? { course: this.course_() } : {}),
      ...(this.price_() != null ? { priceWithVat: this.price_()! } : {}),
      // A field left out keeps its stored value: an emptied note is sent as '', or it would come back.
      ...(this.note_().trim() || base?.note ? { note: this.note_().trim() } : {}),
      ...(mode === 'components'
        ? {
            // `unit || 'unit'`: only a deleted recipe of an old dish has no unit of its own.
            components: this.rows_().map((r) => ({
              kind: r.kind,
              id: r.id,
              amount: r.amount ?? 0,
              unit: r.unit || (r.kind === 'recipe' ? 'unit' : '')
            }))
          }
        : {}),
      ...(mode === 'typed' && this.typedCost_() != null ? { typedCost: this.typedCost_()! } : {})
    }
    return doc as MenuDish
  }

  protected money(n: number | null): string {
    return n == null ? '—' : formatMoney(n)
  }

  private overTargetTip_(pct: number): string {
    return this.translation
      .translate('menu_dish_over_target_hint')
      .replace('{{pct}}', formatPct1(pct))
      .replace('{{target}}', formatPct1(this.cost.foodTargetPct()))
  }

  protected sourceLabelKey(source: SourceChip): string {
    return 'menu_dish_source_' + source
  }

  protected hintText(source: SourceChip): string {
    return this.translation.translate('menu_dish_source_' + source + '_hint')
  }

  protected isChosen(source: SourceChip): boolean {
    if (source === 'typed' || source === 'units') return this.mode_() === source
    return this.mode_() === 'components' && this.isOn(source)
  }

  protected isOn(kind: ItemKind): boolean {
    return kind === 'recipe' ? this.recipeOn_() : this.productOn_()
  }

  /** What is on screen is what is saved: a hidden list loses its rows. */
  protected chooseSource(source: SourceChip): void {
    this.serverError_.set(null)
    if (source === 'typed' || source === 'units') {
      this.mode_.set(source)
      for (const kind of this.kinds) this.setOn_(kind, false)
      return
    }
    const turnOn = !this.isChosen(source)
    this.mode_.set('components')
    this.setOn_(source, turnOn)
  }

  private setOn_(kind: ItemKind, on: boolean): void {
    ;(kind === 'recipe' ? this.recipeOn_ : this.productOn_).set(on)
    if (!on) this.rowsOf_(kind).set([])
  }

  private rowsOf_(kind: ItemKind) {
    return kind === 'recipe' ? this.recipeRows_ : this.productRows_
  }

  protected setQuery(kind: ItemKind, query: string): void {
    this.queries_.update((q) => ({ ...q, [kind]: query }))
  }

  protected setOpened(kind: ItemKind, open: boolean): void {
    this.opened_.update((o) => ({ ...o, [kind]: open }))
  }

  /** The «+» button: opens that kind's list and puts the cursor in its search box. */
  protected openSearch(kind: ItemKind, event?: Event): void {
    event?.stopPropagation()
    this.setOpened(kind, true)
    this.searches_()
      .find((s) => s.inputId() === `menu-dish-add-${kind}`)
      ?.focus()
  }

  /** A pick adds a row; the first recipe also fills an empty name and an empty course. */
  protected onPicked(kind: ItemKind, pick: SearchPick<Recipe | Product>): void {
    const item = pick.option
    const unit = kind === 'recipe' ? '' : ((item as Product).baseUnit ?? '')
    const row = this.newRow_(kind, item._id, 1, unit)
    this.rowsOf_(kind).update((rows) => [...rows, row])
    this.setQuery(kind, '')
    this.setOpened(kind, false)
    this.serverError_.set(null)
    if (kind === 'recipe') {
      const recipe = item as Recipe
      if (!this.name_().trim()) this.name_.set(recipe.nameHebrew)
      if (!this.course_() && recipe.course) this.course_.set(recipe.course)
    }
    this.focusLater_(`#menu-dish-amount-${row.key}`)
  }

  /** Dropping a row drops its cost at once; the focus goes to the next row, else to the «+». */
  protected removeRow(row: ItemRow): void {
    const rows = this.rowsOf_(row.kind)
    const index = rows().findIndex((r) => r.key === row.key)
    rows.update((list) => list.filter((r) => r.key !== row.key))
    this.serverError_.set(null)
    const next = rows()[index]
    this.focusLater_(next ? `#menu-dish-amount-${next.key}` : `[data-testid="menu-dish-plus-${row.kind}"]`)
  }

  private focusLater_(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector
    })
  }

  protected setRowAmount(row: ItemRow, value: number | string | null): void {
    this.patchRow_(row, { amount: this.toNumber_(value) })
  }

  protected setRowUnit(row: ItemRow, unit: string): void {
    this.patchRow_(row, { unit })
  }

  private patchRow_(row: ItemRow, patch: Partial<ItemRow>): void {
    this.rowsOf_(row.kind).update((rows) => rows.map((r) => (r.key === row.key ? { ...r, ...patch } : r)))
  }

  protected setNumber(target: 'price' | 'typed', value: number | string | null): void {
    ;(target === 'price' ? this.price_ : this.typedCost_).set(this.toNumber_(value))
  }

  private toNumber_(value: number | string | null): number | null {
    const n = value === null || value === '' ? null : Number(value)
    return n != null && Number.isFinite(n) ? n : null
  }

  protected async save(): Promise<void> {
    this.touched_.set(true)
    if (!this.isValid_() || this.isBusy_()) return
    this.isBusy_.set(true)
    this.serverError_.set(null)
    try {
      const draft = this.toDoc_()
      // Plan 884: saving accepts the cost shown; without a full cost the earlier snapshot stays.
      const costSnapshot = this.cost.snapshotOf(draft)
      const doc = costSnapshot ? { ...draft, costSnapshot } : draft
      if (this.dish()) await this.data.updateDish(doc)
      else {
        const { _id: _drop, ...body } = doc
        await this.data.addDish(body)
      }
      this.closed.emit()
    } catch (err) {
      this.serverError_.set(this.errorText_(err))
    } finally {
      this.isBusy_.set(false)
    }
  }

  private errorText_(err: unknown): string {
    const refusal = readServerRefusal(err)
    if (refusal) return saveRefusalMessage(refusal, this.translation)
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: string; message?: string } | null
      if (err.status === 403 && body?.error === 'MODULE_OFF')
        return this.translation.translate('restaurant_menu_module_off')
      const message = body?.message ?? body?.error
      if (message) return message
    }
    return this.translation.translate('save_failed')
  }

  protected close(): void {
    if (!this.isBusy_()) this.closed.emit()
  }
}
