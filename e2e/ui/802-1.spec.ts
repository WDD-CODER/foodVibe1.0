import { test, expect } from '@playwright/test'

test('802-1: an invalid join link shows the invalid message', async ({ page }) => {
  await page.goto('/join/invalidinvalidinvalidinvalidinvali1')
  await expect(page.getByText('הקישור אינו תקין או שכבר נעשה בו שימוש')).toBeVisible()
  await page.screenshot({ path: 'screens/802-1.png' })
})
