import { FrontDeskBadgeService } from '@services/front-desk-badge.service'
import { InboxBadgeService } from '@services/inbox-badge.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { OpenBalanceBadgeService } from '@services/open-balance-badge.service'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing'
import { HeaderComponent } from './header.component'
import { provideRouter, Router, RouterLinkWithHref, RouterOutlet } from '@angular/router'
import { By } from '@angular/platform-browser'
import { ArrowLeftRight, Bell, LucideAngularModule, Stethoscope, Utensils } from 'lucide-angular'
import { PermissionService } from '@services/permission.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { Component, computed, signal, TemplateRef } from '@angular/core'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { of, throwError } from 'rxjs'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserService } from '@services/user.service'
import { BusinessService } from '@services/business.service'
import { AccessService } from '@services/access.service'
import { UserMsgService } from '@services/user-msg.service'
import type { ModuleKey } from '@schemas/modules-pure'
import { ModuleService } from '@services/module.service'
import { DESKTOP_QUERY, PHONE_QUERY, TABLET_QUERY } from '@utils/breakpoints'
import { authGuard } from '../../guards/auth.guard'
import { AssistantPanelService } from '@services/assistant-panel.service'
import { TooltipDirective } from '../../../shared/tooltip/tooltip.directive'

/** Plan 646: the header now holds the bell and the diagnosis entry. */
const inboxOnlyStub = { provide: InboxBadgeService, useValue: { pendingCount_: signal(0) } }
/** Plan 880: nothing is owed unless a case says so. */
const openCount = signal(0)
const openTotal = signal(0)
/** The two event-and-inbox badges together (a provider list may be nested). */
const inboxStub = [
  inboxOnlyStub,
  { provide: OpenBalanceBadgeService, useValue: { count_: openCount, total_: openTotal } }
]
const HEADER_ICONS = { ...TEST_LUCIDE_ICONS, Bell, Stethoscope, Utensils }

/** Plan 620: every module on by default; a case sets `modulesOn` to turn some off. */
const ALL_MODULES: ModuleKey[] = ['events', 'event_logistics', 'frontdesk', 'ai_create']
const modulesOn = signal<ModuleKey[]>(ALL_MODULES)
const moduleStub = {
  provide: ModuleService,
  useValue: { has: (keys: ModuleKey | readonly ModuleKey[]) => [keys].flat().some((key) => modulesOn().includes(key)) }
}
/** Plan 725: who has the owner's rights (the owner or an acting consultant); staff and guests do not. */
const ownerRights = signal(false)
const signedIn = signal(false)
const permissionStub = {
  provide: PermissionService,
  useValue: { isOwner_: ownerRights.asReadonly(), isStaff_: signal(false) }
}
beforeEach(() => {
  modulesOn.set(ALL_MODULES)
  ownerRights.set(false)
  signedIn.set(false)
  openCount.set(0)
  openTotal.set(0)
})

