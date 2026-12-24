import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 980: the column header is back to its pre-978 height (the arrows get an invisible touch area instead of a
// lane), the price-quote panel is as wide as the other event panels, the report's month and print chips are one grid
// of four equal cells, and a phone's time box opens its clock on any tap.
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const carousel = read('src/app/shared/column-carousel/column-carousel.component.scss')
const quote = read('src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.scss')
const reportScss = read('src/app/pages/report/report.page.scss')
const reportHtml = read('src/app/pages/report/report.page.html')
const timeHtml = read('src/app/shared/time-field/time-field.component.html')

/** The text of the first block that opens with `start`, braces matched ('' when there is none). */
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

test('block() reads a nested block with Latin selectors', () => {
  assert.equal(block('a { b { c: d; } } e { }', 'b {'), 'b { c: d; }')
  assert.equal(block('a { }', 'zz {'), '')
})

test('the column header has no plan 978 lane; the fallen header is 44px to tap on a phone only, with a negative margin (plan 992)', () => {
  assert.ok(!carousel.includes('padding-block-end: var(--tap)'))
  assert.ok(!/\.cc-fall > ::ng-deep \* \{\s*min-block-size: var\(--tap\)/.test(carousel))
  const fall = block(carousel, '.cc-box--header .cc-fall > ::ng-deep * {')
  assert.ok(/@media \(max-width: \$break-phone-max\) \{\s*min-block-size: var\(--tap\);\s*margin-block: calc\(\(var\(--space-6\) - var\(--tap\)\) \/ 2\);/.test(fall))
})

test('the floating arrow keeps its size and gets a negative-inset touch area', () => {
  const arrow = block(carousel, '.cc-arrow--float {')
  assert.ok(arrow, 'the .cc-arrow--float rule exists')
  assert.match(arrow, /inline-size: 1\.25rem;/)
  assert.match(arrow, /block-size: 1\.75rem;/)
  const before = block(arrow, '&::before {')
  assert.ok(before, 'the arrow has a ::before')
  assert.match(before, /content: '';/)
  assert.match(before, /position: absolute;/)
  assert.match(before, /inset: -[\d.]+rem(?: -[\d.]+rem)*;/)
})

test('the quote panel host is full width and may shrink', () => {
  const host = block(quote, ':host {')
  assert.match(host, /inline-size: 100%;/)
  assert.match(host, /min-inline-size: 0;/)
})

test('the report controls are a grid of four equal cells; the month chip group lays out as contents', () => {
  const controls = block(reportScss, '&__controls {')
  assert.match(controls, /display: grid;/)
  assert.match(controls, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/)
  // The guard keeps engine classes out of component stylesheets: the chip group carries the local `report__months`.
  assert.match(block(reportScss, '&__months {'), /display: contents;/)
  assert.match(reportHtml, /class="c-chip-group report__months"\s+role="radiogroup"/)
  const control = block(reportScss, '&__control {')
  assert.match(control, /justify-content: center;/)
  assert.match(control, /min-inline-size: 0;/)
  assert.match(reportHtml, /<button type="button" class="c-chip c-chip--tap report__control" data-testid="report-print"/)
})

test('the time field binds (click) on the #picker input', () => {
  const picker = timeHtml.slice(timeHtml.indexOf('#picker'), timeHtml.indexOf('/>', timeHtml.indexOf('#picker')))
  assert.match(picker, /\(click\)="onPickerTap\(\)"/)
})
