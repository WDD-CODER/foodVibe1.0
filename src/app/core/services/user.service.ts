import { computed, DestroyRef, inject, Injector, Injectable, signal } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Router } from '@angular/router'
import { User } from '../models/user.model'
import type { BusinessKind } from '@schemas/modules-pure'
import { catchError, firstValueFrom, from, map, Observable, of, switchMap, tap, throwError } from 'rxjs'
import { UserMsgService } from './user-msg.service'
import { LoggingService } from './logging.service'
import { hashPassword } from '../utils/auth-crypto'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'
import { APP_RELOAD } from '../utils/app-reload.util'
import { clearReturningVisitor, markReturningVisitor } from '../utils/returning-visitor.util'
import { AuthError, SIGNED_OUT_REASON_CODES } from '../utils/auth-messages.util'

const SESSION_USER_KEY = 'loggedInUser'
const TOKEN_KEY = 'fv_token'
const ACCESS_ENDED_KEY = 'fv_access_ended'

/** 13 minutes — access token expires at 15m; refresh early to avoid 401s mid-session. */
const REFRESH_INTERVAL_MS = 13 * 60 * 1000
const SESSION_CHECK_INTERVAL_MS = 30 * 1000

export interface LoginCredentials {
  name: string
  password: string
}

/** Plan 870: why the last session ended (a code only, nothing personal); read once by the next sign-in window. */
const SIGNOUT_REASON_KEY = 'fv_signout_reason'

