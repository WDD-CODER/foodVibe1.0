import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Component, signal } from '@angular/core'
import { discardPeriodicTasks, fakeAsync, TestBed, tick } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import type { Config, Driver, PopoverDOM } from 'driver.js'
import type { ModuleKey } from '@schemas/modules-pure'
import { BusinessService } from '@services/business.service'
import { LoggingService } from '@services/logging.service'
import { ModuleService } from '@services/module.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { User } from '@models/user.model'
import { TourRegistryService } from './tour-registry.service'
import { TOUR_DRIVER_LOADER, TourService } from './tour.service'
import type { TourDef, TourStep } from './tour.types'

@Component({ standalone: true, template: '' })
class BlankComponent {}

const OWNER: User = { _id: 'u1', name: 'chef', email: 'c@x.com', businessRole: 'owner', termsAcceptedVersion: '1' }
const ALL = ['dash-setup', 'dash-products', 'dash-recipes', 'header-support', 'header-guide']
/** Long enough for the wait to see the anchor and settle. */
const SETTLED = 1500

const step = (anchor: string | null, title: string, extra: Partial<TourStep> = {}): TourStep => ({
  anchor,
  title,
  text: 'text',
  ...extra
})
const DASHBOARD: TourDef = {
  id: 'dashboard',
  routes: ['/dashboard'],
  notWithQuery: 'tab',
  readyAnchor: 'dash-products',
  steps: [
    step(null, 'welcome'),
    step('dash-setup', 'setup', { ownerOnly: true }),
    step('dash-products', 'products'),
    step('dash-recipes', 'recipes'),
    step('header-support', 'support'),
    step('header-guide', 'guide')
  ]
}
/** A tour of two boxes, told apart by its id. */
const boxes = (id: string, routes: string[], extra: Partial<TourDef> = {}): TourDef => ({
  id,
  routes,
  readyAnchor: 'dash-products',
  steps: [step(null, `${id}-1`), step(null, `${id}-2`)],
  ...extra
})

