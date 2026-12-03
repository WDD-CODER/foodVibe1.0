import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

test.use({ viewport: { width: 1280, height: 800 } })

// Plan 820: the "cheaper elsewhere" hint shows the cost of the exact order amount at both suppliers, and the order
// cards are as tall as their content with their buttons at the bottom.
// Nothing is saved: the event, its dish, products and suppliers are answered by the spec.
const SUPPLIERS = ['x', 'y', 'z'].map((k) => ({
  _id: `qa820-sup-${k}`,
  nameHebrew: `ספק בדיקה ${k}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
const product = (id: string, sources: { supplierId: string; price: number }[]) => ({
  _id: `qa820-prod-${id}`,
  nameHebrew: `מוצר בדיקה ${id}`,
  baseUnit: 'kg',
  sources,
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
})
// Five products sold only by supplier x (a five-line card); one sold by y at 7 and z at 5 (a one-line card with a hint).
const PRODUCTS = [
  ...[1, 2, 3, 4, 5].map((n) => product(`x${n}`, [{ supplierId: SUPPLIERS[0]._id, price: 3 }])),
  product('h', [
    { supplierId: SUPPLIERS[1]._id, price: 7 },
    { supplierId: SUPPLIERS[2]._id, price: 5 }
  ])
]
const DISH = {
  _id: 'qa820-dish',
  nameHebrew: 'מנת בדיקה 820',
  recipeType: 'dish',
  ingredients: [
    ...[1, 2, 3, 4, 5].map((n) => ({
      _id: `qa820-ing-x${n}`,
      referenceId: `qa820-prod-x${n}`,
      type: 'product',
      amount: 1,
      unit: 'kg'
    })),
    {
      _id: 'qa820-ing-h',
      referenceId: 'qa820-prod-h',
      type: 'product',
      amount: 1,
      unit: 'kg',
      supplierId: SUPPLIERS[1]._id
    }
  ],
  steps: [],
  yieldAmount: 1,
  yieldUnit: 'unit',
  defaultStation: '',
  isApproved: true
}
const EVENT = {
  _id: 'qa820-event',
  name: 'אירוע בדיקה 820',
  eventType: 'wedding',
  servingType: 'buffet',
  guestCount: 12,
  stage: 'inquiry',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  sections: [
    {
      _id: 'qa820-sec',
      name: 'starters',
      sortOrder: 1,
      items: [{ recipeId: DISH._id, recipeType: 'dish', derivedPortions: 12, portionsPerDiner: 1 }]
    }
  ]
}

test('820-2: the hint shows both line totals and the cards pack with their buttons at the bottom', async ({
  page,
  context
}) => {
  await signInQa(context)
  const answer = (pattern: string, json: unknown) =>
    page.route(pattern, (route) => (route.request().method() === 'GET' ? route.fulfill({ json }) : route.abort()))
  await answer('**/api/v1/data/products', PRODUCTS)
  await answer('**/api/v1/data/suppliers', SUPPLIERS)
  await answer('**/api/v1/data/dishes', [DISH])
  await answer('**/api/v1/data/menuEvents', [EVENT])
  await answer(`**/api/v1/data/menuEvents/${EVENT._id}`, EVENT)
  await page.goto(`/menu-intelligence/${EVENT._id}`)
  await page.getByRole('button', { name: 'הזמנות לספקים' }).first().click()

  const cards = page.locator('.so-card:not(.so-card--review)')
  await expect(cards.first()).toBeVisible()

  // 12 kg: ₪5 × 12 = ₪60.00 at the other supplier, ₪7 × 12 = ₪84.00 at the current one; no saving figure.
  const hint = page.locator('.so-line-hint').first()
  await expect(hint).toContainText('₪60.00')
  await expect(hint).toContainText('₪84.00')
  await expect(hint).not.toContainText('חיסכון')

  // A one-line card is shorter than the five-line card beside it; each card's buttons end at its bottom.
  const five = cards.filter({ hasText: SUPPLIERS[0].nameHebrew })
  const one = cards.filter({ hasText: SUPPLIERS[1].nameHebrew })
  const hFive = (await five.boundingBox())!.height
  const hOne = (await one.boundingBox())!.height
  expect(hOne).toBeLessThan(hFive)
  for (const card of [five, one]) {
    const box = (await card.boundingBox())!
    const actions = (await card.locator('.so-actions').boundingBox())!
    expect(box.y + box.height - (actions.y + actions.height)).toBeLessThanOrEqual(24)
  }
  await page.screenshot({ path: 'screens/820-2-1.png' })
})
