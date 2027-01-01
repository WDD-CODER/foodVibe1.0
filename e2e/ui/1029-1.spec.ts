import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

const NOW = Date.now()
const CONV = {
  _id: 'chat-1029',
  businessId: 'qa',
  clientId: 'c-1029',
  channel: 'sim',
  waId: '972500001029',
  status: 'bot',
  test: true,
  lastMessageAt: NOW - 60_000,
  lastInboundAt: NOW - 60_000,
  unread: 0,
  windowExpiresAt: NOW + 3_600_000
}
const GUEST = {
  _id: 'g1',
  conversationId: CONV._id,
  direction: 'in',
  author: 'guest',
  kind: 'text',
  text: 'עד מתי אתם פתוחים?',
  at: NOW - 60_000,
  status: 'delivered'
}

test('1029-1: opening a test chat keeps the filter "בדיקה" and the name of the guest', async ({ page, context }) => {
  await signInQa(context)
  await page.route('**/api/v1/conversations**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith(`/${CONV._id}/messages`)) {
      return route.fulfill({ json: { conversation: CONV, messages: [GUEST], now: NOW } })
    }
    const row = { ...CONV, client: { _id: 'c-1029', name: 'אורח בדיקה', phone: '050' }, last: null }
    return route.fulfill({ json: { conversations: url.searchParams.get('test') ? [row] : [], now: NOW } })
  })
  await page.goto('/inbox')
  await page.locator('label', { has: page.getByTestId('filter-test') }).click()
  await page.getByTestId('inbox-row').getByRole('link', { name: 'אורח בדיקה' }).click()
  await expect(page).toHaveURL(/\/inbox\/chat-1029\?filter=test$/)
  await expect(page.getByTestId('filter-test')).toBeChecked()
  await expect(page.getByTestId('thread-name')).toHaveText('אורח בדיקה')
  await expect(page.getByTestId('inbox-row')).toHaveCount(1)
  await page.screenshot({ path: 'screens/1029-1.png' })
})
