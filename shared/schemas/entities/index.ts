import type { z } from 'zod'
import { bookingSchema } from './booking.schema'
import { clientSchema } from './client.schema'
import { decisionLogSchema } from './decision-log.schema'
import { equipmentSchema } from './equipment.schema'
import { frontDeskProfileSchema } from './front-desk-profile.schema'
import { knowledgeItemSchema } from './knowledge-item.schema'
import { menuDesignSchema } from './menu-design.schema'
import { productionUnitSchema } from './production-unit.schema'
import { menuEventSchema } from './menu-event.schema'
import { eventTemplateSchema } from './event-template.schema'
import { productSchema } from './product.schema'
import { recipeSchema } from './recipe.schema'
import { requestSchema } from './request.schema'
import { supplierSchema } from './supplier.schema'
import { taxonomyTermSchema } from './taxonomy-term.schema'
import { venueSchema } from './venue.schema'
import { invoiceSchema } from './invoice.schema'
import { priceHistorySchema } from './price-history.schema'
import { invoiceAliasSchema } from './invoice-alias.schema'
import { supplierProfileSchema } from './supplier-profile.schema'
import { aiDraftSchema } from './ai-draft.schema'
import { storedFileSchema } from './stored-file.schema'
import { businessAccessSchema } from './business-access.schema'
import { diagnosisSchema } from './diagnosis.schema'
import { stockCountSchema } from './stock-count.schema'
import { stockAreaSchema } from './stock-area.schema'
import { notificationSchema } from './notification.schema'
import { floorPlanSchema } from './floor-plan.schema'
import { tableHoldSchema } from './table-hold.schema'
import { waitlistEntrySchema } from './waitlist-entry.schema'
import { conversationSchema } from './conversation.schema'
import { messageSchema } from './message.schema'
import { assistantRunSchema } from './assistant-run.schema'
import { menuDishSchema } from './menu-dish.schema'
import { dishSalesMonthSchema } from './dish-sales-month.schema'
import { dishSalesAliasSchema } from './dish-sales-alias.schema'
import { monthPlanSchema } from './month-plan.schema'
import { dishSalesDaySchema } from './dish-sales-day.schema'
import { prepSheetSchema } from './prep-sheet.schema'
import { dailyPrepSheetSchema } from './daily-prep-sheet.schema'
import { purchaseOrderSchema } from './purchase-order.schema'
import { goodsReceiptSchema } from './goods-receipt.schema'
import { stockMovementSchema } from './stock-movement.schema'
import { wasteEntrySchema } from './waste-entry.schema'
import { menuImportSchema } from './menu-import.schema'
import { assistantActionSchema } from './assistant-action.schema'

export * from './invoice.schema'
export * from './price-history.schema'
export * from './invoice-alias.schema'
export * from './supplier-profile.schema'
export * from './ai-draft.schema'
export * from './stored-file.schema'
export * from './business-access.schema'
export * from './diagnosis.schema'
export * from './stock-count.schema'
// Plan 863: storage areas of the stock count.
export * from './stock-area.schema'
export * from './notification.schema'
export * from './menu-dish.schema'
export * from './dish-sales-month.schema'
export * from './dish-sales-alias.schema'
export * from './month-plan.schema'
// Plan 864: daily dish sales (server-only)
export * from './dish-sales-day.schema'
export * from './prep-sheet.schema'
export * from './daily-prep-sheet.schema'
// Plan 845: a saved order to a supplier.
export * from './purchase-order.schema'
// Plan 846: goods received against an order.
export * from './goods-receipt.schema'
export * from './stock-movement.schema'
// Plan 862: waste logging.
export * from './waste-entry.schema'
// Plan 882: a menu import kept until it is done.
export * from './menu-import.schema'
// Plan 1012: the assistant's action log (server-only).
export * from './assistant-action.schema'
export * from './booking.schema'
export * from './business.schema'
export * from './client.schema'
export * from './common.schema'
export * from './decision-log.schema'
export * from './event-logistics'
export * from './event-stage'
export * from './event-template.schema'
export * from './front-desk-profile.schema'
export * from './knowledge-item.schema'
export * from './menu-design.schema'
export * from './production-unit.schema'
export * from './request.schema'
export * from './taxonomy-term.schema'
// Plan 662 (C-REGISTRY-R): the Restaurant program.
export * from './floor-plan.schema'
export * from './table-hold.schema'
export * from './waitlist-entry.schema'
export * from './conversation.schema'
export * from './message.schema'
export * from './assistant-run.schema'
export { clientSchema, equipmentSchema, menuEventSchema, productSchema, recipeSchema, supplierSchema, venueSchema }

