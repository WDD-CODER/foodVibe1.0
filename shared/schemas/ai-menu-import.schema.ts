import { z } from 'zod'

/** Plan 841 — menu photo (or pasted text) → list of dish names: the request, the model's answer and the response. */
export const MENU_IMPORT_MAX_BASE64 = 7_000_000
export const MENU_IMPORT_MAX_TEXT = 20000
export const MENU_IMPORT_MAX_DISHES = 40
export const MENU_IMPORT_MAX_NAME = 80
export const MENU_IMPORT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

/** Exactly one of a picture or pasted text. */
export const menuImportRequestSchema = z
  .object({
    imageBase64: z.string().min(1).max(MENU_IMPORT_MAX_BASE64).optional(),
    mimeType: z.enum(MENU_IMPORT_MIME_TYPES).optional(),
    text: z.string().trim().min(1).max(MENU_IMPORT_MAX_TEXT).optional(),
    /** The existing "send again on another model" field every AI route reads. */
    model: z.string().optional()
  })
  .refine((b) => (b.text !== undefined) !== (b.imageBase64 !== undefined), { message: 'exactly one of picture or text' })
  .refine((b) => b.imageBase64 === undefined || b.mimeType !== undefined, { message: 'mimeType needed with a picture' })
export type MenuImportRequest = z.infer<typeof menuImportRequestSchema>

/** The model's raw answer: loose on values, strict on shape. */
export const menuImportModelAnswerSchema = z.object({
  dishes: z.array(
    z.object({
      nameHebrew: z.union([z.string(), z.number()]).nullable().optional(),
      description: z.union([z.string(), z.number()]).nullable().optional(),
      price: z.union([z.string(), z.number()]).nullable().optional()
    })
  )
})

/** The highest selling price a dish may carry (as on the restaurant menu). */
export const MENU_IMPORT_MAX_PRICE = 100000

/**
 * One printed or typed selling price (with VAT) as a number with whole agorot. Empty, zero, two prices ("48/62") and
 * any other text are no price: a price that is not clearly one number is left for the person to type.
 */
export function readMenuPrice(value: unknown): number | undefined {
  const text = String(value ?? '')
    .replace(/₪|ש["״]ח|nis|ils/gi, '')
    .trim()
    .replace(/\.-$/, '')
  const whole = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replace(/,/g, '') : text.replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(whole)) return undefined
  const price = Math.round(Number(whole) * 100) / 100
  return price > 0 && price <= MENU_IMPORT_MAX_PRICE ? price : undefined
}

/** `price` = the printed selling price, with VAT, when the menu shows exactly one for the dish. */
export type MenuImportDish = { nameHebrew: string; description?: string; price?: number }
export type MenuImportResponse = { dishes: MenuImportDish[]; truncated: boolean }