describe('HeaderComponent', () => {
  let component: HeaderComponent
  let fixture: ComponentFixture<HeaderComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        permissionStub,
        // מספקים נתיבים ריקים כדי לאפשר ל-RouterLink לעבוד בבדיקה
        provideRouter([
          { path: 'dashboard', redirectTo: '' },
          { path: 'inventory', redirectTo: '' },
          { path: 'recipe-builder', redirectTo: '' },
          { path: 'recipe-book', redirectTo: '' }
        ]),
        // A stub guest: the real service reads a user left in sessionStorage by an earlier spec, which adds the owner's settings link.
        {
          provide: UserService,
          useValue: {
            isLoggedIn: signedIn,
            user_: computed(() => (signedIn() ? { _id: 'u1', name: 'dana' } : null)),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(HeaderComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should have correct router links', () => {
    // איתור כל האלמנטים שמשתמשים ב-RouterLink
    const linkDebugElements = fixture.debugElement.queryAll(By.directive(RouterLinkWithHref))

    // שליפת הכתובות אליהן הקישורים מצביעים
    const hrefs = linkDebugElements.map((de) => de.attributes['routerLink'])

    expect(hrefs).toContain('/dashboard')
    expect(hrefs).toContain('/inventory')
    expect(hrefs).toContain('/recipe-book')
    expect(hrefs).toContain('/menu-library')
    expect(hrefs).toContain('/clients')
  })

  it('should have 5 navigation links (the Front Desk link included, plan 547)', () => {
    const navLinks = fixture.nativeElement.querySelectorAll('li a')
    expect(navLinks.length).toBe(5)
  })

  describe('open payments (plan 880)', () => {
    const pill = () => fixture.nativeElement.querySelector('[data-testid="header-open-balances"]') as HTMLElement | null

    it('shows the count and the total and links to the filtered events list', () => {
      expect(pill()).toBeNull()
      openCount.set(2)
      openTotal.set(7500)
      fixture.detectChanges()
      expect(pill()!.textContent).toContain('balances_open')
      expect(pill()!.querySelector('.c-chip__count')?.textContent?.trim()).toBe('2')
      expect(pill()!.getAttribute('href')).toBe('/menu-library?balances=1')
      const tip = (fixture.componentInstance as unknown as { openBalanceTip_(): string }).openBalanceTip_()
      expect(tip).toContain('₪7,500.00')
    })
  })

  describe('modules (plan 620)', () => {
    const hrefs = () => Array.from<Element>(fixture.nativeElement.querySelectorAll('a[href="/menu-library"]'))
    const clients = () => Array.from<Element>(fixture.nativeElement.querySelectorAll('a[href="/clients"]'))

    it('hides /menu-library in the pills, the drawer and the bottom bar without events', () => {
      expect(hrefs().length).toBeGreaterThan(0)
      modulesOn.set(['frontdesk', 'ai_create'])
      fixture.detectChanges()
      expect(hrefs().length).toBe(0)
      expect(clients().length).toBeGreaterThan(0)
    })

    it('hides /clients when both events and frontdesk are off', () => {
      modulesOn.set(['ai_create'])
      fixture.detectChanges()
      expect(clients().length).toBe(0)
      expect(hrefs().length).toBe(0)
    })

    it('keeps /clients when only events is on', () => {
      modulesOn.set(['events'])
      fixture.detectChanges()
      expect(clients().length).toBeGreaterThan(0)
    })

    it('shows the diagnosis entry (אבחון, stethoscope) only with consultant_diag (plan 646)', () => {
      const diag = () => Array.from<Element>(fixture.nativeElement.querySelectorAll('.nav-pills a[href="/diagnosis"]'))
      expect(diag().length).toBe(0)
      modulesOn.set([...ALL_MODULES, 'consultant_diag'])
      fixture.detectChanges()
      expect(diag().length).toBe(1)
      expect(diag()[0].textContent).toContain('diagnosis')
      expect(diag()[0].querySelector('svg')?.getAttribute('class')).toContain('stethoscope')
      modulesOn.set(ALL_MODULES)
      fixture.detectChanges()
      expect(diag().length).toBe(0)
    })

    it('shows «תפריט המסעדה» to a signed-in member of a business with dish_analysis, in the pills and the phone bar (plans 725, 919)', () => {
      const pills = () => fixture.nativeElement.querySelectorAll('.nav-pills a[href="/restaurant-menu"]').length
      const bar = () => fixture.nativeElement.querySelectorAll('.bottom-nav a[href="/restaurant-menu"]').length
      // module on, a guest: hidden
      modulesOn.set([...ALL_MODULES, 'dish_analysis'])
      fixture.detectChanges()
      expect(pills()).toBe(0)
      expect(bar()).toBe(0)
      // staff (signed in, not owner), module on: shown
      signedIn.set(true)
      fixture.detectChanges()
      expect(pills()).toBe(1)
      expect(bar()).toBe(1)
      // signed in, module off: hidden
      ownerRights.set(true)
      modulesOn.set(ALL_MODULES)
      fixture.detectChanges()
      expect(pills()).toBe(0)
      expect(bar()).toBe(0)
      // owner, module on: shown in both
      modulesOn.set([...ALL_MODULES, 'dish_analysis'])
      fixture.detectChanges()
      expect(pills()).toBe(1)
      expect(bar()).toBe(1)
      // Plan 970: the phone bar uses the short key, the top pill the full one.
      const text = (selector: string): string => fixture.nativeElement.querySelector(selector).textContent.trim()
      expect(text('.bottom-nav a[href="/restaurant-menu"] .bottom-nav__label')).toBe('nav_short_restaurant_menu')
      expect(text('.nav-pills a[href="/restaurant-menu"]')).toBe('restaurant_menu')
    })

    it('shows the diagnosis entry in the phone bottom bar too (plan 651)', () => {
      const bar = () => Array.from<Element>(fixture.nativeElement.querySelectorAll('.bottom-nav a[href="/diagnosis"]'))
      expect(bar().length).toBe(0)
      modulesOn.set([...ALL_MODULES, 'consultant_diag'])
      fixture.detectChanges()
      expect(bar().length).toBe(1)
      expect(bar()[0].textContent).toContain('diagnosis')
    })
  })
})

describe('HeaderComponent avatar fallback', () => {
  let fixture: ComponentFixture<HeaderComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana', imgUrl: 'https://x.invalid/a.png' }),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  })

  it('shows initials instead of a broken image when the avatar fails to load', () => {
    const host: HTMLElement = fixture.nativeElement
    const img = host.querySelector('.user-chip .avatar-img')
    expect(img).toBeTruthy()

    img!.dispatchEvent(new Event('error'))
    fixture.detectChanges()

    expect(host.querySelector('.user-chip .avatar-img')).toBeNull()
    expect(host.querySelector('.user-chip .avatar-initials')?.textContent?.trim()).toBe('D')
  })
})

describe('HeaderComponent business and platform admin (plan 426)', () => {
  const isPlatformAdmin = signal(false)
  const isOwner = signal(false)
  const business = signal<{ name: string } | null>(null)
  let fixture: ComponentFixture<HeaderComponent>

  beforeEach(async () => {
    isPlatformAdmin.set(false)
    isOwner.set(false)
    business.set(null)
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana' }),
            isPlatformAdmin_: isPlatformAdmin,
            isOwner_: isOwner,
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        },
        { provide: BusinessService, useValue: { business_: business } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  })

  it('shows the crown badge only for a platform admin', () => {
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('.user-chip .role-badge')).toBeNull()
    isPlatformAdmin.set(true)
    fixture.detectChanges()
    expect(host.querySelector('.user-chip .role-badge')).not.toBeNull()
  })

  it('shows the business name under the username, and nothing when there is none', () => {
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('.user-chip .business-name')).toBeNull()
    business.set({ name: 'מטבח בדיקה' })
    fixture.detectChanges()
    expect(host.querySelector('.user-chip .business-name')?.textContent?.trim()).toBe('מטבח בדיקה')
  })

  it('shows the settings link in the pills, the drawer and the profile menu to any signed-in member, staff too (plans 428, 919)', () => {
    const host: HTMLElement = fixture.nativeElement
    const settingsLinks = () => host.querySelectorAll('a[href="/settings"]')
    // this suite's member is signed in and not an owner (staff)
    expect(isOwner()).toBeFalse()
    fixture.detectChanges()
    // desktop pill + drawer entry; the profile menu item exists once the mobile profile menu is open
    expect(settingsLinks().length).toBe(2)
    ;(host.querySelector('.bottom-nav__profile .bottom-nav__item') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(host.querySelector('.profile-menu__item')).not.toBeNull()
  })

  it('shows the platform dashboard link only to the platform admin (plan 448)', () => {
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelectorAll('a[href="/platform"]').length).toBe(0)
    isPlatformAdmin.set(true)
    fixture.detectChanges()
    expect(host.querySelectorAll('a[href="/platform"]').length).toBe(2)
  })
})

