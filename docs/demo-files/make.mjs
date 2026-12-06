// Plan 876: makes the demo files for the import page. Run: node docs/demo-files/make.mjs  (the output is committed).
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

const dir = dirname(fileURLToPath(import.meta.url))
const BOM = '﻿'
const csv = (rows, sep = ',') =>
  rows.map(row => row.map(cell => (/[",;\n]/.test(String(cell)) ? `"${String(cell).replace(/"/g, '""')}"` : String(cell))).join(sep)).join('\r\n') + '\r\n'

/** Windows-1255: ASCII as is, the Hebrew letters U+05D0..U+05EA at 0xE0..0xFA. */
function windows1255(text) {
  const bytes = []
  for (const ch of text) {
    const code = ch.codePointAt(0)
    if (code < 0x80) bytes.push(code)
    else if (code >= 0x05d0 && code <= 0x05ea) bytes.push(code - 0x05d0 + 0xe0)
    else throw new Error(`no windows-1255 byte for ${ch}`)
  }
  return Buffer.from(bytes)
}

// 4 rows match the demo products (update / same price), 2 have no unit.
const header = ['שם', 'יחידה', 'קטגוריה', 'ספק', 'מחיר ליחידה', 'יחידת מארז', 'כמות במארז']
const priceRows = [
  ['בצל יבש', 'kg', 'ירקות', 'ירקות השדה', '3.5', '', ''], // same price
  ['עגבנייה', 'kg', 'ירקות', 'ירקות השדה', '6.8', '', ''], // price rises
  ['חזה עוף', 'kg', 'בשר', 'בשר ועוף הגליל', '34', '', ''], // price drops
  ['קמח לבן', 'kg', 'יבשים', 'מחסן יבש', '4.8', 'שק', '25'], // same price
  ['פטל קפוא', 'kg', 'קפואים', 'מחסן יבש', '42', '', ''],
  ['שמן חמניות', 'liter', 'יבשים', 'תבלינים ושמנים', '10.5', 'פח', '5'],
  ['חמאה', 'kg', 'מוצרי חלב', 'מחסן יבש', '38', '', ''],
  ['שמנת מתוקה', 'liter', 'מוצרי חלב', 'מחסן יבש', '19', '', ''],
  ['בטטה', 'kg', 'ירקות', 'ירקות השדה', '7.2', '', ''],
  ['פירורי לחם', 'kg', 'יבשים', 'מחסן יבש', '9', '', ''],
  ['מארז אריזות הגשה', '', 'אריזות', 'מחסן יבש', '55', '', ''], // no unit
  ['שקיות ניילון', '', 'אריזות', 'מחסן יבש', '12', '', ''] // no unit
]
writeFileSync(join(dir, 'price-list-hebrew.csv'), BOM + csv([header, ...priceRows]))

// A different order, English-ish headers, the price is per pack.
const workbook = new ExcelJS.Workbook()
const sheet = workbook.addWorksheet('Prices')
sheet.addRow(['Vendor', 'Item', 'Pack', 'Pack Qty', 'Price', 'Unit'])
sheet.addRows([
  ['מחסן יבש', 'אורז בסמטי', 'שק', 25, 262.5, 'kg'],
  ['מחסן יבש', 'סוכר', 'שק', 25, 130, 'kg'],
  ['תבלינים ושמנים', 'שמן קנולה', 'פח', 18, 162, 'liter'],
  ['ירקות השדה', 'לימון', 'ארגז', 10, 80, 'kg'],
  ['ירקות השדה', 'כרוב סגול', 'ארגז', 12, 54, 'kg']
])
await workbook.xlsx.writeFile(join(dir, 'price-list-other-columns.xlsx'))

// ';' separator and windows-1255 encoding (an old Hebrew Excel export); a comma decimal.
const oldRows = [
  ['שם', 'יחידה', 'מחיר'],
  ['דבש', 'kg', '28,5'],
  ['קורנפלקס', 'kg', '16'],
  ['עדשים', 'kg', '8,2'],
  ['בצל יבש', 'kg', '3,6']
]
writeFileSync(join(dir, 'price-list-windows1255.csv'), windows1255(csv(oldRows, ';')))

const supplierHeader = ['שם', 'איש קשר', 'טלפון', 'ח.פ', 'מינימום הזמנה', 'ימי אספקה']
writeFileSync(join(dir, 'suppliers-a.csv'), BOM + csv([
  supplierHeader,
  ['מאפיית הכפר', 'שולמית דגן', '04-6000101', '513100001', '150', '1'],
  ['דגי הים התיכון', 'אורי נחום', '04-6000102', '513100002', '600', '2'],
  ['חוות הגבינות', 'מיכל סער', '04-6000103', '513100003', '300', '3']
]))
writeFileSync(join(dir, 'suppliers-b.csv'), BOM + csv([
  supplierHeader,
  ['ירקות השדה', 'יוסי כהן', '050-0000001', '', '300', '1'], // exists in the demo data: skipped
  ['משק הפירות', 'גדי אילן', '04-6000104', '513100004', '200', '2'],
  ['בית התבלינים', 'רחל אורן', '04-6000105', '513100005', '100', '4']
]))

const clientHeader = ['שם', 'טלפון', 'אימייל', 'חברה', 'הערות']
writeFileSync(join(dir, 'clients-a.csv'), BOM + csv([
  clientHeader,
  ['נועה פרידמן', '054-7000101', 'noa@example.com', '', 'אירוע משפחתי'],
  ['עומר שלום', '054-7000102', '', 'שלום הנדסה', ''],
  ['תמר גל', '054-7000103', 'tamar@example.com', '', '']
]))
writeFileSync(join(dir, 'clients-b.csv'), BOM + csv([
  clientHeader,
  ['איתי רובין', '054-7000104', '', '', ''],
  ['שירה מזור', '054-7000105', 'shira@example.com', '', ''],
  ['איתי רובין (שוב)', '054-7000104', '', '', 'אותו טלפון — כפילות'],
  ['לקוח בלי טלפון', '', 'nophone@example.com', '', 'שורה עם שגיאה']
]))
console.log('demo files written to', dir)
