import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TranslationService } from '@services/translation.service'
import { TeamService } from '../../services/team.service'
import { TeamAddModalComponent } from './team-add-modal.component'

describe('TeamAddModalComponent (plan 873)', () => {
  let fixture: ComponentFixture<TeamAddModalComponent>
  let team: jasmine.SpyObj<TeamService>
  let closed: jasmine.Spy

  beforeEach(() => {
    team = jasmine.createSpyObj<TeamService>('TeamService', ['addStaff'])
    team.addStaff.and.resolveTo({ ok: true })
    TestBed.configureTestingModule({
      imports: [TeamAddModalComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS })],
      providers: [
        { provide: TeamService, useValue: team },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    fixture = TestBed.createComponent(TeamAddModalComponent)
    closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    fixture.detectChanges()
  })

  const cmp = () =>
    fixture.componentInstance as unknown as {
      name_: { set: (v: string) => void }
      password_: { set: (v: string) => void }
      errorKey_: () => string | null
      add: () => Promise<void>
    }

  it('is a dialog with a title', () => {
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[role="dialog"]')).not.toBeNull()
    expect(host.querySelector('h3')?.textContent).toContain('team_add_modal_title')
  })

  it('a too short username shows the sign-up error key and sends nothing', async () => {
    cmp().name_.set('ab')
    cmp().password_.set('abcdefg1')
    await cmp().add()
    expect(cmp().errorKey_()).toBe('username_too_short')
    expect(team.addStaff).not.toHaveBeenCalled()
  })

  it('a valid username and password are sent and the popup closes', async () => {
    cmp().name_.set('cook2')
    cmp().password_.set('abcdefg1')
    await cmp().add()
    expect(team.addStaff).toHaveBeenCalledWith('cook2', 'abcdefg1')
    expect(closed).toHaveBeenCalled()
  })

  describe('plan 948: the real name box', () => {
    const box = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-testid="team-display-name"]')
    const changes = () => (fixture.componentInstance as unknown as { hasChanges_: () => boolean }).hasChanges_()
    const setName = (v: string) =>
      (fixture.componentInstance as unknown as { displayName_: { set: (v: string) => void } }).displayName_.set(v)

    it('has a "שם מלא" box with its label', () => {
      expect(box()).not.toBeNull()
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('team_display_name')
    })

    it('its text is sent as displayName', async () => {
      cmp().name_.set('rdpc_cook')
      cmp().password_.set('abcdefg1')
      setName('  יובל ממן ')
      await cmp().add()
      expect(team.addStaff).toHaveBeenCalledWith('rdpc_cook', 'abcdefg1', 'יובל ממן')
    })

    it('an empty box sends no displayName', async () => {
      cmp().name_.set('rdpc_cook')
      cmp().password_.set('abcdefg1')
      setName('   ')
      await cmp().add()
      expect(team.addStaff.calls.mostRecent().args.length).toBe(2)
    })

    it('a 61-character text is cut by maxlength 60', () => {
      expect(box()!.maxLength).toBe(60)
      expect(box()!.getAttribute('maxlength')).toBe('60')
    })

    it('typing only in the box counts as unsaved changes', () => {
      expect(changes()).toBeFalse()
      setName('יובל')
      expect(changes()).toBeTrue()
    })
  })

  it('a taken username keeps the popup open with the error', async () => {
    team.addStaff.and.resolveTo({ ok: false, errorKey: 'username_taken' })
    cmp().name_.set('cook1')
    cmp().password_.set('abcdefg1')
    await cmp().add()
    expect(cmp().errorKey_()).toBe('username_taken')
    expect(closed).not.toHaveBeenCalled()
  })
})
