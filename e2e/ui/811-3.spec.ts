import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1280, height: 800 } })

// Nothing is typed or saved: the spec only opens the base-unit list of an empty product form.
test('811-3: a product form dropdown shows at most 5 options and scrolls the rest inside', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/add')

  const field = page.locator('app-custom-select[formcontrolname="baseUnit"] .custom-select-trigger')
  await field.click()
  const list = page.locator('app-custom-select[formcontrolname="baseUnit"] .c-dropdown__list')
  await expect(list).toBeVisible()
  await page.waitForTimeout(500)
  const inView = await list.evaluate((listEl) => {
    const l = listEl.getBoundingClientRect()
    return Array.from(listEl.children).filter((o) => {
      const r = o.getBoundingClientRect()
      return r.top >= l.top - 1 && r.bottom <= l.bottom + 1
    }).length
  })
  expect(inView).toBeLessThanOrEqual(5)
  expect(inView).toBeGreaterThan(0)
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await expect(list).toHaveCSS('scrollbar-width', 'none')
  await page.screenshot({ path: 'screens/811-3.png' })
})
