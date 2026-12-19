import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import { LoggingService } from '@services/logging.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { hashPassword } from '../../../core/utils/auth-crypto'

/** One row of the owner's team list (`GET` on `API.business('team')`). */
export interface TeamMember {
  _id: string
  name: string
  /** Plan 948: the person's real name, when the owner or the person typed one. */
  displayName?: string
  businessRole: 'owner' | 'staff'
  createdAt: number | null
  /** Latest active day from the usage record (plan 430); null until then. */
  lastActiveAt: number | null
}

/** One open invitation (plan 791): pending, or expired when `expiresAt` is past. */
export interface TeamInvite {
  _id: string
  email: string
  createdAt: number
  expiresAt: number
  lastSentAt: number | null
  status: 'pending' | 'expired'
}

/** The answer of the invite calls: ok, or the dictionary key to show. */
export type InviteResult = { ok: true } | { ok: false; errorKey: string }

/** Why adding a team member failed, as a dictionary key the Team tab shows. */
export type AddStaffResult = { ok: true } | { ok: false; errorKey: string }

const TEAM_URL = `${environment.apiUrl}${API.business('team')}`
const INVITES_URL = `${TEAM_URL}/invites`

/**
 * The owner's team: list, add, remove (plan 428). Lives with the lazy settings page so the initial bundle
 * does not carry it; `BusinessService` keeps the business itself.
 */
