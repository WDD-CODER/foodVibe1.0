import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test('791-1: the owner opens the invite form on the team tab', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/settings?tab=team')
  await page.locator('[data-testid="team-invite-open"]').click()
  await expect(page.getByText('שלח הזמנה')).toBeVisible()
  await page.screenshot({ path: 'screens/791-1.png' })
})
