import type { GoodsReceipt } from '@schemas/entities/goods-receipt.schema'
import {
  buildCreditRequestMessage,
  creditLinesFromReceipt,
  creditTotal,
  invoiceQtyInBase,
  lineAmount,
  priceGap,
  type CreditHeader,
  type CreditLine
} from './credit-request.util'
import { SYSTEM_UNITS } from '@schemas/units/to-base'

const TEXTS: Record<string, string> = {
  credit_request_greeting: 'שלום {supplier},',
  credit_request_intro_invoice: 'חשבונית {number} מתאריך {date}:',
  credit_request_intro_invoice_plain: 'החשבונית האחרונה:',
  credit_request_intro_delivery: 'אספקה מתאריך {date}:',
  credit_request_intro_delivery_plain: 'האספקה האחרונה:',
  credit_request_line_price: '• {name}: {charged} במקום {agreed} (הפרש {diff}, {pct})',
  credit_request_line_price_qty: '• {name}: {charged} במקום {agreed} × {qty} {unit} = {amount}',
  credit_request_line_short: '• {name}: חסרו {qty} {unit}',
  credit_request_line_damaged: '• {name}: {qty} {unit} פגומים',
  credit_request_line_amount: ' ({amount})',
  credit_request_total: 'סה״כ: {amount}',
  credit_request_total_partial: 'סה״כ לפחות: {amount}',
  credit_request_closing: 'תודה, {business}'
}
const t = (key: string): string => TEXTS[key] ?? key

const header: CreditHeader = {
  supplierName: 'ספק א',
  business: 'המסעדה',
  reference: { kind: 'invoice', number: '77', date: '2026-12-01' }
}
const price = (over: Partial<CreditLine> = {}): CreditLine => ({
  id: 'a',
  kind: 'price',
  name: 'עגבניות',
  unit: 'kg',
  agreedPrice: 10,
  chargedPrice: 12,
  qty: null,
  ...over
})

describe('credit-request.util (plan 857)', () => {
  describe('priceGap', () => {
    it('is the rise only when both prices are above 0 and the charged one is higher', () => {
      expect(priceGap(10, 12)).toEqual({ diff: 2, pct: 20 })
      expect(priceGap(10, 10)).toBeNull()
      expect(priceGap(10, 8)).toBeNull()
      expect(priceGap(0, 5)).toBeNull()
      expect(priceGap(5, 0)).toBeNull()
      expect(priceGap(null, 5)).toBeNull()
      expect(priceGap(10, 10.004)).toBeNull()
    })
  })

  describe('amounts and total', () => {
    it('a price line with a quantity has an amount, one without has none', () => {
      expect(lineAmount(price({ qty: 5 }))).toBe(10)
      expect(lineAmount(price())).toBeNull()
    })
    it('short and damaged lines are quantity times the agreed price', () => {
      expect(lineAmount(price({ kind: 'damaged', qty: 3 }))).toBe(30)
      expect(lineAmount(price({ kind: 'short', qty: 3, agreedPrice: undefined }))).toBeNull()
    })
    it('the total is the sum of the known amounts and is partial when one is unknown', () => {
      const lines = [price({ qty: 5 }), price({ id: 'b' })]
      expect(creditTotal(lines)).toEqual({ total: 10, isPartial: true, hasAmount: true })
      expect(creditTotal([price({ qty: 5 })])).toEqual({ total: 10, isPartial: false, hasAmount: true })
    })
  })

  describe('message', () => {
    it('has the greeting, the intro, each line with both prices, the total and the business', () => {
      const text = buildCreditRequestMessage(header, [price({ qty: 5 }), price({ id: 'b', name: 'מלפפון' })], t)
      expect(text).toContain('שלום ספק א,')
      expect(text).toContain('חשבונית 77 מתאריך 01.12.2026:')
      expect(text).toContain('עגבניות')
      expect(text).toContain('₪10.00')
      expect(text).toContain('₪12.00')
      expect(text).toContain('= ₪10.00')
      expect(text).toContain('מלפפון')
      expect(text).toContain('סה״כ לפחות: ₪10.00')
      expect(text.trim().endsWith('תודה, המסעדה')).toBeTrue()
    })
    it('writes a long quantity as formatQty writes it', () => {
      const short = buildCreditRequestMessage(header, [price({ kind: 'short', qty: 0.3666666666666667 })], t)
      expect(short).toContain('חסרו 0.37 kg')
      const priced = buildCreditRequestMessage(header, [price({ qty: 0.3666666666666667 })], t)
      expect(priced).toContain('× 0.37 kg')
    })
    it('moves 1500 gram to kg on a units line, but keeps the unit of the prices on a price line', () => {
      const short = buildCreditRequestMessage(header, [price({ kind: 'short', unit: 'gram', qty: 1500 })], t)
      expect(short).toContain('חסרו 1.5 kg')
      const priced = buildCreditRequestMessage(header, [price({ unit: 'gram', qty: 1500 })], t)
      expect(priced).toContain('× 1500 gram')
    })
    it('never writes a small quantity as 0', () => {
      expect(buildCreditRequestMessage(header, [price({ kind: 'short', unit: 'kg', qty: 0.004 })], t)).toContain(
        'חסרו 4 gram'
      )
      expect(buildCreditRequestMessage(header, [price({ unit: 'kg', qty: 0.004 })], t)).toContain('× 0.004 kg')
    })
    it('leaves a line out when it is not passed', () => {
      expect(buildCreditRequestMessage(header, [price({ name: 'x1' })], t)).not.toContain('מלפפון')
    })
    it('leaves the total out when no amount is known', () => {
      expect(buildCreditRequestMessage(header, [price()], t)).not.toContain('סה״כ')
    })
    it('uses the plain intro without number and date, and the delivery intro for a receipt', () => {
      expect(buildCreditRequestMessage({ ...header, reference: { kind: 'invoice' } }, [price()], t)).toContain(
        'החשבונית האחרונה:'
      )
      const delivery = buildCreditRequestMessage(
        { ...header, reference: { kind: 'delivery', date: '2026-12-02' } },
        [price()],
        t
      )
      expect(delivery).toContain('אספקה מתאריך 02.12.2026:')
    })
  })

  describe('creditLinesFromReceipt', () => {
    const receipt = (closedOrder: boolean, lines: Partial<GoodsReceipt['lines'][number]>[]): GoodsReceipt =>
      ({
        closedOrder,
        lines: lines.map((l, i) => ({
          lineIndex: i,
          name: 'n' + i,
          unit: 'kg',
          orderedQty: 10,
          receivedQty: 10,
          rejectedQty: 0,
          outcome: 'ok',
          ...l
        }))
      }) as unknown as GoodsReceipt

    it('a damaged line gives rejectedQty units at the expected price', () => {
      const [line] = creditLinesFromReceipt(receipt(false, [{ rejectedQty: 2, receivedQty: 8, expectedPrice: 5 }]))
      expect(line).toEqual(jasmine.objectContaining({ kind: 'damaged', qty: 2, agreedPrice: 5 }))
    })
    it('a short line counts only when the receipt closed the order', () => {
      const lines = [{ receivedQty: 6, expectedPrice: 5 }]
      expect(creditLinesFromReceipt(receipt(false, lines))).toEqual([])
      const [line] = creditLinesFromReceipt(receipt(true, lines))
      expect(line).toEqual(jasmine.objectContaining({ kind: 'short', qty: 4 }))
    })
    it('a paid price above the expected one gives a price line with the received quantity', () => {
      const [line] = creditLinesFromReceipt(receipt(false, [{ receivedQty: 7, expectedPrice: 5, paidPrice: 6 }]))
      expect(line).toEqual(jasmine.objectContaining({ kind: 'price', qty: 7, agreedPrice: 5, chargedPrice: 6 }))
    })
    it('a line with no expected price gives a units line with no amount', () => {
      const [line] = creditLinesFromReceipt(receipt(false, [{ rejectedQty: 1, receivedQty: 9 }]))
      expect(line.agreedPrice).toBeUndefined()
      expect(lineAmount(line)).toBeNull()
    })
    it('a plain receipt gives nothing', () => {
      expect(creditLinesFromReceipt(receipt(true, [{ expectedPrice: 5, paidPrice: 5 }]))).toEqual([])
    })
  })
})

