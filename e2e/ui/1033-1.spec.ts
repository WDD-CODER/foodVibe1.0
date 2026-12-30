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
  const progress = page.locator('.driver-popover-progress-text')
  const total = Number((await progress.innerText()).match(/\d+/g)?.[1])
  expect(total).toBeGreaterThan(1)
  const titles = [await title.innerText()]
  // The box is hidden while it moves to the next control: wait for the count, not for the box.
  for (let step = 2; step <= total; step++) {
    await page.locator('.driver-popover-next-btn').click()
    await expect(progress).toHaveText(new RegExp(`^${step}\\D`))
    titles.push(await title.innerText())
  }
  expect(titles).not.toContain('חיפוש')
})
