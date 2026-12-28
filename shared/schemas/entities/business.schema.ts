import { z } from 'zod'
import { nameField } from '../base.schema'
import { preparedKitchenSchema } from '../kitchen-pack.schema'
import { businessKindSchema, modulesFieldSchema, platformHistoryRowSchema } from '../modules'
import { EVENT_STAGES } from './event-stage'
import { LOGISTICS_LABEL_MAX } from './event-logistics'
import { MONTH_TARGET_DEFAULTS } from '../month/month-rules'

/** Plan 429: the three numbers that belong to the business. Defaults apply on read when a business has none stored. */
export const BUSINESS_SETTINGS_DEFAULTS = { profitTargetPct: 25, safetyMarginPct: 10, overrunThresholdPct: 10, priceRiseAlertPct: 5, vatRatePct: 18, dealerType: 'murshe', monthTargets: MONTH_TARGET_DEFAULTS, deliveryCommission: { woltPct: 0, tenBisPct: 0 } } as const

/** Plan 723 (N-X1): עוסק מורשה and חברה בע״מ (plan 879) charge VAT and count costs net of it, עוסק פטור counts them gross. Readers test `=== 'patur'`. */
export const DEALER_TYPES = ['murshe', 'patur', 'company'] as const
export type DealerType = (typeof DEALER_TYPES)[number]

/** Plan 727: the five targets of a month (percent of net revenue); the settings hold the copy a new month starts from. */
export const monthTargetsSchema = z.strictObject({
  foodPct: z.number().min(0).max(100),
  labourPct: z.number().min(0).max(100),
  primePct: z.number().min(0).max(100),
  fixedPct: z.number().min(0).max(100),
  profitPct: z.number().min(0).max(100)
})
export type MonthTargets = z.infer<typeof monthTargetsSchema>

/** Plan 866: what each delivery platform takes, in percent of the price without VAT. */
export const deliveryCommissionSchema = z.strictObject({
  woltPct: z.number().min(0).lt(100),
  tenBisPct: z.number().min(0).lt(100)
})
export type DeliveryCommission = z.infer<typeof deliveryCommissionSchema>

/** Plan 830: one role of the business with its rate, per hour or per event. */
export const labourRateSchema = z.strictObject({
  key: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(60),
  rate: z.number().min(0).max(100000),
  unit: z.enum(['hour', 'event'])
})
export type LabourRate = z.infer<typeof labourRateSchema>

export const businessSettingsSchema = z.strictObject({
  /** Spec 03.2: a target of 100% or more is an error. */
  profitTargetPct: z.number().min(0).lt(100),
  safetyMarginPct: z.number().min(0).lt(100),
  /** 0 would flag every supplier. */
  overrunThresholdPct: z.number().gt(0).max(100),
  /** Plan 615: a price rise at or above this percent is flagged. Absent on older documents; reads fill 5. */
  priceRiseAlertPct: z.number().gt(0).max(100).optional(),
  /** Plan 723 (N-X1): the business's one VAT rate in percent. Absent on older documents; reads fill 18. */
  vatRatePct: z.number().min(0).max(100).optional(),
  /** Plan 723 (N-X1): dealer type. Absent on older documents; reads fill 'murshe'. */
  dealerType: z.enum(DEALER_TYPES).optional(),
  /** Plan 727: the targets a new month is opened with. Absent on older documents; reads fill MONTH_TARGET_DEFAULTS. */
  monthTargets: monthTargetsSchema.optional(),
  /** Plan 866: the commission of Wolt and 10bis. Absent on older documents; reads fill 0 / 0. */
  deliveryCommission: deliveryCommissionSchema.optional(),
  /** Plan 830: role rates for event staff. Absent = no roles. */
  labourRates: z.array(labourRateSchema).max(20).optional()
}).refine(
  (s) => {
    const rates = s.labourRates ?? []
    return new Set(rates.map((r) => r.key)).size === rates.length && new Set(rates.map((r) => r.name.toLowerCase())).size === rates.length
  },
  { message: 'labourRates keys and names must be unique', path: ['labourRates'] }
)