describe('invoiceQtyInBase (plan 937)', () => {
  const units = { getConversion: (key: string): number => SYSTEM_UNITS[key] || 1 }
  const inBase = (quantity: number, unit: string, baseUnit: string): number | null =>
    invoiceQtyInBase(quantity, unit, { baseUnit, purchaseOptions: [] }, units)

  it('converts inside a family', () => {
    expect(inBase(20, 'ק"ג', 'gram')).toBe(20000)
    expect(inBase(2, 'kg', 'gram')).toBe(2000)
    expect(inBase(500, 'מ"ל', 'liter')).toBe(0.5)
  })
  it('keeps the quantity when the unit is the base unit', () => {
    expect(inBase(25, 'kg', 'kg')).toBe(25)
    expect(inBase(25, 'ק"ג', 'kg')).toBe(25)
    expect(inBase(10, 'יח׳', 'unit')).toBe(10)
  })
  it('never reads a count unit as a weight or a volume', () => {
    expect(inBase(10, 'יח׳', 'kg')).toBeNull()
    expect(inBase(10, 'unit', 'gram')).toBeNull()
    expect(inBase(2, 'ק"ג', 'liter')).toBeNull()
  })
  it('reads a unit by the purchase option of the product, the supplier one first', () => {
    const product = {
      baseUnit: 'kg',
      purchaseOptions: [
        { unitSymbol: 'unit', conversionRate: 0.3 },
        { unitSymbol: 'unit', conversionRate: 0.5, supplierIds: ['sup2'] }
      ]
    }
    expect(invoiceQtyInBase(10, 'יח׳', product, units)).toBe(3)
    expect(invoiceQtyInBase(10, 'יח׳', product, units, 'sup2')).toBe(5)
  })
  it('gives null for an unknown unit or a quantity that is not above 0', () => {
    expect(inBase(3, 'ארגז', 'kg')).toBeNull()
    expect(inBase(0, 'kg', 'kg')).toBeNull()
  })
})
