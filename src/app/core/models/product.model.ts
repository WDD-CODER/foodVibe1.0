/** Plan 858: a daily target. base = every day; byWeekday has 7 entries (0 = Sunday), null = same as base. */
export interface ParLevel {
  base?: number
  byWeekday?: (number | null)[]
}

export interface NutritionPer100g {
  energyKcal?: number
  proteinG?: number
  carbsG?: number
  sugarsG?: number
  fatG?: number
  fiberG?: number
  sodiumG?: number
  cholesterolMg?: number
}

export interface PurchaseOption_ {
  unitSymbol: string
  conversionRate: number
  priceOverride?: number
  uom?: string
  /** Plan 881: the suppliers that sell this unit; absent or empty = any supplier. */
  supplierIds?: string[]
  /** Digits, 6-14. */
  barcode?: string
}

/** Plan 881: a purchase unit seen on an invoice whose amount is not known yet. */
export interface PendingUnit {
  unitSymbol: string
  supplierId?: string
  /** The printed price of one unit: a hint only, never a cost. */
  price?: number
  at: number
  invoiceId?: string
}

/** One supplier's offering of this product — price per base_unit. */
export interface ProductSource {
  supplierId: string
  /** Always stored; the key is absent in a staff read (ADR 0038), so test it with `isPriceHidden`. */
  price: number
  addedBy?: string
  addedAt?: number
  /** @deprecated plan 881: a pack is a purchase unit; read only. Base units in one pack at this supplier. */
  packSize?: number
  /** @deprecated The supplier's pack name (sack, carton). */
  packUnit?: string
  /** @deprecated Price of one pack. */
  packPrice?: number
  /** The supplier's own code for the product. */
  sku?: string
  /** The supplier's own name for the product. */
  supplierProductName?: string
}

export interface Product {
  _id: string
  nameHebrew: string
  baseUnit: string
  sources: ProductSource[]
  purchaseOptions: PurchaseOption_[]
  /** Plan 881 */
  pendingUnits?: PendingUnit[]
  categories: string[]
  /** Bought with no VAT: the owner's own choice. Absent = decided by the category (`isZeroRatedProduct`). */
  vatZeroRated?: boolean
  yieldFactor: number
  allergens: string[]
  /** ADR 0041: nobody checked the allergens yet, so an empty list says nothing. false / absent = the list stands. */
  allergensUnchecked?: boolean
  minStockLevel: number
  expiryDaysDefault: number
  /** Plan 858: daily target in the base unit (base = all days; byWeekday[0] = Sunday, null = same as base). */
  par?: ParLevel
  /** Epoch ms when the product was first added (set on create, preserved on update) */
  createdAt?: number
  /** Id of the team member who created it (plan 428: staff may edit only their own). */
  createdBy?: string
  updatedAt?: number
  /** English translation of the product name — populated by catalog seeder */
  nameEnglish?: string
  /** True for products inserted by the catalog seeder pipeline */
  seeded?: boolean
  /** Provenance of allergen data: "off" = Open Food Facts, "llm" = AI-inferred */
  allergenSource?: 'off' | 'llm'

  /** @deprecated Migration shim — use sources */
  buy_price_global_?: number
  /** @deprecated Migration shim — use sources */
  supplierIds_?: string[]
  /** Nutritional data per 100g — populated by catalog seeder (Open Food Facts) */
  nutritionPer100g?: NutritionPer100g
  /** Set at signup-time clone (points to __master__'s original _id) or after a manual
   *  push-to-master (Plan 322). Absent for a product that's never been linked to master. */
  _masterId?: string
  /** Set to false right after a save that matches master (so sync-master's Rule 2 can still
   *  manage it); true once the user's own edit diverges from master. */
  _userModified?: boolean
  /** Plan 885: the stored file this product was made from. */
  sourceFileId?: string
}
