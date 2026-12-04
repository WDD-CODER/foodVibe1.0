import { HttpErrorResponse } from '@angular/common/http'

/** Plan 870: the screen a failure happened on. */
export type AuthScreen = 'sign-in' | 'sign-up' | 'reset' | 'invite' | 'signed-out'

/** The one button a message can offer. */
export type AuthAction = 'forgot-password' | 'sign-in-instead' | 'sign-up' | 'retry' | 'request-new-link'

export interface AuthMessage {
  /** The dictionary key. */
  key: string
  /** Values for `{name}` places in the text (see `fillAuthMessage`). */
  params: Record<string, string | number>
  action?: AuthAction
}

/** Fallback when the server gives no wait time (the login limiter's window). */
const DEFAULT_RATE_LIMIT_MINUTES = 15

/**
 * The server's answer, kept whole: the code (also the `message`, so older checks on `err.message` still work)
 * plus the details that help a person (tries left, when the lock ends, how long a rate limit lasts).
 */
export class AuthError extends Error {
  constructor(
    readonly code: string,
    readonly status = 0,
    readonly triesLeft?: number,
    readonly retryAt?: number,
    readonly rateLimitMinutes?: number
  ) {
    super(code)
    this.name = 'AuthError'
  }

  /** Reads the code and details out of an HTTP failure. */
  static from(err: unknown): AuthError {
    if (err instanceof AuthError) return err
    if (err instanceof HttpErrorResponse) {
      const body = (typeof err.error === 'object' && err.error !== null ? err.error : {}) as Record<string, unknown>
      // A network failure or a server fault is told by its status, whatever text the body carries.
      const code =
        err.status === 0 || err.status >= 500
          ? codeForStatus(err.status)
          : typeof body['error'] === 'string'
            ? body['error']
            : codeForStatus(err.status)
      return new AuthError(
        code,
        err.status,
        typeof body['triesLeft'] === 'number' ? body['triesLeft'] : undefined,
        typeof body['retryAt'] === 'number' ? body['retryAt'] : undefined,
        err.status === 429 ? rateLimitMinutes(err) : undefined
      )
    }
    return new AuthError(err instanceof Error ? err.message : typeof err === 'string' ? err : 'SERVER_DOWN')
  }
}

function codeForStatus(status: number): string {
  if (status === 0) return 'NO_CONNECTION'
  if (status === 429) return 'RATE_LIMITED'
  if (status >= 500) return 'SERVER_DOWN'
  return ''
}

/** Minutes until a rate limit ends: the `RateLimit-Reset` header, else the `reset=` part of `RateLimit`, else 15. */
export function rateLimitMinutes(err: HttpErrorResponse): number {
  const seconds =
    readSeconds(err.headers?.get('RateLimit-Reset')) ??
    readSeconds(/reset=(\d+)/.exec(err.headers?.get('RateLimit') ?? '')?.[1])
  return seconds === null ? DEFAULT_RATE_LIMIT_MINUTES : Math.max(1, Math.ceil(seconds / 60))
}