describe('HeaderComponent phone bottom bar labels (plan 597, 607)', () => {
  let fixture: ComponentFixture<HeaderComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => false,
            user_: signal(null),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  })

  it('renders the short keys in the bottom bar and keeps the full name for the clients tab', () => {
    const host: HTMLElement = fixture.nativeElement
    const labels = Array.from(host.querySelectorAll('.bottom-nav .bottom-nav__label')).map((e) => e.textContent?.trim())
    const short = ['nav_short_recipe_book', 'nav_short_menu_library', 'nav_short_frontdesk']
    const fullKeys = ['recipe_book', 'menu_library', 'frontdesk_section']
    const dict = (k: string) =>
      (fixture.componentInstance as unknown as { translation: { translate(k: string): string } }).translation.translate(
        k
      )
    for (const k of short) expect(labels).toContain(dict(k))
    for (const k of fullKeys) expect(labels).not.toContain(dict(k))
    const clients = host.querySelector('.bottom-nav a[href="/clients"]')
    expect(clients?.getAttribute('aria-label')).toBe(dict('frontdesk_section'))
  })
})

describe('HeaderComponent waiting badge only in the top nav (plan 607)', () => {
  it('renders no count in the bottom bar and still renders it in the top nav', async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        { provide: FrontDeskBadgeService, useValue: { waitingCount_: signal(3) } },
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => false,
            user_: signal(null),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelectorAll('.bottom-nav .c-chip__count').length).toBe(0)
    expect(host.querySelector('[data-testid="header-waiting-count"]')?.textContent?.trim()).toBe('3')
    const label = host.querySelector('.bottom-nav a[href="/clients"]')?.getAttribute('aria-label')
    expect(label).not.toContain('3')
  })
})

describe('HeaderComponent front desk number (plan 677)', () => {
  it('adds the pending conversations to the waiting requests', async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        provideRouter([]),
        { provide: FrontDeskBadgeService, useValue: { waitingCount_: signal(3) } },
        { provide: InboxBadgeService, useValue: { pendingCount_: signal(2) } },
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => false,
            user_: signal(null),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
    const count = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="header-waiting-count"]')
    expect(count?.textContent?.trim()).toBe('5')
  })
})