describe('TourService (plan 1031)', () => {
  const user = signal<User | null>(null)
  const isStaff = signal(false)
  const tours = signal<TourDef[]>([])
  const modules = signal<ModuleKey[]>([])
  let configs: Config[]
  let destroy: () => void
  let elements: HTMLElement[]
  let loadSetupStatus: jasmine.Spy
  let moves: jasmine.SpyObj<Pick<Driver, 'moveNext' | 'movePrevious' | 'refresh'>>
  let activeElement: Element | undefined

  function anchor(name: string, height = 10): HTMLElement {
    const el = document.createElement('div')
    el.dataset['tour'] = name
    el.style.cssText = `width: 10px; height: ${height}px`
    document.body.appendChild(el)
    elements.push(el)
    return el
  }

  function blocker(): HTMLElement {
    const el = document.createElement('div')
    el.className = 'c-modal-overlay'
    document.body.appendChild(el)
    elements.push(el)
    return el
  }

  const fakeDriver = (config: Config): Driver => {
    configs.push(config)
    const end = () => config.onDestroyed?.(undefined, {}, {} as never)
    return {
      drive: () => (destroy = end),
      destroy: end,
      ...moves,
      hasPreviousStep: () => true,
      getActiveElement: () => activeElement
    } as unknown as Driver
  }

  beforeEach(() => {
    configs = []
    elements = []
    user.set({ ...OWNER })
    isStaff.set(false)
    tours.set([DASHBOARD])
    modules.set([])
    loadSetupStatus = jasmine.createSpy('loadSetupStatus').and.callFake(() => Promise.resolve({}))
    moves = jasmine.createSpyObj('driver', ['moveNext', 'movePrevious', 'refresh'])
    activeElement = undefined
    destroy = () => undefined
    localStorage.removeItem('fv_tour_force')
    spyOnProperty(Navigator.prototype, 'webdriver', 'get').and.returnValue(false)
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'dashboard', component: BlankComponent },
          { path: 'inventory', component: BlankComponent },
          { path: '**', component: BlankComponent }
        ]),
        { provide: TourRegistryService, useValue: { tours_: tours } },
        {
          provide: ModuleService,
          useValue: { has: (key: ModuleKey) => modules().includes(key) }
        },
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UserService, useValue: { user_: user, _saveUserLocal: (u: User | null) => user.set(u) } },
        { provide: PermissionService, useValue: { isStaff_: isStaff, can: () => !isStaff() } },
        {
          provide: BusinessService,
          useValue: { business_: signal({ _id: 'b1' }), loadSetupStatus: () => loadSetupStatus() }
        },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['warn']) },
        { provide: TOUR_DRIVER_LOADER, useValue: () => Promise.resolve(fakeDriver) }
      ]
    })
  })

  afterEach(() => {
    // A tour left running would keep its key listener on the window and take the next test's arrows.
    destroy()
    elements.forEach((el) => el.remove())
    localStorage.removeItem('fv_tour_force')
  })

  /** Opens a URL with the service alive and lets the wait run. */
  function open(url = '/dashboard', ms = SETTLED): TourService {
    const service = TestBed.inject(TourService)
    void TestBed.inject(Router).navigateByUrl(url)
    tick()
    TestBed.flushEffects()
    tick(ms)
    return service
  }

  const titles = () => configs[0].steps!.map((step) => step.popover!.title)

  it('(1) a seen tour does not auto-start', fakeAsync(() => {
    user.set({ ...OWNER, toursSeen: ['dashboard'] })
    ALL.forEach((name) => anchor(name))
    open()
    expect(configs.length).toBe(0)
    discardPeriodicTasks()
  }))

  it('(2) a tour not seen auto-starts after its readyAnchor appears', fakeAsync(() => {
    const service = open()
    expect(configs.length).toBe(0)
    anchor('dash-products')
    anchor('dash-recipes')
    tick(SETTLED)
    expect(configs.length).toBe(1)
    expect(service.isRunning_()).toBeTrue()
    discardPeriodicTasks()
  }))

  it('(3) no auto-start under webdriver, unless the force flag is set', fakeAsync(() => {
    ;(Object.getOwnPropertyDescriptor(Navigator.prototype, 'webdriver')!.get as jasmine.Spy).and.returnValue(true)
    ALL.forEach((name) => anchor(name))
    open()
    expect(configs.length).toBe(0)
    localStorage.setItem('fv_tour_force', '1')
    user.set({ ...OWNER, toursSeen: ['dashboard'] })
    TestBed.flushEffects()
    tick(SETTLED)
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  const blocked: [string, Partial<User>][] = [
    ['acting', { acting: 'platform' }],
    ['a password to change', { mustChangePassword: true }],
    ['terms not accepted', { termsAcceptedVersion: null }]
  ]
  blocked.forEach(([what, patch]) => {
    it(`(4) no auto-start while ${what}; it starts once that is gone`, fakeAsync(() => {
      user.set({ ...OWNER, ...patch })
      ALL.forEach((name) => anchor(name))
      open()
      expect(configs.length).toBe(0)
      user.set({ ...OWNER })
      TestBed.flushEffects()
      tick(SETTLED)
      expect(configs.length).toBe(1)
      discardPeriodicTasks()
    }))
  })

  it('(4) no auto-start while a popup is open; it starts once the popup closes', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const popup = blocker()
    open('/dashboard', 30_000)
    expect(configs.length).toBe(0)
    popup.remove()
    tick(SETTLED)
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  it('(5) a missing or sizeless step is dropped, and the readyAnchor still starts the tour', fakeAsync(() => {
    anchor('dash-products')
    anchor('dash-recipes', 0)
    open()
    expect(titles()).toEqual(['welcome', 'products'])
    discardPeriodicTasks()
  }))

  it('(5) a tour left with fewer than 2 steps does not start', fakeAsync(() => {
    anchor('dash-products')
    const service = TestBed.inject(TourService)
    void TestBed.inject(Router).navigateByUrl('/dashboard')
    tick()
    elements[0].remove()
    void service.startForCurrentRoute()
    tick(SETTLED)
    expect(configs.length).toBe(0)
    discardPeriodicTasks()
  }))

  it('(6) ending a tour saves its id on the account', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const service = open()
    const mark = spyOn(service, 'markSeen').and.callThrough()
    destroy()
    expect(mark).toHaveBeenCalledOnceWith(['dashboard'])
    expect(user()!.toursSeen).toEqual(['dashboard'])
    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/auth/tours-seen'))
    expect(req.request.body).toEqual({ ids: ['dashboard'] })
    expect(req.request.withCredentials).toBeTrue()
    req.flush(null, { status: 500, statusText: 'Server error' })
    expect(user()!.toursSeen).toEqual(['dashboard'])
    expect(TestBed.inject(LoggingService).warn).toHaveBeenCalled()
    expect(service.isRunning_()).toBeFalse()
    discardPeriodicTasks()
  }))

  it('(7) startForCurrentRoute starts a seen tour', fakeAsync(() => {
    user.set({ ...OWNER, toursSeen: ['dashboard'] })
    ALL.forEach((name) => anchor(name))
    const service = open()
    void service.startForCurrentRoute()
    tick()
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  it('(8) an ended tour does not auto-start again in the same page load, also with the force flag', fakeAsync(() => {
    localStorage.setItem('fv_tour_force', '1')
    ALL.forEach((name) => anchor(name))
    open()
    destroy()
    open('/inventory')
    open('/dashboard')
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  it('(9) an ownerOnly step is dropped for a staff user', fakeAsync(() => {
    isStaff.set(true)
    ALL.forEach((name) => anchor(name))
    open()
    expect(titles()).not.toContain('setup')
    expect(titles().length).toBe(5)
    discardPeriodicTasks()
  }))

  it('(10) /dashboard?tab=metadata has no tour', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const service = open('/dashboard?tab=metadata')
    expect(configs.length).toBe(0)
    expect(service.hasTourForRoute_()).toBeFalse()
    discardPeriodicTasks()
  }))

  it('an auto-start waits for a late setup status, so the setup step is in the tour', fakeAsync(() => {
    let answer: () => void = () => undefined
    loadSetupStatus.and.returnValue(new Promise<void>((resolve) => (answer = resolve)))
    ALL.filter((name) => name !== 'dash-setup').forEach((name) => anchor(name))
    open('/dashboard', 3000)
    expect(configs.length).toBe(0)
    anchor('dash-setup')
    answer()
    tick(SETTLED)
    expect(titles()).toContain('setup')
    discardPeriodicTasks()
  }))

  it('a setup status that never arrives does not stop the tour', fakeAsync(() => {
    loadSetupStatus.and.returnValue(new Promise<void>(() => undefined))
    ALL.forEach((name) => anchor(name))
    open('/dashboard', 12_000)
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  it('a press on the dimmed page is ignored while the box moves, and ends the tour after', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    open()
    const config = configs[0]
    const press = config.overlayClickBehavior as unknown as (...args: unknown[]) => void
    const driver = jasmine.createSpyObj('driver', ['destroy'])
    ;(config.onHighlightStarted as unknown as () => void)()
    tick(90)
    press(undefined, {}, { driver })
    expect(driver.destroy).not.toHaveBeenCalled()
    tick(600)
    press(undefined, {}, { driver })
    expect(driver.destroy).toHaveBeenCalledTimes(1)
    destroy()
    discardPeriodicTasks()
  }))

  it('the left arrow goes forward and the right arrow back, until the tour ends', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    open()
    const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keyup', { key }))
    press('ArrowLeft')
    expect(moves.moveNext).toHaveBeenCalledTimes(1)
    press('ArrowRight')
    expect(moves.movePrevious).toHaveBeenCalledTimes(1)
    destroy()
    press('ArrowLeft')
    expect(moves.moveNext).toHaveBeenCalledTimes(1)
    discardPeriodicTasks()
  }))

  it('the highlight follows its element when the page moves it', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    open()
    activeElement = elements[1]
    tick(400)
    expect(moves.refresh).not.toHaveBeenCalled()
    elements[1].style.height = '50px'
    tick(400)
    expect(moves.refresh).toHaveBeenCalledTimes(1)
    destroy()
    discardPeriodicTasks()
  }))

  it('a second user in the same page load gets the tour the first one had', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    open()
    destroy()
    user.set(null)
    TestBed.flushEffects()
    user.set({ ...OWNER, _id: 'u2' })
    TestBed.flushEffects()
    tick(SETTLED)
    expect(configs.length).toBe(2)
    discardPeriodicTasks()
  }))

  it('a tour ended after another user signed in is not saved as seen by them', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    open()
    user.set({ ...OWNER, _id: 'u2' })
    destroy()
    expect(user()!.toursSeen).toBeUndefined()
    discardPeriodicTasks()
  }))

  it('the tour is closed before the leave guard of the page runs', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const service = TestBed.inject(TourService)
    let runningAtGuard: boolean | null = null
    const guard = () => {
      runningAtGuard = service.isRunning_()
      return false
    }
    TestBed.inject(Router).resetConfig([
      { path: 'dashboard', component: BlankComponent, canDeactivate: [guard] },
      { path: 'inventory', component: BlankComponent }
    ])
    open()
    expect(service.isRunning_()).toBeTrue()
    open('/inventory', 0)
    expect(runningAtGuard).toBeFalse()
    discardPeriodicTasks()
  }))

  /** The id of the tour that opens on a URL, or null when the URL has none. */
  function tourAt(url: string): string | null {
    configs = []
    const service = open(url, 0)
    void service.startForCurrentRoute()
    tick()
    const first = configs[0]?.steps![0].popover!.title ?? null
    destroy()
    return first && first.replace(/-1$/, '')
  }

  it('(plan 1033) a route matches segment by segment, :id any one segment, over the whole path', fakeAsync(() => {
    tours.set([boxes('builder', ['/recipe-builder', '/recipe-builder/:id'])])
    anchor('dash-products')
    expect(tourAt('/recipe-builder')).toBe('builder')
    expect(tourAt('/recipe-builder/r1?x=1')).toBe('builder')
    expect(tourAt('/recipe-builder/r1/more')).toBeNull()
    expect(tourAt('/recipe-builders')).toBeNull()
    discardPeriodicTasks()
  }))

  it('(plan 1033) a tour with a query wins, then the one with fewer :id segments', fakeAsync(() => {
    tours.set([
      boxes('any', ['/menu/:id']),
      boxes('new', ['/menu/new']),
      boxes('meta', ['/menu/:id'], { query: 'tab=metadata' })
    ])
    anchor('dash-products')
    expect(tourAt('/menu/new')).toBe('new')
    expect(tourAt('/menu/m1')).toBe('any')
    expect(tourAt('/menu/new?tab=metadata')).toBe('meta')
    discardPeriodicTasks()
  }))

  it('(plan 1033) a query must be in the URL', fakeAsync(() => {
    tours.set([boxes('meta', ['/dashboard'], { query: 'tab=metadata' })])
    anchor('dash-products')
    expect(tourAt('/dashboard')).toBeNull()
    expect(tourAt('/dashboard?tab=other')).toBeNull()
    expect(tourAt('/dashboard?tab=metadata&x=1')).toBe('meta')
    discardPeriodicTasks()
  }))

  it('(plan 1033) with fewer than 2 steps of the user there is no tour and no button', fakeAsync(() => {
    const owned = step(null, 'money', { ownerOnly: true })
    const events = step(null, 'events', { module: 'events' })
    tours.set([{ ...boxes('a', ['/dashboard']), steps: [step(null, 'intro'), owned, events] }])
    isStaff.set(true)
    anchor('dash-products')
    const service = open()
    expect(service.hasTourForRoute_()).toBeFalse()
    expect(configs.length).toBe(0)
    // The modules arrive: the step is the user's, and the look runs again.
    modules.set(['events'])
    TestBed.flushEffects()
    tick(SETTLED)
    expect(service.hasTourForRoute_()).toBeTrue()
    expect(titles()).toEqual(['intro', 'events'])
    discardPeriodicTasks()
  }))

  it('(plan 1033) the tour starts when the tours file arrives after the page', fakeAsync(() => {
    tours.set([])
    ALL.forEach((name) => anchor(name))
    const service = open()
    expect(service.hasTourForRoute_()).toBeFalse()
    tours.set([DASHBOARD])
    TestBed.flushEffects()
    tick(SETTLED)
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  it('(plan 1033) "no tours for me" saves all', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const service = open()
    const mark = spyOn(service, 'markSeen').and.callThrough()
    const popover = {
      wrapper: document.createElement('div'),
      closeButton: document.createElement('button'),
      nextButton: document.createElement('button'),
      previousButton: document.createElement('button')
    } as unknown as PopoverDOM
    const render = configs[0].onPopoverRender as unknown as (...args: unknown[]) => void
    render(popover, { driver: { isFirstStep: () => true, destroy } })
    const never = Array.from(popover.wrapper.querySelectorAll('button')).find((b) => b.textContent === 'tour_never')!
    never.click()
    expect(mark.calls.first().args).toEqual([['all']])
    expect(user()!.toursSeen).toContain('all')
    discardPeriodicTasks()
  }))

  it('(plan 1033) all stops every auto-start; the header button still works', fakeAsync(() => {
    user.set({ ...OWNER, toursSeen: ['all'] })
    ALL.forEach((name) => anchor(name))
    const service = open()
    expect(configs.length).toBe(0)
    void service.startForCurrentRoute()
    tick()
    expect(configs.length).toBe(1)
    discardPeriodicTasks()
  }))

  it('a navigation while the tour runs ends it', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const service = open()
    open('/inventory', 0)
    expect(service.isRunning_()).toBeFalse()
    expect(user()!.toursSeen).toEqual(['dashboard'])
    discardPeriodicTasks()
  }))
})
