/** Plan 850: a production unit, typed from its shared schema (type-only import). */
import type { ProductionUnit } from '@schemas/entities/production-unit.schema'

export type { ProductionUnit, ProductionUnitSent } from '@schemas/entities/production-unit.schema'

/** What the screen sends for a new unit: the server stamps the id, the owner and the dates. */
export type NewProductionUnit = Omit<
  ProductionUnit,
  | '_id'
  | 'schemaVersion'
  | 'userId'
  | 'businessId'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'
  | 'deletedAt'
  | 'deletedBy'
>