describe('HeaderComponent business switcher (plan 632)', () => {
  const canSwitch = signal(false)
  const businesses = signal<{ businessId: string; name: string; role: string }[]>([])
  const user = signal<{ _id: string; name: string; businessId: string }>({ _id: 'u1', name: 'dana', businessId: 'b1' })
  const switchBusiness = jasmine.createSpy('switchBusiness')
  const loadBusinesses = jasmine.createSpy('loadBusinesses')
  const consume = jasmine.createSpy('consume')
  let fixture: ComponentFixture<HeaderComponent>

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [
        HeaderComponent,
        HttpClientTestingModule,
        LucideAngularModule.pick({ ...HEADER_ICONS, ArrowLeftRight })
      ],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: user,
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal('b1'),
            consumeAccessEndedNotice: consume,
            switchBusiness,
            logout: () => of(null)
          }
        },
        { provide: BusinessService, useValue: { business_: signal({ name: 'Mine' }) } },
        { provide: AccessService, useValue: { canSwitch_: canSwitch, businesses_: businesses, loadBusinesses } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  }

  beforeEach(() => {
    canSwitch.set(false)
    businesses.set([{ businessId: 'b1', name: 'Mine', role: 'owner' }])
    switchBusiness.calls.reset()
    loadBusinesses.calls.reset()
    consume.calls.reset()
    consume.and.returnValue(false)
  })

  it('shows the plain business name and no switcher when there is nothing to switch to', async () => {
    await setup()
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('[data-testid="business-switcher"]')).toBeNull()
    expect(host.querySelector('.business-name')?.textContent?.trim()).toBe('Mine')
    expect(loadBusinesses).toHaveBeenCalledTimes(1)
  })

  it('shows the switcher instead of the name when there is somewhere to switch to', async () => {
    canSwitch.set(true)
    businesses.set([
      { businessId: 'b1', name: 'Mine', role: 'owner' },
      { businessId: 'b2', name: 'Client', role: 'consultant' }
    ])
    await setup()
    const host: HTMLElement = fixture.nativeElement
    expect(host.querySelector('[data-testid="business-switcher"]')).not.toBeNull()
    expect(host.querySelector('.business-name')).toBeNull()
  })

  it('switching to another business asks the user service; the home id is sent as null', async () => {
    canSwitch.set(true)
    businesses.set([
      { businessId: 'b1', name: 'Mine', role: 'owner' },
      { businessId: 'b2', name: 'Client', role: 'consultant' }
    ])
    switchBusiness.and.resolveTo(true)
    await setup()
    const cmp = fixture.componentInstance as unknown as { switchTo(id: string): Promise<void> }
    await cmp.switchTo('b2')
    expect(switchBusiness).toHaveBeenCalledWith('b2')
    user.set({ _id: 'u1', name: 'dana', businessId: 'b2' })
    await cmp.switchTo('b1')
    expect(switchBusiness).toHaveBeenCalledWith(null)
    user.set({ _id: 'u1', name: 'dana', businessId: 'b1' })
  })

  it('a failed switch shows the failure toast and keeps the active business', async () => {
    canSwitch.set(true)
    switchBusiness.and.resolveTo(false)
    await setup()
    const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
    const cmp = fixture.componentInstance as unknown as {
      switchTo(id: string): Promise<void>
      selectedBusinessId_(): string
    }
    await cmp.switchTo('b2')
    expect(toast).toHaveBeenCalled()
    expect(cmp.selectedBusinessId_()).toBe('b1')
  })

  describe('picking in the top bar (plan 943)', () => {
    let answer: (ok: boolean) => void
    const host = () => fixture.nativeElement as HTMLElement
    const trigger = () => host().querySelector('[data-testid="business-switcher"] button') as HTMLButtonElement
    const shown = () => trigger().textContent?.trim()

    const settle = async () => {
      await new Promise((r) => setTimeout(r))
      fixture.detectChanges()
    }

    /** Picks a row in the top bar's select, as a click does. */
    const pick = async (label: string) => {
      trigger().click()
      fixture.detectChanges()
      const rows = Array.from(host().querySelectorAll<HTMLElement>('[data-testid="business-switcher"] [role="option"]'))
      rows.find((row) => row.textContent?.trim().startsWith(label))!.click()
      await settle()
    }

    const start = async (activeId: string) => {
      canSwitch.set(true)
      businesses.set([
        { businessId: 'b1', name: 'Mine', role: 'owner' },
        { businessId: 'b2', name: 'Client', role: 'consultant' }
      ])
      user.set({ _id: 'u1', name: 'dana', businessId: activeId })
      switchBusiness.and.callFake(() => new Promise<boolean>((resolve) => (answer = resolve)))
      await setup()
      await settle()
    }

    afterEach(() => user.set({ _id: 'u1', name: 'dana', businessId: 'b1' }))

    it('keeps the old name while the call is pending, then calls once with the picked id', async () => {
      await start('b1')
      await pick('Client')
      expect(shown()).toBe('Mine · my_business')
      answer(true)
      await settle()
      expect(switchBusiness).toHaveBeenCalledOnceWith('b2')
      expect(shown()).toBe('Client')
    })

    it('sends null for the home business', async () => {
      await start('b2')
      await pick('Mine')
      expect(shown()).toBe('Client')
      answer(true)
      await settle()
      expect(switchBusiness).toHaveBeenCalledOnceWith(null)
    })

    it('keeps the old name and shows switch_failed after a failed answer', async () => {
      await start('b1')
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      await pick('Client')
      answer(false)
      await settle()
      expect(toast).toHaveBeenCalledOnceWith('switch_failed')
      expect(shown()).toBe('Mine · my_business')
    })
  })

  it('the phone profile menu lists the other businesses', async () => {
    canSwitch.set(true)
    businesses.set([
      { businessId: 'b1', name: 'Mine', role: 'owner' },
      { businessId: 'b2', name: 'Client', role: 'consultant' }
    ])
    await setup()
    const host: HTMLElement = fixture.nativeElement
    ;(host.querySelector('.bottom-nav__profile .bottom-nav__item') as HTMLButtonElement).click()
    fixture.detectChanges()
    const rows = Array.from(host.querySelectorAll('.profile-menu button.profile-menu__item')).map((e) =>
      e.textContent?.trim()
    )
    // Plan 840: the "report a problem" entry sits between the businesses and the sign-out entries.
    expect(rows).toEqual(['Client', 'support_open', 'sign_out_everywhere'])
  })

  it('plan 886: the sign-out-everywhere icon explains itself in a tooltip; the phone menu item has none', async () => {
    await setup()
    const host: HTMLElement = fixture.nativeElement
    ;(host.querySelector('.bottom-nav__profile .bottom-nav__item') as HTMLButtonElement).click()
    fixture.detectChanges()
    const tipped = fixture.debugElement.queryAll(By.directive(TooltipDirective))
    const icon = host.querySelector('.user-chip button[aria-label="sign_out_everywhere"]')
    const iconTip = tipped.find((d) => d.nativeElement === icon)?.injector.get(TooltipDirective)
    expect(iconTip?.appTooltip()).toBe('sign_out_everywhere_tip')
    const item = Array.from(host.querySelectorAll('.profile-menu button.profile-menu__item')).find(
      (e) => e.textContent?.trim() === 'sign_out_everywhere'
    )
    expect(item).toBeTruthy()
    expect(tipped.some((d) => d.nativeElement === item)).toBeFalse()
  })

  it('shows the access-ended toast once when the notice was set', async () => {
    consume.and.returnValue(true)
    await setup()
    // the toast service is real here: the call is what matters
    expect(consume).toHaveBeenCalledTimes(1)
  })
})

