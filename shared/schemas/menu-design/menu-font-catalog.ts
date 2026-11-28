/**
 * Plan 774: every free Google font that writes Hebrew, from the dated list `scripts/menu-fonts-catalog.mjs` writes.
 * A design stores the family name; the curated fonts of `menu-fonts.ts` are the suggestions and come first. Only a name
 * of this list ever reaches a font address or the CSS.
 */
import { GOOGLE_HEBREW_FONTS } from './google-hebrew-fonts.generated'
import { MENU_FONTS, type MenuFontKind } from './menu-fonts'

export interface CatalogFont {
  /** The family name, as CSS and the Google Fonts address write it. */
  family: string
  /** Google's category of the family. */
  category: string
  kind: MenuFontKind
  /** Every weight Google has for the family, ascending. */
  weights: readonly number[]
  /** One of the curated fonts. */
  suggested: boolean
}

const GOOGLE_FONTS_CSS = 'https://fonts.googleapis.com/css2'
/** The weights a menu asks for, of those a family has. */
const MENU_WEIGHTS = [300, 400, 700]

const KIND_OF_CATEGORY: Record<string, MenuFontKind> = {
  Serif: 'serif',
  'Sans Serif': 'sans',
  Monospace: 'sans',
  Display: 'display',
  Handwriting: 'hand'
}
const FALLBACK_OF_CATEGORY: Record<string, string> = {
  Serif: 'serif',
  'Sans Serif': 'sans-serif',
  Monospace: 'monospace',
  Display: 'sans-serif',
  Handwriting: 'cursive'
}
/** Words many family names share: they say nothing about which family was meant. */
const COMMON_WORDS = new Set(['hebrew', 'sans', 'serif', 'libre', 'one', 'new', 'mt', 'pro', 'std', 'regular', 'bold'])

function buildCatalog(): readonly CatalogFont[] {
  const rows = new Map(GOOGLE_HEBREW_FONTS.map(row => [row.family, row]))
  const suggested = MENU_FONTS.flatMap(font => {
    const row = rows.get(font.family)
    // A curated font keeps the kind it was chosen for.
    return row ? [{ ...row, kind: font.kind, suggested: true }] : []
  })
  const curated = new Set(suggested.map(font => font.family))
  const others = GOOGLE_HEBREW_FONTS.filter(row => !curated.has(row.family)).map(row => ({
    ...row,
    kind: KIND_OF_CATEGORY[row.category] ?? 'sans',
    suggested: false
  }))
  return [...suggested, ...others]
}

/** The suggested fonts in their curated order, then every other family by name. */
export const MENU_FONT_CATALOG: readonly CatalogFont[] = buildCatalog()

const BY_FAMILY = new Map(MENU_FONT_CATALOG.map(font => [font.family, font]))

/** A design saved before plan 774 holds a curated id (`heebo`): its family. Any other value is answered as it is. */
export function legacyFontFamily(value: unknown): unknown {
  return MENU_FONTS.find(font => font.id === value)?.family ?? value
}

/** True for a family name of the catalog, written exactly. */
export function isCatalogFont(family: string): boolean {
  return BY_FAMILY.has(family)
}

/** The catalog entry of a stored font value (a family name, or the id of an old design), or `undefined`. */
export function catalogFont(value: string): CatalogFont | undefined {
  return BY_FAMILY.get(legacyFontFamily(value) as string)
}

const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const words = (name: string): string[] =>
  name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word && !COMMON_WORDS.has(word))

/**
 * The closest catalog family to a font of this name and kind. The same name written another way (case, hyphens, spaces)
 * is that family. Otherwise, among the families of the kind: the most words in common with the name, then the closest
 * weight, then the catalog order (suggested first).
 */
export function nearestCatalogFont(name: string, kind: MenuFontKind, weight = 400): CatalogFont {
  const same = MENU_FONT_CATALOG.find(font => plain(font.family) === plain(name))
  if (same) return same
  const wanted = words(name)
  const shared = (font: CatalogFont): number => words(font.family).filter(word => wanted.includes(word)).length
  const distance = (font: CatalogFont): number => Math.min(...font.weights.map(own => Math.abs(own - weight)))
  const ofKind = MENU_FONT_CATALOG.filter(font => font.kind === kind)
  const candidates = ofKind.length ? ofKind : [...MENU_FONT_CATALOG]
  return candidates.sort((a, b) => shared(b) - shared(a) || distance(a) - distance(b))[0]
}

/** The CSS `font-family` value of a catalog font: the family, then a fallback of its category. */
export function fontStackOf(font: CatalogFont): string {
  return `"${font.family}", ${FALLBACK_OF_CATEGORY[font.category] ?? 'sans-serif'}`
}

/** The `family=` part of a Google Fonts address: only weights the family has. */
function familyQuery(font: CatalogFont): string {
  const wanted = font.weights.filter(weight => MENU_WEIGHTS.includes(weight))
  const weights = wanted.length ? wanted : font.weights.slice(0, 1)
  return `family=${encodeURIComponent(font.family).replace(/%20/g, '+')}:wght@${weights.join(';')}`
}

/**
 * One Google Fonts stylesheet address for the given fonts, each once; `''` when none is in the catalog. A name that is
 * not in the catalog never reaches the address.
 */
export function googleFontsHref(values: readonly string[]): string {
  const fonts = [...new Set(values.flatMap(value => catalogFont(value) ?? []))]
  return fonts.length ? `${GOOGLE_FONTS_CSS}?${fonts.map(familyQuery).join('&')}&display=swap` : ''
}
