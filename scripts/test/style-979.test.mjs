import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Plan 979: no blank band under the dashboard heading, cards sized to content, the report's front-desk panel padded
// and spread, the trash row's actions behind the shared row menu, and the top bar / rail / floating button guarded.
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const overview = read('src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss')
const perf = read('src/app/pages/dashboard/components/business-performance/business-performance.component.scss')
const fdCard = read('src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.scss')
const report = read('src/app/pages/report/report.page.scss')
const trash = read('src/app/pages/trash/trash.page.html')
const header = read('src/app/core/components/header/header.component.scss')
const rail = read('src/app/shared/scroll-rail/scroll-rail.component.scss')
const fab = read('src/app/core/components/hero-fab/hero-fab.component.scss')

/** The declaration body of the first rule in `css` whose selector text is exactly `selector`. */
const rule = (css, selector) => {
  const at = css.indexOf(selector + ' {')
  assert.ok(at >= 0, `rule ${selector} exists`)
  const open = css.indexOf('{', at)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i)
  }
  return ''
}

test('dashboard: an empty card host keeps no gap', () => {
  assert.match(rule(overview, '.dashboard-main > :empty,\n.dash-side > :empty'), /display: none;/)
})

// Plan 1047 (approved mockup): the two panels share one height.
test('dashboard: the event panels share one height', () => {
  assert.match(rule(perf, '.perf__lists'), /align-items: stretch;/)
})

test('dashboard: the prep checklist spreads into columns', () => {
  const body = rule(fdCard, '.fd-card__rows')
  assert.match(body, /display: grid;/)
  assert.match(body, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/) // plan 1047: two columns, one on a phone
})

test('report: the front-desk panel is padded and spread', () => {
  const panel = rule(report, '.report__frontdesk')
  assert.match(panel, /padding-block:/)
  assert.match(panel, /padding-inline:/)
  const fd = rule(report, '.report__fd')
  assert.match(fd, /display: grid;/)
  assert.match(fd, /grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, 18rem\), 1fr\)\);/) // plan 984: a phone narrower than 18rem keeps one whole column
})

test('trash: the row actions sit inside one row menu', () => {
  assert.doesNotMatch(trash, /actions-cell/)
  const open = trash.indexOf('<app-row-actions-menu')
  const close = trash.indexOf('</app-row-actions-menu>')
  assert.ok(open >= 0 && close > open)
  const inner = trash.slice(open, close)
  for (const id of ['trash-restore', 'trash-dispose', 'trash-history']) {
    assert.ok(inner.includes(`data-testid="${id}"`), `${id} is inside the menu`)
    assert.equal(trash.split(`data-testid="${id}"`).length - 1, 1)
  }
})

test('top bar, rail and floating button: every font-size is a scale token', () => {
  for (const [name, css] of [
    ['header', header],
    ['rail', rail],
    ['fab', fab]
  ]) {
    const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1].trim())
    for (const size of sizes) assert.match(size, /^var\(--fs-[a-z0-9-]+\)$/, `${name}: ${size}`)
  }
})

test('top bar: the username button keeps its tap floor', () => {
  const body = rule(header, '.auth-username-btn')
  const m = body.match(/min-block-size:\s*([\d.]+)rem;/)
  assert.ok(m && Number(m[1]) >= 1.75)
})

test('touched stylesheets: no typed pixel width in a media query', () => {
  for (const css of [overview, perf, fdCard, report, header, rail, fab]) {
    for (const m of css.matchAll(/@media[^{]*/g)) assert.doesNotMatch(m[0], /\d+px/, m[0])
  }
})
