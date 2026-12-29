import { toCsv } from './csv.util'
import {
  headerVat,
  classifyProductRow,
  cleanClientRows,
  cleanProductRows,
  cleanSupplierRows,
  decodeCsv,
  defaultPricePerPack,
  expectedSummary,
  groupBySupplier,
  guessColumns,
  ImportFileError,
  parseCsv,
  priceListCsv,
  readImportFile,
  suppliersCsv,
  templateCsv,
  toBaseUnit
} from './import-file.util'

const BOM = '﻿'

describe('parseCsv', () => {
  it('reads a BOM and a comma, a semicolon and a tab as separators', () => {
    expect(parseCsv(`${BOM}a,b\r\n1,2\r\n`)).toEqual([
      ['a', 'b'],
      ['1', '2']
    ])
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2']
    ])
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2']
    ])
  })

  it('keeps separators and line breaks inside quoted cells and ignores empty lines', () => {
    expect(parseCsv('a,b\n\n"x, y","line1\nline2"\n,\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'line1\nline2']
    ])
    expect(parseCsv('a,b\n"say ""hi""",2')).toEqual([
      ['a', 'b'],
      ['say "hi"', '2']
    ])
  })

  it('removes the leading quote the app export adds before a formula character, and only then', () => {
    expect(parseCsv("a,b\n'=SUM(1),'plain")).toEqual([
      ['a', 'b'],
      ['=SUM(1)', "'plain"]
    ])
  })
})

describe('decodeCsv', () => {
  it('falls back to Windows-1255 when the UTF-8 text has the replacement character', () => {
    // "שלום" in windows-1255
    const bytes = new Uint8Array([0xf9, 0xec, 0xe5, 0xed])
    expect(decodeCsv(bytes.buffer)).toBe('שלום')
    const utf8 = new TextEncoder().encode('שלום')
    expect(decodeCsv(utf8.buffer as ArrayBuffer)).toBe('שלום')
  })
})

describe('readImportFile', () => {
  it('refuses another type and a big file before reading', async () => {
    await expectAsync(readImportFile(new File(['x'], 'a.pdf'))).toBeRejectedWith(
      jasmine.objectContaining({ code: 'bad_type' })
    )
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'a.csv')
    await expectAsync(readImportFile(big)).toBeRejectedWith(jasmine.any(ImportFileError))
  })

  it('reads a CSV file into a header and rows', async () => {
    const table = await readImportFile(new File([`${BOM}שם,מחיר\nקמח,4.5\n`], 'a.csv'))
    expect(table).toEqual({ header: ['שם', 'מחיר'], rows: [['קמח', '4.5']] })
  })

  it('says unreadable for a broken xlsx', async () => {
    await expectAsync(readImportFile(new File(['not a zip'], 'a.xlsx'))).toBeRejectedWith(
      jasmine.objectContaining({ code: 'unreadable' })
    )
  })
})

describe('guessColumns', () => {
  it('guesses Hebrew and English product headers', () => {
    expect(guessColumns('products', ['שם', 'יחידה', 'מחיר ליחידה', 'קטגוריה', 'ספק', 'כמות במארז', 'x'])).toEqual([
      'name',
      'unit',
      'price',
      'category',
      'supplier',
      'packQty',
      ''
    ])
    expect(guessColumns('products', ['Product', 'Unit', 'Price', 'Supplier'])).toEqual([
      'name',
      'unit',
      'price',
      'supplier'
    ])
  })

  it('guesses supplier and client headers and gives each field to one column', () => {
    expect(guessColumns('suppliers', ['שם ספק', 'איש קשר', 'טלפון', 'ח.פ', 'מינימום הזמנה', 'ימי אספקה'])).toEqual([
      'name',
      'contactPerson',
      'phone',
      'taxId',
      'minOrderMov',
      'leadTimeDays'
    ])
    expect(guessColumns('clients', ['Name', 'Phone', 'Email', 'Company', 'Notes'])).toEqual([
      'name',
      'phone',
      'email',
      'companyName',
      'notes'
    ])
    expect(guessColumns('clients', ['שם', 'שם'])).toEqual(['name', ''])
  })
})

