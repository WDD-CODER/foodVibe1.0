import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 390, height: 560 } })

// Nothing is typed or saved: the spec only opens the base-unit list of an empty product form.
test('781-1: a list near the window bottom opens under its field and the page makes room', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/add')

  const field = page.locator('app-custom-select[formcontrolname="baseUnit"] .custom-select-trigger')
  await expect(field).toBeVisible()
  // The field's bottom 58px above the window's bottom: within 60px, and just clear of the phone's bottom tab bar.
  await field.evaluate((el) =>
    window.scrollBy({ top: el.getBoundingClientRect().bottom - (window.innerHeight - 58), behavior: 'instant' })
  )
  const fieldBefore = (await field.boundingBox())!
  expect(fieldBefore.y + fieldBefore.height).toBeGreaterThanOrEqual(560 - 60)
  const scrolledBefore = await page.evaluate(() => window.scrollY)

  await field.click()
  const list = page.locator('app-custom-select[formcontrolname="baseUnit"] .c-dropdown')
  await expect(list).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolledBefore)
  await expect
    .poll(async () => {
      const box = (await list.boundingBox())!
      return box.y + box.height
    })
    .toBeLessThanOrEqual(560)

  const fieldBox = (await field.boundingBox())!
  const listBox = (await list.boundingBox())!
  expect(listBox.y).toBeGreaterThanOrEqual(fieldBox.y + fieldBox.height)
  expect(Math.abs(listBox.x - fieldBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(listBox.x + listBox.width - (fieldBox.x + fieldBox.width))).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'screens/781-1.png' })
})
