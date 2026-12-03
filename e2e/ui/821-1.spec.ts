import { test, expect, type Locator, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 821: the round add button, every top-bar link and a row checkbox take a tap on a 24×24 box centred on them,
// and the top-bar link and the scroll-rail label sizes are on the --fs-* scale.
// Nothing is saved: the product list is answered by the spec and the page is only read.

const PRODUCT = {
  _id: 'qa821-prod',
  nameHebrew: 'מוצר בדיקה 821',
  baseUnit: 'kg',
  sources: [],
  purchaseOptions: [],
  categories: [],
  yieldFactor: 1,
  allergens: [],
  minStockLevel: 0,
  expiryDaysDefault: 0
}

/** The --fs-* values as the page resolves them now (the root size steps down on a desktop). */
async function fontScale(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const names = ['--fs-xs', '--fs-sm', '--fs-base', '--fs-md', '--fs-lg', '--fs-xl', '--fs-2xl', '--fs-3xl']
    return names.map((n) => {
      const probe = document.createElement('span')
      probe.style.fontSize = `var(${n})`
      document.body.appendChild(probe)
      const size = getComputedStyle(probe).fontSize
      probe.remove()
      return size
    })
  })
}

/**
 * A tap 11px from the centre towards each side (1px inside each edge of a 24×24 box centred on the control) lands on
 * the control or its child. Returns the points that missed, empty when the hit box is big enough.
 */
async function hitBoxMisses(control: Locator): Promise<string[]> {
  await control.scrollIntoViewIfNeeded()
  return control.evaluate((el) => {
    el.scrollIntoView({ block: 'center', inline: 'center' })
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const points: Array<[string, number, number]> = [
      ['left', cx - 11, cy],
      ['right', cx + 11, cy],
      ['top', cx, cy - 11],
      ['bottom', cx, cy + 11]
    ]
    return points
      .filter(([, x, y]) => {
        const hit = document.elementFromPoint(x, y)
        return !hit || !(hit === el || el.contains(hit))
      })
      .map(([side, x, y]) => {
        const hit = document.elementFromPoint(x, y)
        return `${side} (${Math.round(x)},${Math.round(y)}) hit ${hit ? hit.tagName.toLowerCase() + '.' + [...hit.classList].join('.') : 'nothing'}`
      })
  })
}

for (const width of [375, 1366]) {
  test(`821-1: tap areas and the font scale on /inventory at ${width}px`, async ({ page, context }) => {
    await signInQa(context)
    await page.setViewportSize({ width, height: 800 })
    await page.route('**/api/v1/data/products', (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: [PRODUCT] }) : route.abort()
    )
    await page.goto('/inventory')
    const scale = await fontScale(page)

    // The round add button.
    const fab = page.locator('app-hero-fab .fab-main')
    await expect(fab).toBeVisible()
    expect(await hitBoxMisses(fab), 'add button').toEqual([])

    // Every top-bar link: the bottom tab bar on a phone, the top bar's links on a desktop.
    const links = page.locator(width < 768 ? '.bottom-nav a, .bottom-nav .bottom-nav__item' : '.header-nav a.nav-pill')
    await expect(links.first()).toBeVisible()
    const count = await links.count()
    expect(count).toBeGreaterThan(1)
    for (let i = 0; i < count; i++) {
      const link = links.nth(i)
      expect(await hitBoxMisses(link), `top-bar link ${i + 1}`).toEqual([])
      expect(scale, `top-bar link ${i + 1} font size`).toContain(await link.evaluate((el) => getComputedStyle(el).fontSize))
    }

    // The scroll-rail labels (the page's tab row).
    const railLabel = page.locator('app-scroll-rail .c-chip--tab').first()
    await expect(railLabel).toBeVisible()
    expect(scale, 'rail label font size').toContain(await railLabel.evaluate((el) => getComputedStyle(el).fontSize))

    // A row checkbox (the role="button" box that takes the tap).
    const row = page.locator('.c-list-row', { hasText: PRODUCT.nameHebrew }).first()
    await expect(row).toBeVisible()
    const checkbox = row.locator('app-list-row-checkbox .list-row-checkbox')
    // On a narrow phone the list container may drop the checkbox column for lack of room (plan 747, .fit-no-select;
    // long press selects there). That is asserted, never skipped: the column is either shown with a 24×24 hit box
    // or dropped by the container.
    const dropped = width < 768 && (await row.evaluate((el) => !!el.closest('.fit-no-select')))
    if (dropped) {
      await expect(checkbox).toBeHidden()
    } else {
      await expect(checkbox).toBeVisible()
      expect(await hitBoxMisses(checkbox), 'row checkbox').toEqual([])
    }

    await page.screenshot({ path: width < 768 ? 'screens/821-1-phone.png' : 'screens/821-1.png' })
  })
}
