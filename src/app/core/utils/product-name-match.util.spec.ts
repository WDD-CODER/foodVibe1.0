import { foldProductName, matchProductName } from './product-name-match.util'

const mk = (...names: string[]) => names.map((nameHebrew, i) => ({ _id: `p${i}`, nameHebrew }))
const products = mk('עגבנייה', 'פטרוזיליה', 'מלח', 'ביצה', 'בצל ירוק', 'מלפפון', 'חלב', 'חלבה')
const hit = (name: string, list = products) => {
  const m = matchProductName(name, list)
  return m && m.kind !== 'ambiguous' ? m.product.nameHebrew : (m?.kind ?? null)
}

describe('matchProductName', () => {
  it('links plural, spelling variants and trailing space to עגבנייה', () => {
    expect(hit('עגבניות')).toBe('עגבנייה')
    expect(hit('עגבניה')).toBe('עגבנייה')
    expect(hit('עגבנייה ')).toBe('עגבנייה')
  })

  it('links a missing vowel letter and niqqud to פטרוזיליה', () => {
    expect(hit('פטרוזליה')).toBe('פטרוזיליה')
    expect(hit('פְּטְרוֹזִיליָה')).toBe('פטרוזיליה')
  })

  it('links plurals of one and several words', () => {
    expect(hit('ביצים')).toBe('ביצה')
    expect(hit('בצלים ירוקים')).toBe('בצל ירוק')
    expect(hit('מלפפונים')).toBe('מלפפון')
  })

  it('never merges חלב and חלבה', () => {
    expect(hit('חלבה')).toBe('חלבה')
    expect(hit('חלב')).toBe('חלב')
    expect(matchProductName('חלבה', mk('חלב'))).toBeNull()
    expect(matchProductName('חלב', mk('חלבה'))).toBeNull()
  })

  it('does not link a letter typo (that is the AI step)', () => {
    expect(matchProductName('פטרוזיליא', products)).toBeNull()
  })

  it('reports exact vs variant', () => {
    expect(matchProductName('מלח', products)?.kind).toBe('exact')
    expect(matchProductName('ביצים', products)?.kind).toBe('variant')
  })

  it('is ambiguous when two products fold to the same key, but exact still wins', () => {
    const twins = mk('עגבנייה', 'עגבניה')
    expect(matchProductName('עגבניות', twins)?.kind).toBe('ambiguous')
    const exact = matchProductName('עגבנייה', twins)
    expect(exact?.kind).toBe('exact')
    expect(exact && exact.kind === 'exact' && exact.product._id).toBe('p0')
  })

  it('returns null for an empty name or empty list', () => {
    expect(matchProductName('   ', products)).toBeNull()
    expect(matchProductName('מלח', [])).toBeNull()
  })

  it('does not match when the word counts differ', () => {
    expect(matchProductName('בצל', products)).toBeNull()
  })
})

describe('matchProductName own first (plan 933)', () => {
  type P = { _id: string; nameHebrew: string; _masterId?: string }
  const own = (_id: string, nameHebrew: string): P => ({ _id, nameHebrew })
  const starter = (_id: string, nameHebrew: string): P => ({ _id, nameHebrew, _masterId: 'm-' + _id })
  const idOf = (r: ReturnType<typeof matchProductName<P>>): string | undefined =>
    r && r.kind !== 'ambiguous' ? r.product._id : undefined

  it('links the own "חזה עוף" for the printed "חזה עוף טרי" (F-087)', () => {
    const r = matchProductName('חזה עוף טרי', [starter('s', 'חזה עוף טרי'), own('o', 'חזה עוף')])
    expect(r?.kind).toBe('variant')
    expect(idOf(r)).toBe('o')
  })

  it('an own product beats a starter with an equal name (F-010)', () => {
    const r = matchProductName('חזה עוף', [starter('s', 'חזה עוף'), own('o', 'חזה עוף')])
    expect(r?.kind).toBe('exact')
    expect(idOf(r)).toBe('o')
  })

  it('still links a starter product when only the starter catalog has the name', () => {
    const r = matchProductName('עגבניה', [starter('s', 'עגבניה'), own('o', 'חזה עוף')])
    expect(r?.kind).toBe('exact')
    expect(idOf(r)).toBe('s')
  })

  it('two own products inside the starter name are ambiguous, own first', () => {
    const r = matchProductName('חזה עוף טרי', [starter('s', 'חזה עוף טרי'), own('o1', 'חזה עוף'), own('o2', 'עוף טרי')])
    expect(r?.kind).toBe('ambiguous')
    if (r?.kind === 'ambiguous') expect(r.candidates.map((p) => p._id)).toEqual(['o1', 'o2', 's'])
  })
})

describe('foldProductName', () => {
  it('gives stem and stem+ה for a plural word', () => {
    expect(foldProductName('ביצים')).toEqual([['בצ', 'בצה']])
  })
})

describe('plan 944: abbreviation with a gershayim (F-064)', () => {
  it('תפו״א matches תפוחי אדמה among other products', () => {
    const m = matchProductName('תפו״א', mk('תפוחי אדמה', 'עגבניות', 'בצל'))
    expect(m?.kind).toBe('variant')
    expect(m && m.kind !== 'ambiguous' ? m.product.nameHebrew : '').toBe('תפוחי אדמה')
  })

  it('two fits stay ambiguous', () => {
    const m = matchProductName('תפו״א', mk('תפוחי אדמה', 'תפוזים אדומים', 'בצל'))
    expect(m?.kind).toBe('ambiguous')
  })

  it('a name with no gershayim behaves as before', () => {
    expect(matchProductName('תפוא', mk('תפוחי אדמה', 'בצל'))).toBeNull()
    expect(hit('עגבניות')).toBe('עגבנייה')
  })
})
