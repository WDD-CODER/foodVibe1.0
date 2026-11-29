/**
 * Plan 769 (map M2): which design a menu wears on the editor's paper sheet, and that design as the sheet's style
 * values. The fallback rule and the `--md-*` values are the shared ones, so the editor and the document agree.
 */
import type { MenuDesign, MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { type ResolvableDesign, resolveMenuDesign } from '@schemas/menu-design/menu-resolve'
import { designCssVars } from '@schemas/menu-design/menu-template'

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

/** Every style value the design puts on the sheet. */
export function sheetStyle(design: MenuDesignDraft): Record<string, string> {
  return { ...designCssVars(design), ...PAPER_PROPERTIES, ...DISH_LIST_PROPERTIES }
}

/** `sheetStyle`, split between the sheet and its dish lists. */
export function sheetStyleParts(design: MenuDesignDraft): SheetStyleParts {
  const paper = sheetStyle(design)
  for (const property of Object.keys(DISH_LIST_PROPERTIES)) delete paper[property]
  return { paper, dishList: { ...DISH_LIST_PROPERTIES } }
}

/** The classes of a designed sheet: its frame and its divider kind. */
export function sheetClasses(design: MenuDesignDraft): string {
  return `paper--designed paper--frame-${design.frame.style} paper--divider-${design.divider}`
}

/** The text between the sheet's parts; empty for a plain line or no divider. */
export function dividerMark(design: MenuDesignDraft): string {
  return DIVIDER_MARKS[design.divider]
}
