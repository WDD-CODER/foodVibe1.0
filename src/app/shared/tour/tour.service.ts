import { HttpClient } from '@angular/common/http'
import {
  computed,
  effect,
  inject,
  Injectable,
  InjectionToken,
  Injector,
  runInInjectionContext,
  signal,
  untracked
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { NavigationEnd, NavigationStart, Router } from '@angular/router'
import { filter } from 'rxjs'
import type { Config, DriveStep, Driver, PopoverDOM } from 'driver.js'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { environment } from '../../../environments/environment'
import { User } from '@models/user.model'
import { API } from '@services/http-storage.adapter'
import { TOURS } from './tour-registry'
import type { TourDef, TourStep } from './tour.types'

/** Loads the tour package on the first tour start, so it stays out of the initial bundle. Tests replace it. */
export const TOUR_DRIVER_LOADER = new InjectionToken<() => Promise<(options: Config) => Driver>>('TOUR_DRIVER_LOADER', {
  providedIn: 'root',
  factory: () => async () => (await import('driver.js')).driver
})

const TICK_MS = 200
const ANCHOR_TIMEOUT_MS = 10_000
/** Ticks the page must stay ready before an auto-start: cards that load after the ready anchor get to appear. */
const SETTLE_TICKS = 5
const MIN_STEPS = 2
/** After a step changes the box is hidden while it moves: a second press of a double-click lands on the dimmed page. */
const STEP_MOVE_MS = 500
const FORCE_KEY = 'fv_tour_force'

/** Plan 1031: the one guided-tour engine (a wrapper around driver.js). */
@Injectable({ providedIn: 'root' })
export class TourService {
  private readonly router_ = inject(Router)
  private readonly userService_ = inject(UserService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly logging_ = inject(LoggingService)
  private readonly http_ = inject(HttpClient)
  private readonly loadDriver_ = inject(TOUR_DRIVER_LOADER)
  private readonly injector_ = inject(Injector)

  private readonly url_ = signal(this.router_.url)
  private readonly running_ = signal(false)
  readonly isRunning_ = this.running_.asReadonly()
  readonly hasTourForRoute_ = computed(() => this.tourFor_(this.url_()) !== null)

  /** Tours that already ran in this page load, per user: a failed save or the force flag never restarts one. */
  private readonly ran_ = new Set<string>()
  private waiting_: { tourId: string; timer: ReturnType<typeof setInterval> } | null = null
  private driver_: Driver | null = null
  private isStarting_ = false
  private movedAt_ = 0
  /** Counts navigations, so a start that was still loading the package when the user left is dropped. */
  private navigation_ = 0

  constructor() {
    // Closed before the page's leave guard runs: an open tour would take the presses on the guard's window.
    this.router_.events
      .pipe(
        filter((e) => e instanceof NavigationStart),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        this.navigation_++
        this.driver_?.destroy()
      })
    this.router_.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        this.navigation_++
        this.url_.set(this.router_.url)
        this.cancelWait_()
        this.driver_?.destroy()
        this.look_()
      })
    // A silent sign-in, a new password and an accepted terms window bring no navigation.
    effect(() => {
      this.userService_.user_()
      untracked(() => this.look_())
    })
  }

  /** Starts the current route's tour, seen or not. */
  async startForCurrentRoute(): Promise<void> {
    const tour = this.tourFor_(this.url_())
    if (!tour) return
    this.cancelWait_()
    await this.start_(tour)
  }

  markSeen(ids: string[]): void {
    const user = this.userService_.user_()
    if (!user) return
    const seen = user.toursSeen ?? []
    if (ids.every((id) => seen.includes(id))) return
    this.userService_._saveUserLocal({ ...user, toursSeen: [...new Set([...seen, ...ids])] })
    this.http_
      .post<{ user: User }>(`${environment.authApiUrl}${API.auth('tours-seen')}`, { ids }, { withCredentials: true })
      .subscribe({
        next: (res) => {
          // Signed out or switched user while the request ran: the answer is not stored.
          if (this.userService_.user_()?._id === user._id) this.userService_._saveUserLocal(res.user)
        },
        error: () =>
          this.logging_.warn({
            event: 'tour.seen.failed',
            message: 'Seen tour could not be saved',
            context: { userId: user._id }
          })
      })
  }

  private tourFor_(url: string): TourDef | null {
    const [path, query = ''] = url.split('#')[0].split('?')
    const params = new URLSearchParams(query)
    return (
      TOURS.find(
        (tour) =>
          (path === tour.route || path.startsWith(`${tour.route}/`)) &&
          !(tour.notWithQuery && params.has(tour.notWithQuery))
      ) ?? null
    )
  }

  private mayAutoStart_(tour: TourDef): boolean {
    const user = this.userService_.user_()
    if (!user || user.acting || user.mustChangePassword || !user.termsAcceptedVersion) return false
    if (this.ran_.has(this.ranKey_(tour)) || this.running_()) return false
    if (this.isForced_()) return true
    return !navigator.webdriver && !(user.toursSeen ?? []).includes(tour.id)
  }

  private ranKey_(tour: TourDef): string {
    return `${this.userService_.user_()?._id}:${tour.id}`
  }

  private isForced_(): boolean {
    try {
      return localStorage.getItem(FORCE_KEY) === '1'
    } catch {
      return false
    }
  }

  /** Begins waiting for the current route's tour when it may start by itself; one wait at a time. */
  private look_(): void {
    const tour = this.tourFor_(this.url_())
    if (!tour || !this.mayAutoStart_(tour)) {
      this.cancelWait_()
      return
    }
    if (this.waiting_?.tourId === tour.id) return
    this.cancelWait_()
    let missingMs = 0
    let readyTicks = 0
    let dataMs = 0
    const hasData = tour.watchData && runInInjectionContext(this.injector_, tour.watchData)
    const timer = setInterval(() => {
      if (!this.mayAutoStart_(tour)) {
        this.cancelWait_()
        return
      }
      if (!this.sized_(tour.readyAnchor)) {
        readyTicks = 0
        missingMs += TICK_MS
        if (missingMs >= ANCHOR_TIMEOUT_MS) this.cancelWait_()
        return
      }
      // Data that never arrives does not cancel the tour: after the timeout it starts without that step.
      if (hasData && !hasData() && (dataMs += TICK_MS) < ANCHOR_TIMEOUT_MS) {
        readyTicks = 0
        return
      }
      if (document.querySelector('.c-modal-overlay')) {
        readyTicks = 0
        return
      }
      if (++readyTicks < SETTLE_TICKS) return
      this.cancelWait_()
      void this.start_(tour)
    }, TICK_MS)
    this.waiting_ = { tourId: tour.id, timer }
  }

  private cancelWait_(): void {
    if (this.waiting_) clearInterval(this.waiting_.timer)
    this.waiting_ = null
  }

  /** The element of a selector when it takes room on the screen, else null. */
  private sized_(selector: string): Element | null {
    const el = document.querySelector(selector)
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0 ? el : null
  }

  private driveSteps_(tour: TourDef): DriveStep[] {
    const isStaff = this.permission_.isStaff_()
    return tour.steps.filter((step) => !(step.ownerOnly && isStaff)).flatMap((step) => this.driveStep_(step))
  }

  /** The package step, or nothing when the step's anchor is not on the screen. */
  private driveStep_(step: TourStep): DriveStep[] {
    const element = step.anchor === null ? null : this.sized_(step.anchor)
    if (step.anchor !== null && !element) return []
    return [
      {
        ...(element && { element }),
        popover: {
          title: this.translation_.translate(step.titleKey),
          description: this.translation_.translate(step.textKey),
          ...(step.side && { side: step.side })
        }
      }
    ]
  }

  private async start_(tour: TourDef): Promise<void> {
    if (this.isStarting_ || this.running_()) return
    this.isStarting_ = true
    const navigation = this.navigation_
    try {
      const createDriver = await this.loadDriver_()
      if (navigation !== this.navigation_) return
      const steps = this.driveSteps_(tour)
      if (steps.length < MIN_STEPS) return
      this.drive_(tour, steps, createDriver)
    } catch (err) {
      this.logging_.warn({ event: 'tour.start.failed', message: 'Tour could not start', context: { err: String(err) } })
    } finally {
      this.isStarting_ = false
    }
  }

  private drive_(tour: TourDef, steps: DriveStep[], createDriver: (options: Config) => Driver): void {
    const focused = document.activeElement as HTMLElement | null
    const userId = this.userService_.user_()?._id
    this.ran_.add(this.ranKey_(tour))
    this.running_.set(true)
    const stopKeys = this.mirrorArrowKeys_()
    const stopFollowing = this.followActiveElement_()
    this.driver_ = createDriver({
      steps,
      showProgress: true,
      progressText: this.translation_.translate('tour_progress'),
      nextBtnText: this.translation_.translate('tour_next'),
      prevBtnText: this.translation_.translate('tour_prev'),
      doneBtnText: this.translation_.translate('tour_done'),
      closeBtnLabel: this.translation_.translate('close'),
      popoverClass: 'c-tour',
      disableActiveInteraction: true,
      onHighlightStarted: () => {
        this.movedAt_ = Date.now()
      },
      overlayClickBehavior: (_element, _step, { driver }) => {
        if (!this.isMoving_()) driver.destroy()
      },
      onPopoverRender: (popover, { driver }) => this.dressBox_(popover, driver),
      onDestroyed: () => {
        stopKeys()
        stopFollowing()
        this.driver_ = null
        this.running_.set(false)
        // Another user signed in while the tour was open: it is not theirs to have seen.
        if (this.userService_.user_()?._id === userId) this.markSeen([tour.id])
        focused?.focus()
      }
    })
    this.driver_.drive()
  }

  private isMoving_(): boolean {
    return Date.now() - this.movedAt_ < STEP_MOVE_MS
  }

  /**
   * The package reads the arrows left to right. The screen is Hebrew, so the left arrow goes forward and the right
   * one back; the capture phase keeps the package from seeing them. Returns the removal of the listener.
   */
  private mirrorArrowKeys_(): () => void {
    const onKeyup = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.stopImmediatePropagation()
      const driver = this.driver_
      if (!driver || this.isMoving_() || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowLeft') driver.moveNext()
      else if (driver.hasPreviousStep()) driver.movePrevious()
    }
    window.addEventListener('keyup', onKeyup, true)
    return () => window.removeEventListener('keyup', onKeyup, true)
  }

  /** A card that loads while the tour runs moves the page: the highlight follows its element. */
  private followActiveElement_(): () => void {
    let last: { element: Element; spot: string } | null = null
    const timer = setInterval(() => {
      const element = this.driver_?.getActiveElement()
      if (!element) return
      const { x, y, width, height } = element.getBoundingClientRect()
      const spot = [x, y, width, height].join()
      if (last?.element === element && last.spot !== spot) this.driver_?.refresh()
      last = { element, spot }
    }, TICK_MS)
    return () => clearInterval(timer)
  }

  /** Gives the package's box the app's buttons, the RTL direction and the row that leaves the tour. */
  private dressBox_(popover: PopoverDOM, driver: Driver): void {
    popover.wrapper.setAttribute('dir', 'rtl')
    popover.closeButton.classList.add('c-icon-btn')
    popover.nextButton.classList.add('c-btn-primary')
    popover.previousButton.classList.add('c-btn-ghost--sm')

    popover.wrapper.querySelector('.driver-popover-skip')?.remove()
    const row = document.createElement('div')
    row.className = 'driver-popover-skip'
    row.append(this.boxButton_('tour_skip', () => driver.destroy()))
    if (driver.isFirstStep()) {
      row.append(
        this.boxButton_('tour_never', () => {
          this.markSeen(TOURS.map((tour) => tour.id))
          driver.destroy()
        })
      )
    }
    popover.wrapper.append(row)
  }

  private boxButton_(labelKey: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'c-btn-ghost--sm'
    button.textContent = this.translation_.translate(labelKey)
    button.addEventListener('click', onClick)
    return button
  }
}
