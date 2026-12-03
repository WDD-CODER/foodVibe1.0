import { isoToDmy } from './date-input.util'

/** The dictionary key shown when the business reached its monthly AI cap (plan 617 answers 429 `ai_monthly_cap_reached`). */
export const AI_MONTHLY_CAP_KEY = 'ai_monthly_cap_reached'

/** Plan 736: the code of the server's 402 when the user's lifetime AI allowance is over. */
export const AI_BUDGET_EXHAUSTED_CODE = 'AI_BUDGET_EXHAUSTED'
/** Plan 736: the short inline line the AI screens show for that refusal (the toast carries the email). */
export const AI_BUDGET_SHORT_KEY = 'ai_budget_exhausted_short'
/** Plan 736: the toast's dictionary key; `{{email}}` is the contact address. */
export const AI_BUDGET_TOAST_KEY = 'ai_budget_exhausted'
/** Plan 736: whom to write for more AI requests when the answer does not name it (same default as the server). */
export const AI_BUDGET_CONTACT_EMAIL = 'dan.weibren@gmail.com'

function bodyOf(err: unknown): Record<string, unknown> | null {
  if (typeof err !== 'object' || err === null) return null
  const body = (err as { error?: unknown }).error
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null
}

/** True for the server's 402 `AI_BUDGET_EXHAUSTED` (the user's AI allowance is over). */
export function isAiBudgetExhausted(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  return (err as { status?: unknown }).status === 402 && bodyOf(err)?.['code'] === AI_BUDGET_EXHAUSTED_CODE
}

/** The address the budget answer names, or the default. */
export function aiBudgetContactEmail(err: unknown): string {
  const email = bodyOf(err)?.['contactEmail']
  return typeof email === 'string' && email.trim() ? email.trim() : AI_BUDGET_CONTACT_EMAIL
}

/** Plan 796: the toast's key when the business's monthly AI calls are spent (`{{date}}` and `{{email}}`). */
export const AI_BUDGET_BUSINESS_TOAST_KEY = 'ai_budget_business_exhausted'
/** Plan 796: the short inline line for that refusal. */
export const AI_BUDGET_BUSINESS_SHORT_KEY = 'ai_budget_business_exhausted_short'

/** Plan 796: true when the 402 says the business's calls (not the user's own) are spent. */
export function isBusinessBudget(err: unknown): boolean {
  return isAiBudgetExhausted(err) && bodyOf(err)?.['scope'] === 'business'
}

/** The toast text for the budget answer: the dictionary line with `{{email}}` (and `{{date}}`) filled in. */
export function aiBudgetMessage(err: unknown, translator: { translate(key: string): string }): string {
  const email = aiBudgetContactEmail(err)
  if (isBusinessBudget(err)) {
    const renewsOn = bodyOf(err)?.['renewsOn']
    const date = isoToDmy(typeof renewsOn === 'string' ? renewsOn : '')
    return translator.translate(AI_BUDGET_BUSINESS_TOAST_KEY).replace('{{date}}', date).replace('{{email}}', email)
  }
  return translator.translate(AI_BUDGET_TOAST_KEY).replace('{{email}}', email)
}

/**
 * `ai_monthly_cap_reached` for the server's monthly-cap refusal, `ai_budget_exhausted_short` for the user's
 * AI allowance being over (plan 736), else null (any other error, a 429 included).
 */
export function aiCapErrorKey(err: unknown): string | null {
  if (isBusinessBudget(err)) return AI_BUDGET_BUSINESS_SHORT_KEY
  if (isAiBudgetExhausted(err)) return AI_BUDGET_SHORT_KEY
  if (isScanAllowanceExhausted(err)) return AI_SCAN_SHORT_KEY
  const body = bodyOf(err)
  if (!body) return null
  return body['error'] === AI_MONTHLY_CAP_KEY ? AI_MONTHLY_CAP_KEY : null
}

/** Plan 803: the code of the server's 402 when the business's monthly invoice scans are spent. */
export const AI_SCAN_ALLOWANCE_EXHAUSTED_CODE = 'AI_SCAN_ALLOWANCE_EXHAUSTED'
/** Plan 803: the toast's key for that refusal (`{{date}}` and `{{email}}`). */
export const AI_SCAN_TOAST_KEY = 'ai_scan_allowance_exhausted'
/** Plan 803: the short inline line for that refusal. */
export const AI_SCAN_SHORT_KEY = 'ai_scan_allowance_exhausted_short'
/** Plan 803: the busy-today toast of a regular call and of an invoice scan (`{{email}}`). */
export const AI_BUSY_TODAY_KEY = 'ai_busy_today'
export const AI_BUSY_TODAY_SCAN_KEY = 'ai_busy_today_scan'

/** Plan 803: true for the 402 that says the invoice scans of the month are spent. */
export function isScanAllowanceExhausted(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  return (err as { status?: unknown }).status === 402 && bodyOf(err)?.['code'] === AI_SCAN_ALLOWANCE_EXHAUSTED_CODE
}

/** Plan 803: true for the 429 `daily_limit_reached` (the whole model chain is out for today). */
export function isDailyLimitReached(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  return (err as { status?: unknown }).status === 429 && bodyOf(err)?.['code'] === 'daily_limit_reached'
}

/** Plan 803: the key of the busy-today toast: the scan's own text when the server says the call was a scan. */
export function aiBusyTodayKey(err: unknown): string {
  return bodyOf(err)?.['scan'] === true ? AI_BUSY_TODAY_SCAN_KEY : AI_BUSY_TODAY_KEY
}

/** The address the answer names, or '' (no default: the busy-today toast then ends after its first sentence). */
function namedEmail(err: unknown): string {
  const email = bodyOf(err)?.['contactEmail']
  return typeof email === 'string' ? email.trim() : ''
}

/** `{{email}}` filled in; with no address the text ends after the first full stop. */
function fillEmail(text: string, email: string): string {
  if (email) return text.replace('{{email}}', email)
  const stop = text.indexOf('.')
  return (stop >= 0 ? text.slice(0, stop + 1) : text).replace('{{email}}', '').trim()
}

/** Plan 803: the toast text for the spent-scans answer. */
export function aiScanMessage(err: unknown, translator: { translate(key: string): string }): string {
  const renewsOn = bodyOf(err)?.['renewsOn']
  const date = isoToDmy(typeof renewsOn === 'string' ? renewsOn : '')
  return translator
    .translate(AI_SCAN_TOAST_KEY)
    .replace('{{date}}', date)
    .replace('{{email}}', aiBudgetContactEmail(err))
}

/** Plan 803: the toast text for the busy-today answer (regular call or scan). */
export function aiBusyTodayMessage(err: unknown, translator: { translate(key: string): string }): string {
  return fillEmail(translator.translate(aiBusyTodayKey(err)), namedEmail(err))
}
