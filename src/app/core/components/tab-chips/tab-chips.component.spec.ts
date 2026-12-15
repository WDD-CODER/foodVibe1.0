import { Component, computed, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter, Router, RouterLink } from '@angular/router'
import { By } from '@angular/platform-browser'
import {
  CalendarDays,
  ClipboardCheck,
  FileText,
  Inbox,
  LayoutGrid,
  ListChecks,
  LucideAngularModule,
  Settings,
  Stethoscope,
  Trash2,
  Wrench
} from 'lucide-angular'

import { TabChipsComponent } from './tab-chips.component'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TranslationService } from '@services/translation.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { UserService } from '@services/user.service'
import { FrontDeskBadgeService } from '@services/front-desk-badge.service'
import { InboxBadgeService } from '@services/inbox-badge.service'
import type { ModuleKey } from '@schemas/modules-pure'
import { ModuleService } from '@services/module.service'
import type { Recipe } from '@models/recipe.model'
import type { User } from '@models/user.model'

@Component({ selector: 'app-blank-stub', template: '', standalone: true })
class BlankStubComponent {}

/** Plan 620: every module on by default; a case sets `modulesOn` to turn some off. */
const ALL_MODULES: ModuleKey[] = ['events', 'event_logistics', 'frontdesk', 'ai_create']
const modulesOn = signal<ModuleKey[]>(ALL_MODULES)
const moduleStub = {
  provide: ModuleService,
  useValue: { has: (keys: ModuleKey | readonly ModuleKey[]) => [keys].flat().some((key) => modulesOn().includes(key)) }
}
const pending = signal(0)
beforeEach(() => {
  modulesOn.set(ALL_MODULES)
  pending.set(0)
})

