import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1051: the production unit and venue pages at seven widths. One column on a phone, a dense grid on a tablet,
// columns from 1024 px. Nothing is saved: every record is answered by the spec.
const WIDTHS = [360, 390, 600, 768, 1024, 1440, 1920]
const NOW = Date.now()

const SUPPLIERS = Array.from({ length: 6 }, (_, i) => ({
  _id: `qa1051-sup-${i}`,
  nameHebrew: `ספק בדיקה ${i + 1}`,
  minOrderMov: 0,
  leadTimeDays: 0,
  deliveryDays: []
}))
// Supplier n sells n + 1 products, so the cards have different heights.
const PRODUCTS = SUPPLIERS.flatMap((supplier, i) =>
  Array.from({ length: i + 1 }, (_, n) => ({
    _id: `qa1051-prod-${i}-${n}`,
    nameHebrew: `מוצר בדיקה ${i + 1}.${n + 1}`,
    baseUnit: 'kg',
    sources: [{ supplierId: supplier._id, price: 5 }],
    purchaseOptions: [],
    categories: [],
    yieldFactor: 1,
    allergens: [],
    minStockLevel: 0,
    expiryDaysDefault: 0
  }))
)
const DISH = {
  _id: 'qa1051-dish',
  nameHebrew: 'מנת בדיקה 1051',
  recipeType: 'dish',
  ingredients: PRODUCTS.map((p, i) => ({
    _id: `qa1051-ing-${i}`,
    referenceId: p._id,
    type: 'product',
    amount: 1,
    unit: 'kg'
  })),
  steps: [],
  yieldAmount: 1,
  yieldUnit: 'unit',
  defaultStation: '',
  isApproved: true
}
const EVENTS = ['א', 'ב'].map((letter, i) => ({
  _id: `qa1051-event-${i}`,
  name: `אירוע בדיקה ${letter}`,
  eventType: 'wedding',
  servingType: 'buffet',
  guestCount: 20,
  eventDate: '2030-06-14',
  stage: 'inquiry',
  createdAt: NOW,
  updatedAt: NOW,
  sections: [
    {
      _id: `qa1051-sec-${i}`,
      name: 'starters',
      sortOrder: 1,
      items: [{ recipeId: DISH._id, recipeType: 'dish', derivedPortions: 20, portionsPerDiner: 1 }]
    }
  ]
}))
const UNIT = {
  _id: 'qa1051-unit',
  name: 'הכנות סוף השבוע',
  eventIds: EVENTS.map((e) => e._id),
  createdAt: NOW,
  updatedAt: NOW
}
const VENUE = {
  _id: 'qa1051-venue',
  nameHebrew: 'מטבח בדיקה',
  environmentType: 'professional_kitchen',
  address: 'רחוב הבדיקה 15',
  availableInfrastructure: Array.from({ length: 5 }, (_, i) => ({
    equipmentId: `ציוד ${i + 1}`,
    availableQuantity: 2
  })),
  contacts: [{ name: 'איש קשר לבדיקה', phone: '0500000000' }],
  operatingHours: [{ days: "א'-ה'", time: '08:00-23:00' }],
  videos: [{ url: 'https://youtu.be/one', note: 'הכניסה מאחור, יש מדרגה גבוהה ליד דלת השירות' }],
  notes: 'חניה לספקים עד 10:00',
  createdAt: NOW,
  updatedAt: NOW
}

async function answer(page: Page, records: Record<string, { _id: string }[]>): Promise<void> {
  for (const [entity, rows] of Object.entries(records)) {
    await page.route(new RegExp(`/api/v1/data/${entity}(/[^/?]+)?(\\?.*)?$`), (route) => {
      if (route.request().method() !== 'GET') return route.abort()
      const id = new URL(route.request().url()).pathname.split(`/${entity}/`)[1]
      return route.fulfill({ json: id ? rows.find((row) => row._id === id) : rows })
    })
  }
}

/** Sideways scroll of the page, cards that overlap, cards that hide content, and how many places the cards start at. */
const measure = (page: Page, cards: string) =>
  page.evaluate((selector) => {
    const all = Array.from(document.querySelectorAll<HTMLElement>(selector))
    const boxes = all.map((card) => card.getBoundingClientRect())
    const overlaps = boxes.filter((a, i) =>
      boxes.some(
        (b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
      )
    ).length
    // The lowest line of a card ends near the card's own end: neither cut off nor followed by an empty half.
    const loose = all.filter((card, i) => {
      const inner = Math.max(...Array.from(card.children, (child) => child.getBoundingClientRect().bottom))
      return Math.abs(boxes[i].bottom - inner) > 48
    }).length
    return {
      sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      overlaps,
      loose,
      columns: new Set(boxes.map((box) => Math.round(box.right))).size
    }
  }, cards)

async function check(page: Page, name: string, cards: string, columns: Record<number, number>): Promise<void> {
  await expect(page.locator(cards).first()).toBeVisible({ timeout: 15000 })
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expect
      .poll(() => measure(page, cards), { message: `${name} at ${width}` })
      .toEqual({ sideways: 0, overlaps: 0, loose: 0, columns: columns[width] })
    await page.screenshot({ path: `screens/1051-1-${name}-${width}.png`, fullPage: true })
  }
}

test('1051-1: the production unit page holds at every width', async ({ page, context }) => {
  await signInQa(context)
  await answer(page, {
    products: PRODUCTS,
    suppliers: SUPPLIERS,
    dishes: [DISH],
    menuEvents: EVENTS,
    productionUnits: [UNIT]
  })
  await page.goto(`/production-units/${UNIT._id}`)
  await expect(page.locator('.pu-line-split').first()).toHaveText('אירוע בדיקה א · אירוע בדיקה ב')
  await check(page, 'unit', '.pu-cards > *', { 360: 1, 390: 1, 600: 1, 768: 2, 1024: 2, 1440: 3, 1920: 3 })
})

test('1051-1: the venue page holds at every width', async ({ page, context }) => {
  await signInQa(context)
  await answer(page, { venues: [VENUE] })
  await page.goto(`/venues/view/${VENUE._id}`)
  await check(page, 'venue', '.detail-cards > *', { 360: 1, 390: 1, 600: 1, 768: 2, 1024: 2, 1440: 2, 1920: 2 })
})
