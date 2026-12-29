/**
 * The VAT of what the business buys. One rule for the accountant file, the month's purchases and the prices an invoice
 * saves. Some goods carry no VAT (in Israel: fresh fruit, vegetables and herbs, whole and with no work done on them), so VAT belongs
 * to a line, not to a whole invoice. Pure functions.
 */

/** The words as whole words of a name (Hebrew letters have no `\b`), so a prefixed word ("לסלט") does not count. */
const words = (list: string): RegExp => new RegExp(String.raw`(?:^|[\s,/(\-])(?:${list})(?=$|[\s,/).\-])`, 'i')

/** Categories may be keys (`vegetables`) or the owner's own words, alone or together ("ירקות ופירות"). */
const FRESH_CATEGORY = words('vegetables?|fruits?|herbs?|ו?ירקות|ו?ירק|ו?פירות|ו?פרי|ו?עשבי תיבול')
/** A product that is also in one of these was processed (frozen, dried), so it carries VAT. "פירות ים" is seafood. */
const PROCESSED_CATEGORY = new RegExp(
  [
    words(
      'frozen|dry|dried|canned|spices?|juices?|salads?|פירות ים|תבלינים|יבש|יבשים|יבשות|מיץ|מיצי|מיצים|סלט|סלטי|סלטים|מרק'
    ).source,
    'קפוא|שימורי|משומר|כבוש'
  ].join('|'),
  'i'
)
/** Words that say a vegetable, a fruit or an herb was processed: preserved, cooked, ground, pressed or dried. */
const PROCESSED_NAME = new RegExp(
  [
    // anywhere in the name
    'קפוא|מוקפא|משומר|שימורי|כבוש|מוחמ[צץ]|מיובש|מרוסק|מטוג[נן]|קלוי|מגורד',
    words(
      [
        "קפ'?|זית|זיתים|זיתי|צלפים|צימוקים|צימוק|קטשופ|רסק|מחית|ממרח|ריבה|ריבת|ריבות|רוטב|פירה|טחינה|סחוט|סחוטה|סחוטים|חמוציות|צ'?יפס",
        'אבקה|אבקת|מיץ|מיצי|סלט|סלטי|סלטים|כתוש|כתושה|כתושים|כתושות|טחון|טחונה|טחונים|טחונות|גרוס|גרוסה|גרוסים|גרוסות',
        'ב?פחית|ב?פחיות|בצנצנת|בחומץ|במלח|במי מלח|בתמלחת|בשמן|בשמן זית|בסירופ|עגבני(?:ה|ות) קלופ(?:ה|ות)',
        String.raw`(?:תירס|שעועית|אפונה|חומוס|אננס|אפרסק).*\sבקופס(?:ה|ת|אות)`,
        'frozen|canned|cans?|tinned|dried|pickled|paste|pitted|juice|powder|powdered|jam|ketchup|olives?|raisins?|puree|crushed|ground|chips|fries'
      ].join('|')
    ).source
  ].join('|'),
  'i'
)
/** Any work done on it before it was sold (cut, peeled, washed, cooked) counts as processed (the owner's rule). */
const WORKED_NAME = new RegExp(
  [
    'חתוכ|חתוך|קצוצ|קצוץ|קלופ|קלוף|מקולפ|מקולף|שטופ|שטוף|רחוצ|רחוץ|פרוס|חצוי|מגולע|מגורענ|מבושל|מאודה|חלוט|צלוי|מעושן|ואקום',
    words(
      [
        "נקי|נקייה|נקיה|נקיים|נקיות|מנוקה|מנוקים|מנוקות|מפורק|מפורקת|מפורקים|מפורקות|חתיכות|קוביות|רצועות|טבעות|פלח|פלחים|פלחי|גפרורים|ג'וליאן",
        'peeled|cut|precut|sliced|diced|cubed|chopped|minced|shredded|grated|julienned?|washed|prewashed|trimmed|halved|cooked|roasted'
      ].join('|')
    ).source
  ].join('|'),
  'i'
)
/** "Not peeled" is the whole vegetable. */
const NOT_WORKED = /(?:^|\s)(?:לא|ללא|בלי|not)\s+[^\s,]+/gi
/** Sour is pickled, except a fruit that is sour by nature. */
const SOUR = words('חמוץ|חמוצה|חמוצים|חמוצות')
const SOUR_BUT_FRESH = words('תפוח|תפוחי|תפוחים|דובדבן|דובדבנים|אוכמניות')
/** "Dry" is processed too, except a dry onion or garlic, which is the fresh vegetable. */
const DRY = words('יבש|יבשה|יבשים|יבשות|dry')
const DRY_BUT_FRESH = words('בצל|בצלי|שום|onions?|garlic')
/** A leaf or a tomato "for salad" is written without the ל too. */
const SALAD_LEAVES = /עלי סלט/g
const DISCOUNT = words('ה?הנחה|הנחת|הנחות|discount|rebate')

