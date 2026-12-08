import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 884, on a seeded slot: the salmon dish is marked as changed, the bell lists one alert for it, and
// «אישור המחיר» removes the mark. It stores a new cost on that dish, so a second run needs a fresh seed.
test.use({ viewport: { width: 1280, height: 800 } })

test('884-1: a dish whose cost changed is marked, alerted and confirmed', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/restaurant-menu')
  const row = page.getByTestId('menu-dish-row').filter({ hasText: 'פילה סלמון בגריל' })
  await expect(row).toHaveClass(/c-list-row--changed/)
  await row.locator('.rm-row__cell--name').hover()
  await expect(page.locator('.c-tooltip')).toContainText('העלות השתנתה מ־')

  await page.getByTestId('notification-bell').click()
  const alerts = page.getByTestId('notification-item').filter({ hasText: 'פילה סלמון בגריל: העלות לפורציה' })
  await expect(alerts).toHaveCount(1)
  await page.screenshot({ path: 'screens/884-1.png', fullPage: true })
  await page.getByTestId('notification-bell').click()

  await row.getByTestId('menu-dish-confirm-price').click()
  await expect(row).not.toHaveClass(/c-list-row--changed/)
})
