// Plan 876: the files in docs/demo-files/ parse with the import page's own rules (src/app/core/utils/import-file.util.ts).
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it, before } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const files = join(root, 'docs', 'demo-files')
const require = createRequire(import.meta.url)

/** The util is TypeScript: transpile it (and the csv util it imports) into a temp folder and load that. */
let util
before(async () => {
  const ts = require('typescript')
  const out = mkdtempSync(join(tmpdir(), 'demo-files-'))
  const utils = join(root, 'src', 'app', 'core', 'utils')
  const sources = [
    ['csv.util', join(utils, 'csv.util.ts')],
    ['import-file.util', join(utils, 'import-file.util.ts')],
    ['price-unit', join(root, 'shared', 'schemas', 'units', 'price-unit.ts')]
  ]
  for (const [name, path] of sources) {
    const source = readFileSync(path, 'utf8')
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText
    writeFileSync(join(out, `${name}.mjs`), js
      .replace(/from '\.\/csv\.util'/g, "from './csv.util.mjs'")
      .replace(/from '@schemas\/units\/price-unit'/g, "from './price-unit.mjs'"))
  }
  util = await import(pathToFileURL(join(out, 'import-file.util.mjs')).href)
})

const bytes = name => readFileSync(join(files, name))
const text = name => {
  const buf = bytes(name)
  return util.decodeCsv(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
}

function table(name) {
  const [header, ...rows] = util.parseCsv(text(name))
  return { header, rows }
}

describe('demo files', () => {
  it('every file the README names exists', () => {
    const names = readdirSync(files)
    const readme = readFileSync(join(files, 'README.md'), 'utf8')
    for (const name of names.filter(n => /\.(csv|xlsx)$/.test(n))) assert.ok(readme.includes(`\`${name}\``), `${name} is not in the README`)
    assert.equal(names.filter(n => /\.(csv|xlsx)$/.test(n)).length, 10)
  })

  it('price-list-hebrew.csv: name + price found, 12 rows, 2 with no unit', () => {
    const { header, rows } = table('price-list-hebrew.csv')
    const guess = util.guessColumns('products', header)
    assert.ok(guess.includes('name') && guess.includes('price') && guess.includes('supplier'))
    const cleaned = util.cleanProductRows(rows, guess, { pricePerPack: false })
    assert.equal(cleaned.length, 12)
    assert.equal(cleaned.filter(r => r.reasons.includes('unit_unknown')).length, 2)
    assert.equal(cleaned.filter(r => r.price === null).length, 0)
  })

  it('price-list-windows1255.csv: decodes to Hebrew, ; separator, name + price found', () => {
    assert.ok(bytes('price-list-windows1255.csv').includes(0xe9), 'not windows-1255 bytes')
    const { header, rows } = table('price-list-windows1255.csv')
    assert.deepEqual(header, ['שם', 'יחידה', 'מחיר'])
    assert.equal(rows.length, 4)
    const cleaned = util.cleanProductRows(rows, util.guessColumns('products', header), { pricePerPack: false })
    assert.deepEqual(cleaned.map(r => r.name), ['דבש', 'קורנפלקס', 'עדשים', 'בצל יבש'])
    assert.equal(cleaned[0].price, 28.5)
  })

  it('price-list-other-columns.xlsx: other header order, name + price + pack found', async () => {
    const ExcelJS = require('exceljs')
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(join(files, 'price-list-other-columns.xlsx'))
    const sheet = workbook.worksheets[0]
    const rows = []
    sheet.eachRow(row => rows.push(row.values.slice(1).map(v => String(v ?? '').trim())))
    const [header, ...data] = rows
    assert.deepEqual(header, ['Vendor', 'Item', 'Pack', 'Pack Qty', 'Price', 'Unit'])
    const guess = util.guessColumns('products', header)
    assert.deepEqual(guess, ['supplier', 'name', 'packUnit', 'packQty', 'price', 'unit'])
    const cleaned = util.cleanProductRows(data, guess, { pricePerPack: true })
    assert.equal(cleaned.length, 5)
    assert.equal(cleaned[0].price, 10.5)
  })

  it('suppliers-a / suppliers-b: name + phone found; 3 and 3 rows with no blocking reason', () => {
    for (const name of ['suppliers-a.csv', 'suppliers-b.csv']) {
      const { header, rows } = table(name)
      const guess = util.guessColumns('suppliers', header)
      assert.ok(guess.includes('name') && guess.includes('phone'))
      const cleaned = util.cleanSupplierRows(rows, guess)
      assert.equal(cleaned.length, 3)
      assert.ok(cleaned.every(util.isSendable))
    }
    assert.ok(table('suppliers-b.csv').rows.some(r => r[0] === 'ירקות השדה'))
  })

  it('clients-a / clients-b: 3 sendable; 2 of 4 sendable (a repeated phone, a missing phone)', () => {
    const a = table('clients-a.csv')
    const guessA = util.guessColumns('clients', a.header)
    assert.ok(guessA.includes('name') && guessA.includes('phone'))
    assert.equal(util.cleanClientRows(a.rows, guessA).filter(util.isSendable).length, 3)
    const b = table('clients-b.csv')
    const cleaned = util.cleanClientRows(b.rows, util.guessColumns('clients', b.header))
    assert.equal(cleaned.length, 4)
    assert.equal(cleaned.filter(util.isSendable).length, 2)
    assert.ok(cleaned[2].reasons.includes('duplicate'))
    assert.ok(cleaned[3].reasons.includes('bad_phone'))
  })
})
