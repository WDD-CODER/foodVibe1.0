import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 786: the designs list's rename button opens the shared tooltip on hover, and carries no browser title.
test('786-1: hovering the first design rename button shows the shared tooltip, with no title attribute', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/menu-design')
  const rename = page.getByRole('button', { name: 'שינוי שם' }).first()
  await expect(rename).toBeVisible()
  await expect(rename).not.toHaveAttribute('title', /.*/)
  await rename.hover()
  const tip = page.locator('.c-tooltip')
  await expect(tip).toBeVisible()
  await expect(tip).toContainText('שינוי שם')
  await page.screenshot({ path: 'screens/786-1.png' })
})