describe('TabChipsComponent', () => {
  let fixture: ComponentFixture<TabChipsComponent>
  let component: TabChipsComponent
  let router: Router
  let mockTranslation: jasmine.SpyObj<TranslationService>

  beforeEach(async () => {
    mockTranslation = jasmine.createSpyObj('TranslationService', [
      'translate',
      'resolveUnit',
      'resolveCategory',
      'resolveAllergen',
      'resolveSectionCategory',
      'resolvePreparationCategory'
    ])
    mockTranslation.translate.and.callFake((k: string) => k)

    await TestBed.configureTestingModule({
      imports: [
        TabChipsComponent,
        LucideAngularModule.pick({
          ...TEST_LUCIDE_ICONS,
          Wrench,
          ClipboardCheck,
          CalendarDays,
          Inbox,
          Settings,
          FileText,
          LayoutGrid,
          Stethoscope,
          ListChecks,
          Trash2
        })
      ],
      providers: [
        moduleStub,
        provideRouter([
          { path: 'dashboard', component: BlankStubComponent },
          { path: 'venues', component: BlankStubComponent },
          { path: 'suppliers', component: BlankStubComponent },
          { path: 'trash', component: BlankStubComponent },
          { path: 'inventory/list', component: BlankStubComponent },
          { path: 'inventory/equipment', component: BlankStubComponent },
          { path: 'inventory/invoices', component: BlankStubComponent },
          { path: 'inventory/count', component: BlankStubComponent },
          { path: 'inventory/par', component: BlankStubComponent },
          { path: 'inventory/reorder', component: BlankStubComponent },
          { path: 'inventory/waste', component: BlankStubComponent },
          { path: 'diagnosis', component: BlankStubComponent },
          { path: 'settings', component: BlankStubComponent },
          { path: 'clients', component: BlankStubComponent },
          { path: 'inbox', component: BlankStubComponent },
          { path: 'frontdesk/knowledge', component: BlankStubComponent },
          { path: 'restaurant-menu', component: BlankStubComponent },
          { path: 'restaurant-menu/sales', component: BlankStubComponent },
          { path: 'prep-sheets', component: BlankStubComponent },
          { path: 'daily-prep', component: BlankStubComponent }
        ]),
        { provide: TranslationService, useValue: mockTranslation },
        { provide: FrontDeskBadgeService, useValue: { waitingCount_: signal(0) } },
        { provide: InboxBadgeService, useValue: { pendingCount_: pending } }
      ]
    }).compileComponents()

    router = TestBed.inject(Router)
    fixture = TestBed.createComponent(TabChipsComponent)
    component = fixture.componentInstance
  })

  it('should create', async () => {
    await router.navigateByUrl('/dashboard')
    fixture.detectChanges()
    expect(component).toBeTruthy()
  })

  it('should render the dashboard chip group on /dashboard', async () => {
    await router.navigateByUrl('/dashboard')
    fixture.detectChanges()
    const links = fixture.debugElement.queryAll(By.directive(RouterLink))
    const paths = links.map((de) => de.injector.get(RouterLink).href)
    expect(paths).toEqual(jasmine.arrayContaining(['/venues', '/dashboard?tab=metadata', '/suppliers', '/trash']))
  })

  it('should render products, equipment, invoices, stock count then par chips on the inventory screens', async () => {
    for (const url of [
      '/inventory/list',
      '/inventory/equipment',
      '/inventory/invoices',
      '/inventory/count',
      '/inventory/par',
      '/inventory/reorder'
    ]) {
      await router.navigateByUrl(url)
      fixture.detectChanges()
      const links = fixture.debugElement.queryAll(By.directive(RouterLink))
      const paths = links.map((de) => de.injector.get(RouterLink).href)
      expect(paths).toEqual([
        '/inventory/list',
        '/inventory/equipment',
        '/inventory/invoices',
        '/inventory/count',
        '/inventory/par',
        '/inventory/reorder',
        '/inventory/waste'
      ])
    }
  })

  it('adds the diagnosis chip last, on the inventory and diagnosis screens, only with the consultant_diag module (plan 634)', async () => {
    modulesOn.set([...ALL_MODULES, 'consultant_diag'])
    for (const url of ['/inventory/list', '/diagnosis']) {
      await router.navigateByUrl(url)
      fixture.detectChanges()
      const paths = fixture.debugElement
        .queryAll(By.directive(RouterLink))
        .map((de) => de.injector.get(RouterLink).href)
      expect(paths)
        .withContext(url)
        .toEqual([
          '/inventory/list',
          '/inventory/equipment',
          '/inventory/invoices',
          '/diagnosis',
          '/inventory/count',
          '/inventory/par',
          '/inventory/reorder',
          '/inventory/waste'
        ])
    }
    modulesOn.set(ALL_MODULES)
    await router.navigateByUrl('/diagnosis')
    fixture.detectChanges()
    expect(
      fixture.debugElement.queryAll(By.directive(RouterLink)).map((de) => de.injector.get(RouterLink).href)
    ).toEqual([
      '/inventory/list',
      '/inventory/equipment',
      '/inventory/invoices',
      '/inventory/count',
      '/inventory/par',
      '/inventory/reorder',
      '/inventory/waste'
    ])
  })

  it('shows the waste chip in the inventory group, active on /inventory/waste (plan 862)', async () => {
    await router.navigateByUrl('/inventory/waste')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const active = fixture.debugElement.query(By.css('a.c-chip--tab.active'))
    expect(active.injector.get(RouterLink).href).toBe('/inventory/waste')
    expect(active.nativeElement.textContent).toContain('waste_chip')
  })

  const chipIds = (): string[] =>
    fixture.debugElement.queryAll(By.css('a.c-chip--tab')).map((de) => de.injector.get(RouterLink).href ?? '')

  it('shows the 4 sub-page chips (no home chip) on the dashboard overview', async () => {
    await router.navigateByUrl('/dashboard')
    fixture.detectChanges()
    expect(chipIds()).toEqual(['/venues', '/dashboard?tab=metadata', '/suppliers', '/trash'])
    expect(fixture.debugElement.query(By.css('.c-chip--home'))).toBeNull()
  })

  it('replaces the current sub-page chip with the dashboard chip, in the same position', async () => {
    const cases: [string, string[]][] = [
      ['/venues', ['/dashboard', '/dashboard?tab=metadata', '/suppliers', '/trash']],
      ['/dashboard?tab=metadata', ['/venues', '/dashboard', '/suppliers', '/trash']],
      ['/suppliers', ['/venues', '/dashboard?tab=metadata', '/dashboard', '/trash']],
      ['/trash', ['/venues', '/dashboard?tab=metadata', '/suppliers', '/dashboard']]
    ]
    for (const [url, expected] of cases) {
      await router.navigateByUrl(url)
      fixture.detectChanges()
      expect(chipIds()).withContext(url).toEqual(expected)
      const home = fixture.debugElement.query(By.css('.c-chip--home'))
      expect(home).withContext(url).not.toBeNull()
      expect(fixture.debugElement.query(By.css('a.c-chip--tab.active')))
        .withContext(url)
        .toBeNull()
    }
  })

  it('updates on query-param-only navigation (metadata ↔ overview)', async () => {
    await router.navigateByUrl('/dashboard?tab=metadata')
    fixture.detectChanges()
    expect(chipIds()[1]).toBe('/dashboard')
    await router.navigateByUrl('/dashboard')
    fixture.detectChanges()
    expect(chipIds()[1]).toBe('/dashboard?tab=metadata')
  })

  it('maps /clients to the frontdesk group with the clients chip active (plan 547)', async () => {
    await router.navigateByUrl('/clients')
    fixture.detectChanges()
    expect(chipIds()).toEqual([
      '/requests',
      '/bookings',
      '/inbox',
      '/clients',
      '/frontdesk/knowledge',
      '/frontdesk/settings'
    ])
    await fixture.whenStable()
    fixture.detectChanges()
    const active = fixture.debugElement.query(By.css('a.c-chip--tab.active'))
    expect(active).not.toBeNull()
    expect(active.injector.get(RouterLink).href).toBe('/clients')
  })

  it('maps /inbox to the frontdesk group and shows the pending number only above 0 (plan 677)', async () => {
    await router.navigateByUrl('/inbox')
    fixture.detectChanges()
    expect(chipIds()).toContain('/inbox')
    expect(fixture.debugElement.query(By.css('[data-testid="inbox-count"]'))).toBeNull()
    pending.set(3)
    fixture.detectChanges()
    const count = fixture.debugElement.query(By.css('[data-testid="inbox-count"]'))
    expect(count.nativeElement.textContent.trim()).toBe('3')
  })

  it('adds the floor plan chip to the frontdesk group when tables is on (plan 665)', async () => {
    modulesOn.set([...ALL_MODULES, 'tables'])
    await router.navigateByUrl('/frontdesk/knowledge')
    fixture.detectChanges()
    expect(chipIds()).toEqual([
      '/requests',
      '/bookings',
      '/inbox',
      '/clients',
      '/frontdesk/knowledge',
      '/frontdesk/settings',
      '/frontdesk/floor-plan'
    ])
  })

  it('maps /frontdesk/knowledge to the frontdesk group with the knowledge chip active (plan 554)', async () => {
    await router.navigateByUrl('/frontdesk/knowledge')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const active = fixture.debugElement.query(By.css('a.c-chip--tab.active'))
    expect(active).not.toBeNull()
    expect(active.injector.get(RouterLink).href).toBe('/frontdesk/knowledge')
  })

  it('shows the menu and sales chips on both restaurant pages with dish_analysis, the right one active (plan 726)', async () => {
    modulesOn.set([...ALL_MODULES, 'dish_analysis'])
    for (const [url, active] of [
      ['/restaurant-menu', '/restaurant-menu'],
      ['/restaurant-menu/sales?month=2026-10', '/restaurant-menu/sales']
    ]) {
      await router.navigateByUrl(url)
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(chipIds()).withContext(url).toEqual(['/restaurant-menu', '/restaurant-menu/sales', '/daily-prep'])
      const lit = fixture.debugElement
        .queryAll(By.css('a.c-chip--tab.active'))
        .map((d) => d.injector.get(RouterLink).href)
      expect(lit).withContext(url).toEqual([active])
    }
  })

  it('shows the daily prep chip in the restaurant group only with dish_analysis, active on /daily-prep (plan 859)', async () => {
    modulesOn.set([...ALL_MODULES, 'dish_analysis'])
    await router.navigateByUrl('/daily-prep')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(chipIds()).toEqual(['/restaurant-menu', '/restaurant-menu/sales', '/daily-prep'])
    const lit = fixture.debugElement
      .queryAll(By.css('a.c-chip--tab.active'))
      .map((d) => d.injector.get(RouterLink).href)
    expect(lit).toEqual(['/daily-prep'])
  })

  it('hides the daily prep chip without dish_analysis (plan 859)', async () => {
    await router.navigateByUrl('/daily-prep')
    fixture.detectChanges()
    expect(chipIds()).not.toContain('/daily-prep')
  })

  it('hides the restaurant chip row without dish_analysis (plan 726)', async () => {
    await router.navigateByUrl('/restaurant-menu/sales')
    fixture.detectChanges()
    expect(chipIds()).toEqual([])
  })

  it('should render nothing on a route with no mapped chip group', async () => {
    await router.navigateByUrl('/settings')
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('nav.c-tab-chips'))).toBeNull()
  })

  it('hides the venues chip on /dashboard without events (plan 620)', async () => {
    modulesOn.set(['frontdesk', 'ai_create'])
    await router.navigateByUrl('/dashboard')
    fixture.detectChanges()
    expect(chipIds()).toEqual(['/dashboard?tab=metadata', '/suppliers', '/trash'])
  })

  it('shows the prep sheets chip in the menus group, active on /prep-sheets (plan 848)', async () => {
    await router.navigateByUrl('/prep-sheets')
    fixture.detectChanges()
    expect(chipIds()).toEqual([
      '/menu-library',
      '/events-calendar',
      '/day-schedule',
      '/menu-intelligence',
      '/prep-sheets'
    ])
    await fixture.whenStable()
    fixture.detectChanges()
    const active = fixture.debugElement
      .queryAll(By.css('a.c-chip--tab.active'))
      .map((de) => de.injector.get(RouterLink).href ?? '')
    expect(active).toEqual(['/prep-sheets'])
  })

  it('hides the prep sheets chip without the events module (plan 848)', async () => {
    modulesOn.set(['frontdesk'])
    await router.navigateByUrl('/prep-sheets')
    fixture.detectChanges()
    expect(chipIds()).not.toContain('/prep-sheets')
  })

  it('renders no chip row on /clients with frontdesk off and events on (plan 620)', async () => {
    modulesOn.set(['events'])
    await router.navigateByUrl('/clients')
    fixture.detectChanges()
    expect(chipIds()).toEqual([])
  })

  it('should scroll the pressed chip into view on click', async () => {
    await router.navigateByUrl('/dashboard')
    fixture.detectChanges()
    const chip = fixture.debugElement.query(By.directive(RouterLink)).nativeElement
    spyOn(chip, 'scrollIntoView')
    chip.click()
    expect(chip.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  })
})

