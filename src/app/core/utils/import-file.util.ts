/**
 * Plan 849: read a customer's CSV or Excel file in the browser, guess what each column is, clean the rows, and build the
 * matching export. Pure functions only (the Excel reader loads `exceljs` on demand); nothing here talks to the server.
 */
import type { CellValue } from 'exceljs'

import { priceInProductUnit } from '@schemas/units/price-unit'

import { toCsv } from './csv.util'

export type ImportKind = 'products' | 'suppliers' | 'clients'

export const MAX_FILE_BYTES = 2 * 1024 * 1024
export const MAX_FILE_ROWS = 5000
export const BATCH_SIZE = 200

const BASE_UNITS = ['gram', 'ml', 'kg', 'liter', 'unit']

/** Same words as the server's `HEBREW_UNIT_MAP` (server/utils/price-list-import.js). */
const UNIT_MAP: Readonly<Record<string, string>> = Object.freeze({
  'ק"ג': 'kg',
  קג: 'kg',
  קילו: 'kg',
  קילוגרם: 'kg',
  'ק״ג': 'kg',
  גרם: 'gram',
  "ג'": 'gram',
  גר: 'gram',
  ליטר: 'liter',
  "ל'": 'liter',
  ל: 'liter',
  'מ"ל': 'ml',
  מל: 'ml',
  'מ״ל': 'ml',
  מיליליטר: 'ml',
  "יח'": 'unit',
  יח: 'unit',
  יחידה: 'unit',
  יחידות: 'unit',
  'יח׳': 'unit',
  gram: 'gram',
  ml: 'ml',
  kg: 'kg',
  liter: 'liter',
  unit: 'unit'
})

/** A unit word as written (a leading "ל" as in «לק"ג» is dropped) to a base unit, or null when unknown. */
export function toBaseUnit(raw: string): string | null {
  const word = raw
    .trim()
    .replace(/^ל(?=ק"ג|ק״ג|קג|קילו|גרם|ליטר|מ"ל|מ״ל)/, '')
    .replace(/\s+/g, ' ')
  return UNIT_MAP[word] ?? UNIT_MAP[word.toLowerCase()] ?? null
}

/** Same rule as the server's `normalizeProductName`. */
export function normalizeName(value: string): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

// ───────────────────────── reading ─────────────────────────

export type ImportFileErrorCode = 'too_big' | 'bad_type' | 'unreadable'

export class ImportFileError extends Error {
  constructor(readonly code: ImportFileErrorCode) {
    super(code)
  }
}

export interface ImportTable {
  header: string[]
  rows: string[][]
}

const FORMULA_QUOTE = /^'(?=[=+\-@])/

/** One cell as plain text: trimmed, with the leading `'` the app's own export puts before a formula character removed. */
function tidyCell(raw: string): string {
  return raw.trim().replace(FORMULA_QUOTE, '')
}

/** The separator that appears most often outside quotes in the first line. */
function guessSeparator(text: string): string {
  let inQuotes = false
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 }
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break
    else if (!inQuotes && ch in counts) counts[ch] += 1
  }
  return [',', ';', '\t'].reduce((best, sep) => (counts[sep] > counts[best] ? sep : best), ',')
}

/** CSV text to cell rows (RFC 4180 quotes; separator guessed; a BOM and empty lines are dropped). */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '')
  const sep = guessSeparator(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const endCell = (): void => {
    row.push(tidyCell(cell))
    cell = ''
  }
  const endRow = (): void => {
    endCell()
    if (row.some((c) => c !== '')) rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else inQuotes = false
      } else cell += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === sep) endCell()
    else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1
      endRow()
    } else if (ch === '\n') endRow()
    else cell += ch
  }
  if (cell !== '' || row.length) endRow()
  return rows
}

/** UTF-8 first; when the text holds the replacement character, Windows-1255 (old Hebrew Excel files). */
export function decodeCsv(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer)
  if (!utf8.includes('�')) return utf8
  try {
    return new TextDecoder('windows-1255').decode(buffer)
  } catch {
    return utf8
  }
}

function cellText(value: CellValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  const obj = value as unknown as Record<string, unknown>
  if (Array.isArray(obj['richText'])) return (obj['richText'] as { text: string }[]).map((part) => part.text).join('')
  if ('result' in obj) return cellText(obj['result'] as CellValue)
  if (typeof obj['text'] === 'string') return obj['text']
  return ''
}

