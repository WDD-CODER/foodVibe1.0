import { HttpErrorResponse } from '@angular/common/http'
import {
  AI_BUDGET_CONTACT_EMAIL,
  aiBudgetContactEmail,
  aiBudgetMessage,
  aiBusyTodayKey,
  aiBusyTodayMessage,
  aiCapErrorKey,
  aiScanMessage,
  isAiBudgetExhausted,
  isDailyLimitReached,
  isScanAllowanceExhausted
} from './ai-error.util'

const budget = (body: unknown = { error: 'AI_BUDGET_EXHAUSTED', code: 'AI_BUDGET_EXHAUSTED' }) =>
  new HttpErrorResponse({ status: 402, error: body })

describe('aiCapErrorKey', () => {
  it('returns the key for the monthly cap body', () => {
    const err = new HttpErrorResponse({
      status: 429,
      error: { error: 'ai_monthly_cap_reached', code: 'ai_monthly_cap_reached' }
    })
    expect(aiCapErrorKey(err)).toBe('ai_monthly_cap_reached')
  })

  it('returns null for any other 429', () => {
    expect(aiCapErrorKey(new HttpErrorResponse({ status: 429, error: { error: 'daily_limit_reached' } }))).toBeNull()
  })

  it('returns null for a non-object or an error without a body', () => {
    expect(aiCapErrorKey('boom')).toBeNull()
    expect(aiCapErrorKey(null)).toBeNull()
    expect(aiCapErrorKey(new HttpErrorResponse({ status: 500 }))).toBeNull()
  })

  it('plan 736: returns the short budget key for the 402 AI_BUDGET_EXHAUSTED, null for another 402', () => {
    expect(aiCapErrorKey(budget())).toBe('ai_budget_exhausted_short')
    expect(aiCapErrorKey(budget({ code: 'OTHER' }))).toBeNull()
    expect(aiCapErrorKey(new HttpErrorResponse({ status: 429, error: { code: 'AI_BUDGET_EXHAUSTED' } }))).toBeNull()
  })
})

describe('the AI budget answer (plan 736)', () => {
  it('isAiBudgetExhausted reads status 402 and the code', () => {
    expect(isAiBudgetExhausted(budget())).toBeTrue()
    expect(isAiBudgetExhausted(budget({ code: 'OTHER' }))).toBeFalse()
    expect(isAiBudgetExhausted(null)).toBeFalse()
  })

  it('takes the contact email from the answer, else the default', () => {
    expect(aiBudgetContactEmail(budget({ code: 'AI_BUDGET_EXHAUSTED', contactEmail: 'ops@example.test' }))).toBe(
      'ops@example.test'
    )
    expect(aiBudgetContactEmail(budget())).toBe(AI_BUDGET_CONTACT_EMAIL)
    expect(AI_BUDGET_CONTACT_EMAIL).toBe('dan.weibren@gmail.com')
  })

  it('plan 796: a business-scope 402 uses the business wording with the renewal date', () => {
    const err = budget({ code: 'AI_BUDGET_EXHAUSTED', scope: 'business', renewsOn: '2026-01-01' })
    expect(aiCapErrorKey(err)).toBe('ai_budget_business_exhausted_short')
    const tr = {
      translate: (k: string) => (k === 'ai_budget_business_exhausted' ? 'מתחדש ב-{{date}} ל-{{email}}' : k)
    }
    expect(aiBudgetMessage(err, tr)).toBe('מתחדש ב-01/01/2026 ל-dan.weibren@gmail.com')
    expect(aiCapErrorKey(budget({ code: 'AI_BUDGET_EXHAUSTED', scope: 'user' }))).toBe('ai_budget_exhausted_short')
  })

  it('fills {{email}} in the toast line', () => {
    const tr = { translate: (k: string) => (k === 'ai_budget_exhausted' ? 'פנו אל {{email}}' : k) }
    expect(aiBudgetMessage(budget(), tr)).toBe('פנו אל dan.weibren@gmail.com')
  })
})

describe('the scan and busy-today answers (plan 803)', () => {
  const scanOut = (body: unknown = { code: 'AI_SCAN_ALLOWANCE_EXHAUSTED' }) =>
    new HttpErrorResponse({ status: 402, error: body })
  const daily = (body: unknown = { code: 'daily_limit_reached' }) => new HttpErrorResponse({ status: 429, error: body })
  const tr = {
    translate: (k: string) =>
      (
        ({
          ai_scan_allowance_exhausted: 'סריקות. מתחדשות ב-{{date}}. פנו אל {{email}}',
          ai_busy_today: 'עמוס. פנו אל {{email}} ונחדש.',
          ai_busy_today_scan: 'סריקה עמוסה. פנו אל {{email}} ונחדש.'
        }) as Record<string, string>
      )[k] ?? k
  }

  it('the spent-scans 402 gives its own short key and text, and the regular 402 keeps its own', () => {
    expect(isScanAllowanceExhausted(scanOut())).toBeTrue()
    expect(isAiBudgetExhausted(scanOut())).toBeFalse()
    expect(aiCapErrorKey(scanOut())).toBe('ai_scan_allowance_exhausted_short')
    expect(aiCapErrorKey(budget())).toBe('ai_budget_exhausted_short')
    expect(
      aiScanMessage(
        scanOut({ code: 'AI_SCAN_ALLOWANCE_EXHAUSTED', renewsOn: '2026-12-01', contactEmail: 'a@b.test' }),
        tr
      )
    ).toBe('סריקות. מתחדשות ב-01/12/2026. פנו אל a@b.test')
  })

  it('the daily limit gives two different keys for a scan and a regular call', () => {
    expect(isDailyLimitReached(daily())).toBeTrue()
    expect(isDailyLimitReached(new HttpErrorResponse({ status: 429, error: { code: 'model_exhausted' } }))).toBeFalse()
    expect(aiBusyTodayKey(daily({ code: 'daily_limit_reached', scan: true }))).toBe('ai_busy_today_scan')
    expect(aiBusyTodayKey(daily({ code: 'daily_limit_reached', scan: false }))).toBe('ai_busy_today')
  })

  it('fills the address; with none the text ends after the first full stop and never says tomorrow', () => {
    expect(aiBusyTodayMessage(daily({ code: 'daily_limit_reached', contactEmail: 'a@b.test' }), tr)).toBe(
      'עמוס. פנו אל a@b.test ונחדש.'
    )
    expect(aiBusyTodayMessage(daily(), tr)).toBe('עמוס.')
  })
})
