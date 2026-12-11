import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import {
  ExportSheetComponent,
  type ExportSheetAction,
  type ExportSheetGroup,
  type ExportSheetWide
} from 'src/app/shared/export-sheet/export-sheet.component'

export type ChecklistMode = 'by_dish' | 'by_category' | 'by_station' | 'by_supplier'

const CHECKLIST_MODES: readonly { mode: ChecklistMode; labelKey: string }[] = [
  { mode: 'by_dish', labelKey: 'export_checklist_by_dish' },
  { mode: 'by_category', labelKey: 'export_checklist_by_category' },
  { mode: 'by_station', labelKey: 'export_checklist_by_station' },
  { mode: 'by_supplier', labelKey: 'prep_sheets_by_supplier' }
]

/**
 * "צ'קליסט והדפסות" (plans 344, 897) — the menu builder's options (prep sheets, shopping list, all-in-one, supplier
 * orders, print) inside the shared `app-export-sheet`. Same inputs and outputs as before: picking an option emits
 * `close` first (done by the shared sheet), then the matching output.
 */
@Component({
  selector: 'app-menu-export-sheet',
  standalone: true,
  imports: [ExportSheetComponent],
  template: `<app-export-sheet
    titleKey="menu_toolbar_open"
    [open]="open()"
    [groups]="groups"
    [wide]="wide"
    (close)="close.emit()"
    (action)="onAction($event)"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuExportSheetComponent {
  readonly open = input(false)

  readonly close = output<void>()
  readonly viewChecklist = output<ChecklistMode>()
  readonly exportChecklist = output<Exclude<ChecklistMode, 'by_supplier'>>()
  readonly viewShoppingList = output<void>()
  readonly exportShoppingList = output<void>()
  readonly viewAll = output<void>()
  readonly exportAll = output<void>()
  readonly print = output<void>()
  readonly openSupplierOrders = output<void>()

  protected readonly groups: ExportSheetGroup[] = [
    {
      titleKey: 'prep_sheets',
      icon: 'clipboard-list',
      items: CHECKLIST_MODES.map((m) => ({
        id: `checklist:${m.mode}`,
        labelKey: m.labelKey,
        view: true,
        export: m.mode !== 'by_supplier'
      }))
    },
    { titleKey: 'toolbar_shopping', icon: 'shopping-cart', items: [{ id: 'shopping', view: true, export: true }] },
    { titleKey: 'toolbar_all', icon: 'package', items: [{ id: 'all', view: true, export: true }] }
  ]

  protected readonly wide: ExportSheetWide[] = [
    { id: 'orders', labelKey: 'supplier_orders', icon: 'truck' },
    { id: 'print', labelKey: 'menu_print', icon: 'printer' }
  ]

  protected onAction(a: ExportSheetAction): void {
    if (a.id.startsWith('checklist:')) {
      const mode = a.id.slice('checklist:'.length) as ChecklistMode
      if (a.kind === 'view') this.viewChecklist.emit(mode)
      else if (mode !== 'by_supplier') this.exportChecklist.emit(mode)
    } else if (a.id === 'shopping') {
      if (a.kind === 'view') this.viewShoppingList.emit()
      else this.exportShoppingList.emit()
    } else if (a.id === 'all') {
      if (a.kind === 'view') this.viewAll.emit()
      else this.exportAll.emit()
    } else if (a.id === 'orders') this.openSupplierOrders.emit()
    else if (a.id === 'print') this.print.emit()
  }
}
