import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// The count sheet is untouched, so nothing is saved; the product form is opened and left without saving.
test('785-1: the no-match line of the stock count opens the product form with the searched name', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/inventory/count')

  const name = `מוצר שאינו קיים ${Date.now()}`
  const search = page.locator('#stock-count-search')
  await expect(search).toBeVisible()
  await search.fill(name)

  const add = page.getByTestId('stk-no-match').getByRole('button', { name: 'הוספת מוצר חדש', exact: true })
  await expect(add).toBeVisible()
  await add.click()

  await expect(page).toHaveURL(/\/inventory\/add\?/)
  await expect(page.locator('input[formcontrolname="productName"]')).toHaveValue(name)
  await page.screenshot({ path: 'screens/785-1.png' })
})
