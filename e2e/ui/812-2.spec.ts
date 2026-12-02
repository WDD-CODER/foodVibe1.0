import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('812-2: the recipe search shows the focus ring on its box, not on the bare input', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-book')

  const input = page.locator('.c-input-wrapper input').first()
  await input.focus()
  await expect(input).toBeFocused()
  expect(await input.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
  expect(await input.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none')
  const box = input.locator('xpath=ancestor::*[contains(@class,"c-input-wrapper")][1]')
  expect(await box.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none')
  await page.screenshot({ path: 'screens/812-2.png' })
})
