import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core'
import { DatePipe } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { TeamService, TeamMember, TeamInvite } from '../../services/team.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { validatePassword } from 'src/app/core/utils/auth-validation.util'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { TeamInviteModalComponent } from '../team-invite-modal/team-invite-modal.component'
import { TeamAddModalComponent } from '../team-add-modal/team-add-modal.component'

@Component({
  selector: 'app-team-tab',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    FormFieldComponent,
    TooltipDirective,
    TeamInviteModalComponent,
    TeamAddModalComponent
  ],
  templateUrl: './team-tab.component.html',
  styleUrl: './team-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamTabComponent implements OnInit {
  // 1. INJECTED
  private readonly teamService = inject(TeamService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly translation = inject(TranslationService)

  // 4. SIGNALS & CONSTANTS
  /** Plan 873: the invite and add-without-email popups (each does its own work and emits `closed`). */
  protected readonly isInviteOpen_ = signal(false)
  protected readonly isFormOpen_ = signal(false)
  readonly team_ = this.teamService.teamList_
  readonly invites_ = this.teamService.invites_
  /** Plan 801: the staff row whose new-password form is open (one at a time), its text, state and error. */
  protected readonly resetId_ = signal<string | null>(null)
  protected readonly resetPassword_ = signal('')
  protected readonly isResetSaving_ = signal(false)
  protected readonly resetErrorKey_ = signal<string | null>(null)

  // 5. COMPUTED
  readonly hasMembers_ = computed(() => this.team_().length > 0 || this.invites_().length > 0)

  ngOnInit(): void {
    void this.teamService.loadTeam()
    void this.teamService.loadInvites()
  }

  // 6. METHODS in CRDUL order
  async removeMember(member: TeamMember): Promise<void> {
    const confirmed = await this.confirmModal.open(this.translation.translate('team_remove_confirm'), {
      variant: 'danger',
      title: 'remove'
    })
    if (confirmed) await this.teamService.removeStaff(member._id)
  }

  /** Opens the new-password form of one staff row; any other row's form closes. */
  openReset(member: TeamMember): void {
    this.resetPassword_.set('')
    this.resetErrorKey_.set(null)
    this.resetId_.set(member._id)
  }

  closeReset(): void {
    this.resetId_.set(null)
    this.resetPassword_.set('')
    this.resetErrorKey_.set(null)
  }

  async saveReset(member: TeamMember): Promise<void> {
    if (this.isResetSaving_()) return
    const error = validatePassword(this.resetPassword_(), member.name, '')
    if (error) {
      this.resetErrorKey_.set(error)
      return
    }
    this.isResetSaving_.set(true)
    this.resetErrorKey_.set(null)
    const result = await this.teamService.resetStaffPassword(member._id, this.resetPassword_())
    this.isResetSaving_.set(false)
    if (!result.ok) {
      this.resetErrorKey_.set(result.errorKey ?? 'server_error')
      return
    }
    this.closeReset()
  }

  async resendInvite(invite: TeamInvite): Promise<void> {
    await this.teamService.resendInvite(invite._id)
  }

  protected readonly inviteLinks_ = this.teamService.links_

  async copyInviteLink(invite: TeamInvite): Promise<void> {
    await this.teamService.copyInviteLink(invite._id)
  }

  async cancelInvite(invite: TeamInvite): Promise<void> {
    const confirmed = await this.confirmModal.open(this.translation.translate('team_invite_cancel_confirm'), {
      variant: 'danger',
      saveLabel: 'team_invite_cancel'
    })
    if (confirmed) await this.teamService.cancelInvite(invite._id)
  }

  openInvite(): void {
    this.isInviteOpen_.set(true)
  }

  closeInvite(): void {
    this.isInviteOpen_.set(false)
  }

  openForm(): void {
    this.isFormOpen_.set(true)
  }

  closeForm(): void {
    this.isFormOpen_.set(false)
  }
}
