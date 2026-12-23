// Plan 993 — Style QA's phone limit is the project's $break-phone-max, so a 600px tablet is not judged as a phone.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { measure, PHONE_MAX } from '../styleqa/probe.mjs'

const scss = readFileSync(new URL('../../src/app/core/styles/_breakpoints.scss', import.meta.url), 'utf8')

const el = (i, extra = {}) => ({
  i, parent: -1, tag: 'div', selector: `div.e${i}`, component: 'app-x', rect: { left: 0, top: 0, right: 100, bottom: 40 },
  display: 'block', position: 'static', flexDirection: 'row', overflowX: 'visible', overflowY: 'visible',
  scrollWidth: 100, clientWidth: 100, scrollHeight: 40, clientHeight: 40, textOverflow: 'clip', hasText: false,
  borderStyle: 'none', appearance: 'none', backgroundColor: '', color: 'rgb(0, 0, 0)', borderColor: 'rgb(0, 0, 0)',
  fontSize: '16px', borderRadius: '0px', scrollSnapType: 'none', interactive: false, primary: false, ...extra,
})
const record = (w, elements) => ({ viewport: { w, h: 768 }, doc: { scrollWidth: w, clientWidth: w, scrollHeight: 768 }, elements })

test('PHONE_MAX equals $break-phone-max, so 600 is a tablet and 599 a phone', () => {
  const m = scss.match(/^\$break-phone-max:\s*(\d+)px;/m)
  assert.ok(m, '$break-phone-max is declared')
  assert.equal(PHONE_MAX, Number(m[1]))
  assert.equal(600 <= PHONE_MAX, false)
  assert.equal(599 <= PHONE_MAX, true)
})

test('measure() reports P1 only when told the screen is a phone', () => {
  const button = el(0, { tag: 'button', interactive: true, rect: { left: 0, top: 0, right: 40, bottom: 44 } })
  const p1 = (phone) => measure(record(600, [button]), { phone }).findings.filter((f) => f.check === 'P1')
  assert.equal(p1(false).length, 0)
  assert.equal(p1(true).length, 1)
})

test('L6 "no scroll-snap" is reported at 599 and not at 600', () => {
  const rail = el(0, { overflowX: 'auto', scrollWidth: 900, clientWidth: 100 })
  const noSnap = (w) => measure(record(w, [rail])).findings.filter((f) => f.check === 'L6' && /no scroll-snap/.test(JSON.stringify(f)))
  assert.equal(noSnap(600).length, 0)
  assert.equal(noSnap(599).length, 1)
})