/** True only when the server answered that the session is over (401). */
function isSessionOver(err: unknown): boolean {
  return err instanceof HttpErrorResponse && err.status === 401
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private userMsgService = inject(UserMsgService)
  private logging = inject(LoggingService)
  private injector = inject(Injector)
  private appReload = inject(APP_RELOAD)

  private get http(): HttpClient {
    return this.injector.get(HttpClient)
  }

  private authBase = environment.authApiUrl

  private _user_ = signal<User | null>(this._loadUserFromSession())
  public user_ = this._user_.asReadonly()
  public readonly isPlatformAdmin_ = computed(() => this._user_()?.isPlatformAdmin === true)
  public readonly businessRole_ = computed(() => this._user_()?.businessRole ?? null)
  /** The owner of the active business (true for the platform admin acting inside one). */
  public readonly isOwner_ = computed(() => this._user_()?.businessRole === 'owner')
  /** The user's own business: `homeBusinessId`, else the active one. */
  public readonly homeBusinessId_ = computed(() => {
    const u = this._user_()
    return u?.homeBusinessId ?? u?.businessId ?? null
  })
  /** Set while the user works in a business that is not his own. */
  public readonly acting_ = computed<'consultant' | 'platform' | null>(() => this._user_()?.acting ?? null)
  /** The home business's modules while acting; empty at home. */
  public readonly homeModules_ = computed<string[]>(() => this._user_()?.homeModules ?? [])
  /** @deprecated use isPlatformAdmin_ */
  public readonly isAdmin_ = this.isPlatformAdmin_

  private _isDataReloading_ = signal(false)
  public isDataReloading_ = this._isDataReloading_.asReadonly()

  private _refreshTimer: ReturnType<typeof setInterval> | null = null
  private _sessionTimer: ReturnType<typeof setInterval> | null = null
  private _cleanup = inject(DestroyRef).onDestroy(() => this._stopRefreshTimer())
  private _onVisible = () => {
    if (document.visibilityState === 'visible' && this._sessionTimer !== null) this._checkSession()
  }

  public isLoggedIn = () => this._user_() !== null

  /** Rehydrates all data services after auth state changes (login or logout). Lazy-resolved to avoid circular DI. */
  private async _reloadDataServices(): Promise<void> {
    // Deferred import to break the circular DI chain:
    // UserService → StorageService → HttpStorageAdapter → UserService
    this._isDataReloading_.set(true)
    try {
      await Promise.all([
        import('./unit-registry.service').then((m) => this.injector.get(m.UnitRegistryService).reloadFromStorage()),
        import('./product-data.service').then((m) => this.injector.get(m.ProductDataService).reloadFromStorage()),
        import('./metadata-registry.service').then((m) =>
          this.injector.get(m.MetadataRegistryService).reloadFromStorage()
        ),
        import('./supplier-data.service').then((m) => this.injector.get(m.SupplierDataService).reloadFromStorage()),
        // Deferred services: only rehydrate if already loaded this session (avoid bootstrap GETs).
        // RecipeDataService/DishDataService joined this group in plan 304 M2 — they used to
        // auto-load in their own constructor, so unconditional reloadFromStorage() here was
        // harmless; now that they're deferred, doing it unconditionally would re-introduce the
        // exact bootstrap-time recipes/dishes fetch M2 removes.
        import('./recipe-data.service').then((m) => {
          const s = this.injector.get(m.RecipeDataService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./dish-data.service').then((m) => {
          const s = this.injector.get(m.DishDataService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./equipment-data.service').then((m) => {
          const s = this.injector.get(m.EquipmentDataService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./venue-data.service').then((m) => {
          const s = this.injector.get(m.VenueDataService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./menu-event-data.service').then((m) => {
          const s = this.injector.get(m.MenuEventDataService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./client-data.service').then((m) => {
          const s = this.injector.get(m.ClientDataService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./menu-section-categories.service').then((m) => {
          const s = this.injector.get(m.MenuSectionCategoriesService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        import('./preparation-registry.service').then((m) => {
          const s = this.injector.get(m.PreparationRegistryService)
          return s.hasLoaded() ? s.reloadFromStorage() : Promise.resolve()
        }),
        // Plan 322 M4: the dictionary's global/personal server overrides are fetched once at
        // APP_INITIALIZER time (before login, so unauthenticated) — refresh here so a login
        // mid-session picks up this user's actual overrides without a full page reload.
        import('./translation.service').then((m) => this.injector.get(m.TranslationService).loadGlobalDictionary())
      ])
    } finally {
      this._isDataReloading_.set(false)
    }
    await this._reopenOwnCopyOfRecipe()
  }

  /** A guest viewing /cook/:id holds the shared master copy. Once signed in, swap it for the
   *  user's own copy — otherwise every save on that page fails (the user doesn't own the master doc). */
  private async _reopenOwnCopyOfRecipe(): Promise<void> {
    if (!this.isLoggedIn()) return
    const [{ RecipeDataService }, { DishDataService }] = await Promise.all([
      import('./recipe-data.service'),
      import('./dish-data.service')
    ])
    const router = this.injector.get(Router)
    const match = /^\/cook\/([^/?#]+)/.exec(router.url)
    if (!match) return
    const id = decodeURIComponent(match[1])
    const own = [
      ...this.injector.get(RecipeDataService).allRecipes_(),
      ...this.injector.get(DishDataService).allDishes_()
    ]
    if (own.some((r) => r._id === id)) return
    const ownCopy = own.find((r) => r._masterId === id)
    if (ownCopy) await router.navigate(['/cook', ownCopy._id], { replaceUrl: true })
  }

  constructor() {
    // Local/slot: the auto-guest APP_INITIALIZER restores the session (or signs the guest in)
    // a second restore here would race it.
    if (environment.autoLoginGuest) return
    // Attempt silent session restore on page reload. Deferred: the request runs through
    // authInterceptor, which injects UserService — calling it mid-construction throws NG0200
    // (circular DI), and the error branch below then signed every user out on reload.
    queueMicrotask(() =>
      this.refreshToken().subscribe({
        error: (err: unknown) => {
          // Only a 401 says the session is over. No answer (status 0, 5xx, timeout) keeps the session.
          if (isSessionOver(err)) {
            // A visitor who never signed in gets no reason.
            if (this._user_() !== null) this.setSignOutReason(err)
            this._saveUserLocal(null)
            this.clearToken()
            return
          }
          this.logging.warn({
            event: 'auth.restore_unreachable',
            message: 'Session restore got no answer; session kept'
          })
        }
      })
    )
  }

  // -------------------------------------------------------------------------
  // Token helpers — public so auth interceptor can read/write fv_token
  // -------------------------------------------------------------------------

  storeToken(token: string): void {
    sessionStorage.setItem(TOKEN_KEY, token)
  }

  getToken(): string | null {
    return sessionStorage.getItem(TOKEN_KEY)
  }

  private clearToken(): void {
    sessionStorage.removeItem(TOKEN_KEY)
  }

  // -------------------------------------------------------------------------
  // Backend HTTP helpers
  // -------------------------------------------------------------------------

  /** Public — auth interceptor calls this on 401 to silently refresh the access token. */
  callBackendRefresh(): Observable<{ token: string; user?: User }> {
    return this.http.post<{ token: string; user?: User }>(
      `${this.authBase}${API.auth('refresh')}`,
      {},
      { withCredentials: true }
    )
  }

  // Login and signup set the fv_refresh cookie. Cross-origin (local/slot: app and API on
  // different ports) the browser drops it without withCredentials, so the previous session's
  // cookie (e.g. the dev guest admin) survives and a reload silently signs in as that user.
  private callBackendLogin(name: string, password: string): Observable<{ token: string; user: User }> {
    return this.http.post<{ token: string; user: User }>(
      `${this.authBase}${API.auth('login')}`,
      { name, password },
      { withCredentials: true }
    )
  }

  private callBackendSignup(
    newUser: User,
    hashedPassword: string,
    businessName: string,
    termsVersion: string,
    businessKind?: BusinessKind
  ): Observable<{ token: string; user: User }> {
    // Plan 948: the real name is sent only when it is not blank.
    const displayName = newUser.displayName?.trim()
    return this.http.post<{ token: string; user: User }>(
      `${this.authBase}${API.auth('signup')}`,
      {
        name: newUser.name,
        ...(displayName ? { displayName } : {}),
        email: newUser.email,
        imgUrl: newUser.imgUrl,
        password: hashedPassword,
        businessName,
        ...(businessKind ? { businessKind } : {}),
        termsVersion
      },
      { withCredentials: true }
    )
  }

  private callBackendLogout(): Observable<void> {
    return this.http.post<void>(`${this.authBase}${API.auth('logout')}`, {}, { withCredentials: true })
  }

  private callBackendGuestLogin(): Observable<{ token: string; user: User }> {
    return this.http.post<{ token: string; user: User }>(
      `${this.authBase}${API.auth('guest')}`,
      {},
      { withCredentials: true }
    )
  }

  public loginAsGuestBackend(): Observable<User> {
    return this.callBackendGuestLogin().pipe(
      tap(({ token, user }) => {
        this.storeToken(token)
        this._saveUserLocal(user)
        this._reloadDataServices()
      }),
      map(({ user }) => user)
    )
  }

  // -------------------------------------------------------------------------
  // Silent token refresh — used on construction and by the 13-minute timer
  // -------------------------------------------------------------------------

  /**
   * Posts to /auth/refresh using the httpOnly cookie.
   * On success: stores the new access token and (if user is not yet in session)
   * updates the user signal from the existing session storage.
   */
  refreshToken(): Observable<{ token: string; user?: User }> {
    return this.callBackendRefresh().pipe(
      tap(({ token, user }) => {
        this.storeToken(token)
        // Restore user signal from session if not already set (page reload case).
        const current = this._user_() ?? this._loadUserFromSession()
        const claims = this._tokenClaims(token)
        if (user && (!claims || claims.userId === user._id)) {
          // The server answers the full public user (terms version included): use it as login does.
          const changedUser = !!current && current._id !== user._id
          const movedBusiness = !!current && current._id === user._id && current.businessId !== user.businessId
          this._saveUserLocal(user)
          if (movedBusiness) {
            // The session now belongs to another business (a switch in another tab, or an access that
            // ended): reload the whole application so nothing of the previous business stays on screen.
            if (current?.acting && !user.acting) this._setAccessEndedNotice()
            this.appReload('/dashboard')
          } else if (changedUser) void this._reloadDataServices()
        } else if (claims && current?._id !== claims.userId) {
          // The refresh cookie belongs to someone else (another tab or slot signed in since):
          // the token decides who this session is, so the header never shows one user while
          // saves go out as another.
          this._saveUserLocal({
            _id: claims.userId,
            name: claims.name,
            ...(claims.displayName ? { displayName: claims.displayName } : {}),
            email: '',
            businessId: claims.businessId,
            businessRole: claims.businessRole,
            homeBusinessId: claims.homeBusinessId,
            acting: claims.acting,
            isPlatformAdmin: claims.isPlatformAdmin
          })
          if (current) void this._reloadDataServices()
        } else if (!this._user_() && current) {
          this._user_.set(current)
        }
        // Plan 872: a restored session (page reload) opens its live channel too; starting twice does nothing.
        if (this._user_() !== null) this._live('start')
      })
    )
  }

  /** userId / name / business claims from an access token's payload, or null when it can't be read. */
  private _tokenClaims(token: string): {
    userId: string
    name: string
    displayName?: string
    businessId?: string
    businessRole?: 'owner' | 'staff' | 'consultant'
    homeBusinessId?: string
    acting?: 'consultant' | 'platform'
    isPlatformAdmin: boolean
  } | null {
    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
      const claims = JSON.parse(new TextDecoder().decode(bytes)) as {
        userId?: string
        name?: string
        displayName?: string
        businessId?: string
        businessRole?: 'owner' | 'staff' | 'consultant'
        homeBusinessId?: string
        acting?: 'consultant' | 'platform'
        isPlatformAdmin?: boolean
      }
      return claims.userId
        ? {
            userId: claims.userId,
            name: claims.name ?? '',
            ...(claims.displayName ? { displayName: claims.displayName } : {}),
            businessId: claims.businessId,
            businessRole: claims.businessRole,
            homeBusinessId: claims.homeBusinessId,
            acting: claims.acting,
            isPlatformAdmin: claims.isPlatformAdmin === true
          }
        : null
    } catch {
      return null
    }
  }

  /** The business id inside an access token's payload, or null when it can't be read. */
  tokenBusinessId(token: string): string | null {
    return this._tokenClaims(token)?.businessId ?? null
  }

  /**
   * Switches the session into another business (`null` = back to the user's own). The open page is left
   * first so an unsaved-changes question can stop it (on the dashboard there is nothing to leave, and a
   * same-URL navigation resolves false, so it is skipped). On success the server's token replaces the
   * stored one and the whole application reloads: no signal of the previous business can survive.
   * Returns false when the switch did not happen.
   */
  async switchBusiness(businessId: string | null): Promise<boolean> {
    const router = this.injector.get(Router)
    if (router.url.split(/[?#]/)[0] !== '/dashboard' && !(await router.navigate(['/dashboard']))) return false
    try {
      const { token, user } = await firstValueFrom(
        this.http.post<{ token: string; user: User }>(
          `${this.authBase}${API.auth('switch-business')}`,
          { businessId },
          { withCredentials: true }
        )
      )
      this.storeToken(token)
      this._saveUserLocal(user)
      this.appReload('/dashboard')
      return true
    } catch {
      return false
    }
  }

  /** True once after a session lost its access to a business; reading clears it. */
  consumeAccessEndedNotice(): boolean {
    try {
      const had = sessionStorage.getItem(ACCESS_ENDED_KEY) === '1'
      if (had) sessionStorage.removeItem(ACCESS_ENDED_KEY)
      return had
    } catch {
      return false
    }
  }

  /** Plan 870: keeps why a refresh ended the session (only the codes that mean "ended"; a code, nothing else). */
  setSignOutReason(refreshErr: unknown): void {
    const code = AuthError.from(refreshErr).code
    if (!SIGNED_OUT_REASON_CODES.includes(code)) return
    try {
      sessionStorage.setItem(SIGNOUT_REASON_KEY, code)
    } catch {
      /* private mode: the reason is lost, the sign-out still happens */
    }
  }

  /** Plan 870: the reason code once, then gone; null when the person signed out themselves or there is none. */
  consumeSignOutReason(): string | null {
    try {
      const code = sessionStorage.getItem(SIGNOUT_REASON_KEY)
      if (code) sessionStorage.removeItem(SIGNOUT_REASON_KEY)
      return code
    } catch {
      return null
    }
  }

  private _setAccessEndedNotice(): void {
    try {
      sessionStorage.setItem(ACCESS_ENDED_KEY, '1')
    } catch {
      /* private mode: the notice is lost, the reload still happens */
    }
  }

  private _startRefreshTimer(): void {
    this._stopRefreshTimer(false)
    this._refreshTimer = setInterval(() => {
      this.refreshToken().subscribe({ error: () => {} })
    }, REFRESH_INTERVAL_MS)
    this._startSessionTimer()
  }

  /** Plan 871: asks the server every 30 s (visible tab only) whether the session still stands; a SESSION_ENDED answer goes through the interceptor's refresh, which signs out with the reason. */
  private _checkSession(): void {
    if (!this.isLoggedIn() || document.visibilityState !== 'visible') return
    this.http.get<{ ok: boolean }>(`${this.authBase}${API.auth('session')}`, { withCredentials: true }).subscribe({
      error: () => {
        /* network errors are ignored: the next tick retries */
      }
    })
  }

  /** Plan 872: the live channel runs while a session does. Lazy-resolved (LiveService injects this service). */
  private _live(action: 'start' | 'stop'): void {
    void import('./live.service')
      .then((m) => this.injector.get(m.LiveService)[action]())
      .catch(() => {
        /* a destroyed injector (tests, teardown): there is no channel to start or stop */
      })
  }

  private _startSessionTimer(): void {
    this._stopSessionTimer()
    this._live('start')
    this._sessionTimer = setInterval(() => this._checkSession(), SESSION_CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', this._onVisible)
  }

  private _stopSessionTimer(): void {
    if (this._sessionTimer !== null) {
      clearInterval(this._sessionTimer)
      this._sessionTimer = null
    }
    document.removeEventListener('visibilitychange', this._onVisible)
  }

  private _stopRefreshTimer(endLive = true): void {
    if (endLive) this._live('stop')
    this._stopSessionTimer()
    if (this._refreshTimer !== null) {
      clearInterval(this._refreshTimer)
      this._refreshTimer = null
    }
  }

  // -------------------------------------------------------------------------
  // Public auth methods
  // -------------------------------------------------------------------------

  public signup(
    newUser: User,
    password: string,
    businessName: string,
    termsVersion: string,
    businessKind?: BusinessKind
  ) {
    return from(hashPassword(password)).pipe(
      switchMap((hashedPassword) =>
        this.callBackendSignup(newUser, hashedPassword, businessName, termsVersion, businessKind)
      ),
      tap(({ token, user }) => {
        this.storeToken(token)
        this._saveUserLocal(user)
        this._startRefreshTimer()
        this._reloadDataServices()
        this.logging.info({ event: 'auth.signup', message: 'Signup success', context: { userId: user._id } })
      }),
      map(({ user }) => user),
      // Plan 870: the server's code and details travel on (an AuthError); the screen turns them into a message.
      catchError((err: unknown) => throwError(() => AuthError.from(err)))
    )
  }

  public logout() {
    const userId = this._user_()?._id
    return of(null).pipe(
      tap(() => {
        this._stopRefreshTimer()
        this._saveUserLocal(null)
        this.clearToken()
        clearReturningVisitor()
        this._reloadDataServices()
        this.callBackendLogout().subscribe({ error: () => {} })
        this.logging.info({ event: 'auth.logout', message: 'Logout', context: userId ? { userId } : undefined })
      })
    )
  }

  public login(credentials: LoginCredentials) {
    const { name, password } = credentials

    return this.callBackendLogin(name, password).pipe(
      tap(({ token, user }) => {
        this.storeToken(token)
        this._saveUserLocal(user)
        this._startRefreshTimer()
        this.logging.info({ event: 'auth.login', message: 'Login success', context: { userId: user._id } })
        this._reloadDataServices()
      }),
      map(({ user }) => user),
      // Plan 870: the code (INVALID_CREDENTIALS, ACCOUNT_LOCKED + retryAt, ...) travels on whole.
      catchError((err: unknown) => throwError(() => AuthError.from(err)))
    )
  }

  /**
   * Plan 791: the invited person picks a name and password; the server signs them in as staff. ADR 0041: an owner link
   * also takes the owner's own `email` (the server reads it for an owner link only).
   */
  public acceptInvite(token: string, name: string, password: string, termsVersion: string, email?: string) {
    return from(hashPassword(password)).pipe(
      switchMap((hashedPassword) =>
        this.http.post<{ token: string; user: User }>(
          `${this.authBase}${API.auth('accept-invite')}`,
          { token, name, password: hashedPassword, termsVersion, ...(email && { email }) },
          { withCredentials: true }
        )
      ),
      tap(({ token: accessToken, user }) => {
        this.storeToken(accessToken)
        this._saveUserLocal(user)
        this._startRefreshTimer()
        this._reloadDataServices()
        this.logging.info({ event: 'auth.invite_accepted', message: 'Invite accepted', context: { userId: user._id } })
      }),
      map(({ user }) => user),
      catchError((err: unknown) => throwError(() => AuthError.from(err)))
    )
  }

  /** Plan 886: the signed-in person chooses their own password (sent plain, as `/login` does); stores the returned user. */
  public setOwnPassword(plain: string): Observable<User> {
    return this.http
      .post<{ user: User }>(
        `${this.authBase}${API.auth('change-own-password')}`,
        { password: plain.trim() },
        { withCredentials: true }
      )
      .pipe(
        map(({ user }) => user),
        tap((user) => this._saveUserLocal(user)),
        catchError((err: unknown) => throwError(() => AuthError.from(err)))
      )
  }

  /** Plan 791: ends every session of this person on the server, then signs out here. On failure nothing changes locally. */
  public signOutEverywhere() {
    const userId = this._user_()?._id
    return this.http
      .post<{ ok: boolean }>(`${this.authBase}${API.auth('logout-all')}`, {}, { withCredentials: true })
      .pipe(
        tap(() => {
          this._stopRefreshTimer()
          this._saveUserLocal(null)
          this.clearToken()
          clearReturningVisitor()
          this._reloadDataServices()
          this.logging.info({
            event: 'auth.logout_all',
            message: 'Signed out everywhere',
            context: userId ? { userId } : undefined
          })
        }),
        map(() => undefined)
      )
  }

  _saveUserLocal(user: User | null): void {
    this._user_.set(user && { ...user })
    this._saveUserToSession(user)
    if (user) markReturningVisitor()
  }

  private _loadUserFromSession(): User | null {
    try {
      const raw = sessionStorage.getItem(SESSION_USER_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  private _saveUserToSession(user: User | null): void {
    if (user) {
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user))
    } else {
      sessionStorage.removeItem(SESSION_USER_KEY)
    }
  }
}