@Component({
  standalone: true,
  imports: [HeaderComponent, LoaderComponent],
  template: `<app-header />
    <div class="app-content"><app-loader size="large" [overlay]="true" /></div>`
})
class ShellWithLoaderComponent {}

describe('HeaderComponent above the route-loading overlay (plan 645)', () => {
  let fixture: ComponentFixture<ShellWithLoaderComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ShellWithLoaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana' }),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(ShellWithLoaderComponent)
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
  })

  afterEach(() => (fixture.nativeElement as HTMLElement).remove())

  it('the avatar button is the element at its point and a click signs out', () => {
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('.loader-wrap.overlay')).not.toBeNull()
    const header = fixture.debugElement.query(By.directive(HeaderComponent)).componentInstance as HeaderComponent
    const logout = spyOn(header as unknown as { logout: () => Promise<void> }, 'logout').and.resolveTo()
    fixture.detectChanges()
    // Plan 656: on a phone (≤599px, which the test frame can be) the top bar is hidden and sign-out sits in the
    // bottom bar's profile menu; from tablet up it is the avatar button in the top bar.
    let avatar = host.querySelector<HTMLButtonElement>('.auth-username-btn')!
    // Plan 974: on a tablet the username button is hidden; the sign-out icon is the way out (it asks first).
    const onTablet = window.matchMedia(TABLET_QUERY).matches
    const confirmOpen = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(false)
    if (window.matchMedia(PHONE_QUERY).matches) {
      host.querySelector<HTMLButtonElement>('.bottom-nav__profile .bottom-nav__item')!.click()
      fixture.detectChanges()
      avatar = host.querySelector<HTMLButtonElement>('.profile-menu__logout')!
    } else if (onTablet) {
      avatar = host.querySelector<HTMLButtonElement>('.user-chip .c-icon-btn[aria-label="sign_out_everywhere"]')!
    }
    // An earlier spec can leave the test page scrolled: bring the button into view before reading its point.
    avatar.scrollIntoView({ block: 'center', inline: 'center' })
    const box = avatar.getBoundingClientRect()
    expect(box.width).toBeGreaterThan(0)
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    expect(hit).not.toBeNull()
    expect(hit === avatar || avatar.contains(hit)).toBeTrue()
    ;(hit instanceof HTMLElement ? hit : avatar).click()
    if (onTablet) {
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(logout).not.toHaveBeenCalled()
    } else {
      expect(logout).toHaveBeenCalledTimes(1)
    }
  })
})

