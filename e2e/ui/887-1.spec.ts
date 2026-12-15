import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 887 (card B2): on a slot seeded with `pnpm run seed:pilot-demo -- --write`, the demo business's public page
// takes requests. The slug is the pilot demo's own (`demo-catering` belongs to the plain demo business).
const SLUG = 'pilot-catering'

test.beforeAll(async ({ browser }) => {
  // Signs in once, as the other [ui] specs do, so the slot is known to answer.
  const context = await browser.newContext()
  await signInQa(context)
  await context.close()
})

test('887-1: the pilot demo public page shows the request form, not «not taking requests»', async ({ page }) => {
  await page.goto(`/book/${SLUG}`)
  await expect(page.locator('.pb-name')).toBeVisible()
  await expect(page.getByText('לא מקבלים בקשות דרך הדף הזה כרגע')).toHaveCount(0)
  const kinds = page.getByTestId('pb-step-kind')
  for (const kind of ['שולחן', 'אירוע', 'טעימה', 'ייעוץ']) await expect(kinds.getByText(kind, { exact: true })).toBeVisible()
  await expect(page.getByTestId('pb-next').first()).toBeVisible()
})
