import { test, expect, type Locator, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

// Plan 821: text is readable on its background — at least 4.5:1, or 3:1 for bold text of 18.66px and up.
// Every probe must be found: a missing element fails the test, it is never skipped.
// Nothing is saved: the menu event is answered by the spec and the pages are only read.
test.use({ viewport: { width: 1366, height: 800 } })

const EVENT = {
  _id: 'qa821-event',
  name: 'אירוע בדיקה 821',
  eventType: 'wedding',
  servingType: 'buffet',
  guestCount: 20,
  stage: 'inquiry',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  sections: [{ _id: 'qa821-sec', name: 'starters', sortOrder: 1, items: [] }]
}

interface Reading {
  ratio: number
  min: number
  fg: string
  bg: string
}

/**
 * The computed text colour over the background actually behind it: the element's opacity is applied to the text, and
 * the background layers from the element up to the first solid one are blended over white.
 */
async function contrast(control: Locator): Promise<Reading> {
  await expect(control).toBeVisible()
  return control.evaluate((el) => {
    const parse = (c: string): number[] => {
      const n = (c.match(/[\d.]+/g) ?? []).map(Number)
      return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n.length > 3 ? n[3] : 1]
    }
    const over = (top: number[], under: number[]): number[] => {
      const a = top[3]
      return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1)
    }
    const lum = (c: number[]): number => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const layers: number[][] = []
    let opacity = 1
    for (let n: Element | null = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n)
      const bg = parse(cs.backgroundColor)
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') layers.push(bg)
      if (bg[3] >= 1 && layers.length) break
      // Opacity of the boxes in front of the background (the background's own box included) dims the text.
      opacity *= Number(cs.opacity)
    }
    let back = [255, 255, 255, 1]
    for (const layer of layers.reverse()) back = over(layer, back)
    const cs = getComputedStyle(el)
    const fgRaw = parse(cs.color)
    const fg = over([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * opacity], back)
    const [a, b] = [lum(fg), lum(back)]
    const bold = Number(cs.fontWeight) >= 700
    const large = parseFloat(cs.fontSize) >= (bold ? 18.66 : 24)
    const hex = (c: number[]) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
    return {
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      min: large ? 3 : 4.5,
      fg: hex(fg),
      bg: hex(back)
    }
  })
}

async function expectReadable(control: Locator, what: string): Promise<void> {
  const r = await contrast(control)
  expect(r.ratio, `${what}: ${r.fg} on ${r.bg} is ${r.ratio.toFixed(2)}:1, needs ${r.min}:1`).toBeGreaterThanOrEqual(r.min)
}

/** Shared-engine pieces drawn into the live page, so the app's own global styles and tokens apply. */
async function addFixtures(page: Page): Promise<void> {
  await page.evaluate(() => {
    const make = (tag: string, attrs: Record<string, string>, text = ''): HTMLElement => {
      const el = document.createElement(tag)
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
      el.textContent = text
      return el
    }
    const box = make('div', {
      id: 'qa821-fixtures',
      style: 'position:fixed;inset-block-start:5rem;inset-inline-start:1rem;z-index:10000;padding:1rem;background:#ffffff'
    })
    const chip = make('label', { class: 'c-chip c-chip--toggle is-on', id: 'qa821-chip' })
    chip.append(make('span', {}, 'chip'), make('span', { class: 'c-chip__count', id: 'qa821-count' }, '12'))
    const paper = make('div', { style: 'background: var(--paper-sheet); padding: 0.5rem' })
    paper.append(
      make('span', { id: 'qa821-gold', style: 'color: var(--paper-gold); font-size: var(--fs-xs)' }, 'gold label'),
      make('span', { id: 'qa821-gold-mute', style: 'color: var(--paper-gold-mute); font-size: var(--fs-xs)' }, 'gold mute')
    )
    box.append(
      chip,
      make('p', { id: 'qa821-muted', style: 'color: var(--color-text-muted-light); font-size: var(--fs-base)' }, 'muted text'),
      paper,
      make('button', { type: 'button', class: 'c-btn-primary', id: 'qa821-primary' }, 'primary')
    )
    document.body.appendChild(box)
  })
}

test('821-2: a chip on the light teal, a muted text and the menu paper gold labels are readable', async ({
  page,
  context
}) => {
  await signInQa(context)
  await page.goto('/inventory')
  await expect(page.locator('app-header')).toBeAttached()
  await addFixtures(page)

  await expectReadable(page.locator('#qa821-count'), 'count on a selected toggle chip')
  await expectReadable(page.locator('#qa821-muted'), 'muted text on white')
  await expectReadable(page.locator('#qa821-gold'), 'paper gold label')
  await expectReadable(page.locator('#qa821-gold-mute'), 'paper gold mute label')

  // Cook View's kitchen theme: the primary fill is --color-primary-light (#2dd4bf).
  await page.evaluate(() => document.documentElement.classList.add('theme-kitchen'))
  const kitchenFill = await page
    .locator('#qa821-primary')
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(kitchenFill).toBe('rgb(45, 212, 191)')
  await expectReadable(page.locator('#qa821-primary'), 'primary button on the light teal')
  await page.screenshot({ path: 'screens/821-2.png' })
  await page.evaluate(() => document.documentElement.classList.remove('theme-kitchen'))

  // The menu paper itself: the event-type chip (gold) and the add-dish button (gold mute) on the paper sheet.
  const answer = (pattern: string, json: unknown) =>
    page.route(pattern, (route) => (route.request().method() === 'GET' ? route.fulfill({ json }) : route.abort()))
  await answer('**/api/v1/data/menuEvents', [EVENT])
  await answer(`**/api/v1/data/menuEvents/${EVENT._id}`, EVENT)
  await page.goto(`/menu-intelligence/${EVENT._id}`)
  await expectReadable(page.locator('#menu-focus-eventType'), 'menu event-type chip')
  await expectReadable(page.locator('#add-dish-0'), 'menu add-dish button')
  await page.screenshot({ path: 'screens/821-2-menu.png' })
})
