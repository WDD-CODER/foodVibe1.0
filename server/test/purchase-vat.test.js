'use strict'
/** Which goods are bought with no VAT, and how the VAT of an invoice is decided from its lines and its printed totals. */

const { isFreshProduce, invoiceVatRule, splitLines } = require('../generated/schemas/dish-analysis/purchase-vat')
const { buildDemoData } = require('../scripts/lib/demo-data')

const FRESH = [
  // the vegetables of the starter catalog (plan 012)
  'בצל צהוב', 'גזר', 'סלרי', 'שום', 'תפוחי אדמה', 'עגבניה', 'מלפפון', 'פלפל אדום', 'פלפל ירוק', 'חסה', 'כרוב לבן', 'כרובית',
  'ברוקולי', 'קישוא', 'חציל', 'דלעת', 'בטטה', 'פטריות שמפיניון', 'תרד טרי', 'עירית/בצל ירוק', 'שמיר', 'פטרוזיליה', 'כוסברה',
  'לימון', 'ליים',
  // names that look like a processed one
  'חסה סלטית', 'כרוב', 'מלפפון', 'בצל יבש', 'שום יבש', 'בצל יבש סגול', 'עלי סלט', 'ירקות לסלט', 'תפוזים למיץ', 'עגבניות לרוטב',
  'תפוחי אדמה לצ\'יפס', 'תות בקופסה', 'עגבניות שרי בקופסה', 'מלפפון בלאדי', 'קולורבי', 'שומר', 'צנונית', 'סלק', 'כרישה', 'רימון',
  'תפוח חמוץ', 'מנגו', 'אבוקדו', 'שורש פטרוזיליה', 'ירק למרק', 'נענע', 'בזיליקום', 'רוקט', 'קייל', 'פטל', 'Cherry tomatoes', 'dry onion',
  'עגבניות לחיתוך', 'תפוחי אדמה לא שטופים', 'גזר לא קלוף', 'שעועית מנוקדת', 'פטרוזיליה מסולסלת', 'קישוא ארוז', 'unpeeled carrot',
]
const TAXED = [
  'זיתים', 'זיתים שחורים', 'זיתי קלמטה', 'זית ירוק מגולען', 'עגבניות מרוסקות', 'עגבניות קלופות בפחית', 'עגבניות קלופות', 'תירס בפחית',
  'פלפל בחומץ', 'צלפים במלח', 'מלפפון חמוץ', 'מלפפונים חמוצים', 'כרוב חמוץ', 'חציל בשמן', 'תרד מוקפא', 'אפונה מוקפאת', 'שעועית קפ׳',
  "אפונה קפ'", 'אבקת שום', 'שום אבקה', 'בצל טחון', 'כוסברה טחונה', 'מיץ לימון', 'מיץ תפוזים סחוט', 'צימוקים', 'ריבת תות', 'ריבה',
  'סלט חצילים', 'סלט ירקות', 'קטשופ', 'רסק עגבניות', 'אפונה קפואה', 'שימורי אננס', 'אננס משומר', 'לימון כבוש', 'בצל מטוגן',
  'עגבניות מיובשות', 'אורגנו יבש', "צ'ילי אדום יבש", 'שעועית לבנה בקופסה', 'תירס בקופסה', "צ'יפס", 'פלפלים קלויים', 'מחית תפוחים',
  'ממרח זיתים', 'קוקוס מגורד', 'שום כתוש', 'פלפל שחור גרוס', 'רוטב עגבניות', 'לימון סחוט', 'חמוציות', 'טחינה',
  'tomato paste', 'pitted olives', 'canned corn', 'lemon juice', 'garlic powder', 'frozen peas', 'dried apricots', 'pickled cucumber',
  // any work done on it (the owner's rule)
  'גזר קלוף', 'שום קלוף', 'בצל קצוץ', 'פטרוזיליה קצוצה', 'חסה שטופה', 'עלי בייבי רחוצים', 'פלפל חתוך', 'קוביות דלעת', 'גזר ג\u05F3וליאן',
  'פלחי אבטיח', 'תפוח אדמה מקולף', 'פטריות פרוסות', 'סלק מבושל בוואקום', 'תירס מבושל', 'דובדבנים מגולענים', 'שעועית ירוקה מנוקה',
  'peeled garlic', 'diced onion', 'pre-cut carrot', 'washed spinach',
]

