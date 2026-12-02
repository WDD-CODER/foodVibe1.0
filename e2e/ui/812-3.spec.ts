import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 768, height: 1024 } })

test('812-3: ingredient drag handle is shown at 768px and reorders rows', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-builder')
  const rows = page.locator('.ingredient-grid-row')
  await expect(rows.first()).toBeVisible()
  const handles = page.locator('.ingredient-grid-row .col-drag')
  await expect(handles.first()).toBeVisible()
  if ((await rows.count()) >= 2) {
    const nameBefore = await rows.nth(1).locator('.col-name').innerText()
    const from = await handles.nth(1).boundingBox()
    const to = await handles.nth(0).boundingBox()
    if (!from || !to) throw new Error('missing handle boxes')
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y - 10, { steps: 12 })
    await page.mouse.up()
    await expect(rows.first().locator('.col-name')).toContainText(nameBefore.split('\n')[0])
  }
  await page.screenshot({ path: 'screens/812-3.png' })
})
