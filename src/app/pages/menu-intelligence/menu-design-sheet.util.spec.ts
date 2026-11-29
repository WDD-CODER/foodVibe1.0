import type { MenuDesign } from '@schemas/entities/menu-design.schema'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { designCssVars } from '@schemas/menu-design/menu-template'
import { dividerMark, sheetClasses, sheetDesign, sheetStyle, sheetStyleParts } from './menu-design-sheet.util'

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
