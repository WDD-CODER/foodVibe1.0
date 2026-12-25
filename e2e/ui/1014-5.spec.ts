import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1014: an action that is off answers with a link, and the widget stays open. The model's answer is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

test('1014-5: the link opens the page and the widget stays', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/operator/turn', (route) =>
    route.fulfill({
      json: {
        reply: 'את זה אני לא יכול לעשות',
        steps: [],
        model: 'm',
        links: [{ label: 'שליחת הזמנה לספק', page: '/suppliers/list' }]
      }
    })
  )
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')
  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('תשלח את ההזמנה לספק')
  await box.press('Enter')
  const link = widget.locator('[data-testid="op-link"]')
  await expect(link).toHaveText('לעבור לשליחת הזמנה לספק')
  await link.click()
  await expect(page).toHaveURL(/\/suppliers\/list$/)
  await expect(widget).toBeVisible()
  await page.screenshot({ path: 'screens/1014-5.png' })
})
