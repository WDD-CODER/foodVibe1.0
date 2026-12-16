// Readiness run (plan 912): read a truth file (markdown tables written by hand before the app was opened)
// and compare numbers read off the screen with it. Same strict rules as scripts/readiness/check-truth.mjs.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { READINESS_DIR } from './secrets'

export interface TruthRow {
  id: string
  what: string
  expected: string
}

export interface TruthResult {
  id: string
  result: 'pass' | 'fail' | 'rule-missing' | 'not-read'
  expected: string
  shown: string | null
  why: string
}

export const TRUTH_FILE = process.env.READINESS_TRUTH || join(READINESS_DIR, 'truth', 'private_chef.md')

export function parseTruth(md: string): TruthRow[] {
  const rows: TruthRow[] = []
  let cols: { id: number; what: number; expected: number } | null = null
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

export function loadTruth(day: string): TruthRow[] {
  return parseTruth(readFileSync(TRUTH_FILE, 'utf8')).filter((r) => r.id.includes(`-${day}-`))
}

const MARKS = /[‎‏‪-‮]/g
// A sign may stand before or after the shekel sign: -₪230.58 and ₪-230.58 are the same number.
const NUM = /(?:[-−–]\s*₪?\s*|₪\s*[-−–]\s*)?\d[\d,]*(?:\.\d+)?/
const NUM_ALL = new RegExp(NUM.source, 'g')

function parseNum(text: string): number | null {
  const raw = text.replace(/₪/g, '').replace(/[−–]/, '-').replace(/\s/g, '').replace(/,(?=\d{3}(\D|$))/g, '')
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

/** First number of a shown text: "₪1,234.50" → 1234.5, "-₪230.58" → -230.58. */
export function toNumber(text: string | null | undefined): number | null {
  if (text === null || text === undefined) return null
  const m = String(text).replace(MARKS, '').match(NUM)
  return m ? parseNum(m[0]) : null
}

function norm(text: string): string {
  return String(text).replace(MARKS, '').replace(/\s+/g, ' ').trim()
}

/** Every number of the expected cell (outside the writer's parentheses) must be on screen, not only the first. */
export function missingNumbers(expected: string, shown: string): number[] {
  const clean = (t: string) => String(t).replace(MARKS, '')
  const want = (clean(expected).replace(/\([^)]*\)/g, ' ').match(NUM_ALL) || []).map(parseNum)
  const have = (clean(shown).match(NUM_ALL) || []).map(parseNum).filter((n): n is number => n !== null).map((n) => Math.abs(n))
  return want.filter((n): n is number => n !== null && !have.some((h) => Math.abs(h - Math.abs(n)) < 0.005))
}

// Same text for comparing words: no direction marks, one kind of quote, no shekel sign, single spaces.
function wordForm(text: string): string {
  return norm(text)
    .replace(/[״“”„]/g, '"')
    .replace(/[׳‘’‚]/g, "'")
    .replace(/''/g, '"')
    .replace(/₪/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Hebrew words and short Latin units of the expected cell that are not on screen; glosses in parentheses and English notes are ignored. */
export function missingWords(expected: string, shown: string): string[] {
  const hay = wordForm(shown)
  const units = new Set(['g', 'kg', 'ml', 'l'])
  return wordForm(expected.replace(/\([^)]*\)/g, ' '))
    .split(' ')
    .filter((t) => {
      const bare = t.replace(/[\d.,%+−–\-"'״׳:;]+/g, '')
      return !/^[A-Za-z]+$/.test(bare) || units.has(bare.toLowerCase())
    })
    .map((t) => t.replace(/[\d.,%+−–-]+/g, ' ').replace(/^[\s.,;:()[\]=~→"'״׳]+|[\s.,;:()[\]=~→"'״׳]+$/g, ''))
    .join(' ')
    .split(' ')
    .filter((t) => /\p{L}/u.test(t))
    .filter((w) => !hay.includes(w))
}

/** Strict compare: the same logic as scripts/readiness/check-truth.mjs. */
export function compare(rows: TruthRow[], readings: Record<string, string | null>): TruthResult[] {
  return rows.map((r): TruthResult => {
    if (/^rule missing/i.test(r.expected)) return { id: r.id, result: 'rule-missing', expected: r.expected, shown: readings[r.id] ?? null, why: '' }
    if (!(r.id in readings)) return { id: r.id, result: 'not-read', expected: r.expected, shown: null, why: '' }
    const shown = readings[r.id]
    if (shown === null) return { id: r.id, result: 'fail', expected: r.expected, shown, why: 'not on screen' }
    const e = toNumber(r.expected.replace(/\([^)]*\)/g, ' ')) ?? toNumber(r.expected)
    const s = toNumber(shown)
    if (e === null || s === null) {
      return norm(r.expected) === norm(shown)
        ? { id: r.id, result: 'pass', expected: r.expected, shown, why: '' }
        : { id: r.id, result: 'fail', expected: r.expected, shown, why: 'text differs' }
    }
    if (Math.abs(e - s) >= 0.005) return { id: r.id, result: 'fail', expected: r.expected, shown, why: `number ${s} != ${e}` }
    const nums = missingNumbers(r.expected, shown)
    if (nums.length) return { id: r.id, result: 'fail', expected: r.expected, shown, why: `missing number: ${nums.join(', ')}` }
    const words = missingWords(r.expected, shown)
    if (words.length) return { id: r.id, result: 'fail', expected: r.expected, shown, why: `missing word: ${words.join(', ')}` }
    return { id: r.id, result: 'pass', expected: r.expected, shown, why: norm(r.expected) === norm(shown) ? '' : 'same number, shown differently' }
  })
}
