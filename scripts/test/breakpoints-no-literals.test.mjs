// Plans 656 and 874 (default `one-breakpoint-set`): one breakpoint set with five steps — small phone ≤389,
// phone ≤599, tablet ≤1023, desktop ≤1439, large ≥1440. Holds the three copies of the names equal, keeps typed widths
// out of every @media and every .ts file, and asks for a style QA width inside each step.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'fs'
import { join, dirname, resolve, relative, sep } from 'path'
import { fileURLToPath } from 'url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (p) => readFileSync(join(root, p), 'utf8')

function walk(dir, ext, out = []) {
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`
    if (e.isDirectory()) walk(p, ext, out)
    else if (p.endsWith(ext)) out.push(p)
  }
  return out
}

const EXPECTED = {
  'break-phone-small-max': 389,
  'break-phone-max': 599,
  'break-tablet-min': 600,
  'break-tablet-max': 1023,
  'break-desktop-min': 1024,
  'break-desktop-max': 1439,
  'break-large-min': 1440
}
const NAMES = Object.keys(EXPECTED)

const STEPS = [
  ['small phone', 0, 389],
  ['phone', 390, 599],
  ['tablet', 600, 1023],
  ['desktop', 1024, 1439],
  ['large screen', 1440, Infinity]
]

function sassNames(text) {
  const out = {}
  for (const n of NAMES) {
    const m = new RegExp(`^\\$${n}:\\s*(\\d+)px;`, 'm').exec(text)
    out[n] = m ? Number(m[1]) : null
  }
  return out
}

test('src/styles.scss and the component partial hold the same names', () => {
  assert.deepEqual(sassNames(read('src/styles.scss')), EXPECTED)
  assert.deepEqual(sassNames(read('src/app/core/styles/_breakpoints.scss')), EXPECTED)
})

test('src/styles.scss keeps no old breakpoint name', () => {
  const styles = read('src/styles.scss')
  for (const old of ['$break-mobile', '$break-tablet:', '$break-desktop:', '$break-xs-max', '$break-phone-narrow']) {
    assert.equal(styles.includes(old), false, `src/styles.scss still holds ${old}`)
  }
})

test('breakpoints.ts holds the same values as the styles', () => {
  const ts = read('src/app/core/utils/breakpoints.ts')
  assert.match(ts, new RegExp(`export const PHONE_SMALL_MAX = ${EXPECTED['break-phone-small-max']}\\b`))
  assert.match(ts, new RegExp(`export const PHONE_MAX = ${EXPECTED['break-phone-max']}\\b`))
  assert.match(ts, new RegExp(`export const TABLET_MAX = ${EXPECTED['break-tablet-max']}\\b`))
  assert.match(ts, new RegExp(`export const DESKTOP_MAX = ${EXPECTED['break-desktop-max']}\\b`))
})

test('no @media under src types a width (src/styles.scss included)', () => {
  const allowed = new Set(NAMES.map((n) => `$${n}`))
  const bad = []
  for (const f of walk('src', '.scss')) {
    const lines = read(f).split('\n')
    lines.forEach((line, i) => {
      if (!line.includes('@media')) return
      for (const m of line.matchAll(/\(\s*m(?:in|ax)-width:\s*([^)]+)\)/g)) {
        if (!allowed.has(m[1].trim())) bad.push(`${f}:${i + 1}: ${line.trim()}`)
      }
    })
  }
  assert.deepEqual([...new Set(bad)], [])
})

test('no .ts file under src/app other than breakpoints.ts types a media width', () => {
  const bad = []
  for (const f of walk('src/app', '.ts')) {
    if (relative(root, join(root, f)).split(sep).join('/') === 'src/app/core/utils/breakpoints.ts') continue
    const lines = read(f).split('\n')
    lines.forEach((line, i) => {
      if (/\(\s*m(?:in|ax)-width:\s*[\d.]+px\s*\)/.test(line)) bad.push(`${f}:${i + 1}: ${line.trim()}`)
    })
  }
  assert.deepEqual(bad, [])
})

test('styleqa.widths in kit.config.json has exactly one size inside each breakpoint of _breakpoints.scss', () => {
  const b = sassNames(read('src/app/core/styles/_breakpoints.scss'))
  // The steps come from the file itself: each one starts where the one before it ends.
  const starts = [0, b['break-phone-small-max'] + 1, b['break-tablet-min'], b['break-desktop-min'], b['break-large-min']]
  const sizes = JSON.parse(read('kit.config.json')).styleqa.widths
  const perStep = starts.map((min, i) => {
    const next = starts[i + 1] ?? Infinity
    return sizes.filter((s) => Number(s.split('x')[0]) >= min && Number(s.split('x')[0]) < next)
  })
  const wrong = perStep.flatMap((list, i) => (list.length === 1 ? [] : [`${STEPS[i][0]}: ${list.join(', ') || 'none'}`]))
  assert.deepEqual(wrong, [], 'one size per breakpoint')
})

test('the style check and the mockup sheet hold the same sizes as kit.config.json', () => {
  const sizes = JSON.stringify(JSON.parse(read('kit.config.json')).styleqa.widths)
  for (const f of ['scripts/styleqa/config.mjs', 'scripts/mockups.mjs']) {
    assert.ok(read(f).includes(sizes), `${f} is out of date: run kit-sync again at the installed version`)
  }
})
