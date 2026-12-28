import { z } from 'zod'
import { baseDocShape, nameField } from '../base.schema'
import { ingredientSchema, parLevelSchema } from './common.schema'

/** One supplier price on a product (plan 913 reuses it to remember a deleted supplier's price). */
export const productSourceSchema = z.strictObject({
  supplierId: z.string(),
  price: z.number(),
  addedBy: z.string().optional(),
  addedAt: z.number().optional(),
  /** @deprecated plan 881: a pack is a purchase unit now; pack* are read only until migration 0013 has run. */
  packSize: z.number().positive().optional(),
  packUnit: z.string().max(40).optional(),
  packPrice: z.number().positive().optional(),
  sku: z.string().max(40).optional(),
  supplierProductName: z.string().max(80).optional()
})

export const productSchema = z.strictObject({
  ...baseDocShape,
  nameHebrew: nameField,
  nameEnglish: nameField.optional(),
  baseUnit: z.string(),
  sources: z.array(productSourceSchema),
  /** Plan 913: the recipe and dish lines taken out when this product was deleted; a restore puts them back. Server-written. */
  removedFromRecipes: z.array(z.strictObject({
    collection: z.enum(['recipes', 'dishes']),
    docId: z.string(),
    index: z.number().int().min(0),
    line: ingredientSchema
  })).max(2000).optional(),
  purchaseOptions: z.array(z.strictObject({
    unitSymbol: z.string(),
    conversionRate: z.number(),
    priceOverride: z.number().optional(),
    uom: z.string().optional(),
    /** Plan 881: the suppliers that sell this unit; absent or empty = any supplier. */
    supplierIds: z.array(z.string()).max(50).optional(),
    barcode: z.string().regex(/^\d{6,14}$/).optional()
  })),
  /** Plan 881: units seen on an invoice whose amount is not known yet. Never feeds a cost. */
  pendingUnits: z.array(z.strictObject({
    unitSymbol: z.string().min(1).max(40),
    supplierId: z.string().optional(),
    price: z.number().positive().optional(),
    at: z.number(),
    invoiceId: z.string().optional()
  })).max(50).optional(),
  categories: z.array(z.string()),
  /** Bought with no VAT: the owner's own choice. Absent = decided by the category (`isZeroRatedProduct`). */
  vatZeroRated: z.boolean().optional(),
  yieldFactor: z.number(),
  allergens: z.array(z.string()),
  /** ADR 0041: nobody checked this product's allergens yet, so an empty list says nothing. false / absent = the list stands. */
  allergensUnchecked: z.boolean().optional(),
  minStockLevel: z.number(),
  expiryDaysDefault: z.number(),
  /** Plan 858: daily target in the base unit. */
  par: parLevelSchema.optional(),
  seeded: z.boolean().optional(),
  allergenSource: z.enum(['off', 'llm']).optional(),
  nutritionPer100g: z.strictObject({
    energyKcal: z.number().optional(),
    proteinG: z.number().optional(),
    carbsG: z.number().optional(),
    sugarsG: z.number().optional(),
    fatG: z.number().optional(),
    fiberG: z.number().optional(),
    sodiumG: z.number().optional(),
    cholesterolMg: z.number().optional()
  }).optional(),
  /** @deprecated legacy-import provenance; dropped when legacy-import scripts are archived (Phase 7) */
  legacyImport: z.boolean().optional(),
  /** @deprecated legacy-import provenance */
  legacyProductId: z.number().optional(),
  /** search helper written by seed/import */
  nameHebrewNormalized: z.string().optional(),
  /** Plan 885: the stored file this was made from. */
  sourceFileId: z.string().max(64).optional(),
  _masterId: z.string().optional(),
  _userModified: z.boolean().optional()
})
