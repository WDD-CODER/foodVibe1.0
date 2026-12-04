import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { Copy, KeyRound, LucideAngularModule, Send } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { TeamInvite, TeamMember, TeamService } from '../../services/team.service'
import { TeamTabComponent } from './team-tab.component'

const INVITE: TeamInvite = {
  _id: 'i1',
  email: 'new@x.com',
  createdAt: 1,
  expiresAt: Date.now() + 1e9,
  lastSentAt: 1,
  status: 'pending'
}

const TEAM: TeamMember[] = [
  { _id: 'o1', name: 'owner', businessRole: 'owner', createdAt: 1, lastActiveAt: null },
  { _id: 's1', name: 'cook1', businessRole: 'staff', createdAt: 2, lastActiveAt: null }
]

describe('TeamTabComponent', () => {
  let fixture: ComponentFixture<TeamTabComponent>
  let team: jasmine.SpyObj<TeamService> & {
    teamList_: ReturnType<typeof signal<TeamMember[]>>
    invites_: ReturnType<typeof signal<TeamInvite[]>>
    links_: ReturnType<typeof signal<Record<string, string>>>
  }
  let confirm: jasmine.SpyObj<ConfirmModalService>

  beforeEach(() => {
    team = Object.assign(
      jasmine.createSpyObj<TeamService>('TeamService', [
        'loadTeam',
        'addStaff',
        'removeStaff',
        'resetStaffPassword',
        'loadInvites',
        'inviteStaff',
        'resendInvite',
        'cancelInvite',
        'copyInviteLink'
      ]),
      {
        teamList_: signal<TeamMember[]>(TEAM),
        invites_: signal<TeamInvite[]>([]),
        links_: signal<Record<string, string>>({})
      }
    )
    team.copyInviteLink.and.resolveTo()
    team.loadTeam.and.resolveTo()
    team.loadInvites.and.resolveTo(true)
    team.inviteStaff.and.resolveTo({ ok: true })
    team.resendInvite.and.resolveTo({ ok: true })
    team.cancelInvite.and.resolveTo(true)
    team.addStaff.and.resolveTo({ ok: true })
    team.removeStaff.and.resolveTo(true)
    team.resetStaffPassword.and.resolveTo({ ok: true })
    confirm = jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open'])
    confirm.open.and.resolveTo(true)
    TestBed.configureTestingModule({
      imports: [TeamTabComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, KeyRound, Send, Copy })],
      providers: [
        { provide: TeamService, useValue: team },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    fixture = TestBed.createComponent(TeamTabComponent)
    fixture.detectChanges()
  })

  const el = () => fixture.nativeElement as HTMLElement

  it('loads the team and lists every member, with last login "—"', () => {
    expect(team.loadTeam).toHaveBeenCalled()
    const rows = el().querySelectorAll('[data-testid="team-row"]')
    expect(rows.length).toBe(2)
    expect(rows[1].textContent).toContain('cook1')
    expect(rows[1].textContent).toContain('—')
  })

  it('the team rows sit inside the list container (plan 812)', () => {
    expect(el().querySelectorAll('.c-list > .c-list-row[data-testid="team-row"]').length).toBe(2)
  })

  it('with only the owner it shows one row and no empty message; with a member, two rows', () => {
    team.teamList_.set([TEAM[0]])
    fixture.detectChanges()
    expect(el().querySelectorAll('.c-list-row').length).toBe(1)
    expect(el().querySelector('app-empty-state')).toBeNull()
    team.teamList_.set(TEAM)
    fixture.detectChanges()
    expect(el().querySelectorAll('.c-list-row').length).toBe(2)
  })

  it('shows the empty message only when there is no member at all', () => {
    team.teamList_.set([])
    fixture.detectChanges()
    expect(el().querySelector('app-empty-state')).not.toBeNull()
  })

  it('only staff rows have a remove button', () => {
    const rows = el().querySelectorAll('[data-testid="team-row"]')
    expect(rows[0].querySelector('[data-testid="team-remove"]')).toBeNull()
    expect(rows[1].querySelector('[data-testid="team-remove"]')).not.toBeNull()
  })

  it('remove asks for confirmation and then removes', async () => {
    ;(el().querySelector('[data-testid="team-remove"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(confirm.open).toHaveBeenCalled()
    expect(team.removeStaff).toHaveBeenCalledWith('s1')
  })

  it('remove does nothing when the owner cancels', async () => {
    confirm.open.and.resolveTo(false)
    await fixture.componentInstance.removeMember(TEAM[1])
    expect(team.removeStaff).not.toHaveBeenCalled()
  })

  it('a too short username shows the sign-up error key and sends nothing', async () => {
    const cmp = fixture.componentInstance
    cmp['name_'].set('ab')
    cmp['password_'].set('abcdefg1')
    await cmp.addMember()
    expect(cmp['errorKey_']()).toBe('username_too_short')
    expect(team.addStaff).not.toHaveBeenCalled()
  })

  it('a valid username and password are sent and the form closes', async () => {
    const cmp = fixture.componentInstance
    cmp.openForm()
    cmp['name_'].set('cook2')
    cmp['password_'].set('abcdefg1')
    await cmp.addMember()
    expect(team.addStaff).toHaveBeenCalledWith('cook2', 'abcdefg1')
    expect(cmp['isFormOpen_']()).toBeFalse()
  })

  it('a taken username keeps the form open with the error', async () => {
    team.addStaff.and.resolveTo({ ok: false, errorKey: 'username_taken' })
    const cmp = fixture.componentInstance
    cmp.openForm()
    cmp['name_'].set('cook1')
    cmp['password_'].set('abcdefg1')
    await cmp.addMember()
    expect(cmp['errorKey_']()).toBe('username_taken')
    expect(cmp['isFormOpen_']()).toBeTrue()
  })

  it('the tab fills the narrow settings page and sets no width limit of its own (plan 707)', () => {
    const host = fixture.nativeElement as HTMLElement
    host.style.display = 'block'
    host.style.inlineSize = '1280px'
    document.body.appendChild(host)
    try {
      const root = host.querySelector('.team-tab') as HTMLElement
      expect(getComputedStyle(root).maxInlineSize).toBe('none')
      expect(root.getBoundingClientRect().width).toBe(1280)
    } finally {
      host.remove()
    }
  })

  it('plan 801: only staff rows have the key button; it opens one form at a time', () => {
    const rows = el().querySelectorAll('[data-testid="team-row"]')
    expect(rows[0].querySelector('[data-testid="team-reset-open"]')).toBeNull()
    ;(rows[1].querySelector('[data-testid="team-reset-open"]') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(el().querySelectorAll('[data-testid="team-reset-form"]').length).toBe(1)
  })

  it('plan 801: a weak password shows its error and sends nothing', async () => {
    const cmp = fixture.componentInstance
    cmp.openReset(TEAM[1])
    cmp['resetPassword_'].set('abc')
    await cmp.saveReset(TEAM[1])
    expect(cmp['resetErrorKey_']()).toBe('password_too_short')
    expect(team.resetStaffPassword).not.toHaveBeenCalled()
  })

  it('plan 801: a valid password is sent and the form closes; cancel sends nothing', async () => {
    const cmp = fixture.componentInstance
    cmp.openReset(TEAM[1])
    cmp.closeReset()
    expect(team.resetStaffPassword).not.toHaveBeenCalled()
    cmp.openReset(TEAM[1])
    cmp['resetPassword_'].set('abcdefg1')
    await cmp.saveReset(TEAM[1])
    expect(team.resetStaffPassword).toHaveBeenCalledWith('s1', 'abcdefg1')
    expect(cmp['resetId_']()).toBeNull()
  })

  it('plan 791: loads the invites; the invite button opens the email form and the add-without-email button the old one', () => {
    expect(team.loadInvites).toHaveBeenCalled()
    ;(el().querySelector('[data-testid="team-invite-open"]') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="team-invite-form"]')).not.toBeNull()
    ;(el().querySelector('[data-testid="team-add-open"]') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="team-add-form"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="team-invite-form"]')).toBeNull()
  })

  it('plan 791: a bad email shows its error and sends nothing; a good one is sent and the form closes', async () => {
    const cmp = fixture.componentInstance
    cmp.openInvite()
    cmp['inviteEmail_'].set('nope')
    await cmp.sendInvite()
    expect(cmp['inviteErrorKey_']()).toBe('email_invalid')
    expect(team.inviteStaff).not.toHaveBeenCalled()
    cmp['inviteEmail_'].set('cook@x.com')
    await cmp.sendInvite()
    expect(team.inviteStaff).toHaveBeenCalledWith('cook@x.com')
    expect(cmp['isInviteOpen_']()).toBeFalse()
  })

  it('plan 791: a refused invite keeps the form open with the server key', async () => {
    team.inviteStaff.and.resolveTo({ ok: false, errorKey: 'team_invite_email_taken' })
    const cmp = fixture.componentInstance
    cmp.openInvite()
    cmp['inviteEmail_'].set('cook@x.com')
    await cmp.sendInvite()
    expect(cmp['inviteErrorKey_']()).toBe('team_invite_email_taken')
    expect(cmp['isInviteOpen_']()).toBeTrue()
  })

  it('plan 791: invite rows show the email and chip with icon buttons; the empty state hides with only invites', () => {
    team.teamList_.set([])
    team.invites_.set([INVITE, { ...INVITE, _id: 'i2', email: 'old@x.com', status: 'expired' }])
    fixture.detectChanges()
    expect(el().querySelector('app-empty-state')).toBeNull()
    const rows = el().querySelectorAll('[data-testid="team-invite-row"]')
    expect(rows.length).toBe(2)
    expect(rows[0].textContent).toContain('new@x.com')
    expect(rows[0].textContent).toContain('team_invite_pending')
    expect(rows[1].textContent).toContain('team_invite_expired')
    expect(rows[0].querySelector('[data-testid="team-invite-resend"]')?.getAttribute('aria-label')).toBe(
      'team_invite_resend'
    )
    expect(rows[0].querySelector('[data-testid="team-invite-cancel"]')?.getAttribute('aria-label')).toBe(
      'team_invite_cancel'
    )
  })

  it('plan 871: the copy-link button shows only for an invite with a link from this visit and copies it', () => {
    team.invites_.set([INVITE, { ...INVITE, _id: 'i2', email: 'old@x.com' }])
    team.links_.set({ i1: 'https://app/join/tok' })
    fixture.detectChanges()
    const rows = el().querySelectorAll('[data-testid="team-invite-row"]')
    expect(rows[1].querySelector('[data-testid="team-invite-copy-link"]')).toBeNull()
    ;(rows[0].querySelector('[data-testid="team-invite-copy-link"]') as HTMLButtonElement).click()
    expect(team.copyInviteLink).toHaveBeenCalledWith('i1')
  })

  it('plan 791: resend calls the service; cancel asks first and does nothing on no', async () => {
    team.invites_.set([INVITE])
    fixture.detectChanges()
    ;(el().querySelector('[data-testid="team-invite-resend"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(team.resendInvite).toHaveBeenCalledWith('i1')
    confirm.open.and.resolveTo(false)
    await fixture.componentInstance.cancelInvite(INVITE)
    expect(confirm.open).toHaveBeenCalled()
    expect(team.cancelInvite).not.toHaveBeenCalled()
    confirm.open.and.resolveTo(true)
    await fixture.componentInstance.cancelInvite(INVITE)
    expect(team.cancelInvite).toHaveBeenCalledWith('i1')
  })

  it('plan 801: a failure keeps the form open with the error', async () => {
    team.resetStaffPassword.and.resolveTo({ ok: false, errorKey: 'server_error' })
    const cmp = fixture.componentInstance
    cmp.openReset(TEAM[1])
    cmp['resetPassword_'].set('abcdefg1')
    await cmp.saveReset(TEAM[1])
    expect(cmp['resetErrorKey_']()).toBe('server_error')
    expect(cmp['resetId_']()).toBe('s1')
  })
})
