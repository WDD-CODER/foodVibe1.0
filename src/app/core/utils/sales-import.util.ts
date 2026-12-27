/**
 * Plan 864: the sales rules of the POS file import. Pure functions on top of `readImportFile` (plan 849): guess the
 * columns, read dates and quantities, link printed item names to dishes, total per day and dish. Nothing here talks to
 * the server and nothing runs a cell's text.
 */
import { headerSubject, headerVat, normalizeName, type ImportTable } from './import-file.util'

export const SALES_MIN_DATE = '2020-01-01'
export const SALES_BATCH_DAYS = 31
export const SALES_MAX_LINES = 3100
export const FACTOR_MIN = 0.01
export const FACTOR_MAX = 20

/** The column index of each field, `-1` when none. */
export interface SalesMapping {
  date: number
  item: number
  qty: number
  amount: number
}

export type SalesLineReason = 'bad_date' | 'future_date' | 'old_date' | 'bad_quantity' | 'empty_name'

export interface SalesLine {
  /** Row number in the file (1 = first data row). */
  row: number
  name: string
  key: string
  date: string | null
  qty: number | null
  amount: number | null
  reasons: SalesLineReason[]
}

export interface NameLink {
  action: 'dish' | 'skip'
  menuDishId?: string
  factor: number
}

export interface StoredAlias extends NameLink {
  nameKey: string
}

export interface LinkedLine {
  date: string
  menuDishId: string
  units: number
  amount: number | null
}

export interface UnlinkedName {
  key: string
  name: string
  lines: number
  units: number
}

export interface SalesDayRow {
  menuDishId: string
  sold: number
  netSales?: number
}

export interface SalesDay {
  date: string
  rows: SalesDayRow[]
  /** Dish ids whose total was below 0 and was saved as 0. */
  floored: string[]
}

/** Same rule as the server's `normalizeProductName`. */
export function nameKeyOf(name: string): string {
  return normalizeName(name)
}

const round2 = (n: number): number => Math.round(n * 100) / 100