async function readBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

async function readXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const ExcelJS = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  const sheet = workbook.worksheets[0]
  if (!sheet) return []
  const rows: string[][] = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = (row.values as CellValue[]).slice(1)
    const cells = Array.from({ length: values.length }, (_, i) => tidyCell(cellText(values[i])))
    if (cells.some((c) => c !== '')) rows.push(cells)
  })
  return rows
}

/** Checks size, type and row count, then reads the first sheet (Excel) or the whole text (CSV). */
export async function readImportFile(file: File): Promise<ImportTable> {
  const name = file.name.toLowerCase()
  const isXlsx = name.endsWith('.xlsx')
  const isText = /\.(csv|txt|tsv)$/.test(name)
  if (!isXlsx && !isText) throw new ImportFileError('bad_type')
  if (file.size > MAX_FILE_BYTES) throw new ImportFileError('too_big')
  let table: string[][]
  try {
    const buffer = await readBuffer(file)
    table = isXlsx ? await readXlsx(buffer) : parseCsv(decodeCsv(buffer))
  } catch {
    throw new ImportFileError('unreadable')
  }
  if (table.length - 1 > MAX_FILE_ROWS) throw new ImportFileError('too_big')
  const [header = [], ...rows] = table
  return { header, rows }
}

// ───────────────────────── column guess ─────────────────────────

export interface FieldDef {
  key: string
  /** Dictionary key of the dropdown label. */
  labelKey: string
  /** Header words (compared lower case, without punctuation). */
  words: string[]
}

const PRODUCT_FIELDS: FieldDef[] = [
  {
    key: 'name',
    labelKey: 'file_import_field_name',
    words: ['שם', 'שם מוצר', 'מוצר', 'פריט', 'שם פריט', 'תיאור', 'name', 'product', 'item', 'product name']
  },
  {
    key: 'unit',
    labelKey: 'file_import_field_unit',
    words: ['יחידה', 'יחידת מידה', 'יחידת בסיס', 'יח', 'unit', 'uom', 'base unit']
  },
  {
    key: 'price',
    labelKey: 'file_import_field_price',
    words: ['מחיר', 'מחיר ליחידה', 'מחיר יחידה', 'עלות', 'price', 'unit price', 'cost']
  },
  {
    key: 'category',
    labelKey: 'file_import_field_category',
    words: ['קטגוריה', 'קבוצה', 'מחלקה', 'category', 'group']
  },
  {
    key: 'packUnit',
    labelKey: 'file_import_field_pack_unit',
    words: ['יחידת מארז', 'מארז', 'אריזה', 'pack unit', 'pack', 'package']
  },
  {
    key: 'packQty',
    labelKey: 'file_import_field_pack_qty',
    words: ['כמות במארז', 'כמות באריזה', 'כמות מארז', 'pack quantity', 'pack qty', 'pack size']
  },
  { key: 'supplier', labelKey: 'file_import_field_supplier', words: ['ספק', 'שם ספק', 'supplier', 'vendor'] }
]

const SUPPLIER_FIELDS: FieldDef[] = [
  {
    key: 'name',
    labelKey: 'file_import_field_name',
    words: ['שם', 'שם ספק', 'ספק', 'name', 'supplier', 'supplier name', 'vendor']
  },
  {
    key: 'contactPerson',
    labelKey: 'file_import_field_contact',
    words: ['איש קשר', 'שם איש קשר', 'contact', 'contact person']
  },
  { key: 'phone', labelKey: 'file_import_field_phone', words: ['טלפון', 'נייד', 'פלאפון', 'phone', 'mobile', 'tel'] },
  {
    key: 'taxId',
    labelKey: 'file_import_field_tax_id',
    words: ['ח פ', 'עוסק', 'מספר עוסק', 'ח.פ', 'ע.מ', 'מספר חברה', 'tax id', 'vat id', 'company id']
  },
  {
    key: 'minOrderMov',
    labelKey: 'file_import_field_min_order',
    words: ['מינימום הזמנה', 'הזמנה מינימלית', 'מינימום', 'minimum order', 'min order', 'mov']
  },
  {
    key: 'leadTimeDays',
    labelKey: 'file_import_field_lead_days',
    words: ['ימי אספקה', 'זמן אספקה', 'ימים לאספקה', 'lead days', 'lead time', 'lead time days']
  }
]