describe('HeaderComponent user chip on a tablet (plan 974)', () => {
  let fixture: ComponentFixture<HeaderComponent>
  const canSwitch = signal(false)
  const realMatchMedia = window.matchMedia.bind(window)

  /** Stubs only the desktop query, so the page keeps its real phone/tablet answers. */
  const stubDesktop = (desktop: boolean) =>
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q === DESKTOP_QUERY ? ({ ...realMatchMedia(q), matches: desktop, media: q } as MediaQueryList) : realMatchMedia(q)
    )

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        provideRouter([]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana', displayName: 'Dana Levi', businessId: 'b1' }),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal('b1'),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        },
        { provide: BusinessService, useValue: { business_: signal({ name: 'Mine' }) } },
        {
          provide: AccessService,
          useValue: {
            canSwitch_: canSwitch,
            businesses_: signal([
              { businessId: 'b1', name: 'Mine', role: 'owner' },
              { businessId: 'b2', name: 'Client', role: 'consultant' }
            ]),
            loadBusinesses: () => undefined
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
  }

  beforeEach(() => canSwitch.set(false))
  afterEach(() => (fixture.nativeElement as HTMLElement).remove())

  const avatar = (): HTMLElement => (fixture.nativeElement as HTMLElement).querySelector('.user-chip .avatar-wrapper')!
  const tooltipOf = (_el: HTMLElement) =>
    fixture.debugElement.query(By.css('.user-chip .avatar-wrapper')).injector.get(TooltipDirective)

  it('(a) below desktop the avatar shows the name and the business in a tooltip and takes the keyboard', async () => {
    stubDesktop(false)
    await setup()
    expect(avatar().getAttribute('tabindex')).toBe('0')
    expect(avatar().getAttribute('aria-label')).toBe('Dana Levi, Mine')
    const tip = tooltipOf(avatar()).appTooltip() as TemplateRef<unknown>
    expect(tip).not.toBeNull()
    const view = tip.createEmbeddedView({})
    view.detectChanges()
    const text = view.rootNodes.map((n: Node) => n.textContent ?? '').join(' ')
    expect(text).toContain('Dana Levi')
    expect(text).toContain('Mine')
    view.destroy()
  })

  it('(b) on a desktop the avatar has no tooltip, no tabindex and no label', async () => {
    stubDesktop(true)
    await setup()
    expect(tooltipOf(avatar()).appTooltip()).toBeNull()
    expect(avatar().hasAttribute('tabindex')).toBeFalse()
    expect(avatar().hasAttribute('aria-label')).toBeFalse()
  })

  it('(c) at a tablet width the username and the business name are hidden and the sign-out icon is there', async () => {
    if (!window.matchMedia(TABLET_QUERY).matches) {
      pending('the test window is not a tablet width')
      return
    }
    await setup()
    const host: HTMLElement = fixture.nativeElement
    expect(getComputedStyle(host.querySelector('.auth-username-btn')!).display).toBe('none')
    expect(getComputedStyle(host.querySelector('.business-name')!).display).toBe('none')
    const signOut = host.querySelector<HTMLElement>('.user-chip .c-icon-btn[aria-label="sign_out_everywhere"]')!
    const box = signOut.getBoundingClientRect()
    expect(box.width).toBeGreaterThan(0)
    expect(box.height).toBeGreaterThan(0)
  })

  it('(d) at a tablet width the business switcher stays for a person who can switch', async () => {
    if (!window.matchMedia(TABLET_QUERY).matches) {
      pending('the test window is not a tablet width')
      return
    }
    canSwitch.set(true)
    await setup()
    const switcher = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'app-custom-select.business-switcher'
    )!
    expect(getComputedStyle(switcher).display).not.toBe('none')
    expect(switcher.getBoundingClientRect().width).toBeGreaterThan(0)
  })
})

@Component({ standalone: true, template: '' })
class StubPageComponent {}

/** The outlet is needed: the router runs a reused route's canDeactivate only for an activated outlet. */
@Component({
  standalone: true,
  imports: [HeaderComponent, RouterOutlet],
  template: '<app-header /><router-outlet />'
})
class ShellWithOutletComponent {}

