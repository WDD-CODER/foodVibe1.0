import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Component, signal } from '@angular/core'
import { discardPeriodicTasks, fakeAsync, TestBed, tick } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import type { Config, Driver } from 'driver.js'
import { BusinessService } from '@services/business.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { User } from '@models/user.model'
import { TOUR_DRIVER_LOADER, TourService } from './tour.service'

@Component({ standalone: true, template: '' })
class BlankComponent {}

const OWNER: User = { _id: 'u1', name: 'chef', email: 'c@x.com', businessRole: 'owner', termsAcceptedVersion: '1' }
const ALL = ['dash-setup', 'dash-products', 'dash-recipes', 'header-support', 'header-guide']
/** Long enough for the wait to see the anchor and settle. */
const SETTLED = 1500

describe('TourService (plan 1031)', () => {
  const user = signal<User | null>(null)
  const isStaff = signal(false)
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
          { path: 'inventory', component: BlankComponent }
        ]),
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
    expect(titles()).toEqual(['tour_dash_welcome_title', 'tour_dash_products_title'])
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
    expect(titles()).not.toContain('tour_dash_setup_title')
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
    expect(titles()).toContain('tour_dash_setup_title')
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

  it('a navigation while the tour runs ends it', fakeAsync(() => {
    ALL.forEach((name) => anchor(name))
    const service = open()
    open('/inventory', 0)
    expect(service.isRunning_()).toBeFalse()
    expect(user()!.toursSeen).toEqual(['dashboard'])
    discardPeriodicTasks()
  }))
})
