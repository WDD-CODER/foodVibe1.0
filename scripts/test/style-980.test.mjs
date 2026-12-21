import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 980: the phone's time box opens on any tap, the column header is back to its old height (the arrows grow an
// invisible touch area instead), the report's four controls are one grid, the quote panel is full width.
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const carousel = read('src/app/shared/column-carousel/column-carousel.component.scss')
const quote = read('src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.scss')
const reportScss = read('src/app/pages/report/report.page.scss')
const reportHtml = read('src/app/pages/report/report.page.html')
const timeHtml = read('src/app/shared/time-field/time-field.component.html')

/** The text of the first block that opens with `start`, braces matched. */
const block = (css, start) => {
  const at = css.indexOf(start)
  if (at < 0) return ''
  let depth = 0
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++
    if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1)
  }
  return ''
}

test('the column header has no 44px lane any more', () => {
  assert.ok(!carousel.includes('padding-block-end: var(--tap)'))
  assert.ok(!/\.cc-fall > ::ng-deep \* \{\s*min-block-size: var\(--tap\)/.test(carousel))
})

test('the floating arrows keep their size and grow an invisible touch area', () => {
  const arrow = block(carousel, '.cc-arrow--float {')
  assert.match(arrow, /inline-size: 1\.25rem;/)
  assert.match(arrow, /block-size: 1\.75rem;/)
  const before = block(arrow, '&::before')
  assert.match(before, /content: '';/)
  assert.match(before, /position: absolute;/)
  assert.match(before, /inset: -[\d.]+rem -[\d.]+rem;/)
})

test('the quote panel host is as wide as the other event panels', () => {
  const host = block(quote, ':host {')
  assert.match(host, /inline-size: 100%;/)
  assert.match(host, /min-inline-size: 0;/)
})

test('the report controls are a four-column grid and the radiogroup dissolves into it', () => {
  assert.match(block(reportScss, '&__controls {'), /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/)
  assert.match(block(reportScss, '&__months {'), /display: contents;/)
  assert.match(block(reportScss, '&__chip {'), /justify-content: center;/)
  assert.match(reportHtml, /class="c-chip-group report__months"\s+role="radiogroup"/)
})

test('the time field binds a click on the native input', () => {
  const picker = timeHtml.slice(timeHtml.indexOf('#picker'))
  assert.match(picker, /\(click\)="onPickerTap\(\)"/)
})