describe('HeaderComponent sign-out on a protected page (plan 750)', () => {
  let fixture: ComponentFixture<ShellWithOutletComponent>
  let router: Router
  let allowLeave = true
  const logout = jasmine.createSpy('logout')

  beforeEach(async () => {
    allowLeave = true
    logout.calls.reset()
    logout.and.returnValue(of(null))
    await TestBed.configureTestingModule({
      imports: [ShellWithOutletComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        permissionStub,
        provideRouter([
          {
            path: 'dashboard',
            component: StubPageComponent,
            canActivate: [authGuard],
            canDeactivate: [() => allowLeave],
            runGuardsAndResolvers: 'paramsOrQueryParamsChange'
          },
          { path: 'inventory', component: StubPageComponent, canActivate: [authGuard] }
        ]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana' }),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout
          }
        }
      ]
    }).compileComponents()
    router = TestBed.inject(Router)
    fixture = TestBed.createComponent(ShellWithOutletComponent)
    fixture.detectChanges()
  })

  /** Presses the name button and waits for the router and the handler to settle. */
  const pressSignOut = async () => {
    fixture.detectChanges()
    ;(fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.auth-username-btn')!.click()
    await new Promise<void>((resolve) => setTimeout(resolve, 50))
  }

  it('signs out from the bare dashboard', async () => {
    await router.navigateByUrl('/dashboard')
    await pressSignOut()
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('goes to the dashboard from another protected page, then signs out', async () => {
    let urlAtLogout = ''
    logout.and.callFake(() => {
      urlAtLogout = router.url
      return of(null)
    })
    await router.navigateByUrl('/inventory')
    await pressSignOut()
    expect(logout).toHaveBeenCalledTimes(1)
    expect(urlAtLogout).toBe('/dashboard')
  })

  it('stays signed in when the dashboard tab refuses to be left', async () => {
    await router.navigateByUrl('/dashboard?tab=metadata')
    allowLeave = false
    await pressSignOut()
    expect(logout).not.toHaveBeenCalled()
    expect(router.url).toBe('/dashboard?tab=metadata')
  })
})

describe('HeaderComponent sign out of all devices (plan 792)', () => {
  let fixture: ComponentFixture<HeaderComponent>
  const signOutEverywhere = jasmine.createSpy('signOutEverywhere')
  const confirmOpen = jasmine.createSpy('open')
  const userMsg = { onSetSuccessMsg: jasmine.createSpy('ok'), onSetErrorMsg: jasmine.createSpy('err') }

  beforeEach(async () => {
    signOutEverywhere.calls.reset()
    signOutEverywhere.and.returnValue(of({ ok: true }))
    confirmOpen.calls.reset()
    userMsg.onSetSuccessMsg.calls.reset()
    userMsg.onSetErrorMsg.calls.reset()
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        permissionStub,
        provideRouter([{ path: 'dashboard', component: StubPageComponent }]),
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: UserMsgService, useValue: userMsg },
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana' }),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null),
            signOutEverywhere
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  })

  const press = async () => {
    ;(fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.user-chip button[aria-label="sign_out_everywhere"]')!
      .click()
    await new Promise<void>((resolve) => setTimeout(resolve, 20))
  }

  it('asks first and does nothing on cancel', async () => {
    confirmOpen.and.resolveTo(false)
    await press()
    expect(confirmOpen).toHaveBeenCalledWith('sign_out_everywhere_confirm', jasmine.anything())
    expect(signOutEverywhere).not.toHaveBeenCalled()
  })

  it('signs out everywhere on confirm', async () => {
    confirmOpen.and.resolveTo(true)
    await press()
    expect(signOutEverywhere).toHaveBeenCalledTimes(1)
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
  })

  it('shows the error toast when the server call fails', async () => {
    confirmOpen.and.resolveTo(true)
    signOutEverywhere.and.returnValue(throwError(() => new Error('boom')))
    await press()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledTimes(1)
    expect(userMsg.onSetSuccessMsg).not.toHaveBeenCalled()
  })
})

describe('HeaderComponent open payments permission and module (plan 880)', () => {
  const canMoney = signal(true)
  const owed = {
    _id: 'e1',
    stage: 'finished',
    pricing: { foodCost: 0, revenue: 1000, profit: 0, profitPct: null, partial: false, computedAt: 1 }
  }
  let fixture: ComponentFixture<HeaderComponent>

  beforeEach(async () => {
    canMoney.set(true)
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        // the real open-balance service here
        inboxOnlyStub,
        provideRouter([]),
        { provide: PermissionService, useValue: { isOwner_: signal(false), can: () => canMoney() } },
        {
          provide: MenuEventDataService,
          useValue: { allMenuEvents_: signal([owed]), ensureLoaded: () => Promise.resolve() }
        },
        {
          provide: UserService,
          useValue: {
            isLoggedIn: () => true,
            user_: signal({ _id: 'u1', name: 'dana' }),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false,
            logout: () => of(null)
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  })

  const host = () => fixture.nativeElement as HTMLElement
  const links = () => host().querySelectorAll('a[href="/menu-library?balances=1"]').length
  const openProfile = () => {
    host().querySelector<HTMLButtonElement>('.bottom-nav__profile .bottom-nav__item')!.click()
    fixture.detectChanges()
  }

  it('is in the top row and in the phone profile menu', () => {
    expect(links()).toBe(1)
    openProfile()
    expect(links()).toBe(2)
  })

  it('is absent without the money permission', () => {
    canMoney.set(false)
    fixture.detectChanges()
    openProfile()
    expect(links()).toBe(0)
  })

  it('is absent without the events module', () => {
    modulesOn.set(['frontdesk'])
    fixture.detectChanges()
    openProfile()
    expect(links()).toBe(0)
  })
})

describe('HeaderComponent guide button (plan 1031)', () => {
  @Component({ standalone: true, template: '' })
  class BlankComponent {}

  let fixture: ComponentFixture<HeaderComponent>
  const button = () => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="tour-open"]')
  const goTo = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url)
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        permissionStub,
        provideRouter([
          { path: 'dashboard', component: BlankComponent },
          { path: 'inventory', component: BlankComponent }
        ]),
        {
          provide: UserService,
          useValue: {
            isLoggedIn: signedIn,
            user_: computed(() => (signedIn() ? { _id: 'u1', name: 'dana' } : null)),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false
          }
        }
      ]
    }).compileComponents()
    signedIn.set(true)
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
    TestBed.flushEffects()
    const step = { anchor: null, title: 't', text: 'x' }
    TestBed.inject(HttpTestingController)
      .expectOne('/assets/data/tours.he.json')
      .flush([{ id: 'dashboard', routes: ['/dashboard'], readyAnchor: 'a', steps: [step, step] }])
  })

  it('is absent on a route without a tour and present on /dashboard', async () => {
    await goTo('/inventory')
    expect(button()).toBeNull()
    await goTo('/dashboard')
    expect(button()).not.toBeNull()
    expect(button()!.getAttribute('data-tour')).toBe('header-guide')
  })
})

