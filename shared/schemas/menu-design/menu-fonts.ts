/**
 * Plan 764 (C-TEMPLATE): the curated fonts of menu designs. Every font draws Hebrew; all come from Google Fonts. Since
 * plan 774 they are the suggestions: a design may use any family of `menu-font-catalog.ts`, which holds the weights.
 */

export type MenuFontKind = 'serif' | 'sans' | 'display' | 'hand'

export interface MenuFont {
  /** What a design saved before plan 774 holds instead of the family. */
  id: string
  /** CSS font family name. */
  family: string
  kind: MenuFontKind
}

export const MENU_FONTS = [
  { id: 'heebo', family: 'Heebo', kind: 'sans' },
  { id: 'rubik', family: 'Rubik', kind: 'sans' },
  { id: 'assistant', family: 'Assistant', kind: 'sans' },
  { id: 'alef', family: 'Alef', kind: 'sans' },
  { id: 'varela-round', family: 'Varela Round', kind: 'sans' },
  { id: 'frank-ruhl-libre', family: 'Frank Ruhl Libre', kind: 'serif' },
  { id: 'david-libre', family: 'David Libre', kind: 'serif' },
  { id: 'noto-serif-hebrew', family: 'Noto Serif Hebrew', kind: 'serif' },
  { id: 'bellefair', family: 'Bellefair', kind: 'serif' },
  { id: 'secular-one', family: 'Secular One', kind: 'display' },
  { id: 'suez-one', family: 'Suez One', kind: 'display' },
  { id: 'karantina', family: 'Karantina', kind: 'display' },
  { id: 'amatic-sc', family: 'Amatic SC', kind: 'hand' },
  { id: 'miriam-libre', family: 'Miriam Libre', kind: 'sans' }
] as const satisfies readonly MenuFont[]
