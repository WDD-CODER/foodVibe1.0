import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 781: a dropdown near the bottom of the window opens straight down under its field, as wide as it, and the page
// scrolls a little so the whole list shows. Nothing is saved here.
test('781-1: the base-unit list near the bottom opens under its field and the page makes room', async ({
  page,
  context
}) => {
  await page.setViewportSize({ width: 390, height: 560 })
  await signInQa(context)
  await page.goto('/inventory/add')

  const select = page.locator('app-custom-select[formcontrolname="baseUnit"]')
  const field = select.locator('.custom-select-trigger').first()
  await expect(field).toBeVisible()

  // Scroll the page so the field's bottom sits 40 px above the window's bottom.
  await field.scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    const el = document.querySelector('app-custom-select[formcontrolname="baseUnit"] .custom-select-trigger')
    if (!el) return
    const box = el.getBoundingClientRect()
    window.scrollBy({ top: box.bottom - (window.innerHeight - 40), behavior: 'instant' })
  })
  const fieldBefore = await field.boundingBox()
  expect(fieldBefore).not.toBeNull()
  expect(560 - (fieldBefore!.y + fieldBefore!.height)).toBeLessThanOrEqual(60)
  const scrollBefore = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)

  await field.click()
  const list = select.locator('.c-dropdown')
  await expect(list).toBeVisible()
  // The smooth scroll settles.
  await page.waitForTimeout(800)

  const fieldBox = (await field.boundingBox())!
  const listBox = (await list.boundingBox())!
  expect(listBox.y).toBeGreaterThanOrEqual(fieldBox.y + fieldBox.height)
  expect(Math.abs(listBox.x - fieldBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(listBox.x + listBox.width - (fieldBox.x + fieldBox.width))).toBeLessThanOrEqual(1)
  expect(listBox.y + listBox.height).toBeLessThanOrEqual(560)
  const scrollAfter = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)
  expect(scrollAfter).toBeGreaterThan(scrollBefore)

  await page.screenshot({ path: 'screens/781-1.png' })
})
