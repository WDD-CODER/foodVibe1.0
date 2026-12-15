import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 896: on a reload the recipe book shows its page frame at once with the loader inside the list area,
// and the app overlay (the white screen with a lone loader) does not show.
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
  await expect(page.getByText('ספר מתכונים').first()).toBeVisible({ timeout: 500 })
  await expect(page.locator('app-list-shell app-loader').first()).toBeVisible()
  await expect(page.locator('.app-content > app-loader')).toHaveCount(0)
  await page.screenshot({ path: 'screens/896-1.png' })
})
