import { HttpErrorResponse, HttpHeaders } from '@angular/common/http'
import authCodes from '../../../../shared/auth-error-codes.json'
import dictionary from '../../../../public/assets/data/dictionary.json'
import { AUTH_CODES_WITH_MESSAGE, AuthError, authMessageFor, fillAuthMessage } from './auth-messages.util'

const general = (dictionary as unknown as { general: Record<string, string> }).general

function http(status: number, error: unknown = null, headers: Record<string, string> = {}): HttpErrorResponse {
  return new HttpErrorResponse({ status, error, headers: new HttpHeaders(headers) })
}

describe('authMessageFor (plan 870)', () => {
  it('every code in the shared list maps to a message key that exists in the dictionary', () => {
    for (const code of Object.keys(authCodes)) {
      expect(AUTH_CODES_WITH_MESSAGE).withContext(code).toContain(code)
      const { key } = authMessageFor(new AuthError(code), 'sign-in')
      expect(general[key]).withContext(`${code} -> ${key}`).toBeTruthy()
    }
  })

  it('an unknown code maps to the general message', () => {
    expect(authMessageFor(http(400, { error: 'SOMETHING_NEW' }), 'sign-in').key).toBe('auth_msg_general')
  })

  it('status 0 is NO_CONNECTION with a retry button', () => {
    expect(authMessageFor(http(0), 'sign-in')).toEqual({ key: 'auth_msg_no_connection', params: {}, action: 'retry' })
  })

  it('5xx and DB_UNAVAILABLE are SERVER_DOWN', () => {
    expect(authMessageFor(http(500, { error: 'Server error' }), 'sign-in').key).toBe('auth_msg_server_down')
    expect(authMessageFor(http(503, { error: 'DB_UNAVAILABLE' }), 'sign-in').key).toBe('auth_msg_server_down')
    expect(authMessageFor('DB_UNAVAILABLE', 'sign-in').action).toBe('retry')
  })

  it('INVALID_CREDENTIALS is one message with the forgot-password action and no tries text', () => {
    expect(authMessageFor(http(401, { error: 'INVALID_CREDENTIALS' }), 'sign-in')).toEqual({
      key: 'auth_msg_invalid_credentials',
      params: {},
      action: 'forgot-password'
    })
  })

  it('ACCOUNT_LOCKED gives the minutes left, the clock time and the forgot-password button', () => {
    const retryAt = Date.now() + 14 * 60_000 + 30_000
    const msg = authMessageFor(http(423, { error: 'ACCOUNT_LOCKED', retryAt }), 'sign-in')
    const d = new Date(retryAt)
    expect(msg.key).toBe('auth_msg_locked')
    expect(msg.params['minutes']).toBe(15)
    expect(msg.params['time']).toBe(
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    )
    expect(msg.action).toBe('forgot-password')
  })

  it('RATE_LIMITED reads RateLimit-Reset, then the reset= part of RateLimit, else 15', () => {
    expect(
      authMessageFor(http(429, { error: 'RATE_LIMITED' }, { 'RateLimit-Reset': '300' }), 'sign-in').params['minutes']
    ).toBe(5)
    expect(
      authMessageFor(http(429, { error: 'RATE_LIMITED' }, { RateLimit: 'limit=10, remaining=0, reset=125' }), 'sign-in')
        .params['minutes']
    ).toBe(3)
    expect(authMessageFor(http(429, { error: 'RATE_LIMITED' }), 'sign-in').params['minutes']).toBe(15)
  })

  it('sign-up buttons: taken name -> sign in instead, taken email -> forgot password', () => {
    expect(authMessageFor('USERNAME_TAKEN', 'sign-up').action).toBe('sign-in-instead')
    expect(authMessageFor('EMAIL_TAKEN', 'sign-up').action).toBe('forgot-password')
  })

  it('the signed-out screen words removal and lost business with their own texts', () => {
    expect(authMessageFor('USER_REMOVED', 'signed-out').key).toBe('auth_msg_signed_out_removed')
    expect(authMessageFor('NO_BUSINESS', 'signed-out').key).toBe('auth_msg_signed_out_no_business')
    expect(authMessageFor('SESSION_ENDED', 'signed-out').key).toBe('auth_msg_signed_out_everywhere')
    expect(authMessageFor('NO_REFRESH_TOKEN', 'signed-out').key).toBe('auth_msg_signed_out_expired')
  })

  it('old links: reset offers a new link, invite tells to ask the owner', () => {
    expect(authMessageFor('RESET_LINK_INVALID', 'reset')).toEqual({
      key: 'auth_msg_reset_link_invalid',
      params: {},
      action: 'request-new-link'
    })
    expect(authMessageFor('PASSWORD_SAME_AS_OLD', 'reset')).toEqual({
      key: 'auth_msg_password_same_as_old',
      params: {}
    })
    expect(authMessageFor('INVITE_INVALID', 'invite').key).toBe('auth_msg_invite_invalid')
  })

  it('fillAuthMessage puts values into the text', () => {
    expect(fillAuthMessage('עוד {minutes} דקות, {minutes}', { minutes: 12 })).toBe('עוד 12 דקות, 12')
  })
})
