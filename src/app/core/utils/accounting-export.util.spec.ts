import type { Invoice } from '@schemas/entities'
import { buildJournalRows, journalCsv, type JournalOptions } from './accounting-export.util'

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
})
