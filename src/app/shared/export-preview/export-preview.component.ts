import { ScrollIndicatorsDirective } from 'src/app/core/directives/scroll-indicators.directive'
import { Component, input, output, effect, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core'
import { CommonModule } from '@angular/common'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { PartialCostBadgeComponent } from '../partial-cost-badge/partial-cost-badge.component'
import type { ExportPayload } from '../../core/utils/export.util'

const BODY_PRINT_CLASS = 'export-preview-visible'

@Component({
  selector: 'app-export-preview',
  host: { '(document:keydown.escape)': 'onEscape()' },
  standalone: true,
  imports: [ScrollIndicatorsDirective, CommonModule, LucideAngularModule, TranslatePipe, PartialCostBadgeComponent],
  templateUrl: './export-preview.component.html',
  styleUrl: './export-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ExportPreviewComponent {
  /** When set, the preview is visible. */
  readonly payload = input<ExportPayload | null>(null)

  readonly exportClick = output<void>()
  readonly printClick = output<void>()
  readonly close = output<void>()

  constructor() {
    // The host is destroyed (not just emptied) when the preview closes: never leave the print class behind.
    inject(DestroyRef).onDestroy(() => document.body.classList.remove(BODY_PRINT_CLASS))
    effect(() => {
      const hasPayload = !!this.payload()
      if (hasPayload) {
        document.body.classList.add(BODY_PRINT_CLASS)
      } else {
        document.body.classList.remove(BODY_PRINT_CLASS)
      }
    })
  }

  onEscape(): void {
    if (this.payload()) this.close.emit()
  }

  onOverlayClick(): void {
    this.close.emit()
  }

  onExport(): void {
    this.exportClick.emit()
  }

  onPrint(): void {
    this.printClick.emit()
  }

  onClose(): void {
    this.close.emit()
  }
}
