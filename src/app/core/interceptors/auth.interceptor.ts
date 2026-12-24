import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http'
import { inject, Injector } from '@angular/core'
import { Router } from '@angular/router'
import { Observable, catchError, finalize, map, shareReplay, switchMap, tap, throwError, timeout } from 'rxjs'
import { LoggingService } from '@services/logging.service'
import { UserService } from '@services/user.service'
import { LIVE_TAB_ID } from '@services/live.service'
import { AuthModalService } from '@services/auth-modal.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { environment } from '../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import { readServerRefusal, saveRefusalMessage } from '@utils/server-refusal.util'
import {
  aiBudgetMessage,
  aiBusyTodayMessage,
  aiScanMessage,
  isAiBudgetExhausted,
  isDailyLimitReached,
  isScanAllowanceExhausted
} from '@utils/ai-error.util'

const REFRESH_URL = API.auth('refresh')
const LOGIN_URL = API.auth('login')
const LOG_PATH = API.log
const REFRESH_TIMEOUT_MS = 10_000
// Generic data API: its write limiter (server/routes/generic.js) answers 429. Auth and AI
// endpoints show their own 429 messages, so the toast is limited to this path.
const DATA_API_PATH = API.data('')

// Guard against concurrent 401s: only one refresh call in-flight at a time.
// Every 401 that arrives while it is pending subscribes to the same shared refresh and
// replays once it emits. refCount stays off so a cancelled first request (component
// destroyed mid-refresh) cannot abort the refresh the queued requests are waiting on.
let refreshInFlight$: Observable<string> | null = null

// Plan 632: one refresh at a time after a lost access, however many requests got the 401.
let accessEndedRefreshing = false

/** Asks the server where this session belongs now; the refresh reloads the application when the business moved. */
function refreshIntoCurrentBusiness(userService: UserService) {
  if (accessEndedRefreshing) return
  accessEndedRefreshing = true
  userService.refreshToken().subscribe({
    error: () => {
      accessEndedRefreshing = false
    },
    complete: () => {
      accessEndedRefreshing = false
    }
  })
}