describe('TabChipsComponent builder chip for staff (plan 476)', () => {
  const user_ = signal<User | null>(null)
  const recipes = [
    { _id: 'r1', createdBy: 'o1' },
    { _id: 'r2', createdBy: 's1' }
  ] as Recipe[]

  const chipPaths = async (url: string): Promise<string[]> => {
    const router = TestBed.inject(Router)
    const fixture = TestBed.createComponent(TabChipsComponent)
    await router.navigateByUrl(url)
    fixture.detectChanges()
    return fixture.debugElement.queryAll(By.css('a.c-chip--tab')).map((d) => d.injector.get(RouterLink).href ?? '')
  }

  beforeEach(async () => {
    user_.set(null)
    await TestBed.configureTestingModule({
      imports: [TabChipsComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Settings, Inbox })],
      providers: [
        moduleStub,
        provideRouter([
          { path: 'cook/:id', component: BlankStubComponent },
          { path: 'recipe-builder/:id', component: BlankStubComponent }
        ]),
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: FrontDeskBadgeService, useValue: { waitingCount_: signal(0) } },
        { provide: InboxBadgeService, useValue: { pendingCount_: pending } },
        {
          provide: KitchenStateService,
          useValue: { recipesById_: computed(() => new Map(recipes.map((r) => [r._id, r]))) }
        },
        { provide: UserService, useValue: { user_, isOwner_: computed(() => user_()?.businessRole === 'owner') } }
      ]
    }).compileComponents()
  })

  it("points the builder chip at a new recipe for staff on someone else's recipe", async () => {
    user_.set({ _id: 's1', name: 'c', email: 'c@x', businessId: 'b1', businessRole: 'staff' })
    expect(await chipPaths('/cook/r1')).toEqual(['/recipe-builder', '/cook/r1'])
  })

  it('keeps the recipe on the builder chip for staff on their own recipe', async () => {
    user_.set({ _id: 's1', name: 'c', email: 'c@x', businessId: 'b1', businessRole: 'staff' })
    expect(await chipPaths('/cook/r2')).toEqual(['/recipe-builder/r2', '/cook/r2'])
  })

  it('keeps the recipe on the builder chip for an owner', async () => {
    user_.set({ _id: 'o1', name: 'o', email: 'o@x', businessId: 'b1', businessRole: 'owner' })
    expect(await chipPaths('/cook/r1')).toEqual(['/recipe-builder/r1', '/cook/r1'])
  })
})

