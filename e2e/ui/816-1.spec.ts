import { test, expect, type Locator } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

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

test('816-1: the notification list scrolls with the app arrows', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/')
  await page.locator('app-notification-bell button').first().click()
  const list = page.locator('.bell__list')
  await expect(list).toBeVisible()
  await expectAppScroller(list)
  await page.screenshot({ path: 'screens/816-1.png' })
})

test('816-1: the AI recipe popup body is an app-scroll-area', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/recipe-builder')
  const open = page.getByRole('button', { name: /AI|בינה/ }).first()
  await open.click()
  const body = page.locator('app-modal-shell app-scroll-area .c-scroll-area').first()
  await expectBottomArrow(body)
  await page.screenshot({ path: 'screens/816-1-ai.png' })
})

test('816-1: the prep sheets scroll with the app arrows', async ({ page, context }) => {
  await signInQa(context)
  await page.goto('/menu-intelligence')
  const body = page.locator('app-prep-sheets app-scroll-area .c-scroll-area').first()
  await expect(body).toBeVisible()
  await expectBottomArrow(body)
  await page.screenshot({ path: 'screens/816-1-prep.png' })
})
