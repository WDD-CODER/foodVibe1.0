export interface Supplier {
  _id: string
  nameHebrew: string
  contactPerson?: string
  phone?: string
  phone2?: string
  /** Plan 855: where the order is mailed. */
  email?: string
  /** Plan 855: `HH:MM`, the supplier's last hour for the day's orders. */
  orderCutoffTime?: string
  deliveryDays: number[]
  minOrderMov: number
  leadTimeDays: number
  supplierLogoUrl?: string
  /** Shared __master__ supplier this copy was cloned from (admin "delete for everyone"). */
  _masterId?: string
  updatedAt?: number
  /** Plan 885: the stored file this supplier was made from. */
  sourceFileId?: string
}
