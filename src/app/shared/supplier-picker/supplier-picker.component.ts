import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { ClickOutSideDirective } from '@directives/click-out-side'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { cheapestSupplier, chooseSupplier } from 'src/app/core/engine/supplier-choice'
import { formatMoney } from 'src/app/core/engine/rounding'
import { supplierUnitOf } from 'src/app/core/utils/supplier-unit.util'
import { placeInViewport, type PlacementAnchor, type PlacementResult } from 'src/app/core/utils/viewport-placement.util'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import type { Product } from '@models/product.model'

export interface SupplierPickerRow {
  supplierId: string
  name: string
  price: number
  cheapest: boolean
  checked: boolean
  /** Plan 889: the supplier's own purchase unit and its amount («שק · 25 ק"ג»); '' when it sells in the base unit. */
  unitText: string
}

/**
 * Plan 536: a truck button on a line whose product has 2+ priced suppliers. The popover lists them (name, price per
 * base unit); picking one emits its id, «הזול ביותר (אוטומטי)» emits null. The parent stores the choice.
 * Staff see the current supplier but cannot change it (`canEdit` false). The list is `position: fixed` and placed
 * inside the viewport, so a scrolling table never hides it.
 */
@Component({
  selector: 'app-supplier-picker',
  standalone: true,
  imports: [
    LucideAngularModule,
    ClickOutSideDirective,
    TranslatePipe,
    DisabledWhyDirective,
    TooltipDirective,
    ScrollAreaComponent
  ],
  templateUrl: './supplier-picker.component.html',
  styleUrl: './supplier-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupplierPickerComponent {
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly translation_ = inject(TranslationService)
  private readonly injector_ = inject(Injector)

  readonly product = input<Product | null>(null)
  /** The line's chosen supplier id; null = automatic (cheapest). */
  readonly value = input<string | null>(null)
  readonly canEdit = input(false)
  /** The base-unit quantity to buy, when known: «cheapest» is then what it really costs in whole packs. */
  readonly qty = input(0)
  /** Plan 815: false hides the automatic (average) row, so only real suppliers with their prices are listed. */
  readonly showAuto = input(true)
  /** Why the supplier cannot be changed (translated); with it the rows stay reachable and say it. */
  readonly disabledWhy = input<string | null>(null)
  /** Plan 819: true shows only «בחירת ספק» as the button tooltip (the supplier orders popup). */
  readonly plainTitle = input(false)
  /** The picked supplier id, or null for «cheapest (automatic)». */
  readonly picked = output<string | null>()

  protected readonly open_ = signal(false)
  private readonly btnRef_ = viewChild<ElementRef<HTMLButtonElement>>('btn')
  private readonly listRef_ = viewChild<ElementRef<HTMLElement>>('list')
  private readonly scrollRef_ = viewChild('scroll', { read: ElementRef<HTMLElement> })
  private readonly boxRef_ = viewChild<ElementRef<HTMLElement>>('box')
  protected readonly dir_ = document.documentElement.dir || 'rtl'

  /** True when `value` names a supplier that still has a positive price on the product. */
  private readonly hasValidChoice_ = computed(() => {
    const p = this.product()
    const v = this.value()
    return !!v && (p?.sources ?? []).some((s) => s.supplierId === v && s.price > 0)
  })

  protected readonly auto_ = computed(() => !this.hasValidChoice_())

  protected readonly rows_ = computed<SupplierPickerRow[]>(() => {
    const p = this.product()
    if (!p) return []
    const cheapest = cheapestSupplier(p, { qty: this.qty() })?.supplierId
    const byId = this.kitchenState_.suppliersById_()
    const seen = new Set<string>()
    const rows: SupplierPickerRow[] = []
    for (const s of p.sources ?? []) {
      if (!s.supplierId || !(s.price > 0) || seen.has(s.supplierId)) continue
      seen.add(s.supplierId)
      rows.push({
        supplierId: s.supplierId,
        name: byId.get(s.supplierId)?.nameHebrew ?? s.supplierId,
        price: s.price,
        cheapest: s.supplierId === cheapest,
        checked: this.hasValidChoice_() && s.supplierId === this.value(),
        unitText: this.unitTextOf_(p, s.supplierId)
      })
    }
    return rows.sort((a, b) => a.price - b.price)
  })

  protected readonly visible_ = computed(() => this.rows_().length >= 2)

  /** The average price per base unit the «automatic» row stands for (plan 811), or null without a price. */
  protected readonly averagePrice_ = computed(() => {
    const p = this.product()
    return p ? chooseSupplier(p, null).pricePerBaseUnit : null
  })

  /** The supplier the cost uses now (tooltip). */
  protected readonly title_ = computed(() => {
    if (this.plainTitle()) return this.translation_.translate('pick_supplier')
    const p = this.product()
    const id = p ? chooseSupplier(p, this.value()).supplierId : null
    const name = id ? (this.kitchenState_.suppliersById_().get(id)?.nameHebrew ?? '') : ''
    const unit = p && id && name ? this.unitTextOf_(p, id) : ''
    const shown = (unit ? `${name} (${unit})` : name) || this.translation_.translate('supplier_cheapest_auto')
    return `${this.translation_.translate('pick_supplier')}: ${shown}`
  })

  /** Plan 889: «{{unit}} · {{amount}} {{base}}» for the supplier's own purchase unit, '' when it has none. */
  private unitTextOf_(product: Product, supplierId: string): string {
    const option = supplierUnitOf(product, supplierId)
    if (!option) return ''
    return this.translation_
      .translate('supplier_picker_unit')
      .replace('{{unit}}', this.translation_.translate(option.unitSymbol))
      .replace('{{amount}}', String(option.conversionRate))
      .replace('{{base}}', this.translation_.translate(option.uom || product.baseUnit || 'gram'))
  }

  constructor() {
    // Plan 811, like the nutrition box: a resize re-places the list beside its button; a page scroll closes it
    // (scrolling inside the list itself does not).
    effect((onCleanup) => {
      if (!this.open_()) return
      const replace = (): void => this.place_()
      const onScroll = (event: Event): void => {
        const box = this.boxRef_()?.nativeElement
        if (event.target instanceof Node && box?.contains(event.target)) return
        this.close()
      }
      window.addEventListener('resize', replace)
      window.addEventListener('scroll', onScroll, true)
      onCleanup(() => {
        window.removeEventListener('resize', replace)
        window.removeEventListener('scroll', onScroll, true)
      })
    })
  }

  /** Where the list goes so it stays fully inside the viewport (above the button when it fits, else below). */
  placement(
    anchor: PlacementAnchor,
    panel: { width: number; height: number },
    viewport: { width: number; height: number }
  ): PlacementResult {
    return placeInViewport({ anchor, panel, viewport, prefer: 'above' })
  }

  protected toggle(): void {
    if (this.open_()) {
      this.close()
      return
    }
    this.open_.set(true)
    afterNextRender(
      () => {
        try {
          this.boxRef_()?.nativeElement.showPopover()
        } catch {
          // No popover support: the fixed box still shows, just not in the top layer.
        }
        this.place_()
        this.focusRow_(0, true)
        // Measure again once the box has painted (a late font or the scroll area may change its size), as nutrition-badge does.
        requestAnimationFrame(() => {
          if (this.open_()) this.place_()
        })
      },
      { injector: this.injector_ }
    )
  }

  protected close(): void {
    this.open_.set(false)
  }

  protected pick(id: string | null): void {
    if (this.canEdit()) this.picked.emit(id)
    this.close()
    this.btnRef_()?.nativeElement.focus()
  }

  protected onKeydown(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      if (!this.open_()) return
      ev.stopPropagation()
      ev.preventDefault()
      this.close()
      this.btnRef_()?.nativeElement.focus()
    } else if (this.open_() && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
      ev.preventDefault()
      this.focusRow_(ev.key === 'ArrowDown' ? 1 : -1, false)
    } else if (ev.key === 'Tab') {
      this.close()
    }
  }

  private rowEls_(): HTMLButtonElement[] {
    const list = this.listRef_()?.nativeElement
    return Array.from(list?.querySelectorAll<HTMLButtonElement>('.supplier-picker__row') ?? [])
  }

  /** `absolute` true: focus the checked row (or the first); else move by `step` from the focused row. */
  private focusRow_(step: number, absolute: boolean): void {
    const rows = this.rowEls_()
    if (!rows.length) return
    if (absolute) {
      const checked = rows.findIndex((r) => r.getAttribute('aria-selected') === 'true')
      // preventScroll: the list is placed in the viewport; a focus scroll would close it (the scroll listener above).
      rows[Math.max(0, checked)].focus({ preventScroll: true })
      return
    }
    const at = rows.indexOf(document.activeElement as HTMLButtonElement)
    rows[(at + step + rows.length) % rows.length].focus({ preventScroll: true })
  }

  /** Measure the rendered list, then fix it inside the viewport. */
  private place_(): void {
    const box = this.boxRef_()?.nativeElement
    const list = this.scrollRef_()?.nativeElement
    const btn = this.btnRef_()?.nativeElement
    if (!box || !list || !btn) return
    list.style.maxBlockSize = ''
    box.style.top = '0px'
    box.style.left = '0px'
    const { width, height } = box.getBoundingClientRect()
    const placed = this.placement(
      btn.getBoundingClientRect(),
      { width, height },
      { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
    )
    // The box's own padding and border (about 10px) stay outside the scrolling list.
    list.style.maxBlockSize = placed.maxHeight === null ? '' : `${Math.max(40, placed.maxHeight - 10)}px`
    box.style.top = `${placed.top}px`
    box.style.left = `${placed.left}px`
    const arrowX = Math.max(10, Math.min(width - 10, placed.anchorCenterX - placed.left))
    box.style.setProperty('--tip-arrow-x', `${arrowX}px`)
    box.classList.toggle('c-tooltip--below', placed.below)
  }

  protected money(n: number): string {
    return formatMoney(n)
  }
}
