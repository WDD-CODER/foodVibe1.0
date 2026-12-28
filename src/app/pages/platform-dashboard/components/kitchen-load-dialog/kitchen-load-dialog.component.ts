import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { LucideAngularModule } from 'lucide-angular'
import type { KitchenPack } from '@schemas/kitchen-pack.schema'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { LoggingService } from '@services/logging.service'
import { PlatformAdminService, type LoadedKitchen } from '@services/platform-admin.service'
import { TranslationService } from '@services/translation.service'
import { fillAuthMessage } from 'src/app/core/utils/auth-messages.util'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { readKitchenPack, type PackMessage } from './kitchen-pack-file.util'

/** More problems than this are counted, not listed. */
const MAX_LISTED_ISSUES = 5

const SERVER_ERROR_KEYS: Record<string, string> = {
  KITCHEN_FILE_LOADED: 'kitchen_load_err_same_file',
  KITCHEN_NAME_LOADED: 'kitchen_load_err_same_name',
  KITCHEN_FILE_INVALID: 'kitchen_load_err_invalid'
}

/** ADR 0041: the platform admin picks a kitchen file, sees what is in it, and loads it as one new account. */
@Component({
  selector: 'app-kitchen-load-dialog',
  standalone: true,
  imports: [LucideAngularModule, TranslatePipe, ModalShellComponent, DisabledWhyDirective],
  templateUrl: './kitchen-load-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class KitchenLoadDialogComponent {
  private readonly platformAdmin = inject(PlatformAdminService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)

  readonly closed = output<void>()
  /** The admin asked to go into the account that was just made. */
  readonly opened = output<string>()

  protected readonly fileName_ = signal('')
  protected readonly pack_ = signal<KitchenPack | null>(null)
  protected readonly errorText_ = signal('')
  protected readonly issueTexts_ = signal<string[]>([])
  protected readonly isSaving_ = signal(false)
  protected readonly made_ = signal<LoadedKitchen | null>(null)

  protected readonly shownIssues_ = computed(() => this.issueTexts_().slice(0, MAX_LISTED_ISSUES))
  protected readonly moreIssues_ = computed(() => {
    const more = this.issueTexts_().length - MAX_LISTED_ISSUES
    return more > 0 ? this.text_({ key: 'kitchen_load_more_issues', params: { count: String(more) } }) : ''
  })
  protected readonly unpriced_ = computed(
    () => this.pack_()?.dishes.filter((dish) => dish.priceWithVat === undefined).length ?? 0
  )
  protected readonly unpricedText_ = computed(() =>
    this.unpriced_() ? this.text_({ key: 'kitchen_load_unpriced', params: { count: String(this.unpriced_()) } }) : ''
  )
  protected readonly loadWhy_ = computed(() => {
    if (this.isSaving_()) return this.translation.translate('why_busy')
    return this.pack_() ? null : this.translation.translate('why_kitchen_file_first')
  })
  protected readonly doneText_ = computed(() => {
    const made = this.made_()
    if (!made) return ''
    return this.text_({
      key: 'kitchen_load_done',
      params: { name: made.name, dishes: String(made.dishes), products: String(made.products) }
    })
  })

  protected async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    // The same file can be chosen again after it was corrected.
    input.value = ''
    if (!file) return
    this.fileName_.set(file.name)
    this.pack_.set(null)
    this.showError_(null)
    const result = await readKitchenPack(file)
    if (result.ok) this.pack_.set(result.pack)
    else this.showError_(result.error, result.issues)
  }

  protected async load(): Promise<void> {
    const pack = this.pack_()
    if (!pack || this.isSaving_()) return
    this.isSaving_.set(true)
    this.showError_(null)
    try {
      this.made_.set(await this.platformAdmin.loadKitchen(pack))
    } catch (err) {
      this.onLoadFailed_(err)
    } finally {
      this.isSaving_.set(false)
    }
  }

  private onLoadFailed_(err: unknown): void {
    const status = err instanceof HttpErrorResponse ? err.status : 0
    const body = (err instanceof HttpErrorResponse ? err.error : null) as { error?: string; kitchen?: string } | null
    this.logging.error({
      event: 'platform.kitchen_load_failed',
      message: 'Loading a kitchen file failed',
      context: { status, code: body?.error }
    })
    const key = SERVER_ERROR_KEYS[body?.error ?? ''] ?? 'kitchen_load_err_failed'
    this.showError_({ key, params: { name: body?.kitchen ?? '' } })
  }

  private showError_(error: PackMessage | null, issues: PackMessage[] = []): void {
    this.errorText_.set(error ? this.text_(error) : '')
    this.issueTexts_.set(issues.map((issue) => this.text_(issue)))
  }

  private text_(message: PackMessage): string {
    return fillAuthMessage(this.translation.translate(message.key), message.params ?? {})
  }
}
