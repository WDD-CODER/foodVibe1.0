import { Component, computed, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, Router } from '@angular/router'
import { of } from 'rxjs'
import { LucideAngularModule, UserCheck } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import type { User } from '@models/user.model'
import { SettingsPage } from './settings.page'
import { TeamTabComponent } from './components/team-tab/team-tab.component'
import { AccessTabComponent } from './components/access-tab/access-tab.component'
import { BusinessSettingsTabComponent } from './components/business-settings-tab/business-settings-tab.component'
import { BaselineTabComponent } from './components/baseline-tab/baseline-tab.component'
import { UsageReportTabComponent } from './components/usage-report-tab/usage-report-tab.component'

@Component({ selector: 'app-team-tab', standalone: true, template: '<p data-testid="team-stub"></p>' })
class TeamTabStub {}

@Component({ selector: 'app-access-tab', standalone: true, template: '<p data-testid="access-stub"></p>' })
class AccessTabStub {}

@Component({ selector: 'app-business-settings-tab', standalone: true, template: '<p data-testid="business-stub"></p>' })
class BusinessTabStub {}

@Component({ selector: 'app-baseline-tab', standalone: true, template: '<p data-testid="baseline-stub"></p>' })
class BaselineTabStub {}

@Component({ selector: 'app-usage-report-tab', standalone: true, template: '<p data-testid="usage-stub"></p>' })
class UsageTabStub {}

const STAFF: User = { _id: 's1', name: 'cook', email: 's@x', businessId: 'b1', businessRole: 'staff' }
const CONSULTANT: User = {
  _id: 'c1',
  name: 'consultant',
  email: 'c@x',
  businessId: 'b2',
  homeBusinessId: 'b1',
  businessRole: 'consultant',
  acting: 'consultant'
}
const OWNER: User = { _id: 'o1', name: 'owner', email: 'o@x', businessId: 'b1', businessRole: 'owner' }

