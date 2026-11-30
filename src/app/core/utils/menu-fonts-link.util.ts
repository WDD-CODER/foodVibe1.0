/**
 * Plans 765 and 774: loads menu fonts into the app itself, so it can write a name in its own font. The address and the
 * fallback come from the shared font catalog, as the menu template's do.
 */
import { catalogFont, fontStackOf, googleFontsHref } from '@schemas/menu-design/menu-font-catalog'

/** Marks the stylesheet links of menu fonts in `document.head`; the value lists the families the link loads. */
const FONTS_LINK_MARK = 'data-menu-fonts'

/** One stylesheet address for the given fonts, each once; `''` when there is none to load. */
export function menuFontsHref(families: readonly string[]): string {
  return googleFontsHref(families)
}

/** The CSS `font-family` value that draws a text in one catalog font; `''` for a font that is not in the catalog. */
export function menuFontFamily(family: string): string {
  const font = catalogFont(family)
  return font ? fontStackOf(font) : ''
}

/** Adds one stylesheet link to the page for those of the fonts that no link on it loads yet. */
export function addMenuFontsLink(doc: Document, families: readonly string[]): void {
  const links = Array.from(doc.head.querySelectorAll(`link[${FONTS_LINK_MARK}]`))
  const loaded = new Set(links.flatMap((link) => link.getAttribute(FONTS_LINK_MARK)?.split('|') ?? []))
  const wanted = [...new Set(families.flatMap((value) => catalogFont(value)?.family ?? []))].filter(
    (family) => !loaded.has(family)
  )
  if (!wanted.length) return
  const link = doc.createElement('link')
  link.rel = 'stylesheet'
  link.href = menuFontsHref(wanted)
  link.setAttribute(FONTS_LINK_MARK, wanted.join('|'))
  doc.head.appendChild(link)
}

const waiting = new WeakMap<Document, Set<string>>()

/** Like `addMenuFontsLink`, for fonts asked for one by one: those of one turn share one link. */
export function queueMenuFont(doc: Document, family: string): void {
  const batch = waiting.get(doc)
  if (batch) {
    batch.add(family)
    return
  }
  const first = new Set([family])
  waiting.set(doc, first)
  setTimeout(() => {
    waiting.delete(doc)
    addMenuFontsLink(doc, [...first])
  })
}