const CLIENT_FIELDS: FieldDef[] = [
  {
    key: 'name',
    labelKey: 'file_import_field_name',
    words: ['שם', 'שם לקוח', 'לקוח', 'name', 'client', 'client name', 'customer']
  },
  { key: 'phone', labelKey: 'file_import_field_phone', words: ['טלפון', 'נייד', 'פלאפון', 'phone', 'mobile', 'tel'] },
  {
    key: 'email',
    labelKey: 'file_import_field_email',
    words: ['אימייל', 'מייל', 'דואר אלקטרוני', 'email', 'e-mail', 'mail']
  },
  {
    key: 'companyName',
    labelKey: 'file_import_field_company',
    words: ['חברה', 'שם חברה', 'עסק', 'company', 'company name']
  },
  { key: 'notes', labelKey: 'file_import_field_notes', words: ['הערות', 'הערה', 'notes', 'note', 'comments'] }
]

export const FIELDS_BY_KIND: Readonly<Record<ImportKind, FieldDef[]>> = {
  products: PRODUCT_FIELDS,
  suppliers: SUPPLIER_FIELDS,
  clients: CLIENT_FIELDS
}

const simplify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/["'`״׳.:()_\-/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Words that say what is not in the sum, or is, right before the thing itself (VAT, a discount, a tip...). */
const NOT_IN =
  '[ושה]?(?:(?:לא|אינו|אינה|אינם) (?:כולל|כוללת|כוללים|כלול)|ללא|בלי|לפני|פחות|בניכוי)' +
  '|(?:not|no|does not) incl\\w*|excl\\w*|without|w o|net of|before|less|minus|ex|no|pre'
const IN = '[ושה]?(?:כולל|כוללת|כוללים|לרבות|עם|אחרי|לאחר|בתוספת)|incl\\w*|inc|with|after|plus'
/** Small words that may stand between: "כולל 18% מע"מ", "before the discount". */
const BETWEEN = '(?:(?:\\d+|כל|the|of|all|any) )*'
const VAT_WORD = '(?:ה|מ|מה)?מעמ|vat'
const NOT_IN_VAT = new RegExp(`(?:^| )(?:${NOT_IN}|נטו|פטור) ${BETWEEN}(?:${VAT_WORD})(?= |$)`, 'u')
const IN_VAT = new RegExp(`(?:^| )(?:${IN}) ${BETWEEN}(?:${VAT_WORD})(?= |$)`, 'u')
const ALSO_VAT = new RegExp(`^(.*) (?:ו(?:${VAT_WORD})|and vat)(?= |$)`, 'u')
const QUALIFIER = new RegExp(`(?:^| )(?:(${NOT_IN})|(${IN}))(?= )`, 'gu')
const VAT_IS = /(?:^| )(?:מעמ|vat) (?:(לא כלול|not incl|excl)|(?:כלול|incl|inc(?= |$)))/u
const TOTAL_PLUS_VAT = new RegExp(`(?:^| )(?:סהכ|הכל|סכום|total|sum|amount) (?:\\+ |ו|and )(?:${VAT_WORD})(?= |$)`, 'u')
const HAS_VAT = new RegExp(`(?:^| )ו?(?:${VAT_WORD})(?= |$)`, 'u')
/** "ללא טיפ ושירות" is one part; "לפני מע"מ ואחרי הנחה" is two. */
const NEW_PART = `(?!(?:${NOT_IN}|${IN}) )`
const QUALIFIED = new RegExp(
  `(^| )(?:${NOT_IN}|${IN}) ${BETWEEN}\\S+(?: ${NEW_PART}(?:ו|and ${NEW_PART})\\S+)*(?= |$)`,
  'gu'
)

/** A header as plain words: no quotes or dots, and any other sign but a plus is a space. */
function headerWords(header: string): string {
  return String(header ?? '')
    .toLowerCase()
    .replace(/["'`״׳.]/g, '')
    .replace(/\+/g, ' + ')
    .replace(/[^\p{L}\d+]+/gu, ' ')
    .trim()
}

/** What the column itself is: its words without the parts that say what is in it or not ("before discount", "ללא טיפ"). */
export function headerSubject(header: string): string {
  return headerWords(header).replace(QUALIFIED, ' ').trim()
}

/**
 * What a column header says of VAT: `with` / `without` it, `only` when the column is the VAT itself, '' when nothing.
 * Only words about the VAT count: "כולל מע"מ ללא טיפ" is with VAT.
 */
export function headerVat(header: string): 'with' | 'without' | 'only' | '' {
  const text = headerWords(header)
  if (!HAS_VAT.test(text)) return ''
  if (NOT_IN_VAT.test(text)) return 'without'
  if (IN_VAT.test(text)) return 'with'
  // "before discount and VAT": the last such word before the VAT speaks for both.
  const last = [...(ALSO_VAT.exec(text)?.[1] ?? '').matchAll(QUALIFIER)].pop()
  if (last) return last[1] ? 'without' : 'with'
  const said = VAT_IS.exec(text)
  if (said) return said[1] ? 'without' : 'with'
  return TOTAL_PLUS_VAT.test(text) ? 'with' : 'only'
}

export function isVatIncludedHeader(header: string): boolean {
  return headerVat(header) === 'with'
}

/** For each header cell the field it most likely is ('' = none). A field is given to one column only (the first). */
export function guessColumns(kind: ImportKind, header: string[]): string[] {
  const fields = FIELDS_BY_KIND[kind]
  const taken = new Set<string>()
  const simple = header.map(simplify)
  const guess = header.map(() => '')
  // Exact matches first (so "מחיר ליחידה" is the price, not a "unit" word), then a header that holds a field word.
  for (const exact of [true, false]) {
    simple.forEach((cell, i) => {
      if (guess[i] || !cell) return
      const field = fields.find(
        (f) =>
          !taken.has(f.key) &&
          f.words.some((w) => {
            const word = simplify(w)
            return exact ? cell === word : word.length > 2 && cell.includes(word)
          })
      )
      if (field) {
        guess[i] = field.key
        taken.add(field.key)
      }
    })
  }
  return guess
}

// ───────────────────────── cleaning ─────────────────────────

export type RowReason =
  | 'empty_name'
  | 'duplicate'
  | 'no_price'
  | 'unit_unknown'
  | 'unit_mismatch'
  | 'pack_qty_missing'
  | 'bad_phone'
  | 'bad_tax_id'

/** Reasons that stop a row from being sent at all. */
export const BLOCKING_REASONS: readonly RowReason[] = ['empty_name', 'duplicate', 'bad_phone']

export interface CleanBase {
  /** Index of the row in the file (0 = first data row). */
  index: number
  name: string
  reasons: RowReason[]
}

export interface CleanProduct extends CleanBase {
  baseUnit: string
  /** The unit cell as written in the file. */
  unitWord?: string
  price: number | null
  category: string | null
  purchaseUnit: string | null
  purchaseQty: number | null
  supplierName: string
}

export interface CleanSupplier extends CleanBase {
  contactPerson: string
  phone: string
  taxId: string
  minOrderMov: number
  leadTimeDays: number
}

export interface CleanClient extends CleanBase {
  phone: string
  email: string
  companyName: string
  notes: string
}

const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/

function valueOf(row: string[], mapping: string[], field: string): string {
  const i = mapping.indexOf(field)
  return i < 0 ? '' : (row[i] ?? '').trim()
}

/** A price or count from text: currency signs dropped, "12,5" read as 12.5; null when it is not a positive number. */
export function parseNumber(raw: string): number | null {
  let text = raw.replace(/[₪\s]|ש"ח|שח|nis|ils/gi, '')
  if (!text) return null
  if (text.includes(',') && text.includes('.')) text = text.replace(/,/g, '')
  else if (/^\d+,\d{1,2}$/.test(text)) text = text.replace(',', '.')
  else text = text.replace(/,/g, '')
  const n = Number(text)
  return Number.isFinite(n) && n >= 0 ? n : null
}

const round4 = (n: number): number => Math.round(n * 10000) / 10000

export interface ProductCleanOptions {
  /** The price column is the price of a whole pack, so it is divided by the pack quantity. */
  pricePerPack: boolean
  /** Plan 944: the unit of every row whose file gives no readable unit (a file with no unit column). */
  fileUnit?: string
  /** Plan 944: a unit the owner picked for one row (by row index); it wins over the file's own unit word. */
  rowUnits?: Readonly<Record<number, string>>
  /** Given when the price column includes VAT: the row's price without it. */
  withoutVat?: (price: number, name: string, category: string) => number
}

/** Plan 944: the price column is per pack when a pack quantity column is mapped and some row holds a number above 1. */
export function defaultPricePerPack(rows: string[][], mapping: string[]): boolean {
  if (!mapping.includes('packQty')) return false
  return rows.some((row) => {
    const n = parseNumber(valueOf(row, mapping, 'packQty'))
    return n !== null && n > 1
  })
}

/** The five base units a file row can take. */
export const PICKABLE_UNITS: readonly string[] = BASE_UNITS

export function cleanProductRows(rows: string[][], mapping: string[], options: ProductCleanOptions): CleanProduct[] {
  const hasPriceColumn = mapping.includes('price')
  const hasSupplierColumn = mapping.includes('supplier')
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const reasons: RowReason[] = []
    const name = valueOf(row, mapping, 'name').replace(/\s+/g, ' ')
    // A file with a supplier column (the app's own price-list download) holds a product once per supplier.
    const key = normalizeName(name)
    const seenKey = hasSupplierColumn ? `${key}|${normalizeName(valueOf(row, mapping, 'supplier'))}` : key
    if (!key) reasons.push('empty_name')
    else if (seen.has(seenKey)) reasons.push('duplicate')
    else seen.add(seenKey)

    const unitWord = valueOf(row, mapping, 'unit')
    const picked = options.rowUnits?.[index]
    const parsedUnit =
      (picked && BASE_UNITS.includes(picked) ? picked : null) ??
      (unitWord ? toBaseUnit(unitWord) : null) ??
      (options.fileUnit && BASE_UNITS.includes(options.fileUnit) ? options.fileUnit : null)
    if (!parsedUnit) reasons.push('unit_unknown')
    const baseUnit = parsedUnit && BASE_UNITS.includes(parsedUnit) ? parsedUnit : 'unit'

    const packQty = parseNumber(valueOf(row, mapping, 'packQty'))
    const purchaseQty = packQty !== null && packQty > 0 ? packQty : null
    const purchaseUnit = valueOf(row, mapping, 'packUnit') || null

    let price = parseNumber(valueOf(row, mapping, 'price'))
    if (price !== null && price <= 0) price = null
    if (price !== null && options.withoutVat)
      price = round4(options.withoutVat(price, name, valueOf(row, mapping, 'category')))
    if (price !== null && options.pricePerPack) {
      if (purchaseQty === null) {
        price = null
        reasons.push('pack_qty_missing')
      } else price = round4(price / purchaseQty)
    }
    if (price === null && hasPriceColumn && !reasons.includes('pack_qty_missing')) reasons.push('no_price')

    return {
      index,
      name,
      reasons,
      baseUnit,
      unitWord,
      price,
      category: valueOf(row, mapping, 'category') || null,
      purchaseUnit,
      purchaseQty,
      supplierName: valueOf(row, mapping, 'supplier').replace(/\s+/g, ' ')
    }
  })
}

/** Rows grouped by supplier name (case and extra spaces ignored); rows with no supplier name go under the key ''. */
export function groupBySupplier<T extends { supplierName: string }>(
  rows: T[]
): Map<string, { name: string; rows: T[] }> {
  const groups = new Map<string, { name: string; rows: T[] }>()
  for (const row of rows) {
    const key = normalizeName(row.supplierName)
    const group = groups.get(key)
    if (group) group.rows.push(row)
    else groups.set(key, { name: row.supplierName, rows: [row] })
  }
  return groups
}

export function cleanSupplierRows(rows: string[][], mapping: string[]): CleanSupplier[] {
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const reasons: RowReason[] = []
    const name = valueOf(row, mapping, 'name').replace(/\s+/g, ' ')
    const key = normalizeName(name)
    if (!key) reasons.push('empty_name')
    else if (seen.has(key)) reasons.push('duplicate')
    else seen.add(key)
    const taxId = valueOf(row, mapping, 'taxId').replace(/[\s-]/g, '')
    if (taxId && !/^\d{9}$/.test(taxId)) reasons.push('bad_tax_id')
    return {
      index,
      name,
      reasons,
      contactPerson: valueOf(row, mapping, 'contactPerson'),
      phone: valueOf(row, mapping, 'phone'),
      taxId,
      minOrderMov: parseNumber(valueOf(row, mapping, 'minOrderMov')) ?? 0,
      leadTimeDays: parseNumber(valueOf(row, mapping, 'leadTimeDays')) ?? 0
    }
  })
}