const WORDS: Record<keyof SalesMapping, RegExp[]> = {
  date: [/^תאריך/, /^date$/i, /^day$/i, /^יום$/],
  item: [
    /^שם פריט$/,
    /^פריט$/,
    /^מוצר$/,
    /^שם מוצר$/,
    /^שם מנה$/,
    /^מנה$/,
    /^item/i,
    /^product/i,
    /^name$/i,
    /^description$/i,
    /^תיאור$/,
    /^שם ה?פריט$/,
    /^ה?פריט$/,
    /^שם ה?מוצר$/,
    /^שם ה?מנה$/
  ],
  qty: [/^כמות/, /^qty$/i, /^quantity$/i, /^units?$/i, /^יחידות$/],
  amount: [/^סה["״]?כ/, /^סכום/, /^מכירות נטו/, /^total/i, /^amount/i, /^net/i, /^sales$/i]
}

/** Totals of something else than the sales: a discount, a tip, service, items, rounding, cost. */
const NOT_SALES =
  /(?:^| )(?:ה?(?:הנחה|הנחות|הנחת|טיפ|טיפים|תשר|שירות|פריטים|מוצרים|כמות|כמויות|יחידות|מנות|עיגול|עלות|רווח)|discounts?|disc|tips?|gratuity|service|items|units?|qty|quantity|count|rounding|cost|profit)(?= |$)/

/**
 * Which amount column to take: one that says it is without VAT, then one that says it includes it (the VAT is taken
 * off), then a plain total. The VAT itself, and a total of something else than the sales, is never the amount.
 */
function amountRank(header: string): number {
  const vat = headerVat(header)
  if (vat === 'only' || NOT_SALES.test(headerSubject(header))) return -1
  if (vat === 'with') return 1
  return vat === 'without' || NET_WORD.test(header) ? 0 : 2
}

function guessAmount(header: string[], used: ReadonlySet<number>): number {
  let best = -1
  for (const [i, h] of header.entries()) {
    if (used.has(i) || amountRank(h) < 0 || !WORDS.amount.some((re) => re.test(h))) continue
    if (best < 0 || amountRank(h) < amountRank(header[best])) best = i
  }
  return best
}

/** A guess for each field from the Hebrew and English header words; each column is given to one field at most. */
export function guessSalesColumns(header: string[]): SalesMapping {
  const result: SalesMapping = { date: -1, item: -1, qty: -1, amount: -1 }
  const used = new Set<number>()
  const clean = header.map((h) => String(h ?? '').trim())
  for (const field of ['date', 'item', 'qty', 'amount'] as const) {
    const index =
      field === 'amount'
        ? guessAmount(clean, used)
        : clean.findIndex((h, i) => !used.has(i) && h !== '' && WORDS[field].some((re) => re.test(h)))
    if (index >= 0) {
      result[field] = index
      used.add(index)
    }
  }
  return result
}

const NET_WORD = /נטו|\bnet\b/i

/**
 * Does the amount column include VAT. Its header says so, or says it does not; a plain total is what the customers paid,
 * so it does (the owner's rule), unless the file's own VAT column shows that the VAT comes on top of it.
 */
export function amountIncludesVat(table: ImportTable, amountIndex: number, ratePct: number): boolean {
  const said = headerVat(table.header[amountIndex] ?? '')
  if (said === 'with') return true
  if (said === 'without' || NET_WORD.test(table.header[amountIndex] ?? '')) return false
  const vatIndex = table.header.findIndex((h, i) => i !== amountIndex && headerVat(h) === 'only')
  if (vatIndex < 0) return true
  const sumOf = (index: number): number =>
    table.rows.reduce((sum, row) => sum + (parseSalesNumber(row[index] ?? '') ?? 0), 0)
  // 18% on top of the amount, or 18/118 of it: which of the two is the printed VAT nearer to.
  const share = sumOf(vatIndex) / sumOf(amountIndex)
  const rate = ratePct / 100
  return !(share > (rate + rate / (1 + rate)) / 2)
}

const TIME = String.raw`(?:[ T,]+\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)?`
const DAY_FIRST = new RegExp(String.raw`^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})${TIME}$`)
const YEAR_FIRST = new RegExp(String.raw`^(\d{4})[./-](\d{1,2})[./-](\d{1,2})${TIME}$`)
const SERIAL = /^\d{5}(?:\.\d+)?$/
const EXCEL_EPOCH = Date.UTC(1899, 11, 30)

function realDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const stamp = Date.UTC(y, m - 1, d)
  const check = new Date(stamp)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null
  return check.toISOString().slice(0, 10)
}

/** `YYYY-MM-DD` from the dates a till prints (day first), with or without a time, or an Excel serial; else null. */
export function parseSalesDate(text: string): string | null {
  const value = String(text ?? '').trim()
  if (!value) return null
  let m = YEAR_FIRST.exec(value)
  if (m) return realDate(Number(m[1]), Number(m[2]), Number(m[3]))
  m = DAY_FIRST.exec(value)
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    return realDate(year, Number(m[2]), Number(m[1]))
  }
  if (SERIAL.test(value)) {
    const serial = Number(value)
    if (serial >= 36526 && serial <= 80000)
      return new Date(EXCEL_EPOCH + Math.floor(serial) * 86400000).toISOString().slice(0, 10)
  }
  return null
}

/** A quantity or amount: a thousands comma, a decimal point or comma, a minus or brackets for a refund; else null. */
export function parseSalesNumber(text: string): number | null {
  let value = String(text ?? '')
    .replace(/[\s₪$€ ]/g, '')
    .replace(/^\((.*)\)$/, '-$1')
  if (!value) return null
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replace(/,/g, '')
  else if (/^-?\d+,\d{1,2}$/.test(value)) value = value.replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(value)) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

const cell = (row: string[], index: number): string => (index >= 0 ? String(row[index] ?? '').trim() : '')

