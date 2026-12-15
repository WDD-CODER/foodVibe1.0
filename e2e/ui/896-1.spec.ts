import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 896: on a reload the recipe book shows its page frame at once with the loader inside the list area,
// and the app overlay (the white screen with a lone loader) does not show.
// Plan 908: "at once" is counted from the app's first paint (its header), not from the reload: on the dev server the
// script bundle alone takes about a second, and the sign-in and dictionary requests run before the app paints.
// Run against a seeded slot (QA demo data).
test.use({ viewport: { width: 1280, height: 800 } })

test('896-1: a reload of the recipe book shows the title and an in-list loader, not the app overlay', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.route('**/api/v1/data/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/recipe-book')
  await page.reload()
  await expect(page.locator('app-header')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('ספר מתכונים').first()).toBeVisible({ timeout: 500 })
  await expect(page.locator('app-list-shell app-loader').first()).toBeVisible()
  await expect(page.locator('.app-content > app-loader')).toHaveCount(0)
  await page.screenshot({ path: 'screens/896-1.png' })
})

// Plan 908: the products list does the same — its title and search stay, the loader sits inside the list frame.
test('896-1 (908): a reload of the products list shows the title and an in-list loader, not the app overlay', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.route('**/api/v1/data/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/inventory/list')
  await page.reload()
  await expect(page.locator('app-header')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('app-list-shell #product-search')).toBeVisible({ timeout: 500 })
  await expect(page.locator('app-list-shell app-loader').first()).toBeVisible()
  await expect(page.locator('.app-content > app-loader')).toHaveCount(0)
  await page.screenshot({ path: 'screens/896-1-products.png' })
})
