import { TestBed } from '@angular/core/testing'
import { AppComponent } from './app.component'
import { provideRouter, Router } from '@angular/router'
import { LoadingService } from '@services/loading.service'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideServiceWorker } from '@angular/service-worker'
import { HeaderComponent } from '../core/components/header/header.component'
import { UserMsg } from 'src/app/core/components/user-msg/user-msg.component'
import { UserMsgService } from '@services/user-msg.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { LayoutModeService } from '@services/layout-mode.service'
import { AssistantPanelService } from '@services/assistant-panel.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { ConversionService } from '@services/conversion.service'
import { UnitCreatorModal } from 'src/app/shared/unit-creator/unit-creator.component'
import { Component, Input, Output, EventEmitter, signal } from '@angular/core'
import { LucideAngularModule, Send } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

// 1. Rigorous Mock to replace the problematic production component
@Component({
  selector: 'app-unit-creator-modal',
  standalone: true,
  template: '<div class="mock-modal">Mock Unit Modal</div>'
})
class MockUnitCreatorModal {
  @Input() netUnitCost = 0
  @Output() unitSaved = new EventEmitter()
  @Output() closed = new EventEmitter()
  isOpen_ = () => false
}

@Component({ selector: 'app-plain-page', standalone: true, template: '<p>page</p>' })
class PlainPage {}

