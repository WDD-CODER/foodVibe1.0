import { aiCallsLeftLine, cacheServerGeminiUsage, getGeminiUsage, isServerGeminiUsage } from './gemini-usage.util'

const tr = {
  translate: (k: string) =>
    ({
      ai_calls_left: 'נשארו לך {{left}} מתוך {{total}} קריאות AI',
      ai_calls_left_business: 'נשארו לעסק {{left}} מתוך {{total}} קריאות AI החודש',
      ai_calls_unlimited: 'ללא הגבלה'
    })[k] ?? k
}
const today = new Date().toISOString().slice(0, 10)

describe('gemini-usage.util — the user allowance (plan 736)', () => {
  afterEach(() => localStorage.removeItem('FV_GEMINI_USAGE'))

  it('keeps mine from the server answer but never in the shared cache', () => {
    const usage = cacheServerGeminiUsage({
      date: today,
      budget: 10,
      mine: { allowance: 5, used: 3, remaining: 2, unlimited: false }
    })
    expect(usage.mine).toEqual({ allowance: 5, used: 3, remaining: 2, unlimited: false })
    expect(getGeminiUsage().mine).toBeUndefined()
  })

  it('drops a malformed mine', () => {
    const usage = cacheServerGeminiUsage({ date: today, mine: { allowance: 'x' } as never })
    expect(usage.mine).toBeUndefined()
  })

  it('writes the calls-left line, the unlimited line, or nothing', () => {
    const base = cacheServerGeminiUsage({ date: today })
    expect(aiCallsLeftLine(base, tr)).toBe('')
    expect(aiCallsLeftLine({ ...base, mine: { allowance: 2, used: 2, remaining: 0, unlimited: false } }, tr)).toBe(
      'נשארו לך 0 מתוך 2 קריאות AI'
    )
    expect(aiCallsLeftLine({ ...base, mine: { allowance: 100, used: 0, remaining: 100, unlimited: true } }, tr)).toBe(
      'ללא הגבלה'
    )
  })

  it('uses the business wording when the scope is business, the old line otherwise', () => {
    const base = cacheServerGeminiUsage({ date: today })
    const mine = { allowance: 300, used: 1, remaining: 299, unlimited: false }
    expect(aiCallsLeftLine({ ...base, mine: { ...mine, scope: 'business' } }, tr)).toBe(
      'נשארו לעסק 299 מתוך 300 קריאות AI החודש'
    )
    expect(aiCallsLeftLine({ ...base, mine }, tr)).toBe('נשארו לך 299 מתוך 300 קריאות AI')
  })

  it('carries scope, renewsOn and the scans block from the server answer', () => {
    const usage = cacheServerGeminiUsage({
      date: today,
      mine: { allowance: 300, used: 1, remaining: 299, unlimited: false, scope: 'business', renewsOn: '2027-01-01' },
      scans: { used: 2, allowance: null, remaining: null, renewsOn: '2027-01-01' }
    })
    expect(usage.mine?.scope).toBe('business')
    expect(usage.mine?.renewsOn).toBe('2027-01-01')
    expect(usage.scans).toEqual({ used: 2, allowance: null, remaining: null, renewsOn: '2027-01-01' })
    expect(cacheServerGeminiUsage({ date: today, scans: { used: 'x' } as never }).scans).toBeUndefined()
  })

  it('tells a server answer from the local-cache fallback of a failed read', () => {
    expect(isServerGeminiUsage(cacheServerGeminiUsage({ date: today }))).toBeTrue()
    expect(isServerGeminiUsage(getGeminiUsage())).toBeFalse()
  })
})
