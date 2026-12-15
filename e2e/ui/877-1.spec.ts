import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 877: the price-list import result equals its preview, a product's edit page opens from its own address,
// and the live prep sheets page shows no «האירוע השתנה אחרי שמירת הדף» note on a fresh sheet.
// Run against a seeded slot (QA demo data); written, not run by the builder.
test.use({ viewport: { width: 1280, height: 800 } })

test('877-1a: the import result line equals the preview counts', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/import-file')
  await page.locator('[data-testid="file-import-input"]').setInputFiles('docs/demo-files/price-list-hebrew.csv')
  const counts = (await page.locator('[data-testid="file-import-counts"]').textContent()) ?? ''
  const [, added, changed, same, review] = /(\d+) חדשים · (\d+) שינוי מחיר · (\d+) ללא שינוי · (\d+) דורשות בדיקה/.exec(counts) ?? []
  await page.locator('[data-testid="file-import-save"]').click()
  const summary = page.locator('[data-testid="file-import-summary"]')
  await expect(summary).toContainText(`נשמרו: ${added} חדשים, ${changed} עודכנו, ${Number(same) + Number(review)} דולגו`)
  await page.screenshot({ path: 'screens/877-1.png' })
})

test('877-1b: reloading a product edit page shows the product form', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/inventory/edit/qa_prod_tomato')
  await page.reload()
  await expect(page).toHaveURL(/\/inventory\/edit\/qa_prod_tomato$/)
  await expect(page.locator('app-product-form')).toBeVisible()
})

test('877-1c: the live prep sheets page shows no "event changed" note on a fresh sheet', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/prep-sheets')
  await expect(page.locator('[data-testid="pd-card"]').first()).toBeVisible()
  await expect(page.getByText('האירוע השתנה אחרי שמירת הדף')).toHaveCount(0)
})
