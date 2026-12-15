import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 893, on a seeded slot with a daily-prep sheet for today (or pars to create one): the recipe link of a line
// opens the cook view at the amount to make. The sheet may be created by this check; nothing else is saved.
test.use({ viewport: { width: 1280, height: 800 } })

test('893-1: the daily-prep recipe link opens the cook view at the amount to make', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/daily-prep')
  const create = page.getByRole('button', { name: /יצירת|הכנת/ })
  await expect(page.getByTestId('dp-card').or(create.first())).toBeVisible()
  if ((await page.getByTestId('dp-line').count()) === 0) await create.first().click()

  const line = page
    .locator('[data-testid="dp-line"]:not(.dp-line--idle)')
    .filter({ has: page.getByTestId('dp-recipe') })
    .first()
  const make = /\d+(\.\d+)?/.exec(await line.getByTestId('dp-make').innerText())![0]
  await line.getByTestId('dp-recipe').click()

  await expect(page).toHaveURL(new RegExp(`/cook/[^?]+\\?qty=${make.replace('.', '\\.')}`))
  await expect(page.locator('app-counter input').first()).toHaveValue(make)
  await page.screenshot({ path: 'screens/893-1.png' })
})
