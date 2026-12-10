import { test, expect } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 824: link buttons have no underline, request cards pack with no holes, list names stay on one line.
// Needs a slot seeded with `pnpm run seed:qa`.
test('824-1: no underlined buttons, packed request cards, one-line product names', async ({ page, context }) => {
  await signInQa(context)

  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/requests')
  const cards = page.locator('app-request-card')
  await expect.poll(async () => cards.count(), { timeout: 15000 }).toBeGreaterThanOrEqual(2)

  const lines = await page.locator('a.c-btn-ghost').evaluateAll((els) => els.map((e) => getComputedStyle(e).textDecorationLine))
  for (const l of lines) expect(l).toBe('none')

  const boxes = await cards.evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect()
      return { left: Math.round(r.left), top: r.top, bottom: r.bottom }
    }),
  )
  const byColumn = new Map<number, { top: number; bottom: number }[]>()
  for (const b of boxes) {
    const key = [...byColumn.keys()].find((k) => Math.abs(k - b.left) < 8) ?? b.left
    byColumn.set(key, [...(byColumn.get(key) ?? []), b])
  }
  for (const col of byColumn.values()) {
    col.sort((a, b) => a.top - b.top)
    for (let i = 1; i < col.length; i++) expect(col[i].top - col[i - 1].bottom).toBeLessThanOrEqual(24)
  }
  await page.screenshot({ path: 'screens/824-1.png' })

  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/inventory')
  const names = page.locator('.product-grid-row .name-text')
  await expect.poll(async () => names.count(), { timeout: 15000 }).toBeGreaterThanOrEqual(1)
  const info = await names.evaluateAll((els) =>
    els.map((e) => {
      const cs = getComputedStyle(e)
      return { h: e.getBoundingClientRect().height, lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5, ov: cs.textOverflow }
    }),
  )
  for (const n of info) {
    expect(n.h).toBeLessThanOrEqual(n.lh + 16)
    expect(n.ov).toBe('ellipsis')
  }
})
