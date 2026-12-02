/** Plan 764 (C-SETTINGS, map E9): the one rule for which design a menu wears, so the editor and the PDF agree. */
import type { MenuDesignDraft } from '../entities/menu-design.schema'
import { baseDesign } from './menu-base-templates'

/** Plan 777: the design id of the built-in plain look; a menu's `designId` and the business default may hold it. */
export const BASE_DESIGN_ID = 'base'

export interface ResolvableDesign {
  _id: string
  createdAt: number
  deletedAt?: number
}

/**
 * The menu's own live design, else the business default, else the first live design by `createdAt`, else the
 * `classic` base template. `BASE_DESIGN_ID`, as the menu's design or as the default, is the `classic` base template.
 * `designs` are the designs of the menu's business.
 */
export function resolveMenuDesign<T extends ResolvableDesign>(
  menu: { designId?: string } | null | undefined,
  designs: readonly T[],
  business: { menuDesign?: { defaultDesignId?: string } } | null | undefined
): T | MenuDesignDraft {
  const live = designs.filter(design => design.deletedAt === undefined)
  const chosen = (id: string | undefined): T | MenuDesignDraft | undefined => {
    if (id === BASE_DESIGN_ID) return baseDesign('classic')
    return id ? live.find(design => design._id === id) : undefined
  }
  const oldest = [...live].sort((a, b) => a.createdAt - b.createdAt)[0]
  return chosen(menu?.designId) ?? chosen(business?.menuDesign?.defaultDesignId) ?? oldest ?? baseDesign('classic')
}
