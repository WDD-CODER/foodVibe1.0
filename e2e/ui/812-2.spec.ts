import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('812-2: recipe search focused -> the input shows no ring, its wrapper does', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-book')
  const input = page.locator('.c-input-wrapper input').first()
  await expect(input).toBeVisible()
  await input.focus()
  await expect(input).toHaveCSS('outline-style', 'none')
  await expect(input).toHaveCSS('box-shadow', 'none')
  const wrapper = page.locator('.c-input-wrapper', { has: input }).first()
  await expect(wrapper).not.toHaveCSS('box-shadow', 'none')
  await page.screenshot({ path: 'screens/812-2.png' })
})
