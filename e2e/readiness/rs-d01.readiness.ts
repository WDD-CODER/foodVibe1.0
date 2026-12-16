// Readiness run (plan 912) — restaurant, diary day 1 (set-up).
// Replays day 1 on a FRESH business through the real screens (sign-up screen included) and compares every
// number of the day-1 truth table (RS-D01-01 … RS-D01-12) with the truth file worked out by hand.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts rs-d01
//
// Env: READINESS_SUFFIX (run suffix for user and business names, default a timestamp), READINESS_TRUTH (truth file,
//      default the restaurant one), READINESS_API (server, default http://localhost:3002/api/v1), READINESS_EVIDENCE.
// Uses ONE sign-up (the slot allows 5 per server start). READINESS_RESUME=1 (with the same READINESS_SUFFIX) signs the owner in instead
// of signing up again, to finish a run that stopped after the sign-up.
//
// Drift from the diary that this script follows on purpose (each one is a finding in the readiness findings folder):
//   - a new business is pre-filled with a starter catalog (F-001): the suppliers / equipment / tiles are bigger than the
//     truth file assumes, so RS-D01-07, -09, -10, -11 are expected to FAIL here with the starter numbers (verdict drift);
//   - names of people cannot be typed (F-006): only user names are used;
//   - a restaurant sign-up gets no restaurant tools (F-012): the platform admin (rd_padmin) applies the restaurant module
//     set through its own API, then the script checks that /restaurant-menu opens;
//   - a new menu-section term needs an English key (F-004).
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, login } from './lib/api'
import { compare, loadTruth } from './lib/truth'
import { log, setEvidenceDir, shot } from './lib/ui'
import { READINESS_DIR, readinessPassword } from './lib/secrets'

process.env.READINESS_TRUTH ||= join(READINESS_DIR, 'truth', 'restaurant.md')

const SUFFIX = process.env.READINESS_SUFFIX || String(Date.now()).slice(-6)
const PASSWORD = readinessPassword('rdrs_owner')
const STAFF_PASSWORD = readinessPassword('rdrs_manager')
const OWNER = `rdrs_owner_${SUFFIX}`
const COOK = `rdrs_cook_${SUFFIX}`
const MANAGER = `rdrs_manager_${SUFFIX}`
const BUSINESS = `מסעדת הגפן והזית ${SUFFIX}`
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', `readiness-rs-d01-${SUFFIX}`)

const SUPPLIERS: Array<{ name: string; contact: string; phone: string; hour: string; min: string; lead: string; days: string[] }> = [
  { name: 'ירקות השרון', contact: 'אבי לוי', phone: '050-1112233', hour: '16:00', min: '300', lead: '1', days: ['א', 'ג', 'ה'] },
  { name: 'בשר הגליל', contact: 'דוד מזרחי', phone: '050-2223344', hour: '15:00', min: '500', lead: '1', days: ['ב', 'ה'] },
  { name: 'מחלבות הצפון', contact: 'רונית פרץ', phone: '050-3334455', hour: '14:00', min: '200', lead: '1', days: ['א', 'ד'] },
  { name: 'מזנון הסיטונאי', contact: 'שמעון בן דוד', phone: '050-4445566', hour: '12:00', min: '400', lead: '2', days: ['ג'] },
]

async function acceptTerms(page: Page): Promise<void> {
  // "יש לגלול עד סוף התנאים": the accept button stays disabled until the terms are scrolled to the end
  await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('*').forEach((el) => {
      const overflowY = getComputedStyle(el).overflowY
      if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 20) el.scrollTop = el.scrollHeight
    })
  })
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'אני מסכים/ה' }).click()
}

async function bodyText(page: Page): Promise<string> {
  return (await page.locator('body').innerText()).replace(/\s+/g, ' ')
}

async function addMetadataTerm(page: Page, term: string, key: string): Promise<void> {
  const input = page.locator('input[placeholder^="שם מקטע"]')
  await input.fill(term)
  await page.locator('section', { has: page.locator('h2', { hasText: 'קטגוריות מקטעי תפריט' }) }).locator('button.c-btn-primary').click()
  // finding F-004: the app asks the Hebrew-speaking owner for an English key
  await page.locator('input[placeholder="olive_oil"]').fill(key)
  await page.getByRole('button', { name: 'שמור קטגוריה' }).click()
  await page.waitForTimeout(1500)
}

