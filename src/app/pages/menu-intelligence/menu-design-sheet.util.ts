/**
 * Plan 769 (map M2): which design a menu wears on the editor's paper sheet, and that design as the sheet's style
 * values. The fallback rule and the `--md-*` values are the shared ones, so the editor and the document agree.
 */
import type { MenuDesign, MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { type ResolvableDesign, resolveMenuDesign } from '@schemas/menu-design/menu-resolve'
import { type PagePicture, designCssVars, pagePicture } from '@schemas/menu-design/menu-template'

/** The properties the paper skin already reads, pointed at the design's own. */
const PAPER_PROPERTIES = {
  '--paper-sheet': 'var(--md-page)',
  '--paper-edge': 'var(--md-border)',
  '--paper-border': 'var(--md-border)',
  '--paper-gold': 'var(--md-accent)',
  '--paper-gold-line': 'var(--md-accent)',
  '--paper-brown': 'var(--md-section)'
}

/** The two the dish rows read: they are set on the dish list only, so the rows wear the design without changing. */
const DISH_LIST_PROPERTIES = {
  '--font-serif': 'var(--md-font-dish)',
  '--color-ink': 'var(--md-text)'
}

/** An A4 page, height over width: the least height of a picture sheet, and the shape of a picture not yet measured. */
export const A4_RATIO = 297 / 210

/** The parts of a picture that keep their size on a longer sheet: the top and bottom bands, and the two sides. */
const PICTURE_BAND = 0.22
const PICTURE_SIDE = 0.08

const DIVIDER_MARKS: Record<MenuDesignDraft['divider'], string> = {
  none: '',
  line: '',
  dots: '• • •',
  ornament: '✦'
}

export interface SheetStyleParts {
  /** For `.paper`. */
  paper: Record<string, string>
  /** For each `.dish-list`. */
  dishList: Record<string, string>
}

/**
 * The menu's own live design, else the business default, else the first live design by `createdAt`, else the
 * `classic` base design.
 */
export function sheetDesign<T extends ResolvableDesign = MenuDesign>(
  menu: { designId?: string } | null | undefined,
  designs: readonly T[],
  business: { menuDesign?: { defaultDesignId?: string } } | null | undefined
): T | MenuDesignDraft {
  return resolveMenuDesign(menu, designs, business)
}

/** The picture the sheet draws as a nine-slice; null for a colour, a texture and a repeating tile. */
export function sheetPicture(design: MenuDesignDraft): PagePicture | null {
  if (design.background.imageFit === 'tile') return null
  return pagePicture(design.background, designCssVars(design)['--md-page'])
}

/**
 * A length in percent of the sheet's width. The sheet's holder is the CSS size container, so `cqi` is that width.
 */
function ofSheetWidth(fraction: number): string {
  return `${Math.round(fraction * 100000) / 1000}cqi`
}

/**
 * The picture on a sheet of any height, as a nine-slice: the top and bottom bands keep the picture's own shape at the
 * sheet's width, only the calm middle grows (it repeats, downwards), and the sheet is at least one A4 page tall. The
 * text stays out of the two bands. `ratio` is the picture's height over its width. Empty without a picture.
 */
export function sheetBackground(design: MenuDesignDraft, ratio: number = A4_RATIO): Record<string, string> {
  const picture = sheetPicture(design)
  if (!picture) return {}
  const band = ofSheetWidth(PICTURE_BAND * ratio)
  return {
    '--md-bg': designCssVars(design)['--md-page'],
    '--md-veil': picture.veil ?? 'transparent',
    'border-image-source': `url("${picture.url}")`,
    'border-image-slice': `${PICTURE_BAND * 100}% ${PICTURE_SIDE * 100}% fill`,
    'border-image-width': `${band} ${ofSheetWidth(PICTURE_SIDE)}`,
    'border-image-repeat': 'stretch round',
    'min-block-size': ofSheetWidth(A4_RATIO),
    'padding-block': band
  }
}

/** The picture's height over its width; null when it cannot be loaded. */
export function measurePictureRatio(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image.naturalWidth > 0 ? image.naturalHeight / image.naturalWidth : null)
    image.onerror = () => resolve(null)
    image.src = url
  })
}

/** Every style value the design puts on the sheet. */
export function sheetStyle(design: MenuDesignDraft, pictureRatio?: number): Record<string, string> {
  return {
    ...designCssVars(design),
    ...PAPER_PROPERTIES,
    ...DISH_LIST_PROPERTIES,
    ...sheetBackground(design, pictureRatio)
  }
}

/** `sheetStyle`, split between the sheet and its dish lists. */
export function sheetStyleParts(design: MenuDesignDraft, pictureRatio?: number): SheetStyleParts {
  const paper = sheetStyle(design, pictureRatio)
  for (const property of Object.keys(DISH_LIST_PROPERTIES)) delete paper[property]
  return { paper, dishList: { ...DISH_LIST_PROPERTIES } }
}

/** The classes of a designed sheet: its frame and its divider kind, and whether it draws a picture. */
export function sheetClasses(design: MenuDesignDraft): string {
  const classes = `paper--designed paper--frame-${design.frame.style} paper--divider-${design.divider}`
  return sheetPicture(design) ? `${classes} paper--picture` : classes
}

/** The text between the sheet's parts; empty for a plain line or no divider. */
export function dividerMark(design: MenuDesignDraft): string {
  return DIVIDER_MARKS[design.divider]
}
