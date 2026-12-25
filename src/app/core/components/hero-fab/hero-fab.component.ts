import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  NgZone,
  afterNextRender,
  computed,
  inject,
  signal
} from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router } from '@angular/router'
import { filter } from 'rxjs/operators'
import { Bot, LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { UserService } from '@services/user.service'
import type { HeroFabAction } from '@services/hero-fab.service'
import { HeroFabService } from '@services/hero-fab.service'
import { ModuleService } from '@services/module.service'
import { environment } from 'src/environments/environment'
import { OperatorWidgetComponent } from '../operator-widget/operator-widget.component'

const ENTITY_FORM_ROUTE = /^\/(inventory|inventory\/equipment|suppliers|venues)\/(add|edit\/[^/]+)$/
/** How long after the last vertical scroll the button comes back (plan 991). */
const RETURN_DELAY_MS = 400

@Component({
  selector: 'app-hero-fab',
  standalone: true,
  imports: [LucideAngularModule, TranslatePipe, OperatorWidgetComponent],
  templateUrl: './hero-fab.component.html',
  styleUrl: './hero-fab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeroFabComponent {
  private router = inject(Router)
  private destroyRef = inject(DestroyRef)
  private heroFab_ = inject(HeroFabService)
  private modules_ = inject(ModuleService)
  private host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private zone_ = inject(NgZone)
  private injector_ = inject(Injector)
  private window_ = inject(DOCUMENT).defaultView
  protected readonly isLoggedIn = inject(UserService).isLoggedIn

  readonly isExpanded_ = signal(false)
  readonly isOnMenuIntelligence_ = signal(false)
  readonly isOnRecipeBuilder_ = signal(false)
  readonly isOnWelcome_ = signal(false)
  /** The assistant widget (plan 1009). Only its option and its own close change it, so it stays open between pages. */
  protected readonly isAssistantOpen_ = signal(false)
  /** The server answers 404 in production until the module key exists, so the option is left out there. */
  protected readonly showAssistant_ = !environment.production
  /** Its own icon data: the button is on every page and needs no icon provider for this option. */
  protected readonly assistantIcon = Bot
  protected readonly isOnEntityForm_ = signal(false)
  /** True while the page, a list or a dialog body scrolls vertically (plan 991). */
  protected readonly hidden_ = signal(false)
  private readonly lastTop_ = new WeakMap<Element, number>()
  private timer_: ReturnType<typeof setTimeout> | null = null

  /** Actions to show: page-specific only; empty when no page has registered actions. */
  protected readonly effectiveActions_ = computed(() => {
    const state = this.heroFab_.pageActions()
    if (!state) return []
    return state.actions.filter((action) => !action.module || this.modules_.has(action.module))
  })

  /** Always rotate — chef-hat action is always present in the template. */
  protected readonly useGrowAnimation_ = computed(() => false)

  constructor() {
    const setRoute = (): void => {
      const url = this.router.url
      this.isOnMenuIntelligence_.set(url.includes('menu-intelligence'))
      this.isOnRecipeBuilder_.set(url.includes('recipe-builder'))
      this.isOnWelcome_.set(url.startsWith('/welcome'))
      this.isOnEntityForm_.set(ENTITY_FORM_ROUTE.test(url.split(/[?#]/)[0]))
      this.show_()
    }
    setRoute()
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(setRoute)

    // Scroll events do not bubble: capturing on window sees the page and every scroll area.
    const options = { capture: true, passive: true }
    const onScroll = (event: Event): void => this.onScroll_(event)
    this.zone_.runOutsideAngular(() => this.window_?.addEventListener('scroll', onScroll, options))
    this.destroyRef.onDestroy(() => {
      this.window_?.removeEventListener('scroll', onScroll, options)
      this.clearTimer_()
    })
  }

  toggle(): void {
    this.isExpanded_.update((v) => !v)
    if (this.isExpanded_()) this.show_()
  }

  collapse(): void {
    this.isExpanded_.set(false)
  }

  protected runAction(action: HeroFabAction): void {
    action.run()
    this.collapse()
  }

  goToRecipeBuilder(): void {
    this.collapse()
    void this.router.navigate(['/recipe-builder'])
  }

  protected openAssistant(): void {
    this.collapse()
    this.isAssistantOpen_.set(true)
  }

  protected onAssistantClosed(): void {
    this.isAssistantOpen_.set(false)
    afterNextRender(() => this.host_.nativeElement.querySelector<HTMLElement>('.fab-main')?.focus(), {
      injector: this.injector_
    })
  }

  protected onFocusIn(): void {
    this.show_()
  }

  private onScroll_(event: Event): void {
    if (!this.isVerticalScroll_(event.target)) return
    // Never hide an open menu or a button that has keyboard focus.
    if (this.isExpanded_() || this.host_.nativeElement.querySelector(':focus-visible')) return

    if (!this.hidden_()) this.hidden_.set(true)
    this.clearTimer_()
    this.timer_ = setTimeout(() => this.show_(), RETURN_DELAY_MS)
  }

  /** The page itself, or a scroll area outside this component whose scrollTop moved. */
  private isVerticalScroll_(target: EventTarget | null): boolean {
    if (target instanceof Document) return true
    if (!(target instanceof Element) || this.host_.nativeElement.contains(target)) return false
    if (target.scrollTop === (this.lastTop_.get(target) ?? 0)) return false
    this.lastTop_.set(target, target.scrollTop)
    return true
  }

  private show_(): void {
    this.clearTimer_()
    this.hidden_.set(false)
  }

  private clearTimer_(): void {
    if (this.timer_ !== null) clearTimeout(this.timer_)
    this.timer_ = null
  }
}
