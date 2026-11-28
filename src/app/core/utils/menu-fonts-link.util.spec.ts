import { MENU_FONT_CATALOG } from '@schemas/menu-design/menu-font-catalog'
import { addMenuFontsLink, menuFontFamily, menuFontsHref, queueMenuFont } from './menu-fonts-link.util'

describe('menuFontsHref', () => {
  it('builds one Google Fonts stylesheet address with each family and its weights', () => {
    expect(menuFontsHref(['Heebo', 'Varela Round'])).toBe(
      'https://fonts.googleapis.com/css2?family=Heebo:wght@300;400;700&family=Varela+Round:wght@400&display=swap'
    )
  })

  it('never asks for a weight a family lacks', () => {
    for (const font of MENU_FONT_CATALOG) {
      const asked = new URL(menuFontsHref([font.family])).searchParams.get('family')!.split(':wght@')[1].split(';')
      expect(asked.length).withContext(font.family).toBeGreaterThan(0)
      expect(asked.every((weight) => font.weights.includes(Number(weight))))
        .withContext(font.family)
        .toBeTrue()
    }
  })

  it('reads the id of an older design as its family', () => {
    expect(menuFontsHref(['david-libre'])).toContain('family=David+Libre:wght@400;700')
  })

  it('names a repeated font once', () => {
    expect(menuFontsHref(['Alef', 'alef', 'Alef']).match(/family=/g)?.length).toBe(1)
  })

  it('leaves out a name that is not in the catalog', () => {
    expect(menuFontsHref(['Comic Sans', 'Alef&text=x'])).toBe('')
    expect(menuFontsHref([])).toBe('')
  })

  it('menuFontFamily quotes the family and adds a fallback of its category', () => {
    expect(menuFontFamily('David Libre')).toBe('"David Libre", serif')
    expect(menuFontFamily('Gveret Levin')).toBe('"Gveret Levin", cursive')
    expect(menuFontFamily('Comic Sans')).toBe('')
  })
})

describe('menu font links on the page', () => {
  let doc: Document

  const links = (): HTMLLinkElement[] => Array.from(doc.head.querySelectorAll('link[data-menu-fonts]'))

  beforeEach(() => (doc = document.implementation.createHTMLDocument()))

  it('adds one link for the fonts the page does not load yet', () => {
    addMenuFontsLink(doc, ['Heebo', 'Alef'])
    addMenuFontsLink(doc, ['Alef', 'Rubik Dirt', 'Comic Sans'])
    addMenuFontsLink(doc, ['Heebo'])
    expect(links().map((link) => link.getAttribute('data-menu-fonts'))).toEqual(['Heebo|Alef', 'Rubik Dirt'])
    expect(links()[1].href).toContain('family=Rubik+Dirt:wght@400&display=swap')
  })

  it('puts the fonts asked for in one turn into one link', (done) => {
    queueMenuFont(doc, 'Heebo')
    queueMenuFont(doc, 'Alef')
    expect(links()).toEqual([])
    setTimeout(() => {
      expect(links().map((link) => link.getAttribute('data-menu-fonts'))).toEqual(['Heebo|Alef'])
      done()
    })
  })
})