export function cleanClientRows(rows: string[][], mapping: string[]): CleanClient[] {
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const reasons: RowReason[] = []
    const name = valueOf(row, mapping, 'name').replace(/\s+/g, ' ')
    if (!normalizeName(name)) reasons.push('empty_name')
    const phone = valueOf(row, mapping, 'phone')
    if (!PHONE_PATTERN.test(phone)) reasons.push('bad_phone')
    else {
      const digits = phone.replace(/\D/g, '').slice(-9)
      if (seen.has(digits)) reasons.push('duplicate')
      else seen.add(digits)
    }
    return {
      index,
      name,
      reasons,
      phone,
      email: valueOf(row, mapping, 'email'),
      companyName: valueOf(row, mapping, 'companyName'),
      notes: valueOf(row, mapping, 'notes')
    }
  })
}

export type ProductRowStatus = 'new' | 'update' | 'same' | 'problem'

/** The part of a stored product the classification reads. */
export interface MatchedProduct {
  baseUnit: string
  sources?: { supplierId: string; price: number }[]
}

/**
 * What a save does to one cleaned product row. The preview and the save both use this, so the counts agree (plan 877).
 * A row with any reason needs review and is never saved; a matched row in another unit family (the server's
 * `unit_mismatch`) needs review too. `price === null` on a matched product changes nothing.
 */