function readSeconds(value: string | null | undefined): number | null {
  if (!value) return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** `HH:mm` of a time in ms. */
function clockTime(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Plain table: code → dictionary key. Every code in `shared/auth-error-codes.json` has a row. */
const KEY_OF_CODE: Record<string, string> = {
  UNKNOWN_USER: 'auth_msg_unknown_user',
  WRONG_PASSWORD: 'auth_msg_wrong_password',
  ACCOUNT_LOCKED: 'auth_msg_locked',
  NO_PASSWORD_SET: 'auth_msg_no_password',
  RATE_LIMITED: 'auth_msg_rate_limited',
  USER_REMOVED: 'user_removed',
  NO_BUSINESS: 'no_business',
  USERNAME_TAKEN: 'username_taken',
  EMAIL_TAKEN: 'email_taken',
  INVALID_USERNAME: 'username_invalid_chars',
  INVALID_EMAIL: 'email_invalid',
  INVALID_PASSWORD_FORMAT: 'auth_msg_general',
  TERMS_NOT_ACCEPTED: 'terms_required',
  BUSINESS_NAME_TOO_LONG: 'business_name_too_long',
  BUSINESS_NAME_REQUIRED: 'business_name_required',
  INVALID_BUSINESS_KIND: 'auth_msg_general',
  RESET_LINK_INVALID: 'auth_msg_reset_link_invalid',
  INVITE_INVALID: 'auth_msg_invite_invalid',
  INVITE_EXPIRED: 'auth_msg_invite_invalid',
  SESSION_ENDED: 'auth_msg_signed_out_everywhere',
  NO_REFRESH_TOKEN: 'auth_msg_signed_out_expired',
  INVALID_REFRESH_TOKEN: 'auth_msg_signed_out_expired',
  USER_NOT_FOUND: 'auth_msg_unknown_user',
  NO_ACCESS: 'no_permission',
  INVALID_BODY: 'auth_msg_general',
  DB_UNAVAILABLE: 'auth_msg_server_down',
  MISSING_FIELDS: 'auth_msg_missing_fields',
  NO_CONNECTION: 'auth_msg_no_connection',
  SERVER_DOWN: 'auth_msg_server_down'
}

/** Every code the app knows a message for (the spec compares it with `shared/auth-error-codes.json`). */
export const AUTH_CODES_WITH_MESSAGE: readonly string[] = Object.keys(KEY_OF_CODE)

/** The signed-out screen words some codes differently: the same code, another text. */
const SIGNED_OUT_KEY: Record<string, string> = {
  USER_REMOVED: 'auth_msg_signed_out_removed',
  NO_BUSINESS: 'auth_msg_signed_out_no_business'
}

/** The codes a refresh answers when the session is over; the person gets a reason at the next sign-in. */
export const SIGNED_OUT_REASON_CODES: readonly string[] = [
  'SESSION_ENDED',
  'USER_REMOVED',
  'NO_BUSINESS',
  'INVALID_REFRESH_TOKEN',
  'NO_REFRESH_TOKEN'
]

function actionFor(code: string, screen: AuthScreen): AuthAction | undefined {
  switch (code) {
    case 'ACCOUNT_LOCKED':
      return 'forgot-password'
    case 'USERNAME_TAKEN':
      return screen === 'sign-up' ? 'sign-in-instead' : undefined
    case 'EMAIL_TAKEN':
      return screen === 'sign-up' ? 'forgot-password' : undefined
    case 'UNKNOWN_USER':
      return screen === 'sign-in' ? 'sign-up' : undefined
    case 'NO_CONNECTION':
    case 'SERVER_DOWN':
    case 'DB_UNAVAILABLE':
      return 'retry'
    case 'RESET_LINK_INVALID':
      return screen === 'reset' ? 'request-new-link' : undefined
    default:
      return undefined
  }
}

/**
 * Plan 870: the one place that turns a server code or an HTTP failure into a message, its values and the
 * next-step button. Screens show this and keep no mapping of their own.
 */
export function authMessageFor(source: unknown, screen: AuthScreen): AuthMessage {
  const err = AuthError.from(source)
  let code = err.code
  if (err.status === 0 && source instanceof HttpErrorResponse) code = 'NO_CONNECTION'
  else if (err.status >= 500 || code === 'DB_UNAVAILABLE') code = 'SERVER_DOWN'
  if (!(code in KEY_OF_CODE)) return { key: 'auth_msg_general', params: {} }

  let key = KEY_OF_CODE[code]
  const params: Record<string, string | number> = {}
  if (screen === 'signed-out' && SIGNED_OUT_KEY[code]) key = SIGNED_OUT_KEY[code]
  if (code === 'WRONG_PASSWORD') {
    const tries = err.triesLeft ?? 0
    if (tries === 1) key = 'auth_msg_wrong_password_last'
    params['tries'] = tries
  }
  if (code === 'ACCOUNT_LOCKED') {
    const retryAt = err.retryAt ?? Date.now() + DEFAULT_RATE_LIMIT_MINUTES * 60_000
    params['time'] = clockTime(retryAt)
    params['minutes'] = Math.max(1, Math.ceil((retryAt - Date.now()) / 60_000))
  }
  if (code === 'RATE_LIMITED') params['minutes'] = err.rateLimitMinutes ?? DEFAULT_RATE_LIMIT_MINUTES
  if (code === 'INVITE_INVALID' || code === 'INVITE_EXPIRED') key = 'auth_msg_invite_invalid'

  const action = actionFor(code, screen)
  return action ? { key, params, action } : { key, params }
}

/** Puts the values into the translated text: `{minutes}` → 12. */
export function fillAuthMessage(text: string, params: Record<string, string | number>): string {
  return Object.entries(params).reduce((out, [name, value]) => out.split(`{${name}}`).join(String(value)), text)
}
