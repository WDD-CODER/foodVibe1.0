import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const API = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')

test('847-1: a supplier card shows the next delivery day', async ({ page, context, request }) => {
  const session = await signInQa(context)
  const res = await request.get(`${API}/api/v1/data/menuEvents`, {
    headers: { authorization: `Bearer ${session.token}` }
  })
  const body = await res.json()
  const events: { _id: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  const id = events[0]?._id
  expect(id).toBeTruthy()

  await page.goto(`/menu-intelligence/${id}`)
  await page.getByRole('button', { name: 'הזמנות לספקים' }).first().click()
  await expect(page.getByText('אספקה הבאה').first()).toBeVisible()
  await page.screenshot({ path: 'screens/847-1.png' })
})
