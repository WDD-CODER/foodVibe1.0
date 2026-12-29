import type { Invoice } from '@schemas/entities'
import { buildJournalRows, journalCsv, type JournalOptions, type JournalRow } from './accounting-export.util'

const OPTS: JournalOptions = {
  fromDate: '2026-11-01',
  toDate: '2026-11-30',
  vatRatePct: 18,
  dealerType: 'murshe',
  codes: { purchases: '5000', inputVat: '1500', supplier: '2000' }
}

const inv = (id: string, extra: Partial<Invoice> = {}): Invoice =>
  ({
    _id: id,
    supplierName: `ספק ${id}`,
    source: 'pdf',
    invoiceDate: '2026-11-10',
    vatIncluded: true,
    createdAt: Date.UTC(2026, 10, 12, 10),
    lines: [{ printedName: 'a', lineTotal: 118 }],
    ...extra
  }) as unknown as Invoice

const amounts = (invoice: Invoice, opts: Partial<JournalOptions> = {}) =>
  buildJournalRows([invoice], { ...OPTS, ...opts }).rows.map((r) => [r.role, r.debitAgorot, r.creditAgorot])

describe('buildJournalRows', () => {
  it('splits a VAT-included 118 into 100 + 18 against a 118 credit', () => {
    expect(amounts(inv('a'))).toEqual([
      ['purchases', 10000, 0],
      ['input_vat', 1800, 0],
      ['supplier', 0, 11800]
    ])
  })

  it('gives the same amounts for a VAT-excluded 100', () => {
    const invoice = inv('a', { vatIncluded: false, lines: [{ printedName: 'a', lineTotal: 100 }] as Invoice['lines'] })
    expect(amounts(invoice)).toEqual([
      ['purchases', 10000, 0],
      ['input_vat', 1800, 0],
      ['supplier', 0, 11800]
    ])
  })

  it('puts everything on purchases for a patur dealer, with no VAT row', () => {
    expect(amounts(inv('a'), { dealerType: 'patur' })).toEqual([
      ['purchases', 11800, 0],
      ['supplier', 0, 11800]
    ])
  })

  it('counts VAT for a company exactly like a murshe dealer (plan 879)', () => {
    expect(amounts(inv('a'), { dealerType: 'company' })).toEqual([
      ['purchases', 10000, 0],
      ['input_vat', 1800, 0],
      ['supplier', 0, 11800]
    ])
  })

  it('balances to the agora for awkward totals', () => {
    for (const [total, rate, included] of [
      [33.33, 17, true],
      [33.33, 17, false],
      [0.07, 18, true],
      [999.99, 18, false]
    ] as const) {
      const invoice = inv('a', {
        vatIncluded: included,
        lines: [{ printedName: 'a', lineTotal: total }] as Invoice['lines']
      })
      const { rows } = buildJournalRows([invoice], { ...OPTS, vatRatePct: rate })
      const debit = rows.reduce((s, r) => s + r.debitAgorot, 0)
      const credit = rows.reduce((s, r) => s + r.creditAgorot, 0)
      expect(debit).toBe(credit)
    }
  })

  it('leaves out an invoice with no line amount and counts it', () => {
    const { rows, counts } = buildJournalRows([inv('a', { lines: [{ printedName: 'x' }] as Invoice['lines'] })], OPTS)
    expect(rows).toEqual([])
    expect(counts).toEqual({ invoices: 0, entries: 0, left: 1, check: 0 })
  })

  it('exports an invoice with no VAT statement as excluded and counts it as check', () => {
    const invoice = inv('a', {
      vatIncluded: undefined,
      lines: [{ printedName: 'a', lineTotal: 100 }] as Invoice['lines']
    })
    const { rows, counts } = buildJournalRows([invoice], OPTS)
    expect(rows[2].creditAgorot).toBe(11800)
    expect(counts.check).toBe(1)
  })

  describe('the rate stored on the invoice (plan 921), business rate 17', () => {
    const lines = (lineTotal: number) => [{ printedName: 'a', lineTotal }] as Invoice['lines']

    it('1102: 200 without VAT stored at 18 stays 200 + 36 = 236', () => {
      const invoice = inv('1102', { vatIncluded: false, vatRatePct: 18, lines: lines(200) })
      expect(amounts(invoice, { vatRatePct: 17 })).toEqual([
        ['purchases', 20000, 0],
        ['input_vat', 3600, 0],
        ['supplier', 0, 23600]
      ])
    })

    it('1106: 118 VAT included stored at 18 stays 100 + 18 = 118', () => {
      expect(amounts(inv('1106', { vatRatePct: 18 }), { vatRatePct: 17 })).toEqual([
        ['purchases', 10000, 0],
        ['input_vat', 1800, 0],
        ['supplier', 0, 11800]
      ])
    })

    it('an invoice with no stored rate uses the business rate', () => {
      const invoice = inv('old', { vatIncluded: false, lines: lines(200) })
      expect(amounts(invoice, { vatRatePct: 17 })[2]).toEqual(['supplier', 0, 23400])
    })
  })

  it('uses quantity times unit price when a line has no total', () => {
    const invoice = inv('a', { lines: [{ printedName: 'a', quantity: 4, unitPrice: 29.5 }] as Invoice['lines'] })
    expect(amounts(invoice)[2]).toEqual(['supplier', 0, 11800])
  })

  it('uses the saved day for an invoice with no date and counts it as check', () => {
    const { rows, counts } = buildJournalRows([inv('a', { invoiceDate: undefined })], OPTS)
    expect(rows[0].date).toBe('2026-11-12')
    expect(counts.check).toBe(1)
  })

  it('numbers entries 1, 2, 3 in date order and skips invoices outside the period', () => {
    const { rows, counts } = buildJournalRows(
      [
        inv('late', { invoiceDate: '2026-11-20' }),
        inv('early', { invoiceDate: '2026-11-02' }),
        inv('out', { invoiceDate: '2026-10-31' }),
        inv('mid', { invoiceDate: '2026-11-10' })
      ],
      OPTS
    )
    expect(counts.entries).toBe(3)
    expect([...new Set(rows.map((r) => `${r.entryNo}:${r.supplierName}`))]).toEqual([
      '1:ספק early',
      '2:ספק mid',
      '3:ספק late'
    ])
  })

  describe('credit notes', () => {
    const credit = (total: number, extra: Partial<Invoice> = {}) =>
      inv('c', { isCreditNote: true, lines: [{ printedName: 'a', lineTotal: total }] as Invoice['lines'], ...extra })
    const reversed: [JournalRow['role'], number, number][] = [
      ['purchases', 0, 10000],
      ['input_vat', 0, 1800],
      ['supplier', 11800, 0]
    ]

    it('books a credit note stored negative on the opposite sides', () => {
      expect(amounts(credit(-118))).toEqual(reversed)
    })

    it('books a credit note stored with the signs removed on the opposite sides', () => {
      expect(amounts(credit(59))).toEqual([
        ['purchases', 0, 5000],
        ['input_vat', 0, 900],
        ['supplier', 5900, 0]
      ])
    })

    it('leaves out the VAT row for a patur dealer credit note', () => {
      expect(amounts(credit(-118), { dealerType: 'patur' })).toEqual([
        ['purchases', 0, 11800],
        ['supplier', 11800, 0]
      ])
    })

    it('keeps the ordinary invoice unchanged and every entry balanced', () => {
      expect(amounts(inv('a'))).toEqual([
        ['purchases', 10000, 0],
        ['input_vat', 1800, 0],
        ['supplier', 0, 11800]
      ])
      const { rows } = buildJournalRows([credit(-118), credit(59), inv('a')], OPTS)
      for (const no of [1, 2, 3]) {
        const entry = rows.filter((r) => r.entryNo === no)
        expect(entry.reduce((s, r) => s + r.debitAgorot, 0)).toBe(entry.reduce((s, r) => s + r.creditAgorot, 0))
      }
    })

    it('writes no apostrophe in the file', () => {
      const text = journalCsv(buildJournalRows([credit(-118)], OPTS).rows)
      expect(text).not.toContain("'")
      expect(text).toContain(',supplier,2000,118.00,0.00,')
    })
  })

  describe('goods with no VAT (fresh produce) and printed totals', () => {
    const line = (lineTotal: number, extra: object = {}) => ({ printedName: 'a', lineTotal, ...extra })
    const lines = (...l: object[]) => l as unknown as Invoice['lines']
    const three = (invoice: Invoice, opts: Partial<JournalOptions> = {}) => {
      const { purchasesAgorot, vatAgorot, creditAgorot } = buildJournalRows([invoice], { ...OPTS, ...opts }).totals
      return [purchasesAgorot, vatAgorot, creditAgorot]
    }
    const zero = { vatZeroRated: true }

    it('a 1,000 produce invoice is 1,000 with 0 VAT, whatever it says about its prices, and has no VAT row', () => {
      for (const vatIncluded of [true, false, undefined]) {
        const invoice = inv('veg', { vatIncluded, lines: lines(line(600, zero), line(400, zero)) })
        expect(three(invoice)).withContext(String(vatIncluded)).toEqual([100000, 0, 100000])
        expect(three(invoice, { dealerType: 'patur' })).toEqual([100000, 0, 100000])
        const { rows, counts } = buildJournalRows([invoice], OPTS)
        expect(rows.map((r) => r.role)).toEqual(['purchases', 'supplier'])
        expect(counts.check).toBe(0)
      }
    })

    it('a mixed invoice puts VAT only on the lines that carry it', () => {
      const excluded = inv('m', { vatIncluded: false, lines: lines(line(1000, zero), line(500)) })
      expect(three(excluded)).toEqual([150000, 9000, 159000])
      const included = inv('m', { vatIncluded: true, lines: lines(line(1000, zero), line(590)) })
      expect(three(included)).toEqual([150000, 9000, 159000])
    })

    it('a printed VAT of 0 is kept: nothing is claimed on lines nobody marked', () => {
      for (const vatIncluded of [true, false, undefined]) {
        const invoice = inv('v0', { vatIncluded, vatAmount: 0, total: 1000, lines: lines(line(1000)) })
        expect(three(invoice)).withContext(String(vatIncluded)).toEqual([100000, 0, 100000])
      }
    })

    it('the printed VAT of a mixed invoice wins over unmarked lines when the printed total agrees', () => {
      const excluded = inv('p', { vatIncluded: false, vatAmount: 90, total: 1590, lines: lines(line(1000), line(500)) })
      expect(three(excluded)).toEqual([150000, 9000, 159000])
      const included = inv('p', { vatIncluded: true, vatAmount: 90, total: 1590, lines: lines(line(1000), line(590)) })
      expect(three(included)).toEqual([150000, 9000, 159000])
    })

    it('a printed VAT is not used when lines were removed, so nothing extra is claimed', () => {
      const kept = inv('r', { vatIncluded: false, vatAmount: 180, total: 2180, lines: lines(line(1000, zero)) })
      expect(three(kept)).toEqual([100000, 0, 100000])
    })

    it('a line the owner marked as carrying VAT is not freed by a VAT that was read as 0', () => {
      const invoice = inv('o', { vatIncluded: false, vatAmount: 0, lines: lines(line(100, { vatZeroRated: false })) })
      expect(three(invoice)).toEqual([10000, 1800, 11800])
    })

    const reasons = (invoice: Invoice, opts: object = {}) =>
      buildJournalRows([invoice], { ...OPTS, ...opts } as JournalOptions).invoices[0].reasons as string[]

    it('no VAT is printed and the printed total is the sum of the lines: the lines decide, and it is to check', () => {
      for (const extra of [{}, { vatZeroRated: false }]) {
        const invoice = inv('t', { vatIncluded: false, total: 1000, lines: lines(line(1000, extra)) })
        expect(three(invoice)).toEqual([100000, 18000, 118000])
        expect(reasons(invoice)).toEqual(['no_vat'])
      }
      const mixed = inv('t', { vatIncluded: false, total: 1000, lines: lines(line(800, zero), line(200)) })
      expect(three(mixed)).toEqual([100000, 3600, 103600])
      expect(reasons(mixed)).toEqual(['no_vat'])
      const produce = inv('t', { vatIncluded: false, total: 1000, lines: lines(line(1000, zero)) })
      expect(three(produce)).toEqual([100000, 0, 100000])
      expect(reasons(produce)).toEqual([])
    })

    it('a printed VAT of 0 over lines nobody marked is to check; a printed total that holds the VAT wins over it', () => {
      expect(reasons(inv('z', { vatIncluded: false, vatAmount: 0, total: 1000, lines: lines(line(1000)) }))).toEqual([
        'zero_vat'
      ])
      expect(
        reasons(inv('z', { vatIncluded: false, vatAmount: 0, total: 900, lines: lines(line(1000, zero), line(-100)) }))
      ).toEqual([])
      const misread = inv('z', { vatIncluded: false, vatAmount: 0, total: 1180, lines: lines(line(1000)) })
      expect(three(misread)).toEqual([100000, 18000, 118000])
    })

    it('a discount on produce carries no VAT', () => {
      const invoice = inv('d', { vatIncluded: false, lines: lines(line(1000, zero), line(-100)) })
      expect(three(invoice)).toEqual([90000, 0, 90000])
    })

    it('an unknown VAT mode that the printed VAT proves is not to check', () => {
      const invoice = inv('u', { vatIncluded: undefined, vatAmount: 180, total: 1180, lines: lines(line(1180)) })
      expect(three(invoice)).toEqual([100000, 18000, 118000])
      expect(reasons(invoice)).toEqual([])
    })

    it('an old invoice whose lines are fresh products with no mark keeps its numbers and is to check', () => {
      const isFreshLine = (l: { productId?: string }) => l.productId === 'veg'
      const veg = line(1180, { productId: 'veg' })
      const old = inv('o', { vatIncluded: true, lines: lines(veg) })
      expect(three(old)).toEqual([100000, 18000, 118000])
      expect(reasons(old, { isFreshLine })).toEqual(['fresh'])
      expect(reasons(inv('o', { vatIncluded: true, lines: lines(line(1180)) }), { isFreshLine })).toEqual([])
      // an exempt dealer pays the same either way, and a printed VAT already decided
      expect(reasons(old, { isFreshLine, dealerType: 'patur' })).toEqual([])
      const printed = inv('o', { vatIncluded: true, vatAmount: 180, total: 1180, lines: lines(veg) })
      expect(reasons(printed, { isFreshLine })).toEqual([])
    })

    it('a credit note for produce carries no VAT', () => {
      const invoice = inv('c', { isCreditNote: true, vatIncluded: false, lines: lines(line(300, zero)) })
      expect(three(invoice)).toEqual([-30000, 0, -30000])
    })
  })

  it('writes the BOM, \\r\\n and a safe cell for a name starting with =', () => {
    const { rows } = buildJournalRows([inv('a', { supplierName: '=cmd' })], OPTS)
    const text = journalCsv(rows)
    expect(
      text.startsWith(
        '\uFEFFEntryNo,Date,DocumentNo,SupplierName,SupplierTaxId,AccountRole,AccountCode,Debit,Credit,Description\r\n'
      )
    ).toBeTrue()
    expect(text).toContain("'=cmd")
    expect(text).toContain(',purchases,5000,100.00,0.00,')
    expect(text.endsWith('\r\n')).toBeTrue()
  })

  describe('the preview the dialog shows (plan 922)', () => {
    const four = [90, 315, 990, 460].map((total, i) =>
      inv(`i${i}`, {
        vatIncluded: false,
        invoiceDate: `2026-11-0${i + 1}`,
        lines: [{ printedName: 'a', lineTotal: total }] as Invoice['lines']
      })
    )

    it('gives each invoice its purchases, VAT and supplier credit, and the totals', () => {
      const { invoices, totals } = buildJournalRows(four, OPTS)
      expect(invoices.map((i) => [i.purchasesAgorot, i.vatAgorot, i.creditAgorot])).toEqual([
        [9000, 1620, 10620],
        [31500, 5670, 37170],
        [99000, 17820, 116820],
        [46000, 8280, 54280]
      ])
      expect(totals).toEqual({ purchasesAgorot: 185500, vatAgorot: 33390, creditAgorot: 218890 })
      expect(invoices.every((i) => i.reasons.length === 0)).toBeTrue()
    })

    it('names why an invoice needs a look: VAT mode, date, or both', () => {
      const { invoices, counts } = buildJournalRows(
        [
          inv('v', { vatIncluded: undefined, createdAt: Date.UTC(2026, 10, 1) }),
          inv('d', { invoiceDate: undefined }),
          inv('both', { vatIncluded: undefined, invoiceDate: undefined, createdAt: Date.UTC(2026, 10, 13) })
        ],
        OPTS
      )
      expect(invoices.map((i) => [i.id, i.reasons])).toEqual([
        ['v', ['vat']],
        ['d', ['date']],
        ['both', ['vat', 'date']]
      ])
      expect(counts.check).toBe(3)
    })

    it('shows a credit note as negative amounts and leaves the journal rows as they were', () => {
      const note = inv('c', { isCreditNote: true })
      const { invoices, totals, rows } = buildJournalRows([note, inv('a')], OPTS)
      expect(invoices.find((i) => i.id === 'c')?.purchasesAgorot).toBe(-10000)
      expect(totals.creditAgorot).toBe(0)
      expect(rows.length).toBe(6)
      expect(rows.every((r) => r.debitAgorot >= 0 && r.creditAgorot >= 0)).toBeTrue()
    })
  })
})
