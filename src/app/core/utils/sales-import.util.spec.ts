import {
  applyLinks,
  buildDays,
  buildSalesLines,
  cleanFactor,
  guessSalesColumns,
  nameKeyOf,
  parseSalesDate,
  parseSalesNumber,
  splitIntoBatches,
  type SalesMapping,
  type StoredAlias
} from './sales-import.util'

const MAP: SalesMapping = { date: 0, item: 1, qty: 2, amount: 3 }
const TODAY = '2026-12-06'
const DISHES = new Set(['d1', 'd2'])

describe('guessSalesColumns', () => {
  it('reads Hebrew headers', () => {
    expect(guessSalesColumns(['תאריך', 'שם פריט', 'כמות', 'סה"כ'])).toEqual({ date: 0, item: 1, qty: 2, amount: 3 })
  })
  it('reads English headers and leaves a missing amount at -1', () => {
    expect(guessSalesColumns(['Date', 'Item', 'Qty'])).toEqual({ date: 0, item: 1, qty: 2, amount: -1 })
    expect(guessSalesColumns(['Product', 'Quantity', 'Total', 'date'])).toEqual({ date: 3, item: 0, qty: 1, amount: 2 })
  })
  it('reads the definite-article forms of the item column', () => {
    expect(guessSalesColumns(['תאריך', 'שם הפריט', 'כמות', 'סכום נטו'])).toEqual({
      date: 0,
      item: 1,
      qty: 2,
      amount: 3
    })
    for (const word of ['שם המוצר', 'שם המנה', 'הפריט']) expect(guessSalesColumns([word]).item).toBe(0)
    expect(guessSalesColumns(['שם']).item).toBe(-1)
  })
  it('gives nothing for unknown words', () => {
    expect(guessSalesColumns(['a', 'b'])).toEqual({ date: -1, item: -1, qty: -1, amount: -1 })
  })
})

describe('parseSalesDate', () => {
  it('reads every printed shape as 2026-10-31', () => {
    const serial = String((Date.UTC(2026, 9, 31) - Date.UTC(1899, 11, 30)) / 86400000)
    for (const text of ['31/10/2026', '31.10.26', '2026-10-31', '2026-10-31 19:42', '31-10-2026 19:42:10', serial]) {
      expect(parseSalesDate(text)).toBe('2026-10-31')
    }
  })
  it('reads day first when ambiguous', () => {
    expect(parseSalesDate('03/04/2026')).toBe('2026-04-03')
  })
  it('refuses what is not a date', () => {
    for (const text of ['', 'abc', '31/02/2026', '32/01/2026', '13/13/2026', '123'])
      expect(parseSalesDate(text)).toBeNull()
  })
})

describe('parseSalesNumber', () => {
  it('reads thousands commas, decimals and refunds', () => {
    expect(parseSalesNumber('1,200')).toBe(1200)
    expect(parseSalesNumber('3.5')).toBe(3.5)
    expect(parseSalesNumber('3,5')).toBe(3.5)
    expect(parseSalesNumber('-2')).toBe(-2)
    expect(parseSalesNumber('(2)')).toBe(-2)
    expect(parseSalesNumber('1,234.50 ₪')).toBe(1234.5)
  })
  it('refuses text', () => {
    expect(parseSalesNumber('')).toBeNull()
    expect(parseSalesNumber('=1+1')).toBeNull()
    expect(parseSalesNumber('abc')).toBeNull()
  })
})

describe('nameKeyOf', () => {
  it('trims, collapses spaces and lower-cases like the server', () => {
    expect(nameKeyOf('  Burger   XL ')).toBe('burger xl')
  })
})

describe('buildSalesLines', () => {
  it('flags bad, future and old dates and a bad quantity, and drops empty rows', () => {
    const lines = buildSalesLines(
      [
        ['31/10/2026', 'Burger', '2', '50'],
        ['??', 'Burger', '2', ''],
        ['01/01/2027', 'Burger', '2', ''],
        ['01/01/2019', 'Burger', '2', ''],
        ['31/10/2026', 'Burger', 'x', ''],
        ['31/10/2026', '', '1', ''],
        ['', '', '', '']
      ],
      MAP,
      TODAY
    )
    expect(lines.map((l) => l.reasons)).toEqual([
      [],
      ['bad_date'],
      ['future_date'],
      ['old_date'],
      ['bad_quantity'],
      ['empty_name']
    ])
    expect(lines[0]).toEqual(jasmine.objectContaining({ date: '2026-10-31', qty: 2, amount: 50, key: 'burger' }))
  })
})