describe('SettingsPage', () => {
  let fixture: ComponentFixture<SettingsPage>
  let router: jasmine.SpyObj<Router>
  const user_ = signal<User | null>(null)

  function setup(user: User, query: Record<string, string> = {}): void {
    user_.set(user)
    router = jasmine.createSpyObj('Router', ['navigate'])
    router.navigate.and.returnValue(Promise.resolve(true))
    TestBed.configureTestingModule({
      imports: [SettingsPage, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, UserCheck })],
      providers: [
        { provide: UserService, useValue: { user_, isOwner_: computed(() => user_()?.businessRole === 'owner') } },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { queryParams: of(query), snapshot: { queryParams: query } } }
      ]
    }).overrideComponent(SettingsPage, {
      remove: {
        imports: [
          TeamTabComponent,
          AccessTabComponent,
          BusinessSettingsTabComponent,
          BaselineTabComponent,
          UsageReportTabComponent
        ]
      },
      add: { imports: [TeamTabStub, AccessTabStub, BusinessTabStub, BaselineTabStub, UsageTabStub] }
    })
    fixture = TestBed.createComponent(SettingsPage)
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement

  it('owner: the tab row fills the page width so its chips sit in the middle (plan 469 H1)', () => {
    setup(OWNER)
    const host = el()
    host.style.display = 'block'
    host.style.inlineSize = '1280px'
    document.body.appendChild(host)
    try {
      const tabs = host.querySelector('.settings-tabs') as HTMLElement
      const rail = tabs.querySelector('app-scroll-rail') as HTMLElement
      expect(getComputedStyle(tabs).justifyContent).toBe('center')
      expect(getComputedStyle(rail).flexGrow).toBe('1')
      const shell = host.querySelector('.settings-shell') as HTMLElement
      expect(rail.getBoundingClientRect().width).toBeGreaterThan(shell.getBoundingClientRect().width / 2)
    } finally {
      host.remove()
    }
  })

  it('staff: only the business tab (plan 919), no owner-only state, no team, access, baseline or usage tab', () => {
    setup(STAFF)
    expect(el().querySelector('[data-testid="settings-owner-only"]')).toBeNull()
    const keys = Array.from(el().querySelectorAll('[role="tab"]')).map((t) => t.getAttribute('data-testid'))
    expect(keys).toEqual(['settings-tab-business'])
    expect(el().querySelector('[data-testid="business-stub"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="team-stub"]')).toBeNull()
  })

  it('consultant: no tab and the owner-only empty state (plan 632)', () => {
    setup(CONSULTANT)
    expect(el().querySelector('[data-testid="settings-owner-only"]')).not.toBeNull()
    expect(el().querySelectorAll('[role="tab"]').length).toBe(0)
  })

  it('owner: the access tab sits after the team tab and opens the access list (plan 632)', () => {
    setup(OWNER, { tab: 'access' })
    const keys = Array.from(el().querySelectorAll('[role="tab"]')).map((t) => t.getAttribute('data-testid'))
    expect(keys.slice(0, 2)).toEqual(['settings-tab-team', 'settings-tab-access'])
    expect(el().querySelector('[data-testid="access-stub"]')).not.toBeNull()
  })

  it('owner: the usage tab sits last and opens the usage report (plan 842)', () => {
    setup(OWNER, { tab: 'usage' })
    const keys = Array.from(el().querySelectorAll('[role="tab"]')).map((t) => t.getAttribute('data-testid'))
    expect(keys[keys.length - 1]).toBe('settings-tab-usage')
    expect(el().querySelector('[data-testid="usage-stub"]')).not.toBeNull()
  })

  it('staff: no usage tab (plan 842)', () => {
    setup(STAFF, { tab: 'usage' })
    expect(el().querySelector('[data-testid="settings-tab-usage"]')).toBeNull()
    expect(el().querySelector('[data-testid="usage-stub"]')).toBeNull()
  })

  it('owner: the Team tab is active by default', () => {
    setup(OWNER)
    const tab = el().querySelector('[data-testid="settings-tab-team"]')!
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(el().querySelector('[data-testid="team-stub"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="settings-owner-only"]')).toBeNull()
  })

  it('owner: an unknown ?tab= falls back to the first visible tab', () => {
    setup(OWNER, { tab: 'nope' })
    expect(el().querySelector('[data-testid="settings-tab-team"]')!.getAttribute('aria-selected')).toBe('true')
  })

  it('owner: clicking a tab writes ?tab= with replaceUrl', () => {
    setup(OWNER)
    ;(el().querySelector('[data-testid="settings-tab-team"]') as HTMLButtonElement).click()
    expect(router.navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({ queryParams: { tab: 'team' }, replaceUrl: true })
    )
  })

  it('owner: the Business tab is listed and ?tab=business opens it', () => {
    setup(OWNER, { tab: 'business' })
    expect(el().querySelector('[data-testid="settings-tab-business"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="settings-tab-business"]')!.getAttribute('aria-selected')).toBe('true')
    expect(el().querySelector('[data-testid="business-stub"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="team-stub"]')).toBeNull()
  })

  it('owner: the Baseline tab is listed and ?tab=baseline opens it', () => {
    setup(OWNER, { tab: 'baseline', first: '1' })
    const tab = el().querySelector('[data-testid="settings-tab-baseline"]')!
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(el().querySelector('[data-testid="baseline-stub"]')).not.toBeNull()
  })

  it('staff: ?tab=baseline shows no baseline tab and no form', () => {
    setup(STAFF, { tab: 'baseline' })
    expect(el().querySelector('[data-testid="settings-tab-baseline"]')).toBeNull()
    expect(el().querySelector('[data-testid="baseline-stub"]')).toBeNull()
  })

  it('staff: ?tab=business opens the business tab (plan 919)', () => {
    setup(STAFF, { tab: 'business' })
    expect(el().querySelector('[data-testid="settings-owner-only"]')).toBeNull()
    expect(el().querySelector('[data-testid="settings-tab-business"]')).not.toBeNull()
    expect(el().querySelector('[data-testid="business-stub"]')).not.toBeNull()
  })
})
