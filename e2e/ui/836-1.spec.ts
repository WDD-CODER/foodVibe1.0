import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 836: open the shopping trip sheet from the supplier orders, add a manual item and tick it.
test.use({ viewport: { width: 1280, height: 800 } })

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('836-1: add "לימונים" in the shopping trip sheet and tick it', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get(`${API}/api/v1/data/menuEvents`, { headers: { authorization: `Bearer ${session.token}` } })
  expect(res.ok()).toBeTruthy()
  const body = await res.json()
  const events: { _id: string; stage?: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  const event = events.find((e) => e.stage !== 'finished')
  if (!event) throw new Error('no seeded event that is not finished')

  await page.goto(`/menu-intelligence/${event._id}`)
  await page.getByRole('button', { name: /הזמנות לספקים/ }).first().click()
  await page.getByRole('button', { name: 'קניות בעצמי' }).click()

  await page.getByPlaceholder('הוסף פריט').fill('לימונים')
  await page.getByRole('button', { name: 'הוסף', exact: true }).click()

  const row = page.locator('.st-line', { hasText: 'לימונים' })
  await expect(page.getByText('פריטים נוספים')).toBeVisible()
  await expect(row).toBeVisible()
  await row.getByRole('checkbox').check()
  await expect(page.getByText(/נקנו 1 מתוך/)).toBeVisible()
  await page.screenshot({ path: 'screens/836-1.png' })

  // Clean up through the sheet's own remove button.
  await row.getByRole('button', { name: 'הסר פריט' }).click()
  await expect(row).toHaveCount(0)
})