describe('AppComponent', () => {
  beforeEach(async () => {
    const mockUserMsgService = { msg_: signal(null) }
    // isCreatorOpen_ true so @defer (when …) mounts unit-creator-modal for the assertion below
    const mockUnitRegistry = { allUnits_: signal([]), isCreatorOpen_: signal(true) }

    await TestBed.configureTestingModule({
      imports: [AppComponent, HeaderComponent, UserMsg, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Send })],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // enabled: false registers a working no-op SwUpdate for DI without a real service worker.
        provideServiceWorker('ngsw-worker.js', { enabled: false }),
        { provide: UserMsgService, useValue: mockUserMsgService },
        { provide: UnitRegistryService, useValue: mockUnitRegistry },
        { provide: ConversionService, useValue: {} }
      ]
    })
      /**
       * 2. THE FIX: Override the AppComponent metadata
       * This REMOVES the real UnitCreatorModal and REPLACES it with our Mock.
       */
      .overrideComponent(AppComponent, {
        remove: { imports: [UnitCreatorModal] },
        add: { imports: [MockUnitCreatorModal] }
      })
      .compileComponents()
  })

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent)
    const app = fixture.componentInstance
    expect(app).toBeTruthy()
  })

  it("should have the 'foodVibe1.0' title", () => {
    const fixture = TestBed.createComponent(AppComponent)
    const app = fixture.componentInstance
    expect(app.title).toEqual('foodVibe1.0')
  })

  it('should render the core UI components', () => {
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    const compiled = fixture.nativeElement as HTMLElement

    // Eager shell only — unit-creator-modal is behind @defer (when isCreatorOpen_)
    expect(compiled.querySelector('app-header')).toBeTruthy()
    expect(compiled.querySelector('router-outlet')).toBeTruthy()
    // The toast and the confirm popup are behind @defer (plan 419): absent until a message or a confirm is open.
    expect(compiled.querySelector('app-user-msg')).toBeNull()
    expect(compiled.querySelector('app-confirm-modal')).toBeNull()
    expect(compiled.querySelector('app-hero-fab')).toBeTruthy()
  })

  it('mounts the confirm popup once a confirm is open', async () => {
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    void TestBed.inject(ConfirmModalService).open('are you sure')
    fixture.detectChanges()
    // The deferred chunk resolves on a later tick: poll for it instead of waiting for zone stability.
    const host = fixture.nativeElement as HTMLElement
    for (let i = 0; i < 40 && !host.querySelector('app-confirm-modal'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 25))
      fixture.detectChanges()
    }
    expect(host.querySelector('app-confirm-modal')).toBeTruthy()
  })

  it('hides the header, tab chips and hero button on a bare route (plan 555)', () => {
    TestBed.overrideProvider(LayoutModeService, { useValue: { bare_: signal(true) } })
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('app-header')).toBeNull()
    expect(host.querySelector('app-tab-chips')).toBeNull()
    expect(host.querySelector('app-hero-fab')).toBeNull()
    expect(host.querySelector('router-outlet')).toBeTruthy()
  })

  describe('the app overlay and a page with its own loader (plan 896)', () => {
    async function openRoute(path: string): Promise<HTMLElement> {
      const loading = signal(true)
      TestBed.overrideProvider(LoadingService, { useValue: { isLoading_: loading } })
      TestBed.overrideProvider(LayoutModeService, { useValue: { bare_: signal(true) } })
      const router = TestBed.inject(Router)
      router.resetConfig([
        { path: 'own', component: PlainPage, data: { ownLoader: true } },
        { path: 'blocking', component: PlainPage }
      ])
      const fixture = TestBed.createComponent(AppComponent)
      await router.navigateByUrl('/' + path)
      fixture.detectChanges()
      return fixture.nativeElement as HTMLElement
    }

    it('keeps the overlay off while the loading flag is up on a page that shows its own loader', async () => {
      const host = await openRoute('own')
      expect(host.querySelector('.app-content > app-loader')).toBeNull()
    })

    it('shows the overlay for the loading flag on a page without its own loader', async () => {
      const host = await openRoute('blocking')
      expect(host.querySelector('.app-content > app-loader')).not.toBeNull()
    })
  })

  describe('the round add button lane (plan 1004)', () => {
    let frame: HTMLIFrameElement

    afterEach(() => frame.remove())

    // The test window has one width: the app is laid out in an iframe of the wanted width, with the page's styles.
    function contentPadding(width: number): string {
      const fixture = TestBed.createComponent(AppComponent)
      fixture.detectChanges()
      const root = fixture.nativeElement as HTMLElement
      frame = document.body.appendChild(document.createElement('iframe'))
      frame.style.cssText = `width: ${width}px; height: 800px; border: 0`
      const doc = frame.contentDocument!
      const style = doc.head.appendChild(doc.createElement('style'))
      style.textContent = Array.from(document.styleSheets)
        .flatMap((sheet) => {
          // A cross-origin sheet (a web font another spec added) cannot be read, and its rules are not needed here.
          try {
            return Array.from(sheet.cssRules, (rule) => rule.cssText)
          } catch {
            return []
          }
        })
        .join('\n')
      doc.documentElement.style.setProperty('--page-end-bar', '4px')
      doc.documentElement.style.setProperty('--fab-lane', '76px')
      doc.body.appendChild(root)
      return frame.contentWindow!.getComputedStyle(root.querySelector('.app-content')!).paddingBottom
    }

    for (const width of [600, 820, 1023]) {
      it(`pads the page by the lane and the end space at ${width}px`, () => {
        expect(contentPadding(width)).toBe('80px')
      })
    }

    it('keeps the phone padding', () => {
      expect(contentPadding(400)).toBe('80px')
    })

    it('adds no padding on a desktop', () => {
      expect(contentPadding(1200)).toBe('0px')
    })
  })

  describe("the assistant's panel (plan 1058)", () => {
    afterEach(() => document.documentElement.style.removeProperty('--assistant-w'))

    it('moves the banner, the tabs and the page aside by --assistant-w, not the header', () => {
      const fixture = TestBed.createComponent(AppComponent)
      fixture.detectChanges()
      const host = fixture.nativeElement as HTMLElement
      document.body.appendChild(host)
      try {
        const frame = host.querySelector<HTMLElement>('.app-frame')!
        for (const selector of ['app-acting-banner', 'app-tab-chips', '.app-content']) {
          expect(frame.querySelector(selector)).withContext(selector).not.toBeNull()
        }
        expect(frame.querySelector('app-header')).toBeNull()
        expect(getComputedStyle(frame).paddingInlineEnd).toBe('0px')
        document.documentElement.style.setProperty('--assistant-w', '416px')
        expect(getComputedStyle(frame).paddingInlineEnd).toBe('416px')
      } finally {
        host.remove()
      }
    })

    it('mounts the panel only while it is open', async () => {
      const isOpen = signal(false)
      TestBed.overrideProvider(AssistantPanelService, {
        useValue: {
          isOpen_: isOpen,
          canShow_: signal(false),
          isPhone_: signal(false),
          isTablet_: signal(false),
          url_: signal('/'),
          openedByPress: () => false
        }
      })
      const fixture = TestBed.createComponent(AppComponent)
      fixture.detectChanges()
      const host = fixture.nativeElement as HTMLElement
      expect(host.querySelector('app-operator-widget')).toBeNull()
      isOpen.set(true)
      fixture.detectChanges()
      for (let i = 0; i < 40 && !host.querySelector('app-operator-widget'); i++) {
        await new Promise((resolve) => setTimeout(resolve, 25))
        fixture.detectChanges()
      }
      expect(host.querySelector('app-operator-widget')).not.toBeNull()
    })
  })

  it('shows the header, tab chips and hero button on a normal route (plan 555)', () => {
    TestBed.overrideProvider(LayoutModeService, { useValue: { bare_: signal(false) } })
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('app-header')).toBeTruthy()
    expect(host.querySelector('app-tab-chips')).toBeTruthy()
    expect(host.querySelector('app-hero-fab')).toBeTruthy()
  })
})
