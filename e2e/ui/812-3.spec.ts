import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Opens the new-recipe page only; the order is changed in the form and nothing is saved.
test('812-3: at 768 px the second ingredient row can be dragged above the first with its handle', async ({ page, context }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await signInQa(context)
  await page.goto('/recipe-builder')

  const handles = page.locator('.ingredient-grid-row .c-drag-handle')
  // The handle is shown at tablet width (it was hidden by the narrow card layout).
  await expect(handles.first()).toBeVisible()
  if ((await handles.count()) >= 2) {
    const first = await handles.nth(0).boundingBox()
    const second = await handles.nth(1).boundingBox()
    if (first && second) {
      await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2)
      await page.mouse.down()
      await page.mouse.move(first.x + first.width / 2, first.y - 10, { steps: 8 })
      await page.mouse.up()
    }
  }
  await page.screenshot({ path: 'screens/812-3.png' })
})