describe('toBaseUnit', () => {
  it('reads unit words with and without a leading ל', () => {
    expect(toBaseUnit('ק"ג')).toBe('kg')
    expect(toBaseUnit('לק"ג')).toBe('kg')
    expect(toBaseUnit('KG')).toBe('kg')
    expect(toBaseUnit('מ"ל')).toBe('ml')
    expect(toBaseUnit('כוס')).toBeNull()
  })
})

describe('cleanProductRows', () => {
  const mapping = ['name', 'unit', 'price', 'packQty', 'supplier']

  it('cleans names, units, prices and marks rows that need a look', () => {
    const rows = [
      ['קמח', 'לק"ג', '4,5 ₪', '', 'ספק א'],
      ['', 'kg', '3', '', ''],
      ['קמח', 'kg', '3', '', 'ספק א'],
      ['שמן', 'כוס', '', '', ''],
      ['סוכר', '', '2', '', '']
    ]
    const out = cleanProductRows(rows, mapping, { pricePerPack: false })
    expect(out[0]).toEqual(jasmine.objectContaining({ name: 'קמח', baseUnit: 'kg', price: 4.5, reasons: [] }))
    expect(out[1].reasons).toEqual(['empty_name'])
    expect(out[2].reasons).toEqual(['duplicate'])
    expect(out[3]).toEqual(
      jasmine.objectContaining({ baseUnit: 'unit', price: null, reasons: ['unit_unknown', 'no_price'] })
    )
    expect(out[4]).toEqual(jasmine.objectContaining({ baseUnit: 'unit', reasons: ['unit_unknown'] }))
  })

  it('divides a price per pack by the pack quantity; without a quantity it keeps the name and no price', () => {
    const out = cleanProductRows(
      [
        ['קמח', 'kg', '100', '25', ''],
        ['שמן', 'kg', '100', '', '']
      ],
      mapping,
      { pricePerPack: true }
    )
    expect(out[0].price).toBe(4)
    expect(out[1]).toEqual(jasmine.objectContaining({ name: 'שמן', price: null, reasons: ['pack_qty_missing'] }))
  })

  it('groups rows by supplier name without case and extra spaces', () => {
    const out = cleanProductRows(
      [
        ['a', 'kg', '1', '', 'Sup  A'],
        ['b', 'kg', '1', '', 'sup a'],
        ['c', 'kg', '1', '', '']
      ],
      mapping,
      {
        pricePerPack: false
      }
    )
    const groups = groupBySupplier(out)
    expect([...groups.keys()]).toEqual(['sup a', ''])
    expect(groups.get('sup a')?.rows.length).toBe(2)
  })
})

describe('cleanSupplierRows and cleanClientRows', () => {
  it('flags an empty or repeated name and a bad tax id', () => {
    const out = cleanSupplierRows(
      [
        ['ספק', '050', '123456789'],
        ['ספק', '', ''],
        ['', '', ''],
        ['אחר', '', '12']
      ],
      ['name', 'phone', 'taxId']
    )
    expect(out.map((r) => r.reasons)).toEqual([[], ['duplicate'], ['empty_name'], ['bad_tax_id']])
  })

  it('flags a bad phone and a repeated phone', () => {
    const out = cleanClientRows(
      [
        ['דנה', '052-123 4567'],
        ['דנה ב', '0521234567'],
        ['ללא', 'abc']
      ],
      ['name', 'phone']
    )
    expect(out.map((r) => r.reasons)).toEqual([[], ['duplicate'], ['bad_phone']])
    const dup = cleanClientRows(
      [
        ['א', '052-123 4567'],
        ['ב', '+972 52-123 4567']
      ],
      ['name', 'phone']
    )
    expect(dup[1].reasons).toEqual(['duplicate'])
  })
})

