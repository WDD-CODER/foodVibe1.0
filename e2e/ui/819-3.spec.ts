import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1280, height: 800 } })

const SUPPLIERS = [7, 5].map((n) => ({
  _id: `qa819-sup-${n}`,
  nameHebrew: `ספק בדיקה ${n}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
const PRODUCT = {
  _id: 'qa819-prod',
  nameHebrew: 'מוצר בדיקה 819',
  baseUnit: 'kg',
  sources: [
    { supplierId: SUPPLIERS[0]._id, price: 7 },
    { supplierId: SUPPLIERS[1]._id, price: 5 }
  ],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}
const DISH = {
  _id: 'qa819-dish',
  nameHebrew: 'מנת בדיקה 819',
  recipeType: 'dish',
  ingredients: [{ _id: 'qa819-ing', referenceId: PRODUCT._id, type: 'product', amount: 2, unit: 'kg' }],
  steps: [],
  yieldAmount: 1,
  yieldUnit: 'unit',
  defaultStation: '',
  isApproved: true
}
const EVENT = {
  _id: 'qa819-event',
  name: 'אירוע בדיקה 819',
  eventType: 'wedding',
  servingType: 'buffet',
  guestCount: 20,
  stage: 'inquiry',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  sections: [
    {
      _id: 'qa819-sec',
      name: 'starters',
      sortOrder: 1,
      items: [{ recipeId: DISH._id, recipeType: 'dish', derivedPortions: 20, portionsPerDiner: 1 }]
    }
  ]
}

// Nothing is saved: the event, its dish, product and suppliers are answered by the spec; the popup is only opened.
test('819-3: supplier orders price the item at its supplier and keep the supplier button', async ({ page, context }) => {
  await signInQa(context)
  const answer = (pattern: string, json: unknown) =>
    page.route(pattern, (route) => (route.request().method() === 'GET' ? route.fulfill({ json }) : route.abort()))
  await answer('**/api/v1/data/products', [PRODUCT])
  await answer('**/api/v1/data/suppliers', SUPPLIERS)
  await answer('**/api/v1/data/dishes', [DISH])
  await answer('**/api/v1/data/menuEvents', [EVENT])
  await answer(`**/api/v1/data/menuEvents/${EVENT._id}`, EVENT)
  await page.goto(`/menu-intelligence/${EVENT._id}`)
  await page.getByRole('button', { name: 'הזמנות לספקים' }).first().click()

  const cards = page.locator('.so-card:not(.so-card--review)')
  await expect(cards.first()).toBeVisible()
  // The default card is the cheapest supplier's, with that supplier's price: 2 kg per portion × 20 portions = 40 kg × ₪5.
  await expect(cards.filter({ hasText: SUPPLIERS[1].nameHebrew })).toContainText('₪200.00')
  const button = page.locator('.supplier-picker__btn').first()
  await expect(button).toBeVisible()
  await button.hover()
  await expect(page.locator('[role="tooltip"]').first()).toHaveText('בחירת ספק')

  // Rows: amounts share one inline start and every row has the same height.
  const qty = page.locator('.so-card .so-line-qty')
  const xs = await qty.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().x)))
  expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(1)
  const hs = await page.locator('.so-card .so-line').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
  expect(Math.max(...hs) - Math.min(...hs)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'screens/819-3.png' })
})
