import { normalizeHebrew } from './recipe-match.util'
import { isOwnItem } from './own-first.util'

/** How a name matched: equal after normalising, or equal after folding plural and spelling variants. */
export type ProductNameMatch<T> =
  { kind: 'exact'; product: T } | { kind: 'variant'; product: T } | { kind: 'ambiguous'; candidates: T[] }

const FINAL_LETTERS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const PLURAL_ENDINGS = ['ים', 'ות']
const MIN_STEM_LENGTH = 3

const foldFinals = (s: string): string => s.replace(/[ךםןףץ]/g, (c) => FINAL_LETTERS[c])

/** Drops the vowel letters י and ו (spelling variants) while at least two letters remain. */
function dropVowelLetters(key: string): string {
  const dropped = key.replace(/[יו]/g, '')
  return dropped.length >= 2 ? dropped : key
}

/**
 * The comparison keys of one word: a plural ending (ים / ות on a stem of 3+ letters) gives the stem and
 * stem + «ה»; any other word gives itself. Final letters are folded and י / ו dropped in every key.
 */
export function foldProductWord(word: string): string[] {
  const ending = PLURAL_ENDINGS.find((e) => word.endsWith(e))
  const stem = ending ? word.slice(0, -ending.length) : word
  const raw = ending && stem.length >= MIN_STEM_LENGTH ? [stem, stem + 'ה'] : [word]
  return [...new Set(raw.map((k) => dropVowelLetters(foldFinals(k))))]
}

/** Keys per word of a whole name (niqqud, punctuation, case and spacing removed). */
export function foldProductName(name: string): string[][] {
  const normalized = normalizeHebrew(name ?? '')
  return normalized ? normalized.split(' ').map(foldProductWord) : []
}

function sameFolded(a: string[][], b: string[][]): boolean {
  return a.length > 0 && a.length === b.length && a.every((keys, i) => keys.some((k) => b[i].includes(k)))
}

/**
 * Finds the product a typed or pasted name means. Tier 1 `exact`: equal after `normalizeHebrew`.
 * Tier 2 `variant`: equal after plural / spelling folding, only when exactly one product fits
 * two fits are `ambiguous` (never picked silently). Null when nothing fits.
 */
export function matchProductName<T extends { nameHebrew: string; _masterId?: string | null }>(
  name: string,
  products: readonly T[]
): ProductNameMatch<T> | null {
  const query = normalizeHebrew(name ?? '')
  if (!query) return null
  const base = baseMatch(query, products)
  if (!base) return abbreviationMatch(name, products)
  const picked = base.kind === 'ambiguous' ? base.candidates : [base.product]
  if (picked.some(isOwnItem)) return base
  // Plan 933: only starter products fit. An own product whose words are all inside a fitting starter name
  // (or the other way round) wins; several such own products are ambiguous, own first.
  const pickedWords = picked.map((p) => foldProductName(p.nameHebrew))
  const near = products.filter((p) => {
    if (!isOwnItem(p)) return false
    const own = foldProductName(p.nameHebrew)
    return pickedWords.some((sw) => containsWords(sw, own) || containsWords(own, sw))
  })
  if (near.length === 1) return { kind: 'variant', product: near[0] }
  if (near.length > 1) return { kind: 'ambiguous', candidates: [...near, ...picked] }
  return base
}

const ABBREVIATION = /^([\u05D0-\u05EA]+)["״]([\u05D0-\u05EA]+)$/

/**
 * Plan 944: a short name written with a gershayim («תפו״א») stands for a two-word name: the letters before the mark
 * begin the first word, the letters after it begin the second. One product fits → variant; several → ambiguous.
 */
function abbreviationMatch<T extends { nameHebrew: string; _masterId?: string | null }>(
  name: string,
  products: readonly T[]
): ProductNameMatch<T> | null {
  const parts = ABBREVIATION.exec((name ?? '').trim())
  if (!parts) return null
  const first = foldFinals(parts[1])
  const second = foldFinals(parts[2])
  const fits = products.filter((p) => {
    const words = normalizeHebrew(p.nameHebrew ?? '')
      .split(' ')
      .map(foldFinals)
    return words.length >= 2 && words[0].startsWith(first) && words[1].startsWith(second)
  })
  if (fits.length === 1) return { kind: 'variant', product: fits[0] }
  if (fits.length > 1)
    return { kind: 'ambiguous', candidates: [...fits.filter(isOwnItem), ...fits.filter((p) => !isOwnItem(p))] }
  return null
}

const containsWords = (big: string[][], small: string[][]): boolean =>
  small.length > 0 && small.every((keys) => big.some((b) => keys.some((k) => b.includes(k))))

function baseMatch<T extends { nameHebrew: string; _masterId?: string | null }>(
  query: string,
  products: readonly T[]
): ProductNameMatch<T> | null {
  const equal = products.filter((p) => normalizeHebrew(p.nameHebrew ?? '') === query)
  const exact = equal.find(isOwnItem) ?? equal[0]
  if (exact) return { kind: 'exact', product: exact }
  const folded = foldProductName(query)
  const candidates = products.filter((p) => sameFolded(folded, foldProductName(p.nameHebrew)))
  const own = candidates.filter(isOwnItem)
  if (own.length === 1) return { kind: 'variant', product: own[0] }
  if (own.length > 1) return { kind: 'ambiguous', candidates: [...own, ...candidates.filter((p) => !isOwnItem(p))] }
  if (candidates.length === 1) return { kind: 'variant', product: candidates[0] }
  if (candidates.length > 1) return { kind: 'ambiguous', candidates }
  return null
}
