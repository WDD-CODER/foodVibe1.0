// Readiness run (plan 912): read a truth file (markdown tables written by hand before the app was opened)
// and compare numbers read off the screen with it. Same rules as scripts/readiness/check-truth.mjs.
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

/** First number of a shown text: "₪1,234.50" → 1234.5. */
export function toNumber(text: string | null | undefined): number | null {
  if (text === null || text === undefined) return null
  const s = String(text).replace(/[\u200e\u200f\u202a-\u202e]/g, '')
  const m = s.match(/[-−–]?\s*\d[\d,]*(?:\.\d+)?/)
  if (!m) return null
  const raw = m[0].replace(/[−–]/, '-').replace(/\s/g, '').replace(/,(?=\d{3}(\D|$))/g, '')
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function norm(text: string): string {
  return String(text).replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim()
}

export function compare(rows: TruthRow[], readings: Record<string, string | null>): TruthResult[] {
  return rows.map((r): TruthResult => {
    if (/^rule missing/i.test(r.expected)) return { id: r.id, result: 'rule-missing', expected: r.expected, shown: readings[r.id] ?? null, why: '' }
    if (!(r.id in readings)) return { id: r.id, result: 'not-read', expected: r.expected, shown: null, why: '' }
    const shown = readings[r.id]
    if (shown === null) return { id: r.id, result: 'fail', expected: r.expected, shown, why: 'not on screen' }
    const e = toNumber(r.expected)
    const s = toNumber(shown)
    if (e === null || s === null) {
      return norm(r.expected) === norm(shown)
        ? { id: r.id, result: 'pass', expected: r.expected, shown, why: '' }
        : { id: r.id, result: 'fail', expected: r.expected, shown, why: 'text differs' }
    }
    return Math.abs(e - s) >= 0.005
      ? { id: r.id, result: 'fail', expected: r.expected, shown, why: `number ${s} != ${e}` }
      : { id: r.id, result: 'pass', expected: r.expected, shown, why: '' }
  })
}