describe('TabChipsComponent monthly plan chip (plan 727)', () => {
  const user_ = signal<User | null>(null)

  const chipPaths = async (url = '/dashboard'): Promise<string[]> => {
    const router = TestBed.inject(Router)
    const fixture = TestBed.createComponent(TabChipsComponent)
    await router.navigateByUrl(url)
    fixture.detectChanges()
    return fixture.debugElement.queryAll(By.css('a.c-chip--tab')).map((d) => d.injector.get(RouterLink).href ?? '')
  }
  const as = (businessRole: 'owner' | 'staff' | 'consultant') =>
    user_.set({ _id: 'u1', name: 'n', email: 'n@x', businessId: 'b1', businessRole } as User)

  beforeEach(async () => {
    user_.set(null)
    modulesOn.set([...ALL_MODULES, 'monthly_plan'])
    await TestBed.configureTestingModule({
      imports: [TabChipsComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, CalendarDays })],
      providers: [
        moduleStub,
        provideRouter([
          { path: 'dashboard', component: BlankStubComponent },
          { path: 'monthly-plan', component: BlankStubComponent }
        ]),
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: FrontDeskBadgeService, useValue: { waitingCount_: signal(0) } },
        { provide: InboxBadgeService, useValue: { pendingCount_: signal(0) } },
        { provide: KitchenStateService, useValue: { recipesById_: computed(() => new Map()) } },
        { provide: UserService, useValue: { user_, isOwner_: computed(() => user_()?.businessRole === 'owner') } }
      ]
    }).compileComponents()
  })

  it('an owner of a business with the module sees the chip after suppliers', async () => {
    as('owner')
    expect(await chipPaths()).toEqual(['/venues', '/dashboard?tab=metadata', '/suppliers', '/monthly-plan', '/trash'])
  })

  it('a consultant sees the chip too', async () => {
    as('consultant')
    expect(await chipPaths()).toContain('/monthly-plan')
  })

  it('staff never see the chip', async () => {
    as('staff')
    expect(await chipPaths()).not.toContain('/monthly-plan')
  })

  it('with the module off nobody sees the chip', async () => {
    as('owner')
    modulesOn.set(ALL_MODULES)
    expect(await chipPaths()).not.toContain('/monthly-plan')
  })

  it('on the monthly plan page the chip is replaced by the dashboard chip in the same place', async () => {
    as('owner')
    expect(await chipPaths('/monthly-plan')).toEqual([
      '/venues',
      '/dashboard?tab=metadata',
      '/suppliers',
      '/dashboard',
      '/trash'
    ])
  })
})