/** The six settings the settings tab edits (plan 643: `priceRiseAlertPct` is optional on stored documents; reads fill 5). */
export type BusinessSettings = z.infer<typeof businessSettingsSchema>

/** Plan 472: the owner renames the business. Trimmed, 1–200 characters. */
export const businessNameInputSchema = z.strictObject({ name: nameField.trim().min(1) })

/** Plan 798: the owner sets the kind of business. */
export const businessKindInputSchema = z.strictObject({ kind: businessKindSchema })

export type BusinessNameInput = z.infer<typeof businessNameInputSchema>

/** Plan 431: how the business ran before FoodVibe (monthly averages of the last 3 months). Every number is optional. */
export const baselineInputSchema = z.strictObject({
  inquiriesPerMonth: z.number().min(0).optional(),
  eventsClosedPerMonth: z.number().min(0).optional(),
  avgRevenuePerEvent: z.number().min(0).optional(),
  estProfitPct: z.number().gt(-100).lt(100).optional(),
  // Plan 567: optional owner estimates of the kitchen (never required).
  foodCostPct: z.number().min(0).max(100).optional(),
  hoursPerWeekOrdering: z.number().min(0).max(168).optional(),
  hoursPerWeekQuotes: z.number().min(0).max(168).optional(),
  wastePct: z.number().min(0).max(100).optional(),
  supplierOverrunPct: z.number().gt(-100).lt(100).optional(),
  // Plan 567: optional owner estimates of the front desk (never required).
  phoneInquiriesPerDay: z.number().min(0).optional(),
  messagesPerDay: z.number().min(0).optional(),
  avgResponseMinutes: z.number().min(0).optional(),
  hostHoursPerWeek: z.number().min(0).max(168).optional(),
  noShowsPerWeek: z.number().min(0).optional(),
  missedInquiriesPerWeek: z.number().min(0).optional()
})

/** Plan 567: the four numbers the dashboard cards compare. */
export const BASELINE_CARD_FIELDS = ['inquiriesPerMonth', 'eventsClosedPerMonth', 'avgRevenuePerEvent', 'estProfitPct'] as const
/** Plan 567: the optional kitchen estimates. */
export const BASELINE_KITCHEN_FIELDS = ['foodCostPct', 'hoursPerWeekOrdering', 'hoursPerWeekQuotes', 'wastePct', 'supplierOverrunPct'] as const
/** Plan 567: the optional front desk estimates. */
export const BASELINE_FRONTDESK_FIELDS = [
  'phoneInquiriesPerDay',
  'messagesPerDay',
  'avgResponseMinutes',
  'hostHoursPerWeek',
  'noShowsPerWeek',
  'missedInquiriesPerWeek'
] as const

/** The stored baseline: the input plus the time the server saved it. An empty baseline (only `filledAt`) means "skipped". */
export const businessBaselineSchema = baselineInputSchema.extend({ filledAt: z.number() })

export type BaselineInput = z.infer<typeof baselineInputSchema>
export type BusinessBaseline = z.infer<typeof businessBaselineSchema>

/** Plan 477: the event stages staff may see. Absent on the business = every stage. */
const staffVisibleStagesField = z.array(z.enum(EVENT_STAGES)).max(EVENT_STAGES.length)

/** Plan 477: body of `PUT /api/v1/business/staff-visible-stages` (owner only). */
export const staffVisibleStagesInputSchema = z.strictObject({ stages: staffVisibleStagesField })

export type StaffVisibleStagesInput = z.infer<typeof staffVisibleStagesInputSchema>

/** Plan 579: the owner's whole list of hidden logistics keys. */
export const logisticsHiddenInputSchema = z.strictObject({ keys: z.array(z.string().min(1).max(LOGISTICS_LABEL_MAX)).max(300) })
export type LogisticsHiddenInput = z.infer<typeof logisticsHiddenInputSchema>

