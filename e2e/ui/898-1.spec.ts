import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

/**
 * Every visible rail: it snaps, its items have a snap align, and no 1–23px sliver of an item is painted at an edge.
 * The items are the scroller's children, or the children of its one wrapper (the rail's `railItems`).
 */
async function checkRails(page: Page): Promise<void> {
  const rails = page.locator('app-scroll-rail .sr-scroller:visible')
  await expect(rails.first()).toBeVisible()
  await expect(async () => {
    const problems = await rails.evaluateAll((scrollers) =>
      scrollers.flatMap((el) => {
        const found: string[] = []
        const style = getComputedStyle(el)
        if (!style.scrollSnapType.includes('x')) found.push(`snap type: ${style.scrollSnapType}`)
        const kids = Array.from(el.children)
        const only = kids.length === 1 ? kids[0] : null
        const items = only && !only.matches('button, a') ? Array.from(only.children) : kids
        const view = el.getBoundingClientRect()
        for (const item of items) {
          if (getComputedStyle(item).scrollSnapAlign === 'none') found.push(`no snap align: ${item.textContent}`)
          const box = item.getBoundingClientRect()
          const visible = Math.min(box.right, view.right) - Math.max(box.left, view.left)
          if (visible <= 1 || visible >= 24 || visible >= box.width - 2) continue
          const side = box.left < view.left ? 'left' : 'right'
          const hidden = parseFloat((el as HTMLElement).style.getPropertyValue(`--sr-cut-${side}`)) || 0
          if (hidden < visible) found.push(`${Math.round(visible)}px sliver at the ${side}: ${item.textContent}`)
        }
        return found
      })
    )
    expect(problems).toEqual([])
  }).toPass()
}

for (const width of [375, 768]) {
  test(`898-1: rails snap and show no cut sliver at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 800 })
    await signInQa(context)
    for (const path of ['/inventory/list', '/inventory/count']) {
      await page.goto(path)
      await checkRails(page)
    }
    await page.screenshot({ path: `screens/898-1-${width}.png` })
  })
}
