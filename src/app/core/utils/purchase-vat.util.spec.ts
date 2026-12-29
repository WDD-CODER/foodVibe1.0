import {
  invoiceVatRule,
  isFreshProduce,
  isZeroRatedProduct,
  printedVatGap,
  splitLines,
  type VatInvoice
} from '@schemas/dish-analysis/purchase-vat'

const split = (invoice: VatInvoice) => {
  const { netAgorot, grossAgorot } = splitLines(invoice.lines ?? [], invoiceVatRule(invoice, 18))
  return [netAgorot / 100, grossAgorot / 100]
}
const zero = (lineTotal: number) => ({ lineTotal, vatZeroRated: true })
const std = (lineTotal: number) => ({ lineTotal })

describe('purchase VAT', () => {
  it('fresh fruit, vegetables and herbs have no VAT by default; processed ones and other goods do', () => {
    for (const [category, name] of [
      ['vegetables', 'עגבנייה'],
      ['fruits', 'לימון'],
      ['herbs', 'פטרוזיליה'],
      ['ירקות', 'מלפפון'],
      ['vegetables', 'בצל יבש'],
      ['vegetables', 'שום יבש']
    ])
      expect(isFreshProduce([category], name))
        .withContext(name)
        .toBeTrue()
    for (const [category, name] of [
      ['vegetables', 'אפונה קפואה'],
      ['vegetables', 'רסק עגבניות'],
      ['vegetables', 'מלפפון חמוץ כבוש'],
      ['vegetables', 'מלפפון מוחמץ'],
      ['vegetables', 'מלפפונים חמוצים'],
      ['vegetables', 'חציל מטוגן'],
      ['fruits', 'תאנה יבשה'],
      ['meat', 'אנטריקוט']
    ])
      expect(isFreshProduce([category], name))
        .withContext(name)
        .toBeFalse()
    expect(isFreshProduce(['vegetables', 'frozen'], 'תירס')).toBeFalse()
    expect(isFreshProduce(undefined)).toBeFalse()
  })

  it('the choice of the owner wins over the category', () => {
    expect(isZeroRatedProduct({ vatZeroRated: false, categories: ['vegetables'] })).toBeFalse()
    expect(isZeroRatedProduct({ vatZeroRated: true, categories: ['meat'] })).toBeTrue()
  })

  it('a printed name that says peeled or cut carries VAT, also when the matched product is the whole vegetable', () => {
    const carrot = { categories: ['vegetables'], nameHebrew: 'גזר' }
    expect(isZeroRatedProduct(carrot, 'גזר טרי')).toBe(true)
    expect(isZeroRatedProduct(carrot, 'גזר קלוף')).toBe(false)
    expect(isZeroRatedProduct({ ...carrot, vatZeroRated: true }, 'גזר קלוף')).toBe(true)
  })

  it('a mixed invoice is right by its lines, by its printed VAT, and with prices that include VAT', () => {
    expect(split({ lines: [zero(1000), std(500)], vatIncluded: false })).toEqual([1500, 1590])
    expect(split({ lines: [std(1000), std(500)], vatIncluded: false, vatAmount: 90, total: 1590 })).toEqual([
      1500, 1590
    ])
    expect(split({ lines: [zero(1000), std(590)], vatIncluded: true })).toEqual([1500, 1590])
    expect(split({ lines: [std(1000), std(590)], vatIncluded: true, vatAmount: 90, total: 1590 })).toEqual([1500, 1590])
  })

  it('a printed VAT that does not add up to the printed total is not used', () => {
    expect(split({ lines: [std(1000)], vatIncluded: false, vatAmount: 90, total: 5000 })).toEqual([1000, 1180])
    expect(split({ lines: [std(1000)], vatIncluded: false, vatAmount: 0, total: 1180 })).toEqual([1000, 1180])
    expect(split({ lines: [std(1000)], vatIncluded: false, total: 1000 })).toEqual([1000, 1180])
  })

  it('an invoice with no marks and no printed VAT stays as before', () => {
    expect(split({ lines: [std(1000)], vatIncluded: false })).toEqual([1000, 1180])
    expect(split({ lines: [std(118)], vatIncluded: true })).toEqual([100, 118])
    expect(split({ lines: [std(1000)], vatIncluded: false, total: 1180 })).toEqual([1000, 1180])
  })

  it('a credit note is taken off once, with or without a printed minus', () => {
    expect(split({ lines: [std(300)], isCreditNote: true })).toEqual([-300, -354])
    expect(split({ lines: [std(-300)], isCreditNote: true })).toEqual([-300, -354])
    expect(split({ lines: [zero(-300)], isCreditNote: true, vatAmount: 0 })).toEqual([-300, -300])
  })

  it('names the gap between the printed VAT and the marks, and none when they fit', () => {
    const invoice = { vatIncluded: false, vatAmount: 90, total: 1590 }
    expect(printedVatGap({ ...invoice, lines: [zero(1000), zero(500)] }, 18)).toEqual({
      printedAgorot: 9000,
      linesAgorot: 0
    })
    expect(printedVatGap({ ...invoice, lines: [zero(1000), std(500)] }, 18)).toBeNull()
  })

  it('half an agora is rounded up, for a purchase and for a credit, also when the product has float noise', () => {
    const line = (quantity: number, unitPrice: number) => ({ quantity, unitPrice, vatZeroRated: true })
    expect(split({ lines: [line(2.5, 4.05)] })).toEqual([10.13, 10.13])
    expect(split({ lines: [line(2.5, 4.05)], isCreditNote: true })).toEqual([-10.13, -10.13])
    expect(split({ lines: [line(-2.5, 4.05)], isCreditNote: true })).toEqual([-10.13, -10.13])
    expect(split({ lines: [line(0.1, 0.35)] })).toEqual([0.04, 0.04])
  })

  it('a VAT printed with a minus is money back: fruit with no VAT, less returned crates that carry it', () => {
    const lines = [zero(1000), std(-100)]
    // On top: 1000 - 100 - 18. Inside the prices: 100 of crates hold 15.25.
    expect(split({ lines, vatIncluded: false, vatAmount: -18, total: 882 })).toEqual([900, 882])
    expect(split({ lines, vatIncluded: true, vatAmount: -15.25, total: 900 })).toEqual([915.25, 900])
    // The minus is misread: the totals do not fit it.
    expect(split({ lines, vatIncluded: false, vatAmount: -18, total: 918 })).toEqual([900, 900])
  })
})
