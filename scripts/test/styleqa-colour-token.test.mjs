// Plan 817 — the T1 colour check compares computed colours against the resolved token values of the active theme
// (alpha included), whatever the token is called: a token value is never a finding, a real literal is.
import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage, measure, normColor, tokenSets } from '../styleqa/probe.mjs'

const el = (i, backgroundColor, extra = {}) => ({
  i, parent: -1, tag: 'div', selector: `div.e${i}`, component: 'app-x', rect: { left: 0, top: 0, right: 100, bottom: 40 },
  display: 'block', position: 'static', flexDirection: 'row', overflowX: 'visible', overflowY: 'visible',
  scrollWidth: 100, clientWidth: 100, scrollHeight: 40, clientHeight: 40, textOverflow: 'clip', hasText: false,
  borderStyle: 'none', appearance: 'none', backgroundColor, color: 'rgb(0, 0, 0)', borderColor: 'rgb(0, 0, 0)',
  fontSize: '16px', borderRadius: '0px', scrollSnapType: 'none', interactive: false, primary: false, ...extra,
})
const record = (elements) => ({ viewport: { w: 1366, h: 768 }, doc: { scrollWidth: 1366, clientWidth: 1366, scrollHeight: 768 }, elements })
const t1 = (rec, tokens) => measure(rec, { direction: 'rtl', tokens: tokenSets(tokens) }).findings.filter((f) => f.check === 'T1')

test('normColor reads hex, rgb and rgba alike, alpha included', () => {
  assert.equal(normColor('#dbe5e4'), 'rgb(219, 229, 228)')
  assert.equal(normColor('#DBE5E4'), 'rgb(219, 229, 228)')
  assert.equal(normColor('#fff'), 'rgb(255, 255, 255)')
  assert.equal(normColor('#ffffff80'), 'rgba(255, 255, 255, 0.5)')
  assert.equal(normColor('rgba(255, 255, 255, 0.14)'), 'rgba(255, 255, 255, 0.14)')
  assert.equal(normColor('rgb(255 255 255 / 14%)'), 'rgba(255, 255, 255, 0.14)')
  assert.equal(normColor('rgba(0, 0, 0, 0)'), '')
  assert.equal(normColor('not a colour'), '')
})

test('a computed colour equal to a token value is not a finding; a literal is', () => {
  const rec = record([el(0, 'rgb(219, 229, 228)'), el(1, 'rgb(1, 2, 3)')])
  const found = t1(rec, { color: ['#dbe5e4'], fontSize: [16], radius: [8] })
  assert.equal(found.length, 1)
  assert.match(JSON.stringify(found[0]), /rgb\(1, 2, 3\)/)
})

test('a token with alpha matches only the same alpha', () => {
  const rec = record([el(0, 'rgba(255, 255, 255, 0.14)'), el(1, 'rgba(255, 255, 255, 0.2)')])
  const found = t1(rec, { color: ['rgba(255, 255, 255, 0.14)'], fontSize: [16], radius: [8] })
  assert.equal(found.length, 1)
  assert.match(JSON.stringify(found[0]), /0\.2\)/)
})

test('a 1px screen-reader-only label is not cut text (L3); a visible cut text is', () => {
  const cut = { hasText: true, overflowX: 'hidden', scrollWidth: 39, clientWidth: 1, textOverflow: 'clip' }
  const srOnly = el(0, '', { ...cut, rect: { left: 0, top: 0, right: 1, bottom: 1 } })
  const shown = el(1, '', { ...cut, clientWidth: 20, rect: { left: 0, top: 10, right: 20, bottom: 30 } })
  const found = measure(record([srOnly, shown]), { direction: 'rtl' }).findings.filter((f) => f.check === 'L3')
  assert.equal(found.length, 1)
  assert.equal(found[0].selector, 'div.e1')
})

test('the shapes inside one icon do not count as overlapping boxes (L4); two overlapping boxes do', () => {
  const svg = el(0, '', { tag: 'svg', rect: { left: 0, top: 0, right: 16, bottom: 16 } })
  const p1 = el(1, '', { tag: 'path', parent: 0, rect: { left: 0, top: 0, right: 12, bottom: 12 } })
  const p2 = el(2, '', { tag: 'path', parent: 0, rect: { left: 6, top: 4, right: 16, bottom: 16 } })
  const b1 = el(3, '', { rect: { left: 100, top: 0, right: 140, bottom: 40 } })
  const b2 = el(4, '', { rect: { left: 120, top: 10, right: 160, bottom: 50 } })
  const found = measure(record([svg, p1, p2, b1, b2]), { direction: 'rtl' }).findings.filter((f) => f.check === 'L4')
  assert.equal(found.length, 1)
  assert.match(JSON.stringify(found[0]), /div\.e4/)
})

