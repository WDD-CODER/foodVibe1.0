import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1033: the products list's tour comes from the guide and has no step about searching.
test.use({ viewport: { width: 1280, height: 800 } })

test('1033-1: the products list tour comes from the guide, with no search step', async ({ page, context }) => {
  await signInQa(context)
  await context.addInitScript(() => localStorage.setItem('fv_tour_force', '1'))
  await page.goto('/inventory/list')
  const title = page.locator('.driver-popover-title')
  await expect(title).toHaveText('המוצרים שלכם', { timeout: 15000 })
  await page.screenshot({ path: 'screens/1033-1.png' })
  const next = page.locator('.driver-popover-next-btn')
  const titles: string[] = []
  // Press through the tour: the last press closes the box.
  while (await title.isVisible()) {
    const current = await title.innerText()
    titles.push(current)
    await next.click()
    await expect(page.getByRole('dialog').getByText(current, { exact: true })).toHaveCount(0)
  }
  expect(titles.length).toBeGreaterThan(1)
  expect(titles).not.toContain('חיפוש')
})