describe('export', () => {
  const suppliers = [{ _id: 's1', nameHebrew: 'ספק א', phone: '03-1', minOrderMov: 100, leadTimeDays: 2 }]
  const products = [
    { nameHebrew: 'קמח', baseUnit: 'kg', categories: ['יבשים'], sources: [{ supplierId: 's1', price: 4.5 }] },
    { nameHebrew: 'מלח', baseUnit: 'kg', sources: [] }
  ]

  it('writes one row per product at one supplier and a row with no supplier for a loose product', () => {
    const csv = priceListCsv(products, suppliers)
    expect(csv).toContain('שם,יחידה,קטגוריה,ספק,מחיר ליחידה,יחידת מארז,כמות במארז')
    expect(csv).toContain('קמח,kg,יבשים,ספק א,4.5,,')
    expect(csv).toContain('מלח,kg,,,,,')
  })

  it('round-trips: the export is read back with the right columns and the same values', () => {
    const table = parseCsv(priceListCsv(products, suppliers))
    const mapping = guessColumns('products', table[0])
    expect(mapping).toEqual(['name', 'unit', 'category', 'supplier', 'price', 'packUnit', 'packQty'])
    const rows = cleanProductRows(table.slice(1), mapping, { pricePerPack: false })
    expect(rows[0]).toEqual(
      jasmine.objectContaining({ name: 'קמח', baseUnit: 'kg', price: 4.5, supplierName: 'ספק א', reasons: [] })
    )
    const sup = parseCsv(suppliersCsv(suppliers))
    expect(guessColumns('suppliers', sup[0])).toEqual([
      'name',
      'contactPerson',
      'phone',
      'taxId',
      'minOrderMov',
      'leadTimeDays'
    ])
    expect(cleanSupplierRows(sup.slice(1), guessColumns('suppliers', sup[0]))[0]).toEqual(
      jasmine.objectContaining({ name: 'ספק א', minOrderMov: 100, leadTimeDays: 2 })
    )
  })

  it('a formula-looking name survives the export and the read', () => {
    const text = toCsv([{ header: 'שם', value: (r: string) => r }], ['=1+1'])
    expect(parseCsv(text)).toEqual([['שם'], ['=1+1']])
  })

  describe('plan 877: preview and save agree', () => {
    const mapping = guessColumns('products', ['שם', 'יחידה', 'ספק', 'מחיר ליחידה'])
    const stored = [
      {
        baseUnit: 'kg',
        sources: [
          { supplierId: 's1', price: 10 },
          { supplierId: 's2', price: 12 }
        ]
      },
      { baseUnit: 'liter', sources: [{ supplierId: 's1', price: 10 }] }
    ]
    const classify = (rows: string[][]) =>
      cleanProductRows(rows, mapping, { pricePerPack: false }).map((r) => {
        const match = r.name === 'בצל' ? stored[0] : r.name === 'שמן' ? stored[1] : undefined
        return classifyProductRow(r, match, r.supplierName === 'א' ? 's1' : r.supplierName === 'ב' ? 's2' : null)
      })

    it('(a) the preview counts equal the summary the save reports for the same rows', () => {
      const verdicts = classify([
        ['בצל', 'kg', 'א', '10'],
        ['בצל', 'kg', 'ב', '15'],
        ['שום', 'kg', 'א', '5'],
        ['חסה', 'קופסה', 'א', '5']
      ])
      expect(verdicts.map((v) => v.status)).toEqual(['same', 'update', 'new', 'problem'])
      expect(expectedSummary(verdicts.map((v) => v.status))).toEqual({ created: 1, updated: 1, skipped: 2 })
    })

    it('(b) a row whose price changed is a change', () => {
      expect(classify([['שמן', 'liter', 'א', '10.5']])[0].status).toBe('update')
      expect(classify([['שמן', 'liter', 'א', '10']])[0].status).toBe('same')
    })

    it('(c) a row that needs review is a problem with its reason, not saved', () => {
      expect(classify([['חסה', 'קופסה', 'א', '5']])[0]).toEqual({ status: 'problem', reasons: ['unit_unknown'] })
      expect(classify([['בצל', 'unit', 'א', '5']])[0]).toEqual(
        jasmine.objectContaining({ status: 'problem', reasons: ['unit_mismatch'] })
      )
    })

    it('(d) the price list download has one row per product and supplier, and re-reads as unchanged', () => {
      const suppliers = [
        { _id: 's1', nameHebrew: 'א' },
        { _id: 's2', nameHebrew: 'ב' }
      ]
      const products = [
        {
          nameHebrew: 'בצל',
          baseUnit: 'kg',
          sources: [
            { supplierId: 's1', price: 10 },
            { supplierId: 's2', price: 12 }
          ]
        },
        { nameHebrew: 'מלח', baseUnit: 'kg', sources: [] }
      ]
      const [head, ...rows] = parseCsv(priceListCsv(products, suppliers))
      expect(rows.length).toBe(3)
      const clean = cleanProductRows(rows, guessColumns('products', head), { pricePerPack: false })
      expect(clean.some((r) => r.reasons.includes('duplicate'))).toBeFalse()
      const statuses = clean.map((r) => {
        const match =
          r.name === 'בצל' ? { baseUnit: 'kg', sources: products[0].sources } : { baseUnit: 'kg', sources: [] }
        const supplier = suppliers.find((s) => s.nameHebrew === r.supplierName)?._id ?? null
        return classifyProductRow(r, match, supplier).status
      })
      expect(statuses).toEqual(['same', 'same', 'same'])
    })
  })

  it('plan 878: a pack unit, an empty unit and a twice-listed supplier re-read with 0 rows to review', () => {
    const suppliers = [{ _id: 's1', nameHebrew: 'א' }]
    const products = [
      { nameHebrew: 'ביצים', baseUnit: 'מגש', sources: [{ supplierId: 's1', price: 30 }] },
      { nameHebrew: 'נרות', baseUnit: '', sources: [] },
      {
        nameHebrew: 'בצל',
        baseUnit: 'kg',
        sources: [
          { supplierId: 's1', price: 10 },
          { supplierId: 's1', price: 11 }
        ]
      }
    ]
    const [head, ...rows] = parseCsv(priceListCsv(products, suppliers))
    const clean = cleanProductRows(rows, guessColumns('products', head), { pricePerPack: false })
    const statuses = clean.map(
      (r) =>
        classifyProductRow(
          r,
          products.find((p) => p.nameHebrew === r.name),
          r.supplierName ? 's1' : null
        ).status
    )
    expect(statuses).toEqual(['same', 'same', 'same'])
    // A changed price in a unit the app cannot convert still waits for review.
    expect(classifyProductRow({ ...clean[0], price: 31 }, products[0], 's1').status).toBe('problem')
  })

  it('the template of each kind has headers the guess knows and one example row', () => {
    for (const kind of ['products', 'suppliers', 'clients'] as const) {
      const table = parseCsv(templateCsv(kind))
      expect(table.length).toBe(2)
      expect(guessColumns(kind, table[0]).every((f) => f !== '')).toBeTrue()
    }
  })
})