/** One line per non-empty file row, with what is wrong with it (a line with a reason is left out of the save). */
export function buildSalesLines(rows: string[][], mapping: SalesMapping, today: string): SalesLine[] {
  const lines: SalesLine[] = []
  rows.forEach((row, i) => {
    if (row.every((c) => String(c ?? '').trim() === '')) return
    const name = cell(row, mapping.item).replace(/\s+/g, ' ')
    const date = parseSalesDate(cell(row, mapping.date))
    const qty = parseSalesNumber(cell(row, mapping.qty))
    const amount = mapping.amount >= 0 ? parseSalesNumber(cell(row, mapping.amount)) : null
    const reasons: SalesLineReason[] = []
    if (!name) reasons.push('empty_name')
    if (!date) reasons.push('bad_date')
    else if (date > today) reasons.push('future_date')
    else if (date < SALES_MIN_DATE) reasons.push('old_date')
    if (qty === null) reasons.push('bad_quantity')
    lines.push({ row: i + 1, name, key: nameKeyOf(name), date, qty, amount, reasons })
  })
  return lines
}

export interface AppliedLinks {
  linked: LinkedLine[]
  /** Lines of names linked to "skip". */
  skippedLines: number
  unlinked: UnlinkedName[]
}

/**
 * Splits the good lines by what their name is linked to: a dish (units times the portion factor), "skip", or nothing yet.
 * A link to a dish that is not in `dishIds` counts as no link.
 */
export function applyLinks(
  lines: SalesLine[],
  links: Iterable<StoredAlias>,
  dishIds: ReadonlySet<string>
): AppliedLinks {
  const byKey = new Map<string, StoredAlias>()
  for (const link of links) byKey.set(link.nameKey, link)
  const linked: LinkedLine[] = []
  const unlinked = new Map<string, UnlinkedName>()
  let skippedLines = 0
  for (const line of lines) {
    if (line.reasons.length || line.date === null || line.qty === null) continue
    const link = byKey.get(line.key)
    if (link?.action === 'skip') {
      skippedLines += 1
      continue
    }
    if (link?.action === 'dish' && link.menuDishId && dishIds.has(link.menuDishId)) {
      linked.push({ date: line.date, menuDishId: link.menuDishId, units: line.qty * link.factor, amount: line.amount })
      continue
    }
    const entry = unlinked.get(line.key) ?? { key: line.key, name: line.name, lines: 0, units: 0 }
    entry.lines += 1
    entry.units = round2(entry.units + line.qty)
    unlinked.set(line.key, entry)
  }
  return {
    linked,
    skippedLines,
    unlinked: [...unlinked.values()].sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name, 'he'))
  }
}

/**
 * Sums the linked lines per date and dish (2 decimals); a total below 0 becomes 0 and is listed in `floored`.
 * `withoutVat` is given when the amounts include VAT: it takes it off each sum.
 */
export function buildDays(linked: LinkedLine[], withoutVat?: (sum: number) => number): SalesDay[] {
  const days = new Map<string, Map<string, { sold: number; amount: number; hasAmount: boolean }>>()
  for (const line of linked) {
    const dishes = days.get(line.date) ?? new Map()
    const sum = dishes.get(line.menuDishId) ?? { sold: 0, amount: 0, hasAmount: false }
    sum.sold += line.units
    if (line.amount !== null) {
      sum.amount += line.amount
      sum.hasAmount = true
    }
    dishes.set(line.menuDishId, sum)
    days.set(line.date, dishes)
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dishes]) => {
      const floored: string[] = []
      const rows: SalesDayRow[] = [...dishes.entries()].map(([menuDishId, sum]) => {
        const sold = round2(sum.sold)
        if (sold < 0) floored.push(menuDishId)
        return {
          menuDishId,
          sold: Math.max(0, sold),
          ...(sum.hasAmount ? { netSales: Math.max(0, round2(withoutVat ? withoutVat(sum.amount) : sum.amount)) } : {})
        }
      })
      return { date, rows, floored }
    })
}

/** The days in groups of at most `size`, in order. */
export function splitIntoBatches<T>(days: T[], size: number = SALES_BATCH_DAYS): T[][] {
  const batches: T[][] = []
  for (let i = 0; i < days.length; i += size) batches.push(days.slice(i, i + size))
  return batches
}

/** The factor as a valid portion factor (0.01–20, 2 decimals), or null. */
export function cleanFactor(value: unknown): number | null {
  const n = typeof value === 'number' ? value : parseSalesNumber(String(value ?? ''))
  if (n === null || !Number.isFinite(n) || n < FACTOR_MIN || n > FACTOR_MAX) return null
  return round2(n)
}
