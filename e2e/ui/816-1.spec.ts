import { test, expect, type Locator, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 816: every scroller is on the app arrows. The QA user has no alerts, no recipes and no menu, so the three
// screens are given enough content to overflow by answering their reads for this page only (nothing is saved).
const NOW = Date.now()

/** A scroller on the app arrows: no native scroll bar, and it reports whether more content lies below. */
async function expectAppScroller(scroller: Locator): Promise<void> {
  await expect(scroller).toHaveCSS('scrollbar-width', 'none')
  await expect(scroller).toHaveClass(/can-scroll-down/)
}

/** An app-scroll-area body: besides the above, its bottom arrow is shown (opacity 0.8 while more lies below). */
async function expectBottomArrow(body: Locator): Promise<void> {
  await expectAppScroller(body)
  await expect(body.locator('xpath=following-sibling::*[contains(@class,"scroll-arrow--bottom")]')).toHaveCSS(
    'opacity',
    '0.8'
  )
}

/** Answers only the GET reads of one API path; any write goes on to the server. */
async function mockGet(page: Page, url: string, json: unknown): Promise<void> {
  await page.route(url, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json }) : route.continue()
  )
}

const ALERTS = Array.from({ length: 30 }, (_, i) => ({
  _id: `qa816-alert-${i}`,
  businessId: 'qa816',
  businessName: 'עסק בדיקה',
  productId: `qa816-product-${i}`,
  productName: `מוצר בדיקה ${i + 1}`,
  supplierName: 'ספק בדיקה',
  from: 10 + i,
  to: 12 + i,
  changePct: 20,
  createdAt: NOW - i * 60_000
}))

const DISHES = Array.from({ length: 12 }, (_, i) => ({
  _id: `qa816-dish-${i}`,
  nameHebrew: `מנת בדיקה ${i + 1}`,
  recipeType: 'dish',
  ingredients: [],
  steps: [],
  yieldAmount: 1,
  yieldUnit: 'unit',
  defaultStation: '',
  isApproved: true,
  prepItems: [],
  prepCategories: []
}))

const EVENT = {
  _id: 'qa816-event',
  name: 'אירוע בדיקה 816',
  eventType: '',
  servingType: '',
  guestCount: 50,
  sections: [
    {
      _id: 'qa816-section',
      name: 'עיקריות',
      sortOrder: 0,
      items: DISHES.map((d) => ({ recipeId: d._id, recipeType: 'dish', derivedPortions: 50 }))
    }
  ],
  stage: 'inquiry',
  createdAt: NOW,
  updatedAt: NOW
}

const AI_DRAFT = {
  nameHebrew: 'מתכון בדיקה 816',
  recipe_type: 'preparation',
  yield_amount: 2,
  yield_unit: 'kg',
  ingredients: Array.from({ length: 25 }, (_, i) => ({ name: `מרכיב בדיקה ${i + 1}`, amount: i + 1, unit: 'g' })),
  steps: Array.from({ length: 10 }, (_, i) => `שלב בדיקה ${i + 1}`)
}

test('816-1: the notification list scrolls with the app arrows', async ({ page, context }) => {
  await signInQa(context)
  await mockGet(page, '**/api/v1/notifications?*', { rows: ALERTS, unread: ALERTS.length })
  await page.goto('/')
  await page.locator('app-notification-bell button').first().click()
  const list = page.locator('.bell__list')
  await expect(list).toBeVisible()
  await expectAppScroller(list)
  await page.screenshot({ path: 'screens/816-1.png' })
})

test('816-1: the AI recipe popup body is an app-scroll-area', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/ai/generate', (route) => route.fulfill({ json: { recipe: AI_DRAFT } }))
  await page.goto('/recipe-book')
  await page.locator('.fab-main').click()
  await page.getByRole('button', { name: 'הוסף מתכון עם AI' }).click()
  await page.locator('.ai-prompt-textarea').fill('מתכון בדיקה ארוך')
  await page.getByRole('button', { name: 'צור מתכון' }).click()
  // The popup body is the shell's app-scroll-area; the long draft scrolls in its own editor, also on the app arrows.
  const body = page.locator('app-modal-shell app-scroll-area .c-scroll-area').first()
  await expect(body).toBeVisible()
  await expect(body).toHaveCSS('scrollbar-width', 'none')
  const editor = page.locator('app-ai-draft-editor .ai-draft-editor')
  await expect(editor).toBeVisible()
  await expectAppScroller(editor)
  await page.screenshot({ path: 'screens/816-1-ai.png' })
})

test('816-1: the prep sheets scroll with the app arrows', async ({ page, context }) => {
  await signInQa(context)
  await mockGet(page, '**/api/v1/data/dishes', DISHES)
  await mockGet(page, '**/api/v1/data/menuEvents/qa816-event', EVENT)
  await page.goto('/menu-intelligence/qa816-event')
  await page.locator('.fab-main').click()
  await page.getByRole('button', { name: 'צ׳קליסט והדפסות' }).click()
  await page.getByRole('button', { name: 'תצוגה' }).first().click()
  const body = page.locator('app-prep-sheets app-scroll-area .c-scroll-area').first()
  await expect(body).toBeVisible()
  await expectBottomArrow(body)
  await page.screenshot({ path: 'screens/816-1-prep.png' })
})