describe('plan 944: units, pack default and mismatch', () => {
  const noUnit = ['name', 'price', 'packQty']
  const f018 = [
    ['גבינת פרמזן', '120', '1'],
    ['גבינת פטה', '50', '1'],
    ['ביצים L', '36', '30']
  ]

  it('F-018: a whole-file unit and a row unit make every row readable', () => {
    const bare = cleanProductRows(f018, noUnit, { pricePerPack: true })
    expect(bare.every((r) => r.reasons.includes('unit_unknown'))).toBeTrue()
    const out = cleanProductRows(f018, noUnit, { pricePerPack: true, fileUnit: 'kg', rowUnits: { 2: 'unit' } })
    expect(out.some((r) => r.reasons.includes('unit_unknown'))).toBeFalse()
    expect(out.map((r) => r.price)).toEqual([120, 50, 1.2])
    expect(out.map((r) => r.baseUnit)).toEqual(['kg', 'kg', 'unit'])
  })

  it('a file-wide unit never overrides a unit word the file has', () => {
    const out = cleanProductRows([['קמח', 'גרם', '3']], ['name', 'unit', 'price'], {
      pricePerPack: false,
      fileUnit: 'kg'
    })
    expect(out[0].baseUnit).toBe('gram')
    expect(out[0].reasons).toEqual([])
  })

  it('F-135: an oil row in liters against a product kept in grams names the product unit', () => {
    const [oil] = cleanProductRows([['שמן', 'ליטר', '12']], ['name', 'unit', 'price'], { pricePerPack: false })
    const verdict = classifyProductRow(oil, { baseUnit: 'gram', sources: [] }, null)
    expect(verdict.reasons).toEqual(['unit_mismatch'])
    expect(verdict.productUnit).toBe('gram')
  })

  it('F-139: the pack price default is true only for a pack quantity above 1, and the rows read per unit', () => {
    const mapping = ['name', 'price', 'packQty']
    const rows = [
      ['אורז בסמטי', '262.5', '25'],
      ['סוכר', '130', '25'],
      ['לימון', '80', '10'],
      ['כרוב', '54', '12']
    ]
    expect(defaultPricePerPack(rows, mapping)).toBeTrue()
    expect(defaultPricePerPack([['א', '5', '1']], mapping)).toBeFalse()
    expect(defaultPricePerPack(rows, ['name', 'price', ''])).toBeFalse()
    const out = cleanProductRows(rows, mapping, { pricePerPack: true, fileUnit: 'kg' })
    expect(out.map((r) => r.price)).toEqual([10.5, 5.2, 8, 4.5])
  })
})

