import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 1018: a photo rides with one turn and is gone from the box after the answer. The turn is stubbed.
test.use({ viewport: { width: 1280, height: 800 } })

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

interface TurnBody {
  messages: { role: string; text: string }[]
  image?: { mimeType: string; base64: string }
}

test('1018-1: the photo goes with the turn once', async ({ page, context }) => {
  await signInQa(context)
  const bodies: TurnBody[] = []
  await page.route('**/api/v1/ai/operator/turn', (route) => {
    bodies.push(route.request().postDataJSON() as TurnBody)
    return route.fulfill({ json: { reply: 'זו תמונה קטנה', steps: [], model: 'm' } })
  })
  await page.goto('/dashboard')
  await page.locator('[data-testid="fab-main"]').click()
  await page.locator('[data-testid="fab-assistant"]').click()
  const widget = page.locator('[data-testid="op-widget"]')

  const chooser = page.waitForEvent('filechooser')
  await widget.locator('[data-testid="op-attach-button"]').click()
  await chooser
  await widget
    .locator('[data-testid="op-attach"]')
    .setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: Buffer.from(PIXEL, 'base64') })
  const chip = widget.locator('[data-testid="op-attachment"]')
  await expect(chip).toContainText('pixel.png')
  await page.screenshot({ path: 'screens/1018-1.png' })

  const box = widget.locator('[data-testid="op-input"]')
  await box.fill('מה זה?')
  await widget.locator('[data-testid="op-send"]').click()
  await expect(widget.getByText('זו תמונה קטנה')).toBeVisible()
  await expect(chip).toHaveCount(0)
  expect(bodies[0].image?.mimeType).toBe('image/png')
  expect(bodies[0].messages.at(-1)?.text).toBe('מה זה?')

  await box.fill('ועוד?')
  await widget.locator('[data-testid="op-send"]').click()
  await expect(widget.getByText('זו תמונה קטנה')).toHaveCount(2)
  expect('image' in bodies[1]).toBe(false)
})
