// Readiness run (plan 912) — private chef, diary day 1 (01/12): set-up and the first costed recipe.
// Replays day 1 on a FRESH business through the real screens (sign-up screen included) and compares every
// number of the day-1 truth table (PC-D01-01 … PC-D01-23) with the truth file worked out by hand.
//
//   npx playwright test -c e2e/readiness/playwright.readiness.config.ts pc-d01
//
// Env: READINESS_SUFFIX (run suffix for user and business names, default a timestamp), READINESS_TRUTH (truth file),
//      READINESS_API (server, default http://localhost:3002/api/v1), READINESS_EVIDENCE (screenshot folder).
// Uses ONE sign-up (the slot allows 5 per server start). Never touches the platform admin.
//
// Drift from the diary that this script follows on purpose (each one is a finding in the readiness findings folder):
//   - a new business is pre-filled with a starter catalog (F-001), so products with the same name are EDITED
//     (their starter supplier prices removed, the diary's supplier price typed), only missing ones are added;
//   - recipe rows of kg products take kg (no grams) and liter products take liters (F-003): 2,400 גרם is typed as 2.4 ק"ג;
//   - the kind chip decides "הכנה" (default) vs "מנה"; switching to a dish resets the yield to 1, so the yield is typed after (F-002).
// Steps 5-8 (products, recipes, readings, comparison) live in lib/pc-day1.ts.
import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { login } from './lib/api'
import { compareAndWrite, productsRecipesAndReadings, S1, S2, S3, S4 } from './lib/pc-day1'
import { log, setEvidenceDir, shot } from './lib/ui'
import { readinessPassword } from './lib/secrets'

const SUFFIX = process.env.READINESS_SUFFIX || String(Date.now()).slice(-8)
const PASSWORD = readinessPassword('rdpc_noam')
const OWNER = `rdpc_noam_${SUFFIX}`
const COOK = `rdpc_cook_${SUFFIX}`
const SERVE = `rdpc_serve_${SUFFIX}`
const BUSINESS = `השף הפרטי - נועם ברלב ${SUFFIX}`
const EVIDENCE = process.env.READINESS_EVIDENCE || join('test-results', `readiness-pc-d01-${SUFFIX}`)

test('PC day 1: set-up and the first costed recipe (fresh business)', async ({ page }) => {
  test.setTimeout(900_000)
  setEvidenceDir(EVIDENCE)

  log('1. sign up on the real sign-up screen as a private chef')
  await page.goto('/welcome')
  await page.getByRole('button', { name: 'פתיחת חשבון' }).click()
  await page.locator('#auth-name').fill(OWNER)
  await page.locator('#auth-business-name').fill(BUSINESS)
  await page.locator('label.c-chip', { has: page.locator('[data-testid="auth-kind-private_chef"]') }).click()
  await page.locator('#auth-email').fill(`${OWNER}@example.com`)
  await page.locator('#auth-password').fill(PASSWORD)
  await page.locator('#auth-confirm-password').fill(PASSWORD)
  await page.getByRole('button', { name: 'תנאי השימוש' }).click()
  // "יש לגלול עד סוף התנאים": the accept button stays disabled until the terms are scrolled to the end
  await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('*').forEach((el) => {
      const overflowY = getComputedStyle(el).overflowY
      if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 20) el.scrollTop = el.scrollHeight
    })
  })
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'אני מסכים/ה' }).click()
  await shot(page, '01-signup-filled')
  await page.getByRole('button', { name: 'הרשמה' }).last().click()
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  await shot(page, '02-dashboard-after-signup')

  const session = await login(OWNER, PASSWORD)
  const token = session.data.token as string
  expect(token, 'owner can log in through the server').toBeTruthy()

  log('2. settings: role rates')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'הגדרות עסק' }).click()
  const roles: Array<[string, string, string]> = [['שף', '800', 'לאירוע'], ['עוזר מטבח', '60', 'לשעה'], ['מלצר', '50', 'לשעה']]
  for (let i = 0; i < roles.length; i++) {
    await page.getByRole('button', { name: 'הוספת תפקיד' }).click()
    await page.getByRole('textbox', { name: 'שם התפקיד' }).nth(i).fill(roles[i][0])
    await page.getByRole('spinbutton', { name: 'תעריף' }).nth(i).fill(roles[i][1])
    if (roles[i][2] === 'לאירוע') {
      await page.getByRole('button', { name: /^(לשעה|לאירוע)$/ }).nth(i).click()
      await page.getByRole('option', { name: 'לאירוע' }).click()
    }
  }
  await page.getByRole('button', { name: 'שמירת תעריפים' }).click()
  await page.waitForTimeout(1200)
  await shot(page, '03-settings-roles')

  log('3. team: two staff users')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'צוות' }).click()
  for (const u of [COOK, SERVE]) {
    await page.getByRole('button', { name: 'הוסף בלי אימייל' }).click()
    await page.getByRole('textbox', { name: 'שם משתמש' }).fill(u)
    await page.getByRole('textbox', { name: 'סיסמה ראשונית' }).fill(PASSWORD)
    await page.getByRole('button', { name: 'הוסף', exact: true }).click()
    await expect(page.getByText(u)).toBeVisible()
  }
  await shot(page, '04-team')

  log('4. suppliers S1-S4')
  const suppliers: Array<[string, string]> = [[S1, '050-1111111'], [S2, '050-2222222'], [S3, '03-3333333'], [S4, '04-4444444']]
  for (const [name, phone] of suppliers) {
    await page.goto('/suppliers/add')
    await page.getByRole('textbox', { name: 'שם', exact: true }).fill(name)
    await page.getByRole('textbox', { name: 'טלפון', exact: true }).fill(phone)
    await page.getByRole('button', { name: 'שמור', exact: true }).click()
    await page.waitForURL(/\/suppliers\/list/)
  }
  await shot(page, '05-suppliers')

  const readings = await productsRecipesAndReadings(page, token)
  log('8. compare with the truth file')
  compareAndWrite(readings, SUFFIX, EVIDENCE)
})
