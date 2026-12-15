import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 878, on a seeded slot: a crew person can be added, the order-by date is not after the delivery it prints,
// and a daily-prep tick is thumb-sized on a phone. Nothing is saved: the event is left without pressing save.
test.use({ viewport: { width: 1280, height: 800 } })

const day = (text: string): string => {
  const [, d, m, y] = /(\d{2})\.(\d{2})\.(\d{4})/.exec(text) ?? []
  return `${y}-${m}-${d}`
}

test('878-1: crew row, order-by date and the phone tick size', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/menu-intelligence/qa_evt_wedding')

  const panel = page.getByTestId('crew-panel')
  const before = await panel.locator('.crew-row').count()
  await panel.getByTestId('crew-add').click()
  await expect(panel.locator('.crew-row')).toHaveCount(before + 1)
  await panel.getByTestId(`crew-name-${before}`).fill('E2E')
  await expect(panel.getByTestId('crew-assigned')).toContainText(`משובצים ${before + 1}`)

  await page.getByRole('button', { name: 'הזמנות לספקים' }).first().click()
  const card = page.locator('.so-card', { hasText: 'ירקות השדה' })
  const next = await card.locator('.so-terms-row', { hasText: 'אספקה הבאה' }).innerText()
  const orderBy = await card.locator('.so-terms-row', { hasText: 'להזמין עד' }).innerText()
  expect(day(orderBy) <= day(next)).toBeTruthy()

  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/daily-prep')
  const create = page.getByRole('button', { name: /יצירת|הכנת/ })
  if ((await page.getByTestId('dp-box').count()) === 0 && (await create.count()) > 0) await create.first().click()
  const box = await page.getByTestId('dp-box').first().boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(32)
  expect(box!.height).toBeGreaterThanOrEqual(32)
  await page.screenshot({ path: 'screens/878-1.png' })
})
