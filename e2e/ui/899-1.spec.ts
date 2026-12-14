import { test, expect, type Page } from '@playwright/test'
import { signInQa } from '../helpers/qa-session'

/**
 * Plan 899: inside the list frame every font size is a --fs-* value (a chip may sit on the 11px floor), every link and
 * button in a row has a 24×24 hit box, the first name cell is not sliced and no cell link is the browser's default blue.
 */
async function listProblems(page: Page): Promise<string[]> {
  return page.locator('app-list-shell').first().evaluate((shell) => {
    const probe = document.createElement('span')
    document.body.appendChild(probe)
    const sizes = ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl'].map((name) => {
      probe.style.fontSize = 'var(--fs-' + name + ')'
      return parseFloat(getComputedStyle(probe).fontSize)
    })
    probe.remove()

    const found: string[] = []
    const shown = (el: Element): boolean => {
      const box = el.getBoundingClientRect()
      return box.width > 1 && box.height > 1 && getComputedStyle(el).visibility !== 'hidden'
    }
    for (const el of Array.from(shell.querySelectorAll<HTMLElement>('*'))) {
      const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && !!n.textContent?.trim())
      if (!hasText || !shown(el)) continue
      const size = parseFloat(getComputedStyle(el).fontSize)
      const chipFloor = Math.abs(size - 11) < 0.01 && !!el.closest('.c-chip')
      if (!chipFloor && !sizes.some((s) => Math.abs(s - size) < 0.01)) {
        found.push(`font ${size}px: ${el.tagName} ${el.className}`)
      }
    }
    for (const el of Array.from(shell.querySelectorAll('.c-list-row a[href], .c-list-row button'))) {
      if (!shown(el) || el.matches('[class*="visually-hidden"]')) continue
      const box = el.getBoundingClientRect()
      if (box.width < 23.9 || box.height < 23.9) {
        found.push(`tap ${Math.round(box.width)}×${Math.round(box.height)}: ${el.tagName} ${el.className}`)
      }
    }
    const name = shell.querySelector('.table-body .col-name')
    if (name && name.scrollHeight > name.clientHeight + 1) found.push('the first name cell is sliced')
    for (const link of Array.from(shell.querySelectorAll('.c-list-body-cell a'))) {
      if (getComputedStyle(link).color === 'rgb(0, 0, 238)') found.push(`default blue link: ${link.textContent}`)
    }
    return found
  })
}

for (const width of [375, 1366]) {
  test(`899-1: list frame text, tap targets and names at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 800 })
    await signInQa(context)
    for (const path of ['/inventory/list', '/recipe-book']) {
      await page.goto(path)
      await expect(page.locator('app-list-shell .table-body .col-name').first()).toBeVisible()
      await expect(async () => expect(await listProblems(page)).toEqual([])).toPass()
      await page.screenshot({ path: `screens/899-1-${path.split('/')[1]}-${width}.png` })
    }
  })
}
