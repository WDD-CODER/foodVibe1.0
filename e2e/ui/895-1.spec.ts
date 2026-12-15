import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 895: a click on a dish row opens the dish popup, the dish name opens its recipe, Back returns to the menu.
// Run against a seeded slot (QA demo data).
test.use({ viewport: { width: 1280, height: 800 } })

test('895-1: row click opens the popup, the name opens the recipe, Back returns', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/restaurant-menu')
  const row = page.locator('[data-testid="menu-dish-row"]', { hasText: 'דמו — פלטת עוף וסלט' })
  await row.locator('[data-testid="menu-dish-price"]').click()
  const dialog = page.locator('[data-testid="menu-dish-dialog"]')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await row.locator('[data-testid="menu-dish-recipe-link"]').click()
  await expect(page).toHaveURL(/\/recipe-builder\//)
  await page.screenshot({ path: 'screens/895-1.png' })
  await page.goBack()
  await expect(page.getByText('תפריט המסעדה').first()).toBeVisible()
})
