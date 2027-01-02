import { DOCUMENT } from '@angular/common'
import {
  afterNextRender,
  computed,
  effect,
  inject,
  Injectable,
  Injector,
  signal,
  untracked,
  type Signal
} from '@angular/core'
import { NavigationEnd, Router } from '@angular/router'
import { filter } from 'rxjs'
import { LARGE_QUERY, PHONE_QUERY, TABLET_QUERY } from '@utils/breakpoints'
import { environment } from '../../../environments/environment'
import { LayoutModeService } from './layout-mode.service'
import { UserService } from './user.service'

/** The panel's width beside the page; `--assistant-w` is this only while the panel is open on a large screen. */
const PANEL_WIDTH = '26rem'

/** The address without its query and fragment. */
export const pathOf = (url: string): string => url.split(/[?#]/)[0]

/**
 * Plan 1058: the one place that knows whether the assistant's panel is open. The top bar's button, the flame's menu
 * and the app frame all read it. A reload starts closed; signing out closes it; on a phone, where the panel hides the
 * page, a move to another page closes it too.
 */
@Injectable({ providedIn: 'root' })
export class AssistantPanelService {
  private readonly user_ = inject(UserService)
  private readonly layout_ = inject(LayoutModeService)
  private readonly router_ = inject(Router)
  private readonly document_ = inject(DOCUMENT)
  private readonly injector_ = inject(Injector)

  readonly isPhone_ = this.matches_(PHONE_QUERY)
  readonly isTablet_ = this.matches_(TABLET_QUERY)
  private readonly isLarge_ = this.matches_(LARGE_QUERY)

  private readonly urlNow_ = signal(this.router_.url)
  /** The address of the open page. */
  readonly url_ = this.urlNow_.asReadonly()

  /** The server answers 404 in production until the module key exists, so the assistant is left out there. */
  private readonly isProduction_ = environment.production
  /** Only a signed-in member, never on the welcome page or a public (bare) page. */
  readonly canShow_ = computed(
    () => !this.isProduction_ && this.user_.isLoggedIn() && !this.layout_.bare_() && !this.url_().startsWith('/welcome')
  )

  private readonly open_ = signal(false)
  readonly isOpen_ = this.open_.asReadonly()

  /** The button the panel was opened from: it gets the focus back. */
  private from_: HTMLElement | null = null
  private isPressed_ = false

  constructor() {
    this.router_.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((event) => {
      const url = (event as NavigationEnd).urlAfterRedirects
      const moved = pathOf(url) !== pathOf(this.urlNow_())
      this.urlNow_.set(url)
      if (moved && this.isPhone_()) this.shut_()
    })
    effect(() => {
      if (!this.canShow_()) untracked(() => this.shut_())
    })
    effect(() => {
      const width = this.open_() && this.isLarge_() ? PANEL_WIDTH : '0px'
      this.document_.documentElement.style.setProperty('--assistant-w', width)
    })
  }

  /** True when a press opened the panel: on a phone only then does the box take the focus (and the keyboard open). */
  openedByPress(): boolean {
    return this.isPressed_
  }

  open(from?: HTMLElement | null): void {
    if (!this.canShow_()) return
    this.from_ = from ?? null
    this.isPressed_ = !!from
    this.open_.set(true)
  }

  close(): void {
    if (!this.open_()) return
    const target = this.from_
    this.shut_()
    if (!target) return
    // After the render: the flame is hidden while the panel is open.
    afterNextRender(
      () => {
        if (target.isConnected) target.focus()
      },
      { injector: this.injector_ }
    )
  }

  toggle(from?: HTMLElement | null): void {
    if (this.open_()) this.close()
    else this.open(from)
  }

  private shut_(): void {
    this.open_.set(false)
    this.from_ = null
  }

  private matches_(query: string): Signal<boolean> {
    const list = inject(DOCUMENT).defaultView?.matchMedia(query)
    const matches = signal(!!list?.matches)
    list?.addEventListener('change', (event) => matches.set(event.matches))
    return matches.asReadonly()
  }
}