test('RS day 1: set-up (fresh restaurant business)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)
  const readings: Record<string, string | null> = {}

  if (process.env.READINESS_RESUME === '1') {
    // Only used to finish a run whose sign-up already happened (the slot allows 5 sign-ups per server start):
    // the owner signs in through the real sign-in screen instead of signing up again.
    log('1. (resume) sign in as the owner created by the earlier run')
    await page.goto('/welcome')
    await page.getByRole('button', { name: 'התחברות' }).first().click()
    await page.getByRole('textbox', { name: 'שם משתמש' }).fill(OWNER)
    await page.getByRole('textbox', { name: 'סיסמה' }).fill(PASSWORD)
    await page.getByRole('button', { name: 'התחברות' }).last().click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  } else {
    log('1. sign up on the real sign-up screen as a restaurant')
    await page.goto('/welcome')
    await page.getByRole('button', { name: 'פתיחת חשבון' }).click()
    await page.locator('#auth-name').fill(OWNER)
    await page.locator('#auth-business-name').fill(BUSINESS)
    await page.locator('label.c-chip', { has: page.locator('[data-testid="auth-kind-restaurant"]') }).click()
    await page.locator('#auth-email').fill(`${OWNER}@example.test`)
    await page.locator('#auth-password').fill(PASSWORD)
    await page.locator('#auth-confirm-password').fill(PASSWORD)
    await page.getByRole('button', { name: 'תנאי השימוש' }).click()
    await acceptTerms(page)
    await shot(page, '01-signup-filled')
    await page.getByRole('button', { name: 'הרשמה' }).last().click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
    await shot(page, '02-dashboard-after-signup')


  }

  const session = await login(OWNER, PASSWORD)
  const token = session.data.token as string
  expect(token, 'owner can log in through the server').toBeTruthy()
  const businessId = (session.data as { user?: { businessId?: string } }).user?.businessId as string

  log('2. settings: Wolt 12, 10bis 0 (dealer type and VAT are already the defaults)')
  await page.goto('/settings?tab=business')
  await page.getByRole('spinbutton', { name: /עמלת Wolt/ }).fill('12')
  await page.getByRole('spinbutton', { name: /עמלת 10bis/ }).fill('0')
  await page.locator('[data-testid="business-settings-save"]').click()
  await page.waitForTimeout(1500)

  log('3. team: cook and manager (staff)')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'צוות' }).click()
  for (const [u, pw] of [[COOK, STAFF_PASSWORD], [MANAGER, STAFF_PASSWORD]]) {
    await page.getByRole('button', { name: 'הוסף בלי אימייל' }).click()
    await page.getByRole('textbox', { name: 'שם משתמש' }).fill(u)
    await page.getByRole('textbox', { name: 'סיסמה ראשונית' }).fill(pw)
    await page.getByRole('button', { name: 'הוסף', exact: true }).click()
    await expect(page.getByText(u)).toBeVisible()
  }
  await shot(page, '03-team')

  log('4. suppliers S1-S4')
  for (const s of SUPPLIERS) {
    await page.goto('/suppliers/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(s.name)
    await page.getByRole('textbox', { name: 'איש קשר' }).fill(s.contact)
    await page.getByRole('textbox', { name: 'טלפון', exact: true }).fill(s.phone)
    await page.getByRole('textbox', { name: 'שעה אחרונה להזמנה' }).fill(s.hour)
    await page.getByRole('spinbutton', { name: 'מינימום הזמנה' }).fill(s.min)
    await page.getByRole('spinbutton', { name: 'זמן אספקה' }).fill(s.lead)
    for (const d of s.days) await page.locator('label').filter({ hasText: new RegExp(`^\\s*${d}\\s*$`) }).click()
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/suppliers\/list/)
  }

  log('5. metadata: station terms already exist (starter), add the course terms')
  await page.goto('/dashboard?tab=metadata')
  await page.locator('input[placeholder^="שם מקטע"]').waitFor()
  const meta = await bodyText(page)
  log(`stations חם / קר already offered: ${meta.includes('תחנות עבודה') && /תחנות עבודה[^]*חם[^]*קר/.test(meta)}`)
  await addMetadataTerm(page, 'ראשונה', 'first_course')
  await addMetadataTerm(page, 'עיקרית', 'main_course')
  await shot(page, '04-metadata')

  log('6. equipment')
  for (const [name, qty] of [['תנור קומבי 10 מגשים', '2'], ['מקרר תעשייתי', '3']]) {
    await page.goto('/inventory/equipment/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(name)
    await page.getByRole('spinbutton', { name: 'כמות בבעלות' }).fill(qty)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/inventory\/equipment(\?|$)/)
  }

  log('7. the cook signs in on a second browser session')
  const cookCtx = await browser.newContext({ locale: 'he-IL', timezoneId: 'Asia/Jerusalem', viewport: { width: 1280, height: 900 } })
  const cook = await cookCtx.newPage()
  await cook.goto(`${process.env.E2E_APP_URL || 'http://localhost:4202'}/welcome`)
  await cook.getByRole('button', { name: 'התחברות' }).first().click()
  await cook.getByRole('textbox', { name: 'שם משתמש' }).fill(COOK)
  await cook.getByRole('textbox', { name: 'סיסמה' }).fill(STAFF_PASSWORD)
  await cook.getByRole('button', { name: 'התחברות' }).last().click()
  await cook.waitForURL(/\/dashboard/, { timeout: 30_000 })
  await cook.waitForTimeout(1500)
  const cookLinks = await cook.locator('header a, nav a').evaluateAll((as) => as.map((a) => `${(a as HTMLElement).innerText.trim()}>${a.getAttribute('href')}`).filter((x) => x.length > 3))
  log(`cook landed on ${cook.url()}; links: ${[...new Set(cookLinks)].join(' | ')}`)
  await shot(cook, '05-cook-landing')
  await cookCtx.close()

  log('8. restaurant tools: before the platform admin the restaurant menu is closed (F-012)')
  await page.goto('/restaurant-menu')
  await page.waitForTimeout(2000)
  const closedBefore = !/\/restaurant-menu/.test(page.url())
  log(`restaurant-menu before the admin change redirects away: ${closedBefore}`)
  const admin = await login('rd_padmin', readinessPassword('rd_padmin'))
  const adminToken = admin.data.token as string
  const put = await call('PUT', `/admin/businesses/${businessId}/platform`, {
    token: adminToken,
    body: { modules: ['frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan'], reason: 'readiness: restaurant tool set' },
  })
  expect(put.status, 'platform admin applies the restaurant module set').toBe(200)
  await page.goto('/dashboard')
  await page.reload()
  await page.goto('/restaurant-menu')
  await page.waitForTimeout(2500)
  expect(page.url(), 'the restaurant menu opens once the tools are on').toMatch(/\/restaurant-menu/)
  await shot(page, '06-restaurant-menu-after-modules')

  log('9. read the numbers')
  await page.goto('/settings?tab=business')
  await page.getByRole('spinbutton', { name: /שיעור מע/ }).waitFor()
  const settingsText = await bodyText(page)
  readings['RS-D01-01'] = settingsText.match(/סוג עוסק\s*(עוסק \S+)/)?.[1] ?? null
  readings['RS-D01-02'] = await page.getByRole('spinbutton', { name: /שיעור מע/ }).inputValue()
  readings['RS-D01-03'] = await page.getByRole('spinbutton', { name: /עמלת Wolt/ }).inputValue()
  readings['RS-D01-04'] = await page.getByRole('spinbutton', { name: /עמלת 10bis/ }).inputValue()
  readings['RS-D01-05'] = settingsText.match(/נוצלו \d+ מתוך \d+ קריאות AI · מתחדש ב-\d\d\/\d\d/)?.[0] ?? null
  readings['RS-D01-06'] = settingsText.match(/סריקות חשבוניות החודש: \d+ \(ללא הגבלה\)/)?.[0] ?? null
  await shot(page, '07-settings-business')

  await page.goto('/suppliers/list?q=')
  await page.locator('#supplier-search').waitFor()
  await page.waitForTimeout(1500)
  readings['RS-D01-07'] = (await bodyText(page)).match(/ספקים\s*(\d+)/)?.[1] ?? null
  await shot(page, '08-suppliers')

  await page.goto('/settings')
  await page.getByRole('tab', { name: 'צוות' }).click()
  await page.waitForTimeout(1200)
  const teamText = await bodyText(page)
  readings['RS-D01-08'] = String(new Set(teamText.match(new RegExp(`rdrs_(owner|cook|manager)_${SUFFIX}`, 'g')) ?? []).size)
  await shot(page, '09-team')

  await page.goto('/inventory/equipment')
  await page.waitForTimeout(1500)
  readings['RS-D01-09'] = (await bodyText(page)).match(/ציוד\s+(\d+)/)?.[1] ?? null
  await shot(page, '10-equipment')

  await page.goto('/dashboard')
  await page.waitForTimeout(2000)
  const dash = await bodyText(page)
  readings['RS-D01-10'] = dash.match(/סה"כ מוצרים\s*(\d+)/)?.[1] ?? null
  readings['RS-D01-11'] = dash.match(/סה"כ מתכונים\/מנות\s*(\d+)/)?.[1] ?? null
  readings['RS-D01-12'] = dash.match(/מלאי נמוך\s*(\d+)/)?.[1] ?? null
  await shot(page, '11-dashboard')

  log('10. compare with the truth file')
  const results = compare(loadTruth('D01'), readings)
  mkdirSync(EVIDENCE, { recursive: true })
  writeFileSync(join(EVIDENCE, 'readings-and-results.json'), JSON.stringify({ suffix: SUFFIX, readings, results }, null, 2))
  const bad = results.filter((r) => r.result !== 'pass')
  for (const r of bad) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why}`)
  console.log(`READINESS rs-d01: pass=${results.filter((r) => r.result === 'pass').length} not-pass=${bad.length} of ${results.length}`)
  // The starter catalog (F-001) makes four rows differ from the empty-business truth: those are known drift, anything else is a real fail.
  const knownDrift = new Set(['RS-D01-07', 'RS-D01-09', 'RS-D01-10', 'RS-D01-11'])
  expect(bad.filter((r) => !knownDrift.has(r.id)), 'every day-1 number except the starter-catalog drift matches the truth file').toEqual([])
})