export function classifyProductRow(
  row: CleanProduct,
  match: MatchedProduct | undefined,
  supplierId: string | null
): { status: ProductRowStatus; reasons: RowReason[]; productUnit?: string } {
  // A matched product with no price in the file (a product with no supplier in the price list download) changes nothing.
  const reasons = match ? row.reasons.filter((r) => r !== 'no_price') : row.reasons
  const current = match?.sources?.find((s) => s.supplierId === (supplierId ?? ''))
  // Plan 878: the download writes the stored unit as it is, a pack or other unit too. A row that carries that same
  // unit and the same price (or none) changes nothing, whatever the unit is.
  if (
    match &&
    reasons.every((r) => r === 'unit_unknown') &&
    row.unitWord !== undefined &&
    row.unitWord === (match.baseUnit ?? '').trim() &&
    (row.price === null || current?.price === row.price)
  ) {
    return { status: 'same', reasons: [] }
  }
  if (reasons.length) return { status: 'problem', reasons }
  if (!match) return { status: 'new', reasons: [] }
  if (row.price === null) return { status: 'same', reasons: [] }
  const converted = priceInProductUnit(row.price, row.baseUnit, match.baseUnit)
  if (converted === null) return { status: 'problem', reasons: ['unit_mismatch'], productUnit: match.baseUnit }
  return { status: current && current.price === converted ? 'same' : 'update', reasons: [] }
}

