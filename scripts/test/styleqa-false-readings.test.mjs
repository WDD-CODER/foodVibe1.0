// Plan 996 — three readings that were the checker's own gaps: tab rows (P2), a bigger hit area (P1) and half-way
// transition colours (T1).
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { collectPage, measure, settleTransitions, TAB_ROW_SELECTOR } from '../styleqa/probe.mjs'
import { loadDeps } from '../styleqa/sweep.mjs'

const el = (i, extra = {}) => ({
  i, parent: -1, tag: 'div', selector: `div.e${i}`, component: 'app-x', rect: { left: 0, top: 0, right: 100, bottom: 40 },
  display: 'block', position: 'static', flexDirection: 'row', overflowX: 'visible', overflowY: 'visible',
  scrollWidth: 100, clientWidth: 100, scrollHeight: 40, clientHeight: 40, textOverflow: 'clip', hasText: false,
  borderStyle: 'none', appearance: 'none', backgroundColor: '', color: 'rgb(0, 0, 0)', borderColor: 'rgb(0, 0, 0)',
  fontSize: '16px', borderRadius: '0px', scrollSnapType: 'none', interactive: false, primary: false, ...extra,
})
const record = (elements) => ({ viewport: { w: 390, h: 844 }, doc: { scrollWidth: 390, clientWidth: 390, scrollHeight: 844 }, elements })
const found = (elements, check) => measure(record(elements), { phone: true, touch: true }).findings.filter((f) => f.check === check)

const button = (i, extra = {}) => el(i, { tag: 'button', interactive: true, rect: { left: i * 60, top: 0, right: i * 60 + 50, bottom: 48 }, ...extra })

test('a row of tabs is one control: P2 counts only the other buttons', () => {
  assert.equal(found([0, 1, 2].map((i) => button(i, { tab: true })), 'P2').length, 0)
  assert.equal(found([0, 1, 2].map((i) => button(i)), 'P2').length, 1, 'a record without a tab field counts as before')
  const mixed = found([button(0, { tab: true }), button(1, { tab: true }), button(2), button(3), button(4)], 'P2')
  assert.equal(mixed.length, 1)
  assert.match(mixed[0].message, /^3 action buttons/)
  assert.equal(found([button(0, { tab: true }), button(1, { tab: true }), button(2), button(3)], 'P2').length, 0)
})

test('P1 reads the hit area as G5 does', () => {
  const arrow = (wide, tall, hit) => [button(0, { rect: { left: 0, top: 0, right: wide, bottom: tall }, hit })]
  assert.equal(found(arrow(24, 26, { w: 44, h: 44 }), 'P1').length, 0)
  assert.equal(found(arrow(24, 26, null), 'P1').length, 1)
  assert.equal(found(arrow(20, 20, { w: 44, h: 44 }), 'P1').length, 0)
  assert.equal(found(arrow(20, 20, { w: 44, h: 44 }), 'G5').length, 0)
})

async function withDocument(doc, fn) {
  const before = globalThis.document
  globalThis.document = doc
  try { return await fn() } finally { globalThis.document = before }
}

test('settleTransitions finishes running transitions only, after a style flush', async () => {
  const calls = []
  let running = [
    { transitionProperty: 'color', finish: () => calls.push('color') },
    { transitionProperty: 'background-color', finish: () => calls.push('background') },
    { animationName: 'spin', finish: () => calls.push('spin') },
  ]
  const doc = {
    body: { getBoundingClientRect: () => calls.push('flush') },
    getAnimations: () => {
      calls.push('read')
      const now = running
      running = running.filter((a) => !a.transitionProperty)
      return now
    },
  }
  assert.equal(await withDocument(doc, settleTransitions), 2)
  assert.deepEqual(calls, ['flush', 'read', 'color', 'background', 'flush', 'read'])
})

test('settleTransitions stops after three passes and never throws', async () => {
  let passes = 0
  const body = { getBoundingClientRect() {} }
  const endless = { body, getAnimations: () => { passes++; return [{ transitionProperty: 'color', finish() {} }] } }
  assert.equal(await withDocument(endless, settleTransitions), 3)
  assert.equal(passes, 3)
  assert.equal(await withDocument({ body }, settleTransitions), 0)
  const broken = { body, getAnimations: () => [{ transitionProperty: 'color', finish() { throw new Error('infinite') } }] }
  assert.equal(await withDocument(broken, settleTransitions), 0)
})

test('TAB_ROW_SELECTOR names the three kinds of tab', () => {
  for (const part of ['[role=tablist]', '[role=tab]', '.c-chip--tab']) assert.ok(TAB_ROW_SELECTOR.split(', ').includes(part), part)
})

test('in a browser: tabs and hit areas are recorded, and a running transition is finished before it is read', async (t) => {
  const deps = await loadDeps(fileURLToPath(new URL('../../', import.meta.url)))
  if (deps.missing) return t.skip(`not installed: ${deps.missing.join(', ')}`)
  let browser
  try {
    browser = await deps.chromium.launch()
  } catch (e) {
    return t.skip(`Chromium cannot start: ${String(e.message).split('\n')[0]}`)
  }
  try {
    const page = await browser.newPage()
    await page.setContent(`
      <style>
        .c-chip--tab { color: rgb(0, 0, 0); transition: color 2s linear; }
        .c-chip--tab.on { color: rgb(200, 0, 0); }
        .arrow { position: relative; width: 24px; height: 26px; }
        .arrow::before { content: ''; position: absolute; width: 44px; height: 44px; }
      </style>
      <div><button class="c-chip--tab">a</button><button class="c-chip--tab">b</button><button class="c-chip--tab">c</button></div>
      <button class="arrow">x</button>`)
    const rec = await page.evaluate(collectPage, { tabRow: TAB_ROW_SELECTOR })
    const buttons = rec.elements.filter((e) => e.tag === 'button')
    assert.deepEqual(buttons.map((e) => e.tab), [true, true, true, false])
    assert.deepEqual(buttons[3].hit, { w: 44, h: 44 })

    const colour = () => page.evaluate(() => getComputedStyle(document.querySelector('.c-chip--tab')).color)
    await page.evaluate(() => document.querySelector('.c-chip--tab').classList.add('on'))
    await colour() // the first read starts the pending transition
    await page.waitForTimeout(400)
    const mid = await colour()
    assert.notEqual(mid, 'rgb(200, 0, 0)')
    assert.notEqual(mid, 'rgb(0, 0, 0)')
    assert.equal(await page.evaluate(settleTransitions), 1)
    assert.equal(await colour(), 'rgb(200, 0, 0)')
  } finally {
    await browser.close()
  }
})