/** `refreshErr` is the refresh answer that ended the session: its code becomes the reason the sign-in window shows once (plan 870). */
function signOut(userService: UserService, authModal: AuthModalService, router: Router, refreshErr?: unknown) {
  userService.logout().subscribe()
  if (refreshErr) userService.setSignOutReason(refreshErr)
  authModal.open('sign-in')
  router.navigate(['/dashboard'])
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const logging = inject(LoggingService)
  const userService = inject(UserService)
  const authModal = inject(AuthModalService)
  const router = inject(Router)
  // Resolved only on a 429: TranslationService loads its dictionary over HttpClient, so
  // injecting it eagerly here would be a circular dependency during its own construction.
  const injector = inject(Injector)

  // Only our own backend should ever see this token — third-party APIs called directly
  // from the browser (e.g. CloudinaryService's direct upload) must never get it, and
  // sending it cross-origin triggers a CORS preflight that provider won't allow anyway.
  // Same-origin deployments (e.g. Render) set apiUrl/authApiUrl to '' — '' .startsWith('')
  // is always true, so an empty base can't be used to test absolute third-party URLs
  // treat any relative request as our own backend instead.
  const isAbsolute = /^https?:\/\//i.test(req.url)
  const isOwnBackendRequest = isAbsolute
    ? (!!environment.apiUrl && req.url.startsWith(environment.apiUrl)) ||
      (!!environment.authApiUrl && req.url.startsWith(environment.authApiUrl))
    : true
  const token = userService.getToken()
  // Plan 872: the tab id lets the server mark a live notice `self` for the tab that made the change.
  const outgoing =
    token && isOwnBackendRequest
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}`, 'X-Tab-Id': LIVE_TAB_ID } })
      : req

  return next(outgoing).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) {
        // Do not attempt refresh for auth endpoints themselves — avoids infinite loop.
        // /login 401 means bad credentials — just propagate; no session to clear.
        // /refresh 401 means the refresh token is gone/expired — session truly dead, sign out.
        if (req.url.includes(LOGIN_URL)) {
          return throwError(() => err)
        }
        if (req.url.includes(REFRESH_URL)) {
          logging.info({ event: 'auth.session_expired', message: 'Session expired or unauthorized (401)' })
          if (userService.isLoggedIn()) {
            signOut(userService, authModal, router, err)
          }
          return throwError(() => err)
        }

        // Plan 632: the access to the business this session acted in was removed. Never replay: the
        // refresh puts the session in its own business and the application reloads there.
        if (err.error?.error === 'ACCESS_ENDED') {
          refreshIntoCurrentBusiness(userService)
          return throwError(() => err)
        }

        // Silent token refresh: call /auth/refresh (10s timeout), retry original request once.
        // The request that starts the refresh gets the refresh error; queued ones get their own 401.
        const startsRefresh = !refreshInFlight$
        if (!refreshInFlight$) {
          refreshInFlight$ = userService.callBackendRefresh().pipe(
            timeout(REFRESH_TIMEOUT_MS),
            map(({ token }) => token),
            tap({
              next: (token) => userService.storeToken(token),
              error: (refreshErr: unknown) => {
                // Only a 401 says the session is over; no answer (status 0, 5xx, timeout) keeps it.
                if (!(refreshErr instanceof HttpErrorResponse) || refreshErr.status !== 401) return
                logging.info({ event: 'auth.session_expired', message: 'Token refresh failed — signing out' })
                if (userService.isLoggedIn()) {
                  signOut(userService, authModal, router, refreshErr)
                }
              }
            }),
            finalize(() => {
              refreshInFlight$ = null
            }),
            shareReplay({ bufferSize: 1, refCount: false })
          )
        }

        return refreshInFlight$.pipe(
          catchError((refreshErr) => throwError(() => (startsRefresh ? refreshErr : err))),
          switchMap((newToken) => {
            // A request is replayed only into the business it was made for.
            if (token && userService.tokenBusinessId(token) !== userService.tokenBusinessId(newToken)) {
              refreshIntoCurrentBusiness(userService)
              return throwError(() => err)
            }
            return next(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}`, 'X-Tab-Id': LIVE_TAB_ID } }))
          })
        )
      }

      // Plan 736: the user's lifetime AI allowance is over. One toast with the contact email on every refused
      // attempt, and an info line: an expected refusal, not an app error.
      if (isAiBudgetExhausted(err)) {
        injector.get(UserMsgService).onSetErrorMsg(aiBudgetMessage(err, injector.get(TranslationService)))
        logging.info({ event: 'ai.budget_exhausted', message: req.url.split('?')[0] })
        return throwError(() => err)
      }

      // Plan 803: the invoice scans of the month are spent: its own toast, never the regular AI-calls text.
      if (isScanAllowanceExhausted(err)) {
        injector.get(UserMsgService).onSetErrorMsg(aiScanMessage(err, injector.get(TranslationService)))
        logging.info({ event: 'ai.scan_allowance_exhausted', message: req.url.split('?')[0] })
        return throwError(() => err)
      }

      // Plan 803: the free daily model ceiling (all models out): "busy right now, contact us", a scan with its own text.
      if (isDailyLimitReached(err)) {
        injector.get(UserMsgService).onSetErrorMsg(aiBusyTodayMessage(err, injector.get(TranslationService)))
        logging.info({ event: 'ai.busy_today', message: req.url.split('?')[0] })
        return throwError(() => err)
      }

      if (err.status === 429 && req.url.includes(DATA_API_PATH)) {
        injector.get(UserMsgService).onSetErrorMsg(injector.get(TranslationService).translate('rate_limited'))
      }

      // Plan 428: an expected refusal (the server's permission checker) gets a Hebrew toast and an info
      // line, not an app-error line.
      const forbidden = err.status === 403 && err.error?.messageKey === 'no_permission'
      if (forbidden) {
        injector.get(UserMsgService).onSetErrorMsg(injector.get(TranslationService).translate('no_permission'))
        logging.info({ event: 'http.forbidden', message: req.method })
      }

      // Plan 540: the server refused a write (strict schema check). One Hebrew toast that says why, and one
      // log line with the refused paths (Zod messages name the key, never a value) instead of the generic one.
      const refusal = readServerRefusal(err)
      const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
      if (refusal && isWrite) {
        const translation = injector.get(TranslationService)
        // Plan 995: a refused delete says the delete failed, never "save".
        const text =
          req.method === 'DELETE'
            ? translation.translate('delete_error_generic')
            : saveRefusalMessage(refusal, translation)
        injector.get(UserMsgService).onSetErrorMsg(text)
        const requestId = err.headers?.get('X-Request-Id') ?? undefined
        logging.error({
          event: 'save.refused',
          message: 'HTTP 400',
          context: {
            method: req.method,
            url: req.url.split('?')[0],
            status: 400,
            issues: refusal.issues.map(({ path, code, message }) => ({ path, code, message }))
          },
          ...(requestId ? { requestId } : {})
        })
        return throwError(() => err)
      }

      // LoggingService posts with plain fetch, so a failing log call never reaches here; the
      // check is a guard against ever logging a log failure in a loop.
      if (!forbidden && err.status && err.status >= 400 && err.status !== 404 && !req.url.endsWith(LOG_PATH)) {
        // The server echoes its request id on every response (Plan 383) — the same id is on
        // the server's own log line for this failure, so the two join in app_logs.
        const requestId = err.headers?.get('X-Request-Id') ?? undefined
        logging.error({
          event: 'http.error',
          message: `HTTP ${err.status}`,
          // Query strings can carry search text — keep only the path.
          context: { method: req.method, url: req.url.split('?')[0], status: err.status },
          ...(requestId ? { requestId } : {})
        })
      }
      return throwError(() => err)
    })
  )
}
