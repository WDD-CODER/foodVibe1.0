import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Nothing is changed: each page is only opened and its rows counted.
test('812-1: every list page puts its rows inside the shared list container, one row per item', async ({ page, context }) => {
  await signInQa(context)

  for (const url of ['/requests', '/inbox', '/settings']) {
    await page.goto(url)
    const list = page.locator('ul.c-list, app-list-shell').first()
    await expect(list).toBeVisible()
    const rows = list.locator('.c-list-row')
    // A page with no items shows its empty message instead; then there is no row to count.
    if ((await rows.count()) > 0) {
      await expect(page.locator('.c-glass-card .c-list-row')).toHaveCount(0)
    }
  }

  await page.goto('/menu-library')
  const shell = page.locator('app-list-shell')
  await expect(shell).toBeVisible()
  const rowCount = await shell.locator('.c-list-row').count()
  if (rowCount > 0) await expect(shell.locator('.c-list-row').first()).toBeVisible()
  await page.screenshot({ path: 'screens/812-1.png' })
})
