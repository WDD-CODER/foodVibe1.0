import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core'
import { DatePipe } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { LoggingService } from '@services/logging.service'
import { PlatformAdminService, type OwnerLinkState } from '@services/platform-admin.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/**
 * ADR 0041: the one-time link that makes a person the owner of a prepared kitchen. It is shown here once, to copy
 * the app never sends it, and the server keeps only its hash.
 */
@Component({
  selector: 'app-owner-link-dialog',
  standalone: true,
  imports: [
    DatePipe,
    LucideAngularModule,
    TranslatePipe,
    ModalShellComponent,
    FormFieldComponent,
    LoaderComponent,
    DisabledWhyDirective
  ],
  templateUrl: './owner-link-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OwnerLinkDialogComponent implements OnInit {
  private readonly platformAdmin = inject(PlatformAdminService)
  private readonly translation = inject(TranslationService)
  private readonly userMsg = inject(UserMsgService)
  private readonly logging = inject(LoggingService)

  readonly businessId = input.required<string>()
  readonly kitchenName = input.required<string>()
  readonly closed = output<void>()

  protected readonly isLoading_ = signal(true)
  protected readonly isBusy_ = signal(false)
  protected readonly open_ = signal<OwnerLinkState | null>(null)
  protected readonly link_ = signal('')
  protected readonly errorKey_ = signal<string | null>(null)
  protected readonly isPending_ = computed(() => this.open_()?.status === 'pending')

  ngOnInit(): void {
    void this.run_(async () => this.open_.set(await this.platformAdmin.getOwnerLink(this.businessId()))).finally(() =>
      this.isLoading_.set(false)
    )
  }

  protected makeLink(): Promise<void> {
    return this.run_(async () => {
      const made = await this.platformAdmin.makeOwnerLink(this.businessId())
      this.link_.set(made.link)
      this.open_.set(made.open)
    })
  }

  protected cancelLink(): Promise<void> {
    return this.run_(async () => {
      await this.platformAdmin.cancelOwnerLink(this.businessId())
      this.link_.set('')
      this.open_.set(null)
      this.userMsg.onSetSuccessMsg(this.translation.translate('owner_link_canceled'))
    })
  }

  /** A refused copy leaves the text selected in the box, ready to copy by hand. */
  protected async copy(box: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link_())
      this.userMsg.onSetSuccessMsg(this.translation.translate('invite_link_copied'))
    } catch {
      box.select()
      this.errorKey_.set('owner_link_copy_by_hand')
    }
  }

  private async run_(action: () => Promise<void>): Promise<void> {
    if (this.isBusy_()) return
    this.isBusy_.set(true)
    this.errorKey_.set(null)
    try {
      await action()
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      // Only the status: the address and the answer of this call may hold the link.
      this.logging.error({
        event: 'platform.owner_link_failed',
        message: 'Owner link action failed',
        context: { status }
      })
      this.errorKey_.set(
        status === 404 || status === 409
          ? 'kitchen_already_taken'
          : status === 503
            ? 'owner_link_no_address'
            : 'server_error'
      )
    } finally {
      this.isBusy_.set(false)
    }
  }
}
