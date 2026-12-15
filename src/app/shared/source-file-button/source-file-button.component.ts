import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PermissionService } from '@services/permission.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TooltipDirective } from '../tooltip/tooltip.directive'

/**
 * Plan 885: «קובץ המקור» - opens the file the thing on screen was made from. Renders nothing without a `fileId`, or for
 * a viewer who may not open it (a money file is never shown as a disabled button). The server decides either way.
 */
@Component({
  selector: 'app-source-file-button',
  standalone: true,
  imports: [LucideAngularModule, TranslatePipe, TooltipDirective],
  templateUrl: './source-file-button.component.html',
  styleUrl: './source-file-button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SourceFileButtonComponent {
  private readonly files_ = inject(SourceFileService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  readonly fileId = input<string | null | undefined>(null)
  /** For the tooltip; asked from the server when not given. */
  readonly name = input<string>('')
  /** The file is surely a money file (price list, suppliers, clients, sales, invoice). */
  readonly money = input(false)

  private readonly info_ = signal<{ fileId: string; openable: boolean; name?: string } | null>(null)
  private readonly canMoney_ = computed(() => this.permission_.can('editMoney', { type: 'products' }))

  protected readonly visible_ = computed(() => {
    const id = this.fileId()
    if (!id) return false
    if (this.canMoney_()) return true
    const info = this.info_()
    return !this.money() && info?.fileId === id && info.openable
  })
  protected readonly tooltip_ = computed(() => {
    const info = this.info_()
    return this.name() || (info && info.fileId === this.fileId() ? (info.name ?? '') : '') || null
  })

  constructor() {
    effect(() => {
      const id = this.fileId()
      if (!id || (this.money() && !this.canMoney_())) return
      untracked(() => void this.loadInfo_(id))
    })
  }

  protected async open(event: Event): Promise<void> {
    // The button often sits in a clickable row.
    event.stopPropagation()
    const id = this.fileId()
    if (!id) return
    // window.open runs synchronously inside `open`, before its first await.
    const result = await this.files_.open(id)
    if (result === 'opened') return
    const key = result === 'off' ? 'source_file_store_off' : 'invoice_file_open_failed'
    this.userMsg_.onSetErrorMsg(this.translation_.translate(key))
  }

  private async loadInfo_(fileId: string): Promise<void> {
    const info = await this.files_.info(fileId)
    this.info_.set({ fileId, ...info })
  }
}
