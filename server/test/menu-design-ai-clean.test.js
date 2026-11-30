'use strict'
/** Plan 766 — the prompts of the menu designer's AI and the cleaning that keeps only valid designs. Pure. */

const { menuDesignDraftSchema } = require('../generated/schemas/entities/menu-design.schema')
const { MENU_BASE_TEMPLATES, baseDesign } = require('../generated/schemas/menu-design/menu-base-templates')
const { MENU_FONTS } = require('../generated/schemas/menu-design/menu-fonts')
const { MENU_FONT_CATALOG } = require('../generated/schemas/menu-design/menu-font-catalog')
const { MENU_TEXTURE_IDS } = require('../generated/schemas/menu-design/menu-textures')
const { menuDesignPrompt, cleanRefinedDesign, designFromMenuPicture } = require('../utils/menu-design-ai')

const PICTURE = 'https://res.cloudinary.com/demo/image/upload/bg.jpg'
const LOGO = 'https://res.cloudinary.com/demo/image/upload/logo.png'

const draft = (extra = {}) => ({ ...baseDesign('modern'), origin: 'ai', ...extra })
const mine = () => ({
  ...baseDesign('rustic'),
  background: { kind: 'image', imageUrl: PICTURE, imageFit: 'cover', veil: 0.3 },
  logo: { url: LOGO, size: 'l', placement: 'top' },
  fixedTexts: { businessName: 'מסעדת הים', contactLine: '03-5551234' },
})

describe('menuDesignPrompt', () => {
  it('lists every font, texture and key of a design for a refine', () => {
    const prompt = menuDesignPrompt('refine')
    const families = MENU_FONTS.map(font => font.family)
    for (const id of [...families, ...MENU_TEXTURE_IDS, ...MENU_BASE_TEMPLATES]) expect(prompt).toContain(`"${id}"`)
    for (const key of Object.keys(baseDesign('classic'))) expect(prompt).toContain(`"${key}"`)
    expect(prompt).toContain('Hebrew restaurant menu')
    expect(prompt).toContain('Do not add any other key')
  })

  it.each(['refine', 'look'])('%s asks for the family name of the font as seen', kind => {
    expect(menuDesignPrompt(kind)).toContain('"family" is the family name of the font as you see it')
  })

  it('asks a refine to change as little as the request needs', () => {
    expect(menuDesignPrompt('refine')).toContain('as little else as possible')
  })
})

describe('the fonts of an answer', () => {
  const kindOf = family => MENU_FONT_CATALOG.find(font => font.family === family)?.kind
  const fromPicture = async fonts => {
    const answers = {
      clean: { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'x' } }] } }] },
      look: { candidates: [{ content: { parts: [{ text: JSON.stringify({ fonts }) }] } }] },
    }
    const ask = async step => ({ kind: 'ok', data: answers[step] })
    return (await designFromMenuPicture({ mimeType: 'image/png', data: 'x' }, ask)).draft.fonts
  }

  it('keeps a named font of the catalog, whatever kind the answer gives it', async () => {
    expect(await fromPicture({
      title: { family: 'Rubik Dirt', kind: 'serif', weight: 400 },
      section: { family: 'Gveret Levin', kind: 'hand' },
      dish: { family: 'IBM Plex Sans Hebrew' },
    })).toEqual({ title: 'Rubik Dirt', section: 'Gveret Levin', dish: 'IBM Plex Sans Hebrew' })
  })

  it('stands the nearest catalog family of the same kind in for any other name', async () => {
    const fonts = await fromPicture({
      title: { family: 'Rubik Wet', kind: 'display', weight: 400 },
      section: { family: 'Narkisim', kind: 'serif', weight: 400 },
      dish: { family: 'gveret-levin', kind: 'hand', weight: 400 },
    })
    expect(fonts.title).toBe('Rubik Wet Paint')
    expect(kindOf(fonts.section)).toBe('serif')
    expect(fonts.dish).toBe('Gveret Levin')
  })

  it('keeps the base font for a slot that names neither a font nor a kind', async () => {
    expect(await fromPicture({ title: {}, section: { kind: 'comic' } })).toEqual(baseDesign('classic').fonts)
  })

  it('cleans the fonts of a refined design the same way', () => {
    const fonts = { title: { family: 'Rubik Dirt', kind: 'display' }, section: 'david-libre', dish: 'Comic Neue' }
    const { design, fallback } = cleanRefinedDesign(draft({ fonts }), mine())
    expect(fallback).toBe(false)
    expect(design.fonts.title).toBe('Rubik Dirt')
    expect(design.fonts.section).toBe('David Libre')
    // A bare unknown name takes the kind of the slot it replaces: the current design's dish font.
    expect(kindOf(design.fonts.dish)).toBe(kindOf(mine().fonts.dish))
  })
})

describe('cleanRefinedDesign', () => {
  it("keeps the chef's picture, logo and texts whatever the answer says", () => {
    const current = mine()
    const answer = draft({
      background: { kind: 'image', imageUrl: 'https://res.cloudinary.com/other.jpg', imageFit: 'tile', veil: 0.5 },
      logo: { size: 's', placement: 'none' },
      fixedTexts: { businessName: 'invented' },
    })
    const { design, fallback } = cleanRefinedDesign(answer, current)
    expect(fallback).toBe(false)
    expect(design.background).toEqual({ kind: 'image', imageUrl: PICTURE, imageFit: 'tile', veil: 0.5 })
    expect(design.logo).toEqual(current.logo)
    expect(design.fixedTexts).toEqual(current.fixedTexts)
    expect(design.fonts).toEqual(answer.fonts)
    expect(design.origin).toBe('ai')
  })

  it('takes a new background kind without carrying the picture over', () => {
    const answer = draft({ background: { kind: 'color', imageUrl: PICTURE, imageFit: 'cover', veil: 0 } })
    const { design } = cleanRefinedDesign(answer, mine())
    expect(design.background).toEqual({ kind: 'color', imageFit: 'cover', veil: 0 })
  })

  it('marks the changed design as made by the AI and passes the schema', () => {
    const { design } = cleanRefinedDesign(draft({ origin: 'manual' }), mine())
    expect(design.origin).toBe('ai')
    expect(menuDesignDraftSchema.safeParse(design).success).toBe(true)
  })

  it.each([
    ['a font that names nothing', draft({ fonts: { title: 7, section: 'Heebo', dish: 'Heebo' } })],
    ['a font slot that is missing', draft({ fonts: { title: 'Heebo', section: 'Heebo' } })],
    ['an extra key', { ...draft(), css: 'body {}' }],
    ['a colour that is not six hex digits', draft({ colors: { ...draft().colors, page: 'red' } })],
    ['a divider that does not exist', draft({ divider: 'stars' })],
    ['a text', 'not a design'],
    ['nothing', undefined],
    ['null', null],
    ['a list', []],
  ])('answers the current design unchanged for %s', (_name, raw) => {
    const current = mine()
    expect(cleanRefinedDesign(raw, current)).toEqual({ design: current, fallback: true })
  })

  it('refuses an image background when the current design has no picture', () => {
    const current = baseDesign('classic')
    const answer = draft({ background: { kind: 'image', imageUrl: PICTURE, imageFit: 'cover', veil: 0 } })
    expect(cleanRefinedDesign(answer, current)).toEqual({ design: current, fallback: true })
  })
})