export interface VatProduct {
  /** The owner's own choice; absent = decided by the category. */
  vatZeroRated?: boolean
  categories?: readonly string[]
  nameHebrew?: string
}

/** The default of a product nobody marked: fresh fruit, vegetables and herbs carry no VAT. */
export function isFreshProduce(categories: readonly string[] | undefined, name = ''): boolean {
  const list = (categories ?? []).map((c) => c.replace(/_/g, ' '))
  if (!list.some((c) => FRESH_CATEGORY.test(c)) || list.some((c) => PROCESSED_CATEGORY.test(c))) return false
  return !isProcessedName(name)
}

/** Does a name say that the goods are more than the whole, raw fruit, vegetable or herb? */
function isProcessedName(name: string): boolean {
  const text = name
    .replace(/[׳’‘`]/g, "'")
    .replace(/["״]/g, '')
    .replace(SALAD_LEAVES, 'עלים')
  if (PROCESSED_NAME.test(text) || DISCOUNT.test(text) || WORKED_NAME.test(text.replace(NOT_WORKED, ' '))) return true
  if (SOUR.test(text) && !SOUR_BUT_FRESH.test(text)) return true
  return DRY.test(text) && !DRY_BUT_FRESH.test(text)
}

/**
 * Is the product bought with no VAT: the owner's choice, else the default of its category and name. `printedName` is
 * what an invoice line calls it: "peeled carrot" carries VAT, also when it was matched to the product "carrot".
 */
export function isZeroRatedProduct(product: VatProduct, printedName = ''): boolean {
  return (
    product.vatZeroRated ?? (isFreshProduce(product.categories, product.nameHebrew) && !isProcessedName(printedName))
  )
}

export interface VatLine {
  printedName?: string
  lineTotal?: number
  quantity?: number
  unitPrice?: number
  /** true = no VAT on this line; absent = it carries VAT; false = the owner said it does. */
  vatZeroRated?: boolean
}

export interface VatInvoice {
  lines?: readonly VatLine[]
  vatIncluded?: boolean
  vatRatePct?: number
  isCreditNote?: boolean
  total?: number
  vatAmount?: number
}

/** How the lines of one invoice become an amount without VAT and an amount with it. */
export interface InvoiceVatRule {
  ratePct: number
  isIncluded: boolean
  /** The printed VAT does not fit the marks on the lines, so it is spread over all of them. */
  ignoresMarks: boolean
  /** The part (0 to 1) of the goods with no VAT; a discount line with no mark of its own is split by it. */
  zeroShare: number
  /** The sign of the goods; a line with no mark and the other sign is a discount. */
  goodsSign: 1 | -1
  /**
   * What the owner should check: `no_vat` = no VAT is printed and the printed total is the sum of the lines, yet some
   * lines carry VAT; `zero_vat` = a VAT of 0 is printed over lines that are not marked as goods with no VAT.
   */
  doubt: 'no_vat' | 'zero_vat' | null
  /** -1 turns a credit note printed without a minus into an amount that is taken off. */
  sign: 1 | -1
}

export interface VatSplit {
  netAgorot: number
  grossAgorot: number
}

/** How far a printed total may be from the lines (rounding of the lines and of the bill), in agorot. */
const TOLERANCE = 100

/** Half an agora is rounded up, the same for a credit as for a purchase; float noise (3.4999999999999996) is dropped. */
const roundAway = (n: number): number => Math.sign(n) * Math.round(Number(Math.abs(n).toPrecision(15)))
const agorot = (n: number): number => roundAway(n * 100)
const isNear = (a: number, b: number): boolean => Math.abs(a - b) <= TOLERANCE

/** A line's amount in agorot: its total, else quantity x unit price; null when it has neither. */
export function lineAgorot(line: VatLine): number | null {
  const amount =
    typeof line.lineTotal === 'number'
      ? line.lineTotal
      : typeof line.quantity === 'number' && typeof line.unitPrice === 'number'
        ? line.quantity * line.unitPrice
        : null
  return amount !== null && Number.isFinite(amount) ? agorot(amount) : null
}

type Goods = Pick<InvoiceVatRule, 'ignoresMarks' | 'zeroShare' | 'goodsSign'>

/** A discount nobody marked follows the rate of the goods it is taken off. */
function isDiscount(line: VatLine, goodsSign: 1 | -1): boolean {
  if (line.vatZeroRated !== undefined) return false
  return (lineAgorot(line) ?? 0) * goodsSign < 0 || DISCOUNT.test(line.printedName ?? '')
}

function sums(lines: readonly VatLine[], goods: Goods): { zero: number; standard: number } {
  let zero = 0
  let standard = 0
  for (const line of lines) {
    const amount = lineAgorot(line) ?? 0
    let zeroPart = line.vatZeroRated === true ? amount : 0
    if (goods.ignoresMarks) zeroPart = 0
    else if (isDiscount(line, goods.goodsSign)) zeroPart = roundAway(amount * goods.zeroShare)
    zero += zeroPart
    standard += amount - zeroPart
  }
  return { zero, standard }
}

/** The sign of the goods and the part of them that carries no VAT. */
function goodsOf(lines: readonly VatLine[]): Goods {
  const goodsSign = lines.reduce((sum, line) => sum + (lineAgorot(line) ?? 0), 0) < 0 ? -1 : 1
  const goods = lines.filter((line) => !isDiscount(line, goodsSign))
  const { zero, standard } = sums(goods, { ignoresMarks: false, zeroShare: 0, goodsSign })
  const share = zero + standard === 0 ? 0 : zero / (zero + standard)
  return { ignoresMarks: false, zeroShare: Math.min(1, Math.max(0, share)), goodsSign }
}

function split(zero: number, standard: number, ratePct: number, isIncluded: boolean): VatSplit {
  if (isIncluded) return { netAgorot: zero + roundAway(standard / (1 + ratePct / 100)), grossAgorot: zero + standard }
  const net = zero + standard
  return { netAgorot: net, grossAgorot: net + roundAway((standard * ratePct) / 100) }
}

/** What the paper prints and the sums of its lines, in agorot and without the minus of a credit note. */
interface Reading {
  all: number
  standard: number
  /** VAT added on top of the lines that carry it, and of all the lines. */
  onTop: number
  onTopOfAll: number
  total: number | null
  /** Below 0 when it is money back while the goods are not: untaxed goods, less returned crates that carry VAT. */
  vat: number | null
}

function readingOf(invoice: VatInvoice, goods: Goods, ratePct: number): Reading {
  const { zero, standard } = sums(invoice.lines ?? [], goods)
  const all = Math.abs(zero + standard)
  const total = invoice.total === undefined ? null : agorot(invoice.total)
  const vat = invoice.vatAmount === undefined ? null : agorot(invoice.vatAmount)
  const isOpposite = invoice.isCreditNote !== true && vat !== null && total !== null && vat * total < 0
  return {
    all,
    standard: Math.abs(standard),
    onTop: Math.abs(roundAway((standard * ratePct) / 100)),
    onTopOfAll: roundAway((all * ratePct) / 100),
    total: total === null ? null : Math.abs(total),
    vat: vat === null ? null : Math.abs(vat) * (isOpposite ? -1 : 1)
  }
}

/** The printed total is above the lines by the VAT itself, so the prices of the lines do not include it. */
function isVatOnTop({ all, onTop, onTopOfAll, total }: Reading): boolean {
  const extra = total === null ? 0 : total - all
  return extra > TOLERANCE && (isNear(extra, onTop) || isNear(extra, onTopOfAll))
}

/** Do the prices include VAT: as the invoice says, unless its printed totals prove otherwise. */
function isIncludedBy(invoice: VatInvoice, reading: Reading): boolean {
  const { all, standard, onTop, onTopOfAll, total, vat } = reading
  if (invoice.vatIncluded === true) {
    const isSameVat = !vat || isNear(vat, (total ?? 0) - all)
    return !(isVatOnTop(reading) && isSameVat)
  }
  if (invoice.vatIncluded === false || total === null || vat === null) return false
  if (vat <= TOLERANCE || vat >= all || !isNear(total, all)) return false
  // The printed total is the lines, so the VAT is inside it; unless it is the VAT on top (a total before VAT was read).
  const off = (candidates: number[]): number => Math.min(...candidates.map((c) => Math.abs(c - vat)))
  return (
    off([all - all / (1 + onTopOfAll / all), standard - standard / (1 + onTopOfAll / all)]) < off([onTop, onTopOfAll])
  )
}

/** True when the prices on the lines include VAT. The rate is the invoice's own, else `fallbackRatePct`. */
export function hasVatInPrices(invoice: VatInvoice, fallbackRatePct: number): boolean {
  const reading = readingOf(invoice, goodsOf(invoice.lines ?? []), invoice.vatRatePct ?? fallbackRatePct)
  return isIncludedBy(invoice, reading)
}

/**
 * The VAT the paper prints, in agorot, when it can be trusted for these lines; else null and the marks on the lines
 * decide. A line removed at the scan makes the printed total differ from the lines, so its VAT is not used.
 */
function printedVat(invoice: VatInvoice, reading: Reading, isIncluded: boolean, byLines: number): number | null {
  const { all, onTop, total, vat } = reading
  if (vat === null) return null
  if (vat === 0) {
    if (invoice.lines?.some((l) => l.vatZeroRated === false)) return null
    // The printed total holds the VAT, so the 0 was misread.
    if (!isIncluded && isVatOnTop(reading)) return isNear(total! - all, onTop) ? null : total! - all
    return 0
  }
  if (vat >= all) return null
  // With no printed total to check against, the smaller VAT is used: never claim more than one of the two shows.
  if (total === null) return vat < byLines ? vat : null
  return isNear(total, isIncluded ? all : all + vat) ? vat : null
}

/** The rule of an invoice; `fallbackRatePct` is used when it stores no rate of its own (plan 921). */
export function invoiceVatRule(invoice: VatInvoice, fallbackRatePct: number): InvoiceVatRule {
  const lines = invoice.lines ?? []
  const ratePct = invoice.vatRatePct ?? fallbackRatePct
  const goods = goodsOf(lines)
  const reading = readingOf(invoice, goods, ratePct)
  const isIncluded = isIncludedBy(invoice, reading)
  const { all, standard, total } = reading
  const own = split(0, standard, ratePct, isIncluded)
  const byLines = own.grossAgorot - own.netAgorot
  const rule: InvoiceVatRule = {
    ...goods,
    ratePct,
    isIncluded,
    doubt: null,
    sign: invoice.isCreditNote === true && goods.goodsSign === 1 ? -1 : 1
  }
  const vat = printedVat(invoice, reading, isIncluded, byLines)
  if (vat === 0) return { ...rule, ratePct: 0, doubt: unmarkedGoods(lines).length ? 'zero_vat' : null }
  if (vat !== null) {
    const ignoresMarks = standard <= (isIncluded ? Math.max(0, vat) : 0)
    const base = ignoresMarks ? all : standard
    return { ...rule, ignoresMarks, ratePct: (vat / (isIncluded ? base - vat : base)) * 100 }
  }
  const isNonePrinted = invoice.vatAmount === undefined && total !== null && isNear(total, all)
  return isNonePrinted && !isIncluded && byLines > TOLERANCE ? { ...rule, doubt: 'no_vat' } : rule
}

/** The places in `lines` of the goods nobody marked, so they carry VAT; a discount follows them and is not one. */
export function unmarkedGoods(lines: readonly VatLine[]): number[] {
  const { goodsSign } = goodsOf(lines)
  return lines.flatMap((line, i) =>
    line.vatZeroRated !== undefined || lineAgorot(line) === 0 || isDiscount(line, goodsSign) ? [] : [i]
  )
}

/** The lines of one invoice (or some of them) without and with VAT, signed: a credit note is below 0. */
export function splitLines(lines: readonly VatLine[], rule: InvoiceVatRule): VatSplit {
  const { zero, standard } = sums(lines, rule)
  const s = split(zero, standard, rule.ratePct, rule.isIncluded)
  // `+ 0` keeps an empty credit note at 0, not -0.
  return { netAgorot: s.netAgorot * rule.sign + 0, grossAgorot: s.grossAgorot * rule.sign + 0 }
}

/** The printed VAT and the VAT the marks on the lines give, in agorot, when the two differ; else null. */
export function printedVatGap(
  invoice: VatInvoice,
  fallbackRatePct: number
): { printedAgorot: number; linesAgorot: number } | null {
  const ratePct = invoice.vatRatePct ?? fallbackRatePct
  const reading = readingOf(invoice, goodsOf(invoice.lines ?? []), ratePct)
  const isIncluded = isIncludedBy(invoice, reading)
  const own = split(0, reading.standard, ratePct, isIncluded)
  const byLines = own.grossAgorot - own.netAgorot
  // A printed 0 has its own question (`doubt: 'zero_vat'`).
  const printed = printedVat(invoice, reading, isIncluded, byLines)
  return !printed || isNear(printed, byLines) ? null : { printedAgorot: printed, linesAgorot: byLines }
}
