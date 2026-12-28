import { z } from 'zod'
import { MENU_IMPORT_MAX_DISHES, MENU_IMPORT_MAX_PRICE } from '../ai-menu-import.schema'
import { baseDocShape, NAME_MAX_LENGTH } from '../base.schema'
import { SOURCE_FILE_ID_MAX } from './stored-file.schema'

/**
 * Plan 882: a menu import kept until it is done (`menuImports`): the dishes read from one menu, their drafts and what
 * the user chose for each. A row in flight is stored as `idle`; "sent to the builder" is never stored.
 */
export const MENU_IMPORT_ROW_STATES = ['idle', 'ready', 'failed', 'saved', 'skipped'] as const
export type MenuImportRowState = (typeof MENU_IMPORT_ROW_STATES)[number]

/** The limits of a stored AI draft; the page trims to them before it saves. */
export const MENU_IMPORT_LIMITS = {
  fileName: 200,
  description: 500,
  unit: 40,
  recipeId: 100,
  ingredients: 100,
  steps: 100,
  step: 2000,
  equipment: 50
} as const

const unit = z.string().max(MENU_IMPORT_LIMITS.unit)
const recipeId = z.string().min(1).max(MENU_IMPORT_LIMITS.recipeId)

export const menuImportDraftSchema = z.strictObject({
  nameHebrew: z.string().max(NAME_MAX_LENGTH),
  recipe_type: z.enum(['dish', 'preparation']),
  yield_amount: z.number(),
  yield_unit: unit,
  ingredients: z
    .array(z.strictObject({ name: z.string().max(NAME_MAX_LENGTH), amount: z.number(), unit }))
    .max(MENU_IMPORT_LIMITS.ingredients),
  steps: z.array(z.string().max(MENU_IMPORT_LIMITS.step)).max(MENU_IMPORT_LIMITS.steps),
  equipment: z
    .array(z.strictObject({ name: z.string().max(NAME_MAX_LENGTH), quantity: z.number() }))
    .max(MENU_IMPORT_LIMITS.equipment)
    .optional()
})

export const menuImportRowSchema = z.strictObject({
  id: z.number().int().min(1),
  name: z.string().min(1).max(NAME_MAX_LENGTH),
  description: z.string().max(MENU_IMPORT_LIMITS.description),
  /** The printed selling price, with VAT, as read or corrected; an import kept before ADR 0041 has none. */
  price: z.number().positive().max(MENU_IMPORT_MAX_PRICE).optional(),
  selected: z.boolean(),
  state: z.enum(MENU_IMPORT_ROW_STATES),
  draft: menuImportDraftSchema.optional(),
  /** The user's own recipe or dish this row stands for; such a row is never drafted. */
  linkedRecipeId: recipeId.optional(),
  /** The draft was corrected in the recipe builder and saved. */
  fixed: z.boolean().optional(),
  savedRecipeId: recipeId.optional()
})
export type MenuImportRow = z.infer<typeof menuImportRowSchema>

export const menuImportSchema = z.strictObject({
  ...baseDocShape,
  /** The kept menu picture (a `source` file with purpose `menu`). */
  sourceFileId: z.string().min(1).max(SOURCE_FILE_ID_MAX).optional(),
  fileName: z.string().max(MENU_IMPORT_LIMITS.fileName),
  rows: z.array(menuImportRowSchema).max(MENU_IMPORT_MAX_DISHES),
  done: z.boolean()
})
export type MenuImportRecord = z.infer<typeof menuImportSchema>
