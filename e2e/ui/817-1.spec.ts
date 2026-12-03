import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 817: tab and chip labels are not underlined like links; a form's text box and its select share one look.
// Nothing is saved: the pages are only opened and read.
test.use({ viewport: { width: 1366, height: 768 } })

async function chipLinkDecorations(page: Page): Promise<string[]> {
  const links = page.locator('a.c-chip, a[class*="c-chip--"]')
  await expect(links.first()).toBeVisible()
  return links.evaluateAll((els) => els.map((el) => getComputedStyle(el).textDecorationLine))
}

test('817-1: inventory tabs and the requests filters have no underlined labels', async ({ page, context }) => {
  await signInQa(context)

  await page.goto('/inventory/list')
  const inventory = await chipLinkDecorations(page)
  expect(inventory.length).toBeGreaterThan(0)
  for (const line of inventory) expect(line).toBe('none')
  await page.screenshot({ path: 'screens/817-1.png' })

  await page.goto('/requests')
  const requests = await chipLinkDecorations(page)
  for (const line of requests) expect(line).toBe('none')
})

test('817-1: the equipment form text box and select have the same border and background', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/inventory/equipment/add')

  const input = page.locator('#ownedQuantity')
  const select = page.locator('#category')
  await expect(input).toBeVisible()
  await expect(select).toBeVisible()
  // Nothing focused, so neither field shows its focus look.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  const look = (el: Element) => {
    const box = (el.closest('.custom-select-trigger') as Element | null) ?? el
    const cs = getComputedStyle(box)
    return { background: cs.backgroundColor, border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}` }
  }
  const inputLook = await input.evaluate(look)
  const selectLook = await select.evaluate(look)
  expect(selectLook).toEqual(inputLook)
  await page.screenshot({ path: 'screens/817-1-equipment-form.png' })
})
