import { ApplicationRef, Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { environment } from '../../../environments/environment'
import { AssistantPanelService } from './assistant-panel.service'
import { LayoutModeService } from './layout-mode.service'
import { UserService } from './user.service'

@Component({ selector: 'app-blank', standalone: true, template: '' })
class BlankComponent {}

/** Answers the app's media queries as a window of this width would. */
function fakeWidth(width: number): void {
  spyOn(window, 'matchMedia').and.callFake((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)?.[1]
    const max = /max-width:\s*(\d+)px/.exec(query)?.[1]
    const matches = (!min || width >= +min) && (!max || width <= +max)
    return { matches, addEventListener: () => {} } as unknown as MediaQueryList
  })
}

describe('AssistantPanelService (plan 1058)', () => {
  const isLoggedIn = signal(true)
  const bare = signal(false)
  let button: HTMLButtonElement

  beforeEach(() => {
    isLoggedIn.set(true)
    bare.set(false)
    button = document.body.appendChild(document.createElement('button'))
  })

  afterEach(() => {
    button.remove()
    document.documentElement.style.removeProperty('--assistant-w')
  })

  function create(width = 1600): AssistantPanelService {
    fakeWidth(width)
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'dashboard', component: BlankComponent },
          { path: 'inventory', component: BlankComponent },
          { path: 'welcome', component: BlankComponent }
        ]),
        { provide: UserService, useValue: { isLoggedIn } },
        { provide: LayoutModeService, useValue: { bare_: bare } }
      ]
    })
    const service = TestBed.inject(AssistantPanelService)
    TestBed.flushEffects()
    return service
  }

  const variable = (): string => {
    TestBed.flushEffects()
    return document.documentElement.style.getPropertyValue('--assistant-w')
  }

  it('opens, closes and gives the focus back to the button that opened it', () => {
    const panel = create()
    expect(panel.isOpen_()).toBeFalse()
    panel.open(button)
    expect(panel.isOpen_()).toBeTrue()
    expect(panel.openedByPress()).toBeTrue()
    button.blur()
    panel.close()
    TestBed.inject(ApplicationRef).tick()
    expect(panel.isOpen_()).toBeFalse()
    expect(document.activeElement).toBe(button)
  })

  it('toggles', () => {
    const panel = create()
    panel.toggle(button)
    expect(panel.isOpen_()).toBeTrue()
    panel.toggle(button)
    expect(panel.isOpen_()).toBeFalse()
  })

  it('closes quietly when the button it came from is gone', () => {
    const panel = create()
    panel.open(button)
    button.remove()
    panel.close()
    TestBed.inject(ApplicationRef).tick()
    expect(panel.isOpen_()).toBeFalse()
    expect(document.activeElement).not.toBe(button)
  })

  it('closes when the member signs out and shows nothing to a visitor', () => {
    const panel = create()
    panel.open(button)
    isLoggedIn.set(false)
    TestBed.flushEffects()
    expect(panel.isOpen_()).toBeFalse()
    expect(panel.canShow_()).toBeFalse()
    panel.open(button)
    expect(panel.isOpen_()).toBeFalse()
  })

  it('is left out in production, on a public page and on /welcome', async () => {
    const before = environment.production
    environment.production = true
    try {
      expect(create().canShow_()).toBeFalse()
    } finally {
      environment.production = before
    }

    TestBed.resetTestingModule()
    ;(window.matchMedia as jasmine.Spy).and.callThrough()
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'welcome', component: BlankComponent }]),
        { provide: UserService, useValue: { isLoggedIn } },
        { provide: LayoutModeService, useValue: { bare_: bare } }
      ]
    })
    const panel = TestBed.inject(AssistantPanelService)
    expect(panel.canShow_()).toBeTrue()
    bare.set(true)
    expect(panel.canShow_()).toBeFalse()
    bare.set(false)
    await TestBed.inject(Router).navigateByUrl('/welcome')
    expect(panel.canShow_()).toBeFalse()
  })

  for (const [width, wanted] of [
    [390, '0px'],
    [800, '0px'],
    [1439, '0px'],
    [1440, '26rem']
  ] as const) {
    it(`moves the page aside by ${wanted} at ${width}px`, () => {
      const panel = create(width)
      expect(variable()).toBe('0px')
      panel.open(button)
      expect(variable()).toBe(wanted)
      panel.close()
      expect(variable()).toBe('0px')
    })
  }

  for (const [width, stays] of [
    [390, false],
    [1280, true]
  ] as const) {
    it(`a page change ${stays ? 'leaves the panel open on a computer' : 'closes the panel on a phone'}`, async () => {
      const panel = create(width)
      const router = TestBed.inject(Router)
      await router.navigateByUrl('/dashboard')
      panel.open(button)
      await router.navigateByUrl('/dashboard?tab=2')
      expect(panel.isOpen_()).toBeTrue()
      await router.navigateByUrl('/inventory')
      expect(panel.isOpen_()).toBe(stays)
    })
  }
})