describe('fresh produce carries no VAT by default, processed goods do', () => {
  it.each(FRESH)('%s is fresh', name => expect(isFreshProduce(['vegetables'], name)).toBe(true))
  it.each(TAXED)('%s carries VAT', name => expect(isFreshProduce(['vegetables'], name)).toBe(false))
  it('holds for fruit and herbs too', () => {
    for (const name of TAXED) expect([name, isFreshProduce(['fruits'], name), isFreshProduce(['herbs'], name)]).toEqual([name, false, false])
  })

  it.each(['ירקות ופירות', 'פירות וירקות', 'ירק', 'פרי', 'ירקות', 'fruits_vegetables', 'Vegetables', 'fruit', 'herb'])('category %s is fresh', category =>
    expect(isFreshProduce([category], 'חסה')).toBe(true))
  it.each(['פירות ים', 'seafood', 'פירות יבשים', 'dried_fruits', 'ירקות קפואים', 'שימורי ירקות', 'מיץ פירות', 'frozen', 'dry', 'spices', 'vegetarian', 'other', ''])(
    'category %s is not fresh', category => expect(isFreshProduce([category], 'חסה')).toBe(false))

  it('in the demo catalog exactly the vegetables are fresh', () => {
    const { products } = buildDemoData({ now: 1, ownerId: 'u1', businessId: 'b1' })
    for (const p of products) expect([p.nameHebrew, isFreshProduce(p.categories, p.nameHebrew)]).toEqual([p.nameHebrew, p.categories.includes('vegetables')])
  })
})

describe('the VAT of one invoice', () => {
  const l = (lineTotal, extra = {}) => ({ printedName: 'x', lineTotal, ...extra })
  const zero = { vatZeroRated: true }
  const taxed = { vatZeroRated: false }
  /** [net, VAT, gross] in shekels. */
  const vat = (lines, extra = {}) => {
    const { netAgorot, grossAgorot } = splitLines(lines, invoiceVatRule({ vatIncluded: false, ...extra, lines }, 18))
    return [netAgorot / 100, (grossAgorot - netAgorot) / 100, grossAgorot / 100]
  }

  it('no VAT printed and the total equals the lines: only lines marked with no VAT are free of it', () => {
    expect(vat([l(1000, taxed)], { total: 1000 })).toEqual([1000, 180, 1180])
    expect(vat([l(1000)], { total: 1000 })).toEqual([1000, 180, 1180])
    expect(vat([l(1000, zero)], { total: 1000 })).toEqual([1000, 0, 1000])
    expect(vat([l(800, zero), l(200)], { total: 1000 })).toEqual([1000, 36, 1036])
  })

  it('a VAT read as 0 is not used when the printed total holds the VAT', () => {
    for (const vatIncluded of [true, false, undefined]) {
      for (const mark of [{}, zero]) expect(vat([l(1000, mark)], { vatIncluded, vatAmount: 0, total: 1180 })).toEqual([1000, 180, 1180])
    }
  })

  it('a discount line follows the rate of the goods, and is split by share on a mixed invoice', () => {
    expect(vat([l(1000, zero), l(-100)])).toEqual([900, 0, 900])
    expect(vat([l(1000, zero), l(-100, { printedName: 'הנחה' })], { vatIncluded: true })).toEqual([900, 0, 900])
    expect(vat([l(1000), l(-100)])).toEqual([900, 162, 1062])
    expect(vat([l(800, zero), l(200), l(-100)])).toEqual([900, 32.4, 932.4])
    // the owner's own mark on the discount wins
    expect(vat([l(1000, zero), l(-100, taxed)])).toEqual([900, -18, 882])
    // a credit note prints its goods with a minus; its discount is the positive line
    expect(vat([l(-1000, zero), l(100)], { isCreditNote: true })).toEqual([-900, 0, -900])
  })

  it('an unknown VAT mode is read from the printed totals when they prove it', () => {
    expect(vat([l(1180)], { vatIncluded: undefined, vatAmount: 180, total: 1180 })).toEqual([1000, 180, 1180])
    expect(vat([l(1000)], { vatIncluded: undefined, vatAmount: 180, total: 1180 })).toEqual([1000, 180, 1180])
    // a VAT that fits "on top" of the lines: the printed total is the one before VAT
    expect(vat([l(1000)], { vatIncluded: undefined, vatAmount: 180, total: 1000 })).toEqual([1000, 180, 1180])
  })
})
