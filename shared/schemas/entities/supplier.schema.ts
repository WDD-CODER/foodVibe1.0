import { z } from 'zod'
import { baseDocShape, nameField } from '../base.schema'
import { productSourceSchema } from './product.schema'

export const supplierSchema = z.strictObject({
  ...baseDocShape,
  nameHebrew: nameField,
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  phone2: z.string().optional(),
  /** Plan 855: one address the order can be mailed to. */
  email: z.string().trim().max(200).regex(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/).optional(),
  /** Plan 855: the hour (HH:MM, 24-hour) after which the supplier takes no more orders for the day; plan 847 reads it. */
  orderCutoffTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  deliveryDays: z.array(z.number()),
  minOrderMov: z.number(),
  leadTimeDays: z.number(),
  supplierLogoUrl: z.string().optional(),
  /** Plan 885: the stored file this was made from. */
  sourceFileId: z.string().max(64).optional(),
  /** Plan 615 (C-INVOICE): nine-digit company number. */
  taxId: z.string().regex(/^\d{9}$/).optional(),
  /** @deprecated legacy-import provenance */
  legacyImport: z.boolean().optional(),
  /** @deprecated legacy-import provenance */
  legacySupplierCode: z.number().optional(),
  /** Plan 913: the prices this supplier had on products when it was deleted; a restore puts them back. Server-written. */
  unlinkedFromProducts: z.array(z.strictObject({ productId: z.string(), source: productSourceSchema })).max(500).optional(),
  _masterId: z.string().optional(),
  _userModified: z.boolean().optional()
})
