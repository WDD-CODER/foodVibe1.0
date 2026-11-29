import type { MenuDesign } from '@schemas/entities/menu-design.schema'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { designCssVars } from '@schemas/menu-design/menu-template'
import {
  A4_RATIO,
  dividerMark,
  measurePictureRatio,
  sheetBackground,
  sheetClasses,
  sheetDesign,
  sheetPicture,
  sheetStyle,
  sheetStyleParts
} from './menu-design-sheet.util'

function design(_id: string, createdAt: number, extra: Partial<MenuDesign> = {}): MenuDesign {
  return {
    ...baseDesign('modern'),
    _id,
    schemaVersion: 2,
    businessId: 'b1',
    createdBy: 'u1',
    createdAt,
    updatedAt: createdAt,
    name: _id,
    ...extra
  } as MenuDesign
}

describe('sheetDesign', () => {
  const designs = [design('newer', 20), design('older', 10), design('chosen', 30), design('gone', 1, { deletedAt: 2 })]
  const business = { menuDesign: { defaultDesignId: 'newer' } }

  it('takes the menu own live design', () => {
    expect(sheetDesign({ designId: 'chosen' }, designs, business)).toBe(designs[2])
  })

  it('takes the business default for a menu without a design', () => {
    expect(sheetDesign({}, designs, business)).toBe(designs[0])
  })

  it('takes the default for a menu whose design was deleted or is unknown', () => {
    expect(sheetDesign({ designId: 'gone' }, designs, business)).toBe(designs[0])
    expect(sheetDesign({ designId: 'nope' }, designs, business)).toBe(designs[0])
  })

  it('takes the oldest live design when there is no default', () => {
    expect(sheetDesign({}, designs, null)).toBe(designs[1])
  })

  it('takes the classic base design when there are no designs', () => {
    expect(sheetDesign({ designId: 'chosen' }, [], business)).toEqual(baseDesign('classic'))
  })

  it('takes the classic base design for a menu that wears the plain look', () => {
    expect(sheetDesign({ designId: 'base' }, designs, business)).toEqual(baseDesign('classic'))
  })

  it('takes the classic base design for a business default of the plain look', () => {
    expect(sheetDesign({}, designs, { menuDesign: { defaultDesignId: 'base' } })).toEqual(baseDesign('classic'))
  })
})

describe('the picture on a long sheet', () => {
  const url = 'https://res.cloudinary.com/demo/image/upload/menu.png'
  const pictured = (extra: Partial<MenuDesign['background']> = {}) => ({
    ...baseDesign('classic'),
    background: { kind: 'image' as const, imageUrl: url, imageFit: 'cover' as const, veil: 0.4, ...extra }
  })

  it('draws the picture as a nine-slice with fixed top and bottom bands and repeating sides, never as cover', () => {
    const style = sheetStyle(pictured())

    expect(style['border-image-source']).toBe(`url("${url}")`)
    expect(style['border-image-slice']).toBe('22% 8% fill')
    expect(style['border-image-repeat']).toBe('stretch round')
    expect(style['border-image-width']).toBe('31.114cqi 8cqi')
    expect(style['padding-block']).toBe('31.114cqi')
    expect(style['min-block-size']).toBe('141.429cqi')
    expect(style['--md-bg']).toBe(baseDesign('classic').colors.page)
    expect(style['--md-veil']).toBe('rgba(251, 247, 238, 0.4)')
    expect(Object.values(style).join(' ')).not.toContain('cover')
    expect(sheetClasses(pictured())).toContain('paper--picture')
  })

  it('sizes the bands from the picture own shape, and keeps the A4 least height', () => {
    const square = sheetBackground(pictured(), 1)
    expect(square['border-image-width']).toBe('22cqi 8cqi')
    expect(square['padding-block']).toBe('22cqi')
    expect(square['min-block-size']).toBe(sheetBackground(pictured(), A4_RATIO)['min-block-size'])
  })

  it('has no veil layer for a veil of 0', () => {
    expect(sheetBackground(pictured({ veil: 0 }))['--md-veil']).toBe('transparent')
  })

  it('leaves a texture, a colour, a repeating tile and a foreign address as they are', () => {
    const others = [
      baseDesign('classic'),
      baseDesign('modern'),
      pictured({ imageFit: 'tile' }),
      pictured({ imageUrl: 'https://example.com/menu.png' })
    ]
    for (const other of others) {
      expect(sheetPicture(other)).toBeNull()
      expect(sheetBackground(other)).toEqual({})
      expect(sheetStyle(other)['--md-bg']).toBe(designCssVars(other)['--md-bg'])
      expect(sheetClasses(other)).not.toContain('paper--picture')
    }
  })

  it('reads the shape of a picture, and null for one that cannot load', async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 20
    canvas.height = 30
    expect(await measurePictureRatio(canvas.toDataURL())).toBe(1.5)
    expect(await measurePictureRatio('data:image/png;base64,AAAA')).toBeNull()
  })
})

describe('sheetStyle', () => {
  const classic = baseDesign('classic')

  it('holds every --md-* value of the shared template', () => {
    const style = sheetStyle(classic)
    for (const [property, value] of Object.entries(designCssVars(classic))) {
      expect(style[property]).withContext(property).toBe(value)
    }
  })

  it('points the paper skin properties at the design', () => {
    expect(sheetStyle(classic)).toEqual({
      ...designCssVars(classic),
      '--paper-sheet': 'var(--md-page)',
      '--paper-edge': 'var(--md-border)',
      '--paper-border': 'var(--md-border)',
      '--paper-gold': 'var(--md-accent)',
      '--paper-gold-line': 'var(--md-accent)',
      '--paper-brown': 'var(--md-section)',
      '--font-serif': 'var(--md-font-dish)',
      '--color-ink': 'var(--md-text)'
    })
  })

  it('splits the dish font and text colour off for the dish list', () => {
    const { paper, dishList } = sheetStyleParts(classic)
    expect(dishList).toEqual({ '--font-serif': 'var(--md-font-dish)', '--color-ink': 'var(--md-text)' })
    expect(paper['--font-serif']).toBeUndefined()
    expect(paper['--color-ink']).toBeUndefined()
    expect({ ...paper, ...dishList }).toEqual(sheetStyle(classic))
  })
})

describe('sheet classes and divider', () => {
  it('names the frame and the divider of the design', () => {
    expect(sheetClasses(baseDesign('classic'))).toBe('paper--designed paper--frame-double paper--divider-ornament')
  })

  it('writes a mark only for the dots and ornament dividers', () => {
    const classic = baseDesign('classic')
    expect(dividerMark({ ...classic, divider: 'ornament' })).toBe('✦')
    expect(dividerMark({ ...classic, divider: 'dots' })).toBe('• • •')
    expect(dividerMark({ ...classic, divider: 'line' })).toBe('')
    expect(dividerMark({ ...classic, divider: 'none' })).toBe('')
  })
})