test('a small box inside a 24×24 control is not its own tap target (G5); a small control on its own is', () => {
  const control = el(0, '', { interactive: true, rect: { left: 0, top: 0, right: 24, bottom: 24 } })
  const inner = el(1, '', { tag: 'input', parent: 0, interactive: true, rect: { left: 6, top: 6, right: 18, bottom: 18 } })
  const lone = el(2, '', { tag: 'button', interactive: true, rect: { left: 100, top: 0, right: 112, bottom: 12 } })
  const found = measure(record([control, inner, lone]), { direction: 'rtl' }).findings.filter((f) => f.check === 'G5')
  assert.deepEqual(found.map((f) => f.selector), ['div.e2'])
})

test('a small control with a 24×24 or larger ::before hit area is not a G5 finding; a smaller hit area is (plan 821)', () => {
  const arrow = el(0, '', { tag: 'button', interactive: true, rect: { left: 0, top: 0, right: 19, bottom: 26 }, hit: { w: 32, h: 32 } })
  const thin = el(1, '', { tag: 'button', interactive: true, rect: { left: 100, top: 0, right: 119, bottom: 26 }, hit: { w: 20, h: 32 } })
  const bare = el(2, '', { tag: 'button', interactive: true, rect: { left: 200, top: 0, right: 219, bottom: 26 }, hit: null })
  const found = measure(record([arrow, thin, bare]), { direction: 'rtl' }).findings.filter((f) => f.check === 'G5')
  assert.deepEqual(found.map((f) => f.selector), ['div.e1', 'div.e2'])
})

// A tiny stand-in for the browser: enough of document / getComputedStyle for collectPage's token half.
function fakeBrowser(rootVars) {
  const probeStyle = { _c: '', cssText: '', fontSize: '' }
  Object.defineProperty(probeStyle, 'color', {
    get() { return this._c },
    set(v) { this._c = normColor(v) ? v : '' },
  })
  const probe = { style: probeStyle, remove() {} }
  const root = { clientWidth: 1366, scrollWidth: 1366, scrollHeight: 768 }
  const names = Object.keys(rootVars)
  globalThis.window = { innerHeight: 768, scrollY: 0 }
  globalThis.document = {
    documentElement: root,
    body: { querySelectorAll: () => [], appendChild() {} },
    createElement: () => probe,
    // One top-level rule and one inside a grouping rule (@layer / @media), as the app's styles have.
    styleSheets: [{ cssRules: [{ style: names.slice(0, 1) }, { cssRules: [{ style: names.slice(1) }] }] }],
  }
  globalThis.getComputedStyle = (e) => (e === root
    ? { getPropertyValue: (n) => rootVars[n] ?? '' }
    : { color: normColor(probeStyle._c), fontSize: '16px' })
  return () => { delete globalThis.window; delete globalThis.document; delete globalThis.getComputedStyle }
}

test('collectPage resolves every colour custom property, not only the --color- prefix', () => {
  const restore = fakeBrowser({ '--color-brand': '#0f766e', '--border-default': '#dbe5e4', '--glass-edge': 'rgba(255, 255, 255, 0.14)', '--space-md': '1rem', '--fill': 'currentcolor' })
  try {
    const rec = collectPage({ tokenPrefixes: { color: '--color-', fontSize: '--fs-', radius: '--radius-' } })
    const colours = tokenSets(rec.tokens).color
    assert.ok(colours.has('rgb(219, 229, 228)'), '--border-default is a colour token')
    assert.ok(colours.has('rgb(15, 118, 110)'))
    assert.ok(colours.has('rgba(255, 255, 255, 0.14)'))
    assert.equal(colours.size, 3, 'a size and a keyword are not colours')
    const found = t1(record([el(0, 'rgb(219, 229, 228)'), el(1, 'rgb(219, 229, 229)')]), rec.tokens)
    assert.equal(found.length, 1)
    assert.match(JSON.stringify(found[0]), /rgb\(219, 229, 229\)/)
  } finally {
    restore()
  }
})

test('with no colour prefix configured, no colour token is read (T1 stays off)', () => {
  const restore = fakeBrowser({ '--border-default': '#dbe5e4' })
  try {
    const rec = collectPage({ tokenPrefixes: { color: '', fontSize: '--fs-', radius: '--radius-' } })
    assert.equal(rec.tokens.color.length, 0)
  } finally {
    restore()
  }
})