/** What the save result line reads for a classified file: rows that are not sent count as skipped. */
export function expectedSummary(statuses: ProductRowStatus[]): { created: number; updated: number; skipped: number } {
  const count = (s: ProductRowStatus): number => statuses.filter((x) => x === s).length
  return { created: count('new'), updated: count('update'), skipped: count('same') + count('problem') }
}

/** True when a cleaned row is sent on save (no blocking reason). */
export function isSendable(row: CleanBase): boolean {
  return !row.reasons.some((r) => BLOCKING_REASONS.includes(r))
}

// ───────────────────────── export ─────────────────────────

/** The headers of the export and the template: words the column guess knows, so a download imports straight back. */
const HEADERS = {
  name: 'שם',
  unit: 'יחידה',
  category: 'קטגוריה',
  supplier: 'ספק',
  price: 'מחיר ליחידה',
  packUnit: 'יחידת מארז',
  packQty: 'כמות במארז',
  contactPerson: 'איש קשר',
  phone: 'טלפון',
  taxId: 'ח.פ',
  minOrderMov: 'מינימום הזמנה',
  leadTimeDays: 'ימי אספקה',
  email: 'אימייל',
  companyName: 'חברה',
  notes: 'הערות'
}

export interface ExportProduct {
  nameHebrew: string
  baseUnit: string
  categories?: string[]
  sources?: { supplierId: string; price: number; packSize?: number; packUnit?: string }[]
  purchaseOptions?: { unitSymbol: string; conversionRate: number }[]
}

