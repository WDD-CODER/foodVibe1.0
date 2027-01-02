import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing'
import { NavigationEnd, Router, provideRouter } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { signal } from '@angular/core'
import { Subject } from 'rxjs'
import { AssistantPanelService } from '@services/assistant-panel.service'
import { HeroFabService } from '@services/hero-fab.service'
import { ModuleService } from '@services/module.service'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { HeroFabComponent } from './hero-fab.component'

describe('HeroFabComponent', () => {
  const aiOn = signal(true)
  const canShow = signal(true)
  const isPhone = signal(true)
  const isOpen = signal(false)
  let openPanel: jasmine.Spy
  beforeEach(() => {
    aiOn.set(true)
    canShow.set(true)
    isPhone.set(true)
    isOpen.set(false)
    openPanel = jasmine.createSpy('open').and.callFake(() => isOpen.set(true))
  })
  const create = (url: string): ComponentFixture<HeroFabComponent> => {
    TestBed.configureTestingModule({
      imports: [HeroFabComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        { provide: ModuleService, useValue: { has: () => aiOn() } },
        { provide: UserService, useValue: { isLoggedIn: () => false } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        {
          provide: AssistantPanelService,
          useValue: {
            canShow_: canShow,
            isPhone_: isPhone,
            isOpen_: isOpen,
            open: (from: HTMLElement) => openPanel(from)
          }
        }
      ]
    })
    spyOnProperty(TestBed.inject(Router), 'url', 'get').and.returnValue(url)
    const fixture = TestBed.createComponent(HeroFabComponent)
    fixture.detectChanges()
    return fixture
  }

  it('renders no floating button on /welcome', () => {
    const fixture = create('/welcome')
    expect(fixture.nativeElement.querySelector('.hero-fab-container')).toBeNull()
  })

  it('leaves out an action whose module is off and keeps the others (plan 620)', () => {
    const fixture = create('/dashboard')
    TestBed.inject(HeroFabService).setPageActions(
      [
        { labelKey: 'plain_action', icon: 'plus', run: () => {} },
        { labelKey: 'ai_action', icon: 'sparkles', run: () => {}, module: 'ai_create' }
      ],
      'replace'
    )
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('ai_action')
    aiOn.set(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('ai_action')
    expect(fixture.nativeElement.textContent).toContain('plain_action')
  })

  it('renders the floating button on /dashboard', () => {
    const fixture = create('/dashboard')
    expect(fixture.nativeElement.querySelector('.hero-fab-container')).not.toBeNull()
  })

  const hidesOnPhone = (url: string): boolean =>
    create(url).nativeElement.querySelector('.hero-fab-container').classList.contains('hide-on-phone')

  for (const url of [
    '/inventory/add',
    '/inventory/edit/abc',
    '/inventory/equipment/add',
    '/suppliers/edit/abc',
    '/venues/add',
    '/inventory/add?x=1'
  ]) {
    it('marks ' + url + ' as an entity form', () => {
      expect(hidesOnPhone(url)).toBeTrue()
    })
  }

  for (const url of ['/inventory/list', '/venues/view/abc', '/recipe-builder']) {
    it('does not mark ' + url + ' as an entity form', () => {
      expect(hidesOnPhone(url)).toBeFalse()
    })
  }

  describe('the assistant option (plans 1009, 1058)', () => {
    const find = (fixture: ComponentFixture<HeroFabComponent>, selector: string): HTMLElement | null =>
      fixture.nativeElement.querySelector(selector)
    const option = '[data-testid="fab-assistant"]'

    for (const url of ['/dashboard', '/recipe-builder']) {
      it('on a phone is the first line of the menu, with its name: ' + url, () => {
        const fixture = create(url)
        TestBed.inject(HeroFabService).setPageActions(
          [{ labelKey: 'plain_action', icon: 'plus', run: () => {} }],
          'replace'
        )
        fixture.detectChanges()
        const first = find(fixture, '.fab-actions')!.firstElementChild as HTMLElement
        expect(first.getAttribute('data-testid')).toBe('fab-assistant')
        expect(first.textContent!.trim()).toBe('op_fab_label')
        expect(first.classList).toContain('fab-action--named')
      })
    }

    it('is gone from 600px, and for whoever may not use the assistant', () => {
      const fixture = create('/dashboard')
      isPhone.set(false)
      fixture.detectChanges()
      expect(find(fixture, option)).toBeNull()
      isPhone.set(true)
      canShow.set(false)
      fixture.detectChanges()
      expect(find(fixture, option)).toBeNull()
    })

    it('is not on /welcome', () => {
      expect(create('/welcome').nativeElement.children.length).toBe(0)
    })

    it('opens the panel from the main button, closes the menu and hides the flame', () => {
      const fixture = create('/dashboard')
      const main = find(fixture, '[data-testid="fab-main"]')!
      main.click()
      fixture.detectChanges()
      find(fixture, option)!.click()
      fixture.detectChanges()
      expect(openPanel).toHaveBeenCalledOnceWith(main)
      expect(fixture.componentInstance.isExpanded_()).toBeFalse()
      expect(getComputedStyle(find(fixture, '.hero-fab-container')!).display).toBe('none')
      isOpen.set(false)
      fixture.detectChanges()
      expect(getComputedStyle(find(fixture, '.hero-fab-container')!).display).not.toBe('none')
    })
  })

  describe('while scrolling (plan 991)', () => {
    const added: HTMLElement[] = []
    afterEach(() => added.splice(0).forEach((el) => el.remove()))

    const setup = () => {
      const fixture = create('/dashboard')
      const find = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector)
      const box = find('.hero-fab-container')
      const main = find('.fab-main')
      const scroll = (target: EventTarget = document): void => {
        target.dispatchEvent(new Event('scroll'))
        fixture.detectChanges()
      }
      const wait = (ms: number): void => {
        tick(ms)
        fixture.detectChanges()
      }
      const isHidden = (): boolean => box.classList.contains('is-hidden')
      return { fixture, box, main, scroll, wait, isHidden }
    }

    it('hides on a page scroll and lets taps through', fakeAsync(() => {
      const { box, scroll, isHidden } = setup()
      scroll()
      expect(isHidden()).toBeTrue()
      expect(getComputedStyle(box).pointerEvents).toBe('none')
      flush()
    }))

    it('comes back 400 ms after the last scroll', fakeAsync(() => {
      const { scroll, wait, isHidden } = setup()
      scroll()
      wait(399)
      expect(isHidden()).toBeTrue()
      wait(1)
      expect(isHidden()).toBeFalse()

      scroll()
      wait(300)
      scroll()
      wait(300)
      expect(isHidden()).toBeTrue()
      wait(100)
      expect(isHidden()).toBeFalse()
      flush()
    }))

    it('ignores a sideways scroll and counts a vertical one of a scroll area', fakeAsync(() => {
      const { scroll, isHidden } = setup()
      const area = document.createElement('div')
      area.style.cssText = 'height: 50px; overflow: auto'
      const tall = document.createElement('div')
      tall.style.height = '500px'
      area.appendChild(tall)
      document.body.appendChild(area)
      added.push(area)

      scroll(area)
      expect(isHidden()).toBeFalse()
      area.scrollTop = 40
      scroll(area)
      expect(isHidden()).toBeTrue()
      flush()
    }))

    it('ignores a scroll inside its own container', fakeAsync(() => {
      const { box, scroll, isHidden } = setup()
      const inner = box.querySelector('.fab-actions') as HTMLElement
      spyOnProperty(inner, 'scrollTop', 'get').and.returnValue(40)
      scroll(inner)
      expect(isHidden()).toBeFalse()
      flush()
    }))

    it('stays while its menu is open', fakeAsync(() => {
      const { fixture, scroll, isHidden } = setup()
      fixture.componentInstance.toggle()
      scroll()
      expect(isHidden()).toBeFalse()
      flush()
    }))

    it('shows at once on focus and never hides with keyboard focus', fakeAsync(() => {
      const { fixture, main, scroll, isHidden } = setup()
      scroll()
      main.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      fixture.detectChanges()
      expect(isHidden()).toBeFalse()

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
      main.focus()
      expect(main.matches(':focus-visible')).toBeTrue()
      scroll()
      expect(isHidden()).toBeFalse()
      main.blur()
      flush()
    }))

    it('shows after a route change', fakeAsync(() => {
      const { fixture, scroll, isHidden } = setup()
      scroll()
      const events = TestBed.inject(Router).events as unknown as Subject<NavigationEnd>
      events.next(new NavigationEnd(1, '/dashboard', '/dashboard'))
      fixture.detectChanges()
      expect(isHidden()).toBeFalse()
      flush()
    }))

    it('keeps the hidden button focusable', fakeAsync(() => {
      const { main, scroll } = setup()
      scroll()
      expect(main.tabIndex).not.toBe(-1)
      expect(getComputedStyle(main).display).not.toBe('none')
      expect(getComputedStyle(main).visibility).not.toBe('hidden')
      flush()
    }))

    it('takes its resting shadow from the tokens', fakeAsync(() => {
      const { main } = setup()
      const root = getComputedStyle(document.documentElement)
      const probe = document.createElement('div')
      probe.style.boxShadow = ['--shadow-glow', '--shadow-card']
        .map((token) => root.getPropertyValue(token).trim())
        .join(', ')
      document.body.appendChild(probe)
      added.push(probe)

      expect(getComputedStyle(probe).boxShadow).not.toBe('none')
      expect(getComputedStyle(main).boxShadow).toBe(getComputedStyle(probe).boxShadow)
      flush()
    }))
  })
})