@Injectable({ providedIn: 'root' })
export class TeamService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)

  private readonly team_ = signal<TeamMember[]>([])
  /** The owner and the active staff of the business; filled by `loadTeam()`. */
  readonly teamList_ = this.team_.asReadonly()

  private readonly inviteList_ = signal<TeamInvite[]>([])
  /** Open invitations (plan 791); filled by `loadInvites()`. */
  readonly invites_ = this.inviteList_.asReadonly()

  private readonly linkMap_ = signal<Record<string, string>>({})
  /** Plan 871: join links of invites created or resent in this visit (the server keeps only a hash, so none after a reload). */
  readonly links_ = this.linkMap_.asReadonly()

  /** Copies the join link of an invite from this visit; a failed copy shows a toast with the link to copy by hand. */
  async copyInviteLink(id: string): Promise<void> {
    const link = this.linkMap_()[id]
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      this.userMsg.onSetSuccessMsg(this.translation.translate('invite_link_copied'))
    } catch {
      this.userMsg.onSetErrorMsg(this.translation.translate('invite_copy_failed').replace('{link}', link))
    }
  }

  /** Reads the team list (owner only; staff get a 403 and an empty list). */
  async loadTeam(): Promise<void> {
    this.team_.set([])
    try {
      this.team_.set(await firstValueFrom(this.http.get<TeamMember[]>(TEAM_URL)))
    } catch (err) {
      const status = (err as { status?: number }).status
      this.logRefusal('Team could not be loaded', 'team.load_refused', status, err)
      // A 403 already got the "no permission" toast from the interceptor.
      if (status !== 403) this.userMsg.onSetErrorMsg(this.translation.translate('server_error'))
    }
  }

  /** Reads the open invitations. On failure the list stays as it was and a toast shows. Returns true on success. */
  async loadInvites(): Promise<boolean> {
    try {
      this.inviteList_.set(await firstValueFrom(this.http.get<TeamInvite[]>(INVITES_URL)))
      return true
    } catch (err) {
      const status = (err as { status?: number }).status
      this.logRefusal('Team invites could not be loaded', 'team.invites_load_refused', status, err)
      if (status !== 403) this.userMsg.onSetErrorMsg(this.translation.translate('server_error'))
      return false
    }
  }

  /** Invites a person by email; the server mails the link. */
  async inviteStaff(email: string): Promise<InviteResult> {
    try {
      const row = await firstValueFrom(
        this.http.post<TeamInvite & { emailSent: boolean; link?: string | null }>(INVITES_URL, { email: email.trim() })
      )
      this.upsertInvite(row)
      this.showSendResult(row.emailSent, 'team_invite_sent')
      return { ok: true }
    } catch (err) {
      return this.inviteFailure('Team invite could not be sent', 'team.invite_refused', err)
    }
  }

  /** Sends the invitation again with a new link (the old one stops working). */
  async resendInvite(id: string): Promise<InviteResult> {
    try {
      const row = await firstValueFrom(
        this.http.post<TeamInvite & { emailSent: boolean; link?: string | null }>(`${INVITES_URL}/${id}/resend`, {})
      )
      this.upsertInvite(row)
      this.showSendResult(row.emailSent, 'team_invite_resent')
      return { ok: true }
    } catch (err) {
      const result = this.inviteFailure('Team invite could not be resent', 'team.invite_resend_refused', err)
      this.userMsg.onSetErrorMsg(this.translation.translate(result.errorKey))
      return result
    }
  }

  /** Cancels an invitation. Returns true when the server accepted it. */
  async cancelInvite(id: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.delete(`${INVITES_URL}/${id}`))
      this.inviteList_.update((list) => list.filter((invite) => invite._id !== id))
      this.userMsg.onSetSuccessMsg(this.translation.translate('team_invite_canceled'))
      return true
    } catch (err) {
      const status = (err as { status?: number }).status
      this.logRefusal('Team invite could not be canceled', 'team.invite_cancel_refused', status, err)
      if (status !== 403) this.userMsg.onSetErrorMsg(this.translation.translate('server_error'))
      return false
    }
  }

  private upsertInvite(row: TeamInvite): void {
    const { _id, email, createdAt, expiresAt, lastSentAt, status } = row
    const link = (row as { link?: string | null }).link
    if (link) this.linkMap_.update((links) => ({ ...links, [_id]: link }))
    const invite: TeamInvite = { _id, email, createdAt, expiresAt, lastSentAt, status }
    this.inviteList_.update((list) => [invite, ...list.filter((item) => item._id !== invite._id)])
  }

  private showSendResult(emailSent: boolean, sentKey: string): void {
    if (emailSent) this.userMsg.onSetSuccessMsg(this.translation.translate(sentKey))
    else this.userMsg.onSetErrorMsg(this.translation.translate('invite_email_not_sent'))
  }

  private inviteFailure(msg: string, event: string, err: unknown): { ok: false; errorKey: string } {
    const status = (err as { status?: number }).status
    const code = (err as { error?: { error?: string } }).error?.error
    this.logRefusal(msg, event, status, err)
    let errorKey = 'server_error'
    if (code === 'EMAIL_TAKEN') errorKey = 'team_invite_email_taken'
    else if (code === 'TOO_MANY_INVITES') errorKey = 'team_invite_too_many'
    else if (status === 429 || code === 'TOO_SOON') errorKey = 'team_invite_too_soon'
    else if (status === 400) errorKey = 'email_invalid'
    return { ok: false, errorKey }
  }

  /**
   * Adds a staff member; the password is hashed here and never sent in plain text.
   * Plan 948: `displayName` (the real name) is sent only when it is not blank.
   */
  async addStaff(name: string, plainPassword: string, displayName?: string): Promise<AddStaffResult> {
    try {
      const password = await hashPassword(plainPassword)
      const realName = displayName?.trim()
      const body = { name: name.trim(), password, ...(realName ? { displayName: realName } : {}) }
      const member = await firstValueFrom(this.http.post<TeamMember>(TEAM_URL, body))
      this.team_.update((team) => [...team, member])
      this.userMsg.onSetSuccessMsg(this.translation.translate('team_member_added'))
      return { ok: true }
    } catch (err) {
      const status = (err as { status?: number }).status
      const code = (err as { error?: { error?: string } }).error?.error
      const errorKey =
        status === 409
          ? 'username_taken'
          : status === 400
            ? code === 'INVALID_DISPLAY_NAME'
              ? 'display_name_too_long'
              : 'username_invalid_chars'
            : 'server_error'
      this.logRefusal('Team member could not be added', 'team.add_refused', status, err)
      return { ok: false, errorKey }
    }
  }

  /** Sets a staff member's new password (owner only); hashed here like `addStaff`, never sent or logged in plain text. */
  async resetStaffPassword(userId: string, plainPassword: string): Promise<{ ok: boolean; errorKey?: string }> {
    try {
      const password = await hashPassword(plainPassword)
      await firstValueFrom(this.http.put(`${TEAM_URL}/${userId}/password`, { password }))
      this.userMsg.onSetSuccessMsg(this.translation.translate('team_reset_password_done'))
      return { ok: true }
    } catch (err) {
      const status = (err as { status?: number }).status
      this.logRefusal('Team member password could not be reset', 'team.reset_password_refused', status, err)
      return { ok: false, errorKey: 'server_error' }
    }
  }

  /** Removes a staff member's access (their items stay). Returns true when the server accepted it. */
  async removeStaff(userId: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.delete(`${TEAM_URL}/${userId}`))
      this.team_.update((team) => team.filter((member) => member._id !== userId))
      this.userMsg.onSetSuccessMsg(this.translation.translate('team_remove_signed_out'))
      return true
    } catch (err) {
      const status = (err as { status?: number }).status
      this.logRefusal('Team member could not be removed', 'team.remove_refused', status, err)
      if (status === 403 && (err as { error?: { error?: string } }).error?.error === 'CANNOT_REMOVE_SELF') {
        this.userMsg.onSetErrorMsg(this.translation.translate('team_cannot_remove_self'))
      } else if (status !== 403) {
        // Any other 403 already got the "no permission" toast from the interceptor.
        this.userMsg.onSetErrorMsg(this.translation.translate('server_error'))
      }
      return false
    }
  }

  /** An expected refusal (4xx) is not an app error: warn. Server and network failures stay errors. */
  private logRefusal(msg: string, event: string, status: number | undefined, err: unknown): void {
    if (status !== undefined && status >= 400 && status < 500) {
      this.logging.warn({ event, message: msg, context: { status: String(status) } })
    } else {
      this.logging.error(msg, { status: String(status), err: String(err) })
    }
  }
}
