'use strict'
/** Plan 789 — sendMail: both provider bodies, every failure, and that the key never reaches a log line. */

const { sendMail, parseFrom } = require('../services/mail')
const { logger } = require('../logger')

const MAIL = { to: 'chef@example.com', subject: 'Hi', html: '<p>hi</p>', text: 'hi link' }
const ENV_KEYS = ['MAIL_PROVIDER', 'MAIL_API_KEY', 'MAIL_FROM', 'NODE_ENV']
let saved
let logged

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
  logged = []
  for (const level of ['info', 'warn', 'error']) vi.spyOn(logger, level).mockImplementation(o => { logged.push(JSON.stringify(o)) })
})

afterEach(() => {
  for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('parseFrom', () => {
  it('reads Name <address> and a bare address', () => {
    expect(parseFrom('FoodVibe <no-reply@x.com>')).toEqual({ name: 'FoodVibe', email: 'no-reply@x.com' })
    expect(parseFrom('a@b.com')).toEqual({ email: 'a@b.com' })
  })
})

describe('sendMail', () => {
  it('posts the Brevo body (default provider)', async () => {
    process.env.MAIL_API_KEY = 'SECRET-KEY-123'
    process.env.MAIL_FROM = 'FoodVibe <no-reply@x.com>'
    delete process.env.MAIL_PROVIDER
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 })
    vi.stubGlobal('fetch', fetchMock)
    expect(await sendMail(MAIL)).toEqual({ ok: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.method).toBe('POST')
    expect(init.headers['api-key']).toBe('SECRET-KEY-123')
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'FoodVibe', email: 'no-reply@x.com' },
      to: [{ email: 'chef@example.com' }],
      subject: 'Hi', htmlContent: '<p>hi</p>', textContent: 'hi link',
    })
  })

  it('posts the Resend body', async () => {
    process.env.MAIL_PROVIDER = 'resend'
    process.env.MAIL_API_KEY = 'SECRET-KEY-123'
    process.env.MAIL_FROM = 'FoodVibe <no-reply@x.com>'
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    expect(await sendMail(MAIL)).toEqual({ ok: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers.Authorization).toBe('Bearer SECRET-KEY-123')
    expect(JSON.parse(init.body)).toEqual({
      from: 'FoodVibe <no-reply@x.com>', to: ['chef@example.com'], subject: 'Hi', html: '<p>hi</p>', text: 'hi link',
    })
  })

  it('a non-2xx answer is MAIL_HTTP_<status>; the log has the status only, never the key or the address', async () => {
    process.env.MAIL_API_KEY = 'SECRET-KEY-123'
    process.env.MAIL_FROM = 'a@b.com'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))
    expect(await sendMail(MAIL)).toEqual({ ok: false, error: 'MAIL_HTTP_401' })
    const all = logged.join('\n')
    expect(all).toContain('mail.send.failed')
    expect(all).toContain('401')
    expect(all).not.toContain('SECRET-KEY-123')
    expect(all).not.toContain('chef@example.com')
    expect(all).not.toContain('hi link')
  })

  it('a network error never throws', async () => {
    process.env.MAIL_API_KEY = 'SECRET-KEY-123'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom SECRET-KEY-123')))
    const res = await sendMail(MAIL)
    expect(res.ok).toBe(false)
    expect(logged.join('\n')).not.toContain('SECRET-KEY-123')
  })

  it('no key outside production logs the message and answers ok', async () => {
    delete process.env.MAIL_API_KEY
    process.env.NODE_ENV = 'development'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await sendMail(MAIL)).toEqual({ ok: true, skipped: true })
    expect(fetchMock).not.toHaveBeenCalled()
    const all = logged.join('\n')
    expect(all).toContain('mail.skipped')
    expect(all).not.toContain('hi link')
    expect(all).not.toContain('chef@example.com')
  })

  it('no key in production sends nothing and logs no body', async () => {
    delete process.env.MAIL_API_KEY
    process.env.NODE_ENV = 'production'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await sendMail(MAIL)).toEqual({ ok: false, error: 'MAIL_NOT_CONFIGURED' })
    expect(fetchMock).not.toHaveBeenCalled()
    const all = logged.join('\n')
    expect(all).not.toContain('hi link')
    expect(all).not.toContain('chef@example.com')
  })

  it('an unknown provider fails without a call', async () => {
    process.env.MAIL_PROVIDER = 'nope'
    process.env.MAIL_API_KEY = 'k'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await sendMail(MAIL)).toEqual({ ok: false, error: 'MAIL_PROVIDER_UNKNOWN' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
