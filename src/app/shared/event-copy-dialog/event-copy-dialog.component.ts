import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ClientPickerComponent } from 'src/app/shared/client-picker/client-picker.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import type { Client } from '@models/client.model'
import type { EventTemplate } from '@models/event-template.model'
import type { MenuEvent } from '@models/menu-event.model'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { EventTemplateDataService } from '@services/event-template-data.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { buildEventFromTemplate, buildTemplateFromEvent, type ClientChoice } from 'src/app/core/utils/event-copy.util'

export type EventCopyMode = 'duplicate' | 'save_template' | 'from_template'
type ClientMode = 'same' | 'other' | 'none'

const NAME_MAX = 200
const TITLE_KEY: Record<EventCopyMode, string> = {
  duplicate: 'event_duplicate',
  save_template: 'event_save_as_template',
  from_template: 'event_from_template_title'
}

/**
 * Plan 832: one popup, three modes. `duplicate` copies an event clean (asks which client), `save_template` stores the
 * menu of an event as a template, `from_template` starts a new event from a template. A failed save keeps the popup
 * open with what was typed.
 */
@Component({
  selector: 'app-event-copy-dialog',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    ModalShellComponent,
    ClientPickerComponent,
    CustomSelectComponent,
    DateFieldComponent,
    EmptyStateComponent,
    LoaderComponent,
    DisabledWhyDirective
  ],
  templateUrl: './event-copy-dialog.component.html',
  styleUrl: './event-copy-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventCopyDialogComponent implements OnInit {
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly picker_ = viewChild(ClientPickerComponent)
  private readonly eventData = inject(MenuEventDataService)
  private readonly templateData = inject(EventTemplateDataService)
  private readonly confirm = inject(ConfirmModalService)
  private readonly permission = inject(PermissionService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)

  readonly mode = input.required<EventCopyMode>()
  /** The event to duplicate or save as a template (not used by `from_template`). */
  readonly source = input<MenuEvent | null>(null)

  /** The new event (`duplicate`, `from_template`) or the saved template (`save_template`). */
  readonly done = output<MenuEvent | EventTemplate>()
  readonly cancelled = output<void>()

  protected readonly nameMax = NAME_MAX
  protected readonly isOwner_ = this.permission.isOwner_
  protected readonly loadState_ = this.templateData.loadState_
  protected readonly templates_ = this.templateData.allTemplates_

  /** `undefined` until the user edits: the default name shows first. */
  private readonly typedName_ = signal<string | undefined>(undefined)
  private readonly pickedMode_ = signal<ClientMode | null>(null)
  protected readonly pickedClient_ = signal<Client | null>(null)
  protected readonly templateId_ = signal('')
  protected readonly date_ = signal('')
  protected readonly dateInvalid_ = signal(false)
  protected readonly adding_ = signal(false)
  protected readonly isSaving_ = signal(false)
  protected readonly isDeleting_ = signal(false)
  /** A save or a delete is running: the action buttons are off until it ends. */
  protected readonly isBusy_ = computed(() => this.isSaving_() || this.isDeleting_())
  /** The reason the action buttons are off while a save or delete runs ("שומר..."), else null. */
  protected readonly busyWhy_ = computed(() => (this.isBusy_() ? this.translation.translate('saving') : null))

  protected readonly titleKey_ = computed(() => (this.adding_() ? 'client_new' : TITLE_KEY[this.mode()]))
  protected readonly hasSourceClient_ = computed(() => !!this.source()?.clientId)
  protected readonly clientMode_ = computed<ClientMode>(
    () => this.pickedMode_() ?? (this.hasSourceClient_() ? 'same' : 'none')
  )
  protected readonly selectedTemplate_ = computed(
    () => this.templates_().find((t) => t._id === this.templateId_()) ?? null
  )
  protected readonly templateOptions_ = computed(() => this.templates_().map((t) => ({ value: t._id, label: t.name })))

  /** The name field: what was typed, else the event name (copy suffix on a duplicate) or the picked template's name. */
  protected readonly name_ = computed(() => {
    const typed = this.typedName_()
    if (typed !== undefined) return typed
    switch (this.mode()) {
      case 'duplicate':
        return `${this.source()?.name ?? ''} (${this.translation.translate('event_copy_suffix')})`.slice(0, NAME_MAX)
      case 'save_template':
        return this.source()?.name ?? ''
      default:
        return this.selectedTemplate_()?.name ?? ''
    }
  })

  /** Why the save button is blocked, or null when it can be pressed. */
  protected readonly blockedWhy_ = computed<string | null>(() => {
    const mode = this.mode()
    if (mode === 'from_template' && !this.selectedTemplate_()) return this.translation.translate('event_template_pick')
    if (mode === 'save_template' && !this.name_().trim()) return this.translation.translate('event_template_name')
    if (mode === 'duplicate' && this.clientMode_() === 'other' && !this.pickedClient_())
      return this.translation.translate('client_required')
    if (this.dateInvalid_()) return this.translation.translate('date_filter')
    return null
  })

  protected readonly hasChanges_ = computed(
    () =>
      this.typedName_() !== undefined ||
      this.pickedMode_() !== null ||
      !!this.pickedClient_() ||
      !!this.date_() ||
      this.dateInvalid_()
  )

  constructor() {
    afterNextRender(() => this.host_.nativeElement.querySelector<HTMLInputElement>('#event-copy-name')?.focus())
  }

  ngOnInit(): void {
    if (this.mode() === 'from_template') void this.templateData.ensureLoaded()
  }

  protected onRetry(): void {
    void this.templateData.retryLoad()
  }

  protected setClientMode(mode: ClientMode): void {
    this.pickedMode_.set(mode)
  }

  protected setTemplate(id: string): void {
    this.templateId_.set(id)
    // A new template shows its own name again unless the user typed one.
  }

  /** Escape, the backdrop or the shell's close button: one step back, and only the last step closes the dialog. */
  protected onDismissed(): void {
    if (this.picker_()?.back()) return
    this.cancelled.emit()
  }

  protected async onDeleteTemplate(): Promise<void> {
    const template = this.selectedTemplate_()
    if (!template || this.isBusy_()) return
    const ok = await this.confirm.open('event_template_delete', { saveLabel: 'delete', variant: 'danger' })
    if (!ok) return
    this.isDeleting_.set(true)
    try {
      await this.templateData.deleteTemplate(template._id)
      this.templateId_.set('')
      this.userMsg.onSetSuccessMsg(this.translation.translate('event_template_deleted'))
    } catch (err) {
      this.onFailed(err)
    } finally {
      this.isDeleting_.set(false)
    }
  }

  protected async onSave(): Promise<void> {
    if (this.blockedWhy_() || this.isBusy_()) return
    this.isSaving_.set(true)
    try {
      switch (this.mode()) {
        case 'duplicate':
          this.done.emit(await this.duplicate())
          break
        case 'save_template':
          this.done.emit(await this.saveTemplate())
          break
        default:
          this.done.emit(await this.fromTemplate())
      }
    } catch (err) {
      this.onFailed(err)
    } finally {
      this.isSaving_.set(false)
    }
  }

  private async duplicate(): Promise<MenuEvent> {
    const source = this.source()
    if (!source) throw new Error('no source event')
    const mode = this.clientMode_()
    const choice: ClientChoice = mode === 'same' ? 'same' : mode === 'other' ? this.pickedClient_() : null
    return this.eventData.duplicateMenuEvent(
      source._id,
      choice,
      this.translation.translate('event_copy_suffix'),
      this.name_().trim() || undefined
    )
  }

  private async saveTemplate(): Promise<EventTemplate> {
    const source = this.source()
    if (!source) throw new Error('no source event')
    const saved = await this.templateData.addTemplate(buildTemplateFromEvent(source, this.name_()))
    this.userMsg.onSetSuccessMsg(this.translation.translate('event_template_saved'))
    return saved
  }

  private async fromTemplate(): Promise<MenuEvent> {
    const template = this.selectedTemplate_()
    if (!template) throw new Error('no template')
    return this.eventData.addMenuEvent(
      buildEventFromTemplate(template, {
        name: this.name_(),
        client: this.pickedClient_(),
        date: this.date_() || undefined
      })
    )
  }

  private onFailed(err: unknown): void {
    // A 403 already got the "no permission" toast from the interceptor.
    if ((err as { status?: number }).status !== 403)
      this.userMsg.onSetErrorMsg(this.translation.translate('event_copy_failed'))
  }

  protected onName(value: string): void {
    this.typedName_.set(value)
  }
}
