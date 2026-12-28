import { z } from 'zod'
import { NAME_MAX_LENGTH } from './base.schema'

/**
 * The kitchen file ("pack") a platform admin loads to prepare a restaurant's account before the first visit (ADR 0041).
 * Everything in it is data from outside: checked here in full before anything is written.
 */

export const KITCHEN_PACK_FORMAT = 'foodvibe-kitchen'
/** The biggest file the server takes, in bytes. */
export const KITCHEN_PACK_MAX_BYTES = 2 * 1024 * 1024
export const KITCHEN_PACK_MAX_PRODUCTS = 300
export const KITCHEN_PACK_MAX_DISHES = 150
export const KITCHEN_PACK_MAX_LINES = 40

const MONEY_MAX = 100000
const packName = z.string().trim().min(1).max(NAME_MAX_LENGTH)
const packKey = z.string().min(1).max(200)

/** The unit a product is priced and weighed in: 1000 g, 1000 ml or 1 unit. */
export const PACK_BASES = ['g', 'ml', 'unit'] as const
export type PackBase = (typeof PACK_BASES)[number]

export const kitchenPackProductSchema = z.strictObject({
  key: packKey,
  name: packName,
  base: z.enum(PACK_BASES),
  /** Shekels without VAT for 1000 g, 1000 ml or 1 unit. */
  price: z.number().positive().max(MONEY_MAX),
  /** The share left after trimming. */
  yield: z.number().positive().max(1),
  group: z.string().max(60),
  guess: z.boolean()
})
export type KitchenPackProduct = z.infer<typeof kitchenPackProductSchema>

export const kitchenPackLineSchema = z.strictObject({
  key: packKey,
  amount: z.number().positive().max(1000000),
  unit: z.enum(PACK_BASES),
  /** The chef confirmed the amount; absent = our estimate. */
  fixed: z.boolean().optional()
})
export type KitchenPackLine = z.infer<typeof kitchenPackLineSchema>

export const kitchenPackDishSchema = z.strictObject({
  name: packName,
  course: z.string().trim().max(80),
  priceWithVat: z.number().positive().max(MONEY_MAX).optional(),
  lines: z.array(kitchenPackLineSchema).min(1).max(KITCHEN_PACK_MAX_LINES),
  cost: z.strictObject({ low: z.number().min(0), mid: z.number().min(0), high: z.number().min(0) }),
  note: z.string().max(2000)
})
export type KitchenPackDish = z.infer<typeof kitchenPackDishSchema>

/** What one line costs by the file's own rule: a weight or a volume is after trimming, a unit is taken as bought. */
export function packLineCost(product: KitchenPackProduct, amount: number): number {
  return product.base === 'unit' ? amount * product.price : (amount / product.yield) * (product.price / 1000)
}

export function packDishCost(dish: KitchenPackDish, productByKey: ReadonlyMap<string, KitchenPackProduct>): number {
  return dish.lines.reduce((sum, line) => {
    const product = productByKey.get(line.key)
    return product ? sum + packLineCost(product, line.amount) : sum
  }, 0)
}

/** One agora, with room for the last bit of a floating number. */
const COST_TOLERANCE = 0.01 + 1e-6

export const kitchenPackSchema = z
  .strictObject({
    format: z.literal(KITCHEN_PACK_FORMAT),
    version: z.literal(1),
    madeAt: z.number().positive(),
    kitchen: z.strictObject({ name: packName, kind: z.enum(['restaurant', 'catering']) }),
    vatPct: z.number().min(0).max(100),
    products: z.array(kitchenPackProductSchema).min(1).max(KITCHEN_PACK_MAX_PRODUCTS),
    dishes: z.array(kitchenPackDishSchema).min(1).max(KITCHEN_PACK_MAX_DISHES)
  })
  .superRefine((pack, ctx) => {
    const byKey = new Map<string, KitchenPackProduct>()
    pack.products.forEach((product, i) => {
      if (byKey.has(product.key))
        ctx.addIssue({ code: 'custom', path: ['products', i, 'key'], message: 'PACK_KEY_TWICE' })
      byKey.set(product.key, product)
    })
    pack.dishes.forEach((dish, d) => {
      let isWhole = true
      dish.lines.forEach((line, i) => {
        const product = byKey.get(line.key)
        if (!product) {
          isWhole = false
          ctx.addIssue({ code: 'custom', path: ['dishes', d, 'lines', i, 'key'], message: 'PACK_UNKNOWN_PRODUCT' })
        } else if (product.base !== line.unit) {
          isWhole = false
          ctx.addIssue({ code: 'custom', path: ['dishes', d, 'lines', i, 'unit'], message: 'PACK_WRONG_UNIT' })
        }
      })
      if (isWhole && Math.abs(packDishCost(dish, byKey) - dish.cost.mid) > COST_TOLERANCE) {
        ctx.addIssue({ code: 'custom', path: ['dishes', d, 'cost', 'mid'], message: 'PACK_COST_DIFFERS' })
      }
    })
  })
export type KitchenPack = z.infer<typeof kitchenPackSchema>

/** The state of a kitchen a platform admin prepared from a file; `handedOverAt` is set once a real owner took it. */
export const preparedKitchenSchema = z.strictObject({
  at: z.number(),
  /** userId of the platform admin who loaded the file. */
  by: z.string().min(1),
  /** SHA-256 of the file's content (without `madeAt`): the same file is never loaded twice. */
  contentHash: z.string().regex(/^[0-9a-f]{64}$/),
  handedOverAt: z.number().optional()
})
export type PreparedKitchen = z.infer<typeof preparedKitchenSchema>
