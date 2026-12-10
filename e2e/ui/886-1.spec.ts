import { createHash, pbkdf2Sync, randomBytes } from 'crypto'
import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

/** The `saltHex:hashHex` form the app sends when the owner types a staff password. */
function hashPassword(plain: string): string {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${pbkdf2Sync(plain, salt, 100000, 32, 'sha256').toString('hex')}`
}

/** Unique per run, so a repeated run never meets its own staff member. */
const throwaway = (): string => createHash('sha256').update(randomBytes(8)).digest('hex').slice(0, 8)

test('886-1: a staff account made by the owner chooses its own password after the terms', async ({
  context,
  browser,
  request
}) => {
  const owner = await signInQa(context)
  const headers = { authorization: `Bearer ${owner.token}` }
  const name = `e2e886${throwaway()}`
  const ownerPassword = `Aa1${throwaway()}`
  const ownPassword = `Bb2${throwaway()}`
  const added = await request.post(`${API}/api/v1/business/team`, {
    headers,
    data: { name, password: hashPassword(ownerPassword) }
  })
  expect(added.status()).toBe(201)
  const { _id: staffId } = await added.json()

  const staff = await browser.newContext()
  try {
    const page = await staff.newPage()
    await page.goto((process.env['E2E_APP_URL'] ?? 'http://localhost:4200') + '/')
    await page.getByRole('button', { name: 'התחברות' }).first().click()
    await page.locator('#auth-name').fill(name)
    await page.locator('#auth-password').fill(ownerPassword)
    await page.locator('#auth-password').press('Enter')

    const terms = page.getByTestId('terms-accept')
    await expect(terms).toBeVisible()
    await page.getByTestId('terms-body').evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await terms.click()

    await expect(page.getByRole('heading', { name: 'בחירת סיסמה אישית' })).toBeVisible()
    await page.getByTestId('pw-gate-password').fill(ownPassword)
    await page.getByTestId('pw-gate-confirm').fill(ownPassword)
    await page.screenshot({ path: 'screens/886-1.png' })
    await page.getByTestId('pw-gate-save').click()

    await expect(page.getByTestId('pw-gate-password')).toHaveCount(0)
    await expect(page.locator('app-header')).toBeVisible()
    await page.locator('app-header').getByRole('link').first().click()
  } finally {
    await staff.close()
    await request.delete(`${API}/api/v1/business/team/${staffId}`, { headers })
  }
})