/** Plan 764 (C-SETTINGS): the business's menu settings. The default design is one field, so setting it is one write. */
export const businessMenuDesignSchema = z.strictObject({
  /** A design's id, or `'base'` (plan 777) for the built-in plain look. */
  defaultDesignId: z.string().min(1).optional(),
  /** Platform admin only: leaves the "Powered by FoodVibe" line off. */
  hidePoweredBy: z.boolean()
})

/** Plan 764: body of `PUT /api/v1/business/menu-design-default` (owner only). */
export const menuDesignDefaultInputSchema = z.strictObject({ designId: z.string().min(1).max(64) })

export type MenuDesignDefaultInput = z.infer<typeof menuDesignDefaultInputSchema>

/** Plan 424: one document per business (the tenant). Lives in the `businesses` collection, not the generic data pipe. */
export const businessSchema = z.strictObject({
  _id: z.string().min(1),
  name: nameField.min(1),
  ownerId: z.string().min(1),
  createdAt: z.number(),
  internal: z.boolean(),
  lastSyncedMasterVersion: z.number().int().min(0),
  /** Plan 429: absent on older documents; reads fill the defaults. */
  settings: businessSettingsSchema.optional(),
  /** Plan 431: absent until the owner fills or skips the opening details. */
  baseline: businessBaselineSchema.optional(),
  /** Plan 477: stages staff may see (events they created always stay visible). Absent = every stage. */
  staffVisibleStages: staffVisibleStagesField.optional(),
  /** Plan 579: shared logistics questions this business hid, with the time it hid them. */
  hiddenLogisticsKeys: z.array(z.strictObject({ key: z.string().min(1).max(LOGISTICS_LABEL_MAX), at: z.number() })).max(300).optional(),
  /** Plan 600 (retired by plan 618): kept so stored documents validate; nothing reads it. */
  shareAiExamples: z.boolean().optional(),
  /** Server-written by the platform admin (plan 557); reserved so later features can check it. */
  frontDeskPlan: z.enum(['pilot', 'basic', 'pro']).optional(),
  /** Plan 615 (C-MODULES): modules switched on; absent = the defaults. Written only by the platform admin. */
  modules: modulesFieldSchema.optional(),
  /** Plan 798: the kind of business; absent = not chosen. Stored only, never grants modules. */
  businessKind: businessKindSchema.optional(),
  platformHistory: z.array(platformHistoryRowSchema).max(50).optional(),
  /** Plan 796: regular AI calls per Israel month; absent = 300. Written only by the platform admin. */
  aiMonthlyCalls: z.number().int().min(0).max(100000).optional(),
  /** Plan 796: the Israel month (YYYY-MM) `aiMonthUsed` belongs to. Server-written. */
  aiMonthPeriod: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  /** Plan 796: regular AI calls used in `aiMonthPeriod`. Server-written. */
  aiMonthUsed: z.number().int().min(0).optional(),
  /** Plan 803: invoice scans per Israel month; absent = unlimited. Written only by the platform admin. */
  aiMonthlyScans: z.number().int().min(0).max(1000000).optional(),
  /** Plan 803: the Israel month (YYYY-MM) `aiScanUsed` belongs to. Server-written. */
  aiScanPeriod: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  /** Plan 803: invoice scans used in `aiScanPeriod`. Server-written. */
  aiScanUsed: z.number().int().min(0).optional(),
  /** Plan 615 (C-AICAP): integer >= 0; absent = no cap. */
  aiMonthlyTokenCap: z.number().int().min(0).optional(),
  /** Plan 615 (C-LEARN): platform admin only; absent = shared. */
  aiPrivate: z.boolean().optional(),
  /** Plan 764 (C-SETTINGS): absent until the owner picks a default design or the admin sets the powered-by line. */
  menuDesign: businessMenuDesignSchema.optional(),
  /** ADR 0041: set only on a kitchen the platform admin prepared from a file. Until `handedOverAt` it has no owner of its own. */
  prepared: preparedKitchenSchema.optional()
})

export type Business = z.infer<typeof businessSchema>
