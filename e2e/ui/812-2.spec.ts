import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 812: the search input itself shows no ring; its box (.c-input-wrapper) shows the focus ring.
test('812-2: the recipe search ring is on the box, not on the bare input', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-book')
  const input = page.locator('.c-input-wrapper input').first()
  await input.focus()
  await expect(input).toHaveCSS('outline-style', 'none')
  const wrapper = page.locator('.c-input-wrapper:focus-within').first()
  await expect(wrapper).toBeVisible()
  await expect(wrapper).not.toHaveCSS('box-shadow', 'none')
  await page.screenshot({ path: 'screens/812-2.png' })
})