describe("HeaderComponent assistant's button (plan 1058)", () => {
  const canShow = signal(true)
  const isOpen = signal(false)
  const isTablet = signal(false)
  let toggle: jasmine.Spy
  let fixture: ComponentFixture<HeaderComponent>

  const button = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="header-assistant"]')

  beforeEach(async () => {
    canShow.set(true)
    isOpen.set(false)
    isTablet.set(false)
    toggle = jasmine.createSpy('toggle').and.callFake(() => isOpen.update((open) => !open))
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, HttpClientTestingModule, LucideAngularModule.pick(HEADER_ICONS)],
      providers: [
        moduleStub,
        inboxStub,
        permissionStub,
        provideRouter([]),
        {
          provide: AssistantPanelService,
          useValue: { canShow_: canShow, isOpen_: isOpen, isTablet_: isTablet, toggle }
        },
        {
          provide: UserService,
          useValue: {
            isLoggedIn: signedIn,
            user_: computed(() => (signedIn() ? { _id: 'u1', name: 'dana' } : null)),
            isPlatformAdmin_: signal(false),
            isOwner_: signal(false),
            acting_: signal(null),
            homeBusinessId_: signal(null),
            consumeAccessEndedNotice: () => false
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    fixture.detectChanges()
  })

  it('stands beside the brand only for who may use the assistant', () => {
    expect(button()!.closest('.brand-section')).not.toBeNull()
    canShow.set(false)
    fixture.detectChanges()
    expect(button()).toBeNull()
  })

  it('opens and closes the panel and says which it is', () => {
    expect(button()!.getAttribute('aria-expanded')).toBe('false')
    expect(button()!.getAttribute('aria-controls')).toBeNull()
    button()!.click()
    fixture.detectChanges()
    expect(toggle).toHaveBeenCalledOnceWith(button())
    expect(button()!.getAttribute('aria-expanded')).toBe('true')
    expect(button()!.getAttribute('aria-controls')).toBe('assistant-panel')
    expect(button()!.classList).toContain('c-is-on')
    expect(button()!.getAttribute('aria-label')).toBeTruthy()
  })

  it('has a tooltip only on a tablet, where its word is hidden', () => {
    const tip = () =>
      fixture.debugElement.query(By.css('[data-testid="header-assistant"]')).injector.get(TooltipDirective).appTooltip()
    expect(tip()).toBeNull()
    isTablet.set(true)
    fixture.detectChanges()
    expect(tip()).toBeTruthy()
  })
})