export interface ExportSupplier {
  _id: string
  nameHebrew: string
  contactPerson?: string
  phone?: string
  taxId?: string
  minOrderMov?: number
  leadTimeDays?: number
}

interface PriceLine {
  name: string
  unit: string
  category: string
  supplier: string
  price: number | ''
  packUnit: string
  packQty: number | ''
}

/** One row per product at one supplier; a product with no supplier is one row with an empty supplier and price. */
export function priceListCsv(products: ExportProduct[], suppliers: ExportSupplier[]): string {
  const names = new Map(suppliers.map((s) => [s._id, s.nameHebrew]))
  const lines: PriceLine[] = []
  for (const p of products) {
    const option = p.purchaseOptions?.[0]
    const base = { name: p.nameHebrew, unit: p.baseUnit, category: p.categories?.[0] ?? '' }
    const sources = p.sources ?? []
    if (!sources.length) {
      lines.push({
        ...base,
        supplier: '',
        price: '',
        packUnit: option?.unitSymbol ?? '',
        packQty: option?.conversionRate ?? ''
      })
      continue
    }
    // A second price at the same supplier name would re-import as a duplicate row; the first is the one compared.
    const written = new Set<string>()
    for (const s of sources) {
      const supplierKey = normalizeName(names.get(s.supplierId) ?? '')
      if (written.has(supplierKey)) continue
      written.add(supplierKey)
      lines.push({
        ...base,
        supplier: names.get(s.supplierId) ?? '',
        price: s.price,
        packUnit: s.packUnit ?? option?.unitSymbol ?? '',
        packQty: s.packSize ?? option?.conversionRate ?? ''
      })
    }
  }
  return toCsv<PriceLine>(
    [
      { header: HEADERS.name, value: (r) => r.name },
      { header: HEADERS.unit, value: (r) => r.unit },
      { header: HEADERS.category, value: (r) => r.category },
      { header: HEADERS.supplier, value: (r) => r.supplier },
      { header: HEADERS.price, value: (r) => r.price },
      { header: HEADERS.packUnit, value: (r) => r.packUnit },
      { header: HEADERS.packQty, value: (r) => r.packQty }
    ],
    lines
  )
}

export function suppliersCsv(suppliers: ExportSupplier[]): string {
  return toCsv<ExportSupplier>(
    [
      { header: HEADERS.name, value: (s) => s.nameHebrew },
      { header: HEADERS.contactPerson, value: (s) => s.contactPerson },
      { header: HEADERS.phone, value: (s) => s.phone },
      { header: HEADERS.taxId, value: (s) => s.taxId },
      { header: HEADERS.minOrderMov, value: (s) => s.minOrderMov },
      { header: HEADERS.leadTimeDays, value: (s) => s.leadTimeDays }
    ],
    suppliers
  )
}

const TEMPLATE_ROWS: Record<ImportKind, { header: string; example: string }[]> = {
  products: [
    { header: HEADERS.name, example: 'קמח' },
    { header: HEADERS.unit, example: 'kg' },
    { header: HEADERS.category, example: 'יבשים' },
    { header: HEADERS.supplier, example: 'ספק לדוגמה' },
    { header: HEADERS.price, example: '4.5' },
    { header: HEADERS.packUnit, example: 'שק' },
    { header: HEADERS.packQty, example: '25' }
  ],
  suppliers: [
    { header: HEADERS.name, example: 'ספק לדוגמה' },
    { header: HEADERS.contactPerson, example: 'דני' },
    { header: HEADERS.phone, example: '03-1234567' },
    { header: HEADERS.taxId, example: '123456789' },
    { header: HEADERS.minOrderMov, example: '200' },
    { header: HEADERS.leadTimeDays, example: '2' }
  ],
  clients: [
    { header: HEADERS.name, example: 'דנה כהן' },
    { header: HEADERS.phone, example: '052-1234567' },
    { header: HEADERS.email, example: 'dana@example.com' },
    { header: HEADERS.companyName, example: '' },
    { header: HEADERS.notes, example: '' }
  ]
}

/** An empty file with the headers of the kind and one example row. */
export function templateCsv(kind: ImportKind): string {
  const cols = TEMPLATE_ROWS[kind]
  return toCsv(
    cols.map((c, i) => ({ header: c.header, value: (row: number) => (row === 0 ? cols[i].example : '') })),
    [0]
  )
}
