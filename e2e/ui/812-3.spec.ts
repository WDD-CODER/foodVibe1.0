import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 812: at tablet width the ingredient rows can be dragged with the handle.
test('812-3: dragging the second ingredient above the first changes the order', async ({ page, context }) => {
  await signInQa(context)
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/recipe-builder')
  const handles = page.locator('.ingredient-grid-row .col-drag')
  await expect(handles).toHaveCount(2)
  const names = page.locator('.ingredient-grid-row .col-name')
  const before = await names.allTextContents()
  const from = await handles.nth(1).boundingBox()
  const to = await handles.nth(0).boundingBox()
  if (!from || !to) throw new Error('handles not visible')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y - 4, { steps: 10 })
  await page.mouse.up()
  const after = await names.allTextContents()
  expect(after).not.toEqual(before)
  await page.screenshot({ path: 'screens/812-3.png' })
})
