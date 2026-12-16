// Readiness run (plan 912): compare numbers read off the screens with a truth file worked out by hand.
//
//   node scripts/readiness/check-truth.mjs --truth=<truth/x.md> --readings=<readings.json> [--day=D03] [--out=<result.json>]
//
// truth file: markdown tables with the header `| id | what | where on screen | expected | rule ids | working |`.
// readings.json: { "<id>": "<text exactly as on screen>" | null }   (null = the number is not on the screen)
// A truth row whose expected cell starts with "rule missing" is reported as rule-missing, never pass or fail.
// Money and numbers are compared to the agora (0.01); the shown text is also compared as written.
import { readFileSync, writeFileSync } from 'node:fs'

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=')
  return [k, v.join('=')]
}))
if (!args.truth || !args.readings) {
  console.error('usage: --truth=<md> --readings=<json> [--day=D03] [--out=<json>]')
  process.exit(2)
}

export function parseTruth(md) {
  const rows = []
  let cols = null
  for (const line of md.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) {
      cols = null
      continue
    }
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
    if (/^-+$/.test(cells[0].replace(/[: ]/g, ''))) continue
    const lower = cells.map((c) => c.toLowerCase())
    if (lower[0] === 'id' && lower.some((c) => c.startsWith('expected'))) {
      cols = { id: 0, what: lower.findIndex((c) => c.startsWith('what')), expected: lower.findIndex((c) => c.startsWith('expected')) }
      continue
    }
    if (!cols) continue
    const id = cells[cols.id].replace(/`/g, '')
    if (!id) continue
    rows.push({ id, what: cells[cols.what] ?? '', expected: (cells[cols.expected] ?? '').replace(/`/g, '') })
  }
  return rows
}

// Pull the first number out of a shown text: "₪1,234.50" → 1234.5, "-12.5%" → -12.5, "1,5 ק״ג" stays 1 (comma = thousands only when 3 digits follow).
export function toNumber(text) {
  if (text === null || text === undefined) return null
  const s = String(text).replace(/[‎‏‪-‮]/g, '')
  const m = s.match(NUM)
  if (!m) return null
  return parseNum(m[0])
}

// A sign may stand before or after the shekel sign: -₪230.58 and ₪-230.58 are the same number.
const NUM = /(?:[-−–]\s*₪?\s*|₪\s*[-−–]\s*)?\d[\d,]*(?:\.\d+)?/
const NUM_ALL = new RegExp(NUM.source, 'g')

function parseNum(text) {
  const raw = text.replace(/₪/g, '').replace(/[−–]/, '-').replace(/\s/g, '').replace(/,(?=\d{3}(\D|$))/g, '')
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

// Every number of the expected cell (outside the writer's parentheses) must be on screen, not only the first.
export function missingNumbers(expected, shown) {
  const clean = (t) => String(t).replace(/[‎‏‪-‮]/g, '')
  const want = (clean(expected).replace(/\([^)]*\)/g, ' ').match(NUM_ALL) || []).map(parseNum)
  const have = (clean(shown).match(NUM_ALL) || []).map(parseNum).map((n) => Math.abs(n))
  return want.filter((n) => n !== null && !have.some((h) => Math.abs(h - Math.abs(n)) < 0.005))
}

function norm(text) {
  return String(text).replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim()
}

// Same text for comparing words: no direction marks, one kind of quote, no shekel sign, single spaces.
function wordForm(text) {
  return norm(text)
    .replace(/[״“”„]/g, '"')
    .replace(/[׳‘’‚]/g, "'")
    .replace(/''/g, '"')
    .replace(/₪/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Every word/unit token of the expected text (a token with a letter in it; digits and % around it dropped) that is not on the screen.
export function missingWords(expected, shown) {
  const hay = wordForm(shown)
  // Parentheses hold the truth writer's glosses, and English words are notes, not screen text:
  // only Hebrew words and the short Latin units are required on screen.
  const units = new Set(['g', 'kg', 'ml', 'l'])
  const words = wordForm(expected.replace(/\([^)]*\)/g, ' '))
    .split(' ')
    .filter((t) => {
      const bare = t.replace(/[\d.,%+−–\-"'״׳:;]+/g, '')
      return !/^[A-Za-z]+$/.test(bare) || units.has(bare.toLowerCase())
    })
    .map((t) => t.replace(/[\d.,%+−–-]+/g, ' ').replace(/^[\s.,;:()[\]=~→"'״׳]+|[\s.,;:()[\]=~→"'״׳]+$/g, ''))
    .join(' ')
    .split(' ')
    .filter((t) => /\p{L}/u.test(t))
  return words.filter((w) => !hay.includes(w))
}

export function compare(rows, readings, day) {
  const out = []
  for (const r of rows) {
    if (day && !r.id.includes(`-${day}-`)) continue
    if (/^rule missing/i.test(r.expected)) {
      out.push({ id: r.id, result: 'rule-missing', expected: r.expected, shown: readings[r.id] ?? null })
      continue
    }
    if (!(r.id in readings)) {
      out.push({ id: r.id, result: 'not-read', expected: r.expected })
      continue
    }
    const shown = readings[r.id]
    if (shown === null) {
      out.push({ id: r.id, result: 'fail', why: 'not on screen', expected: r.expected, shown })
      continue
    }
    const e = toNumber(r.expected.replace(/\([^)]*\)/g, ' ')) ?? toNumber(r.expected)
    const s = toNumber(shown)
    let result
    let why = ''
    if (e === null || s === null) {
      result = norm(r.expected) === norm(shown) ? 'pass' : 'fail'
      if (result === 'fail') why = 'text differs'
    } else if (Math.abs(e - s) >= 0.005) {
      result = 'fail'
      why = `number ${s} != ${e}`
    } else {
      result = 'pass'
      const missing = missingWords(r.expected, shown)
      const missingNums = missingNumbers(r.expected, shown)
      if (missingNums.length) {
        result = 'fail'
        why = `missing number: ${missingNums.join(', ')}`
      } else if (missing.length) {
        result = 'fail'
        why = `missing word: ${missing.join(', ')}`
      } else if (norm(r.expected) !== norm(shown)) why = 'same number, shown differently'
    }
    out.push({ id: r.id, result, why, expected: r.expected, shown, what: r.what })
  }
  return out
}

const rows = parseTruth(readFileSync(args.truth, 'utf8'))
const readings = JSON.parse(readFileSync(args.readings, 'utf8'))
const result = compare(rows, readings, args.day)
const count = (k) => result.filter((r) => r.result === k).length
const summary = { pass: count('pass'), fail: count('fail'), ruleMissing: count('rule-missing'), notRead: count('not-read') }
const unknown = Object.keys(readings).filter((id) => !rows.some((r) => r.id === id))
if (args.out) writeFileSync(args.out, JSON.stringify({ summary, unknownReadingIds: unknown, result }, null, 2))
for (const r of result.filter((x) => x.result !== 'pass')) console.log(`${r.result.toUpperCase()} ${r.id}: expected "${r.expected}" shown "${r.shown ?? ''}" ${r.why ?? ''}`)
console.log(`CHECK: pass=${summary.pass} fail=${summary.fail} rule-missing=${summary.ruleMissing} not-read=${summary.notRead} unknown-ids=${unknown.length}`)
process.exit(summary.fail || summary.notRead || unknown.length ? 1 : 0)
