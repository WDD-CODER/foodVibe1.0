import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TranslationService } from '@services/translation.service'
import { TeamService } from '../../services/team.service'
import { TeamInviteModalComponent } from './team-invite-modal.component'

describe('TeamInviteModalComponent (plan 873)', () => {
  let fixture: ComponentFixture<TeamInviteModalComponent>
  let team: jasmine.SpyObj<TeamService>
  let closed: jasmine.Spy

  beforeEach(() => {
    team = jasmine.createSpyObj<TeamService>('TeamService', ['inviteStaff'])
    team.inviteStaff.and.resolveTo({ ok: true })
    TestBed.configureTestingModule({
      imports: [TeamInviteModalComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS })],
      providers: [
        { provide: TeamService, useValue: team },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    fixture = TestBed.createComponent(TeamInviteModalComponent)
    closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    fixture.detectChanges()
  })

  const cmp = () =>
    fixture.componentInstance as unknown as {
      email_: { set: (v: string) => void }
      errorKey_: () => string | null
      send: () => Promise<void>
    }

  it('is a dialog with a title and the email hint as a tooltip, not as text', () => {
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[role="dialog"]')).not.toBeNull()
    expect(host.querySelector('h3')?.textContent).toContain('team_invite_modal_title')
    expect(host.textContent).not.toContain('team_invite_hint')
  })

  it('a bad email shows its error and sends nothing; a good one is sent and the popup closes', async () => {
    cmp().email_.set('nope')
    await cmp().send()
    expect(cmp().errorKey_()).toBe('email_invalid')
    expect(team.inviteStaff).not.toHaveBeenCalled()
    cmp().email_.set('cook@x.com')
    await cmp().send()
    expect(team.inviteStaff).toHaveBeenCalledWith('cook@x.com')
    expect(closed).toHaveBeenCalled()
  })

  it('a refused invite keeps the popup open with the server key', async () => {
    team.inviteStaff.and.resolveTo({ ok: false, errorKey: 'team_invite_email_taken' })
    cmp().email_.set('cook@x.com')
    await cmp().send()
    expect(cmp().errorKey_()).toBe('team_invite_email_taken')
    expect(closed).not.toHaveBeenCalled()
  })

  it('cancel with nothing typed closes without sending', async () => {
    ;(fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="team-invite-cancel-btn"]')!
      .click()
    await fixture.whenStable()
    expect(closed).toHaveBeenCalled()
    expect(team.inviteStaff).not.toHaveBeenCalled()
  })
})
