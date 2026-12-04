import { test, expect } from '@playwright/test'

// Plan 873: the public reset page is a card, and an unknown token says the link is no longer valid.
test.use({ viewport: { width: 1280, height: 800 } })

test('873-2: /reset-password with a bad token shows the card and "הקישור לאיפוס כבר לא תקף"', async ({ page }) => {
  await page.goto('/reset-password?token=not-a-real-token')
  await expect(page.locator('[data-testid="auth-card"]')).toBeVisible()
  await expect(page.getByText('הקישור לאיפוס כבר לא תקף')).toBeVisible()
  await page.screenshot({ path: 'screens/873-2.png' })
})