describe('applyLinks and buildDays', () => {
  const links = (extra: StoredAlias[] = []): StoredAlias[] => [
    { nameKey: 'burger', action: 'dish', menuDishId: 'd1', factor: 1 },
    { nameKey: 'half burger', action: 'dish', menuDishId: 'd1', factor: 0.5 },
    { nameKey: 'cola', action: 'skip', factor: 1 },
    ...extra
  ]
  const lines = (rows: string[][]) => buildSalesLines(rows, MAP, TODAY)

  it('a portion factor of 0.5 turns 10 lines into 5, and lines of the same dish and day are summed', () => {
    const rows = Array.from({ length: 10 }, () => ['31/10/2026', 'Half Burger', '1', '10'])
    const { linked } = applyLinks(lines(rows), links(), DISHES)
    expect(buildDays(linked)).toEqual([
      { date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 5, netSales: 100 }], floored: [] }
    ])
    const mixed = applyLinks(
      lines([
        ['31/10/2026', 'Burger', '2', ''],
        ['31/10/2026', 'half burger', '2', '']
      ]),
      links(),
      DISHES
    )
    expect(buildDays(mixed.linked)[0].rows).toEqual([{ menuDishId: 'd1', sold: 3 }])
  })

  it('a refund line counts against the dish and a total below 0 is saved as 0 and flagged', () => {
    const ok = applyLinks(
      lines([
        ['31/10/2026', 'Burger', '5', ''],
        ['31/10/2026', 'Burger', '-2', '']
      ]),
      links(),
      DISHES
    )
    expect(buildDays(ok.linked)[0].rows[0].sold).toBe(3)
    const below = applyLinks(lines([['31/10/2026', 'Burger', '-2', '']]), links(), DISHES)
    const day = buildDays(below.linked)[0]
    expect(day.rows[0].sold).toBe(0)
    expect(day.floored).toEqual(['d1'])
  })

  it('a name linked to skip is left out, and the unlinked list counts lines and units per name', () => {
    const result = applyLinks(
      lines([
        ['31/10/2026', 'Cola', '3', ''],
        ['31/10/2026', 'Mystery', '2', ''],
        ['01/11/2026', ' mystery ', '1.5', ''],
        ['01/11/2026', 'Burger', '1', '']
      ]),
      links(),
      DISHES
    )
    expect(result.skippedLines).toBe(1)
    expect(result.linked.length).toBe(1)
    expect(result.unlinked).toEqual([{ key: 'mystery', name: 'Mystery', lines: 2, units: 3.5 }])
  })

  it('a link to a dish that is gone counts as unlinked, and lines with a problem are left out', () => {
    const result = applyLinks(
      lines([
        ['31/10/2026', 'Old', '1', ''],
        ['bad', 'Burger', '1', '']
      ]),
      links([{ nameKey: 'old', action: 'dish', menuDishId: 'gone', factor: 1 }]),
      DISHES
    )
    expect(result.unlinked.map((u) => u.key)).toEqual(['old'])
    expect(result.linked.length).toBe(0)
  })

  it('days come out sorted by date', () => {
    const { linked } = applyLinks(
      lines([
        ['02/11/2026', 'Burger', '1', ''],
        ['01/11/2026', 'Burger', '1', '']
      ]),
      links(),
      DISHES
    )
    expect(buildDays(linked).map((d) => d.date)).toEqual(['2026-11-01', '2026-11-02'])
  })
})

describe('splitIntoBatches and cleanFactor', () => {
  it('splits 70 days into 31, 31 and 8', () => {
    expect(
      splitIntoBatches(
        Array.from({ length: 70 }, (_, i) => i),
        31
      ).map((b) => b.length)
    ).toEqual([31, 31, 8])
    expect(splitIntoBatches([], 31)).toEqual([])
  })
  it('keeps a factor between 0.01 and 20 with 2 decimals', () => {
    expect(cleanFactor(0.5)).toBe(0.5)
    expect(cleanFactor('2')).toBe(2)
    expect(cleanFactor(0)).toBeNull()
    expect(cleanFactor(21)).toBeNull()
    expect(cleanFactor('x')).toBeNull()
    expect(cleanFactor(1.239)).toBe(1.24)
  })
})