/** v2 collection name -> schema (Plan 321 G2 names). Trash/logs follow in later phases. */
export const SCHEMA_BY_COLLECTION = {
  products: productSchema,
  recipes: recipeSchema,
  dishes: recipeSchema,
  suppliers: supplierSchema,
  equipment: equipmentSchema,
  venues: venueSchema,
  menuEvents: menuEventSchema,
  eventTemplates: eventTemplateSchema,
  menuDesigns: menuDesignSchema,
  productionUnits: productionUnitSchema,
  taxonomyTerms: taxonomyTermSchema,
  clients: clientSchema,
  frontDeskProfiles: frontDeskProfileSchema,
  knowledgeItems: knowledgeItemSchema,
  requests: requestSchema,
  bookings: bookingSchema,
  decisionLog: decisionLogSchema,
  invoices: invoiceSchema,
  priceHistory: priceHistorySchema,
  invoiceAliases: invoiceAliasSchema,
  supplierProfiles: supplierProfileSchema,
  aiDrafts: aiDraftSchema,
  storedFiles: storedFileSchema,
  businessAccess: businessAccessSchema,
  diagnoses: diagnosisSchema,
  stockCounts: stockCountSchema,
  notifications: notificationSchema,
  // Plan 662 (C-REGISTRY-R)
  floorPlans: floorPlanSchema,
  tableHolds: tableHoldSchema,
  waitlistEntries: waitlistEntrySchema,
  conversations: conversationSchema,
  messages: messageSchema,
  // Plan 752 (C-RUNS)
  assistantRuns: assistantRunSchema,
  menuDishes: menuDishSchema,
  dishSalesMonths: dishSalesMonthSchema,
  dishSalesAliases: dishSalesAliasSchema,
  monthPlans: monthPlanSchema,
  // Plan 864: daily dish sales (server-only)
  dishSalesDays: dishSalesDaySchema,
  // Plan 848: live prep sheets (server-only)
  prepSheets: prepSheetSchema,
  // Plan 859: daily prep sheets by station (server-only)
  dailyPrepSheets: dailyPrepSheetSchema,
  // Plan 845
  purchaseOrders: purchaseOrderSchema,
  // Plan 846
  goodsReceipts: goodsReceiptSchema,
  // Plan 861
  stockMovements: stockMovementSchema,
  // Plan 862
  wasteEntries: wasteEntrySchema,
  // Plan 863
  stockAreas: stockAreaSchema,
  // Plan 882
  menuImports: menuImportSchema,
  // Plan 1012
  assistantActions: assistantActionSchema
} as const

export type SchemaCollection = keyof typeof SCHEMA_BY_COLLECTION
export type Product = z.infer<typeof productSchema>
export type Recipe = z.infer<typeof recipeSchema>
export type Equipment = z.infer<typeof equipmentSchema>
export type Supplier = z.infer<typeof supplierSchema>
export type Venue = z.infer<typeof venueSchema>
export type MenuEvent = z.infer<typeof menuEventSchema>
export type EventTemplate = z.infer<typeof eventTemplateSchema>
export type Client = z.infer<typeof clientSchema>
