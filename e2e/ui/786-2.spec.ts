import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 786: at phone width a tap on the cook view's theme button opens the shared tooltip; a tap elsewhere hides it.
test('786-2: at 390 px a tap on the cook view theme button shows the shared tooltip, a tap elsewhere hides it', async ({
  page,
  context,
  request
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const session = await signInQa(context)
  const api = (process.env['E2E_API_URL'] ?? 'http://localhost:3000').replace(/\/$/, '')
  const res = await request.get(`${api}/api/v1/data/recipes`, { headers: { authorization: `Bearer ${session.token}` } })
  const body = await res.json()
  const list: { _id: string }[] = Array.isArray(body) ? body : (body.data ?? body.items ?? [])
  const id = list[0]?._id ?? ''
  test.skip(!id, 'no QA recipe')
  await page.goto(`/cook/${id}`)
  const toggle = page.getByRole('button', { name: /מעבר למצב (בהיר|כהה)/ }).first()
  await expect(toggle).toBeVisible()
  await expect(toggle).not.toHaveAttribute('title', /.*/)
  await toggle.click()
  const tip = page.locator('.c-tooltip')
  await expect(tip).toBeVisible()
  await page.screenshot({ path: 'screens/786-2.png' })
  await page.mouse.click(5, 400)
  await expect(tip).toHaveCount(0)
})