describe('headerVat', () => {
  const cases: Record<ReturnType<typeof headerVat>, string[]> = {
    with: [
      'סה"כ כולל מע"מ',
      'סה"כ כולל מע"מ ללא טיפ',
      'סה"כ לפני הנחה כולל מע"מ',
      'סה"כ כולל מע"מ לא כולל שירות',
      'סה"כ כולל 18% מע"מ',
      'סה"כ כולל שירות ומע"מ',
      'סה"כ (כולל מע״מ)',
      'סה"כ אחרי מע"מ',
      'סה"כ + מע"מ',
      'מחיר כולל מע"מ לפני הנחה',
      'Total incl VAT before discount',
      'Total before discount incl. VAT',
      'Total after VAT',
      'Total (VAT included)',
      'Price inc. VAT excl. deposit'
    ],
    without: [
      'סה"כ לפני מע"מ',
      'סה"כ ללא מע"מ',
      'סה"כ לא כולל מע"מ',
      'סה"כ אינו כולל מע"מ',
      'סה"כ כולל שירות ללא מע"מ',
      'סה"כ אחרי הנחה לפני מע"מ',
      'סה"כ לפני הנחה ומע"מ',
      'Total before VAT',
      'Total excl. VAT',
      'Total excluding VAT incl. service',
      'Total (VAT not included)',
      'Price ex VAT',
      'Total w/o VAT',
      'Total net of VAT'
    ],
    only: ['מע"מ', 'סכום מע"מ', 'סה"כ מע"מ', 'VAT', 'Total VAT', 'מע"מ 18%'],
    '': ['סה"כ', 'Total', 'סה"כ ללא טיפ', 'private total', 'מחיר']
  }
  for (const [answer, headers] of Object.entries(cases))
    for (const header of headers)
      it(`${header} -> ${answer || 'nothing'}`, () => expect(headerVat(header)).toBe(answer))
})
