import { ScrollIndicatorsDirective } from 'src/app/core/directives/scroll-indicators.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'

export type ExportSheetKind = 'view' | 'export' | 'run'

export interface ExportSheetItem {
  id: string
  /** Dictionary key of the row label; empty or missing → the row has only buttons. */
  labelKey?: string
  view: boolean
  export: boolean
  /** A reason (already translated) → the row's buttons are blocked and show it. */
  disabledWhy?: string
}

export interface ExportSheetGroup {
  titleKey: string
  icon: string
  items: ExportSheetItem[]
}

/** A single wide action under the groups (print, supplier orders). Emitted as kind `run`. */
export interface ExportSheetWide {
  id: string
  labelKey: string
  icon: string
  disabledWhy?: string
}

export interface ExportSheetAction {
  id: string
  kind: ExportSheetKind
}

/**
 * The centred export popup (plans 344, 897): groups of rows with «תצוגה» / «ייצוא» buttons and optional wide actions.
 * Always in the DOM, `inert` while closed. A backdrop tap or Escape closes it; picking an action emits `close` first,
 * then `action`, so the page runs it with the popup already gone.
 */
@Component({
  selector: 'app-export-sheet',
  host: { '(document:keydown.escape)': 'onEscape()' },
  standalone: true,
  imports: [ScrollIndicatorsDirective, DisabledWhyDirective, LucideAngularModule, TranslatePipe],
  templateUrl: './export-sheet.component.html',
  styleUrl: './export-sheet.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ExportSheetComponent {
  readonly open = input(false)
  readonly titleKey = input('menu_toolbar_open')
  readonly groups = input<readonly ExportSheetGroup[]>([])
  readonly wide = input<readonly ExportSheetWide[]>([])

  readonly close = output<void>()
  readonly action = output<ExportSheetAction>()

  protected onEscape(): void {
    if (this.open()) this.close.emit()
  }

  protected pick(id: string, kind: ExportSheetKind): void {
    this.close.emit()
    this.action.emit({ id, kind })
  }
}
