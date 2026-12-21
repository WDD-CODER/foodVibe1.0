import { z } from 'zod'
import { baseDocShape, nameField } from '../base.schema'
import { eventLogisticsSchema } from './common.schema'
import {
  LOGISTICS_ANSWERS_MAX,
  LOGISTICS_ANSWER_STATUSES,
  LOGISTICS_LABEL_MAX,
  LOGISTICS_PAYERS,
  LOGISTICS_PHASES,
  LOGISTICS_TEXT_MAX,
  logisticsSectionKeySchema
} from './event-logistics'
import { dietaryNeedsSchema } from './event-dietary'
import { EVENT_STAGES, NOTE_MAX_LENGTH, NOT_CLOSED_REASONS } from './event-stage'
import { coefficientSchema } from './taxonomy-term.schema'

/** Plan 440: a copy of the event type's / serving type's name and coefficient at selection time (no decimal rule: it is a copy). */
const typeSnapshotSchema = z.strictObject({
  key: z.string(),
  name: z.string(),
  coefficient: z.number().positive()
})

/** Plan 445: a per-event override of the business profit target / safety margin (each 0 <= x < 100). */
const pctBelow100 = z.number().min(0).lt(100)

/** Plan 830 (money field): one staff line of an event by role; never a person. */
export const labourLineSchema = z.strictObject({
  roleKey: z.string().min(1).max(60),
  roleName: z.string().trim().min(1).max(60),
  count: z.number().int().min(1).max(500),
  hours: z.number().min(0).max(240).optional(),
  rate: z.number().min(0).max(100000),
  unit: z.enum(['hour', 'event'])
})
export type LabourLineInput = z.infer<typeof labourLineSchema>

/** Plan 852 (money field): one person who works the event; a roster row, never pay. */
export const crewMemberSchema = z.strictObject({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  roleKey: z.string().max(60).optional(),
  roleName: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(30).optional(),
  callTime: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional(),
  note: z.string().trim().max(200).optional()
})
export type CrewMemberInput = z.infer<typeof crewMemberSchema>

/** Plan 446 (C-SNAPSHOT): the plan as it stood when the event went into execution. Amounts are non-negative. */
const planSnapshotSchema = z.strictObject({
  at: z.number(),
  frozenAt: z.number().optional(),
  suppliers: z.array(z.strictObject({
    supplierId: z.string().nullable(),
    name: nameField,
    plannedCost: z.number().min(0)
  })).max(200),
  extraCosts: z.number().min(0),
  labourCost: z.number().min(0).optional(),
  plannedRevenue: z.number().min(0),
  plannedProfit: z.number(),
  plannedProfitPct: z.number()
})

/** Plan 446 (C-SNAPSHOT): what was really paid. Photos are Cloudinary URLs only, at most 10 per supplier row. */
const closingSchema = z.strictObject({
  suppliers: z.array(z.strictObject({
    supplierId: z.string().nullable(),
    name: nameField,
    planned: z.number().min(0),
    actualPaid: z.number().min(0).optional(),
    arrived: z.boolean(),
    hasInvoice: z.boolean(),
    photos: z.array(z.string().url().max(500).startsWith('https://res.cloudinary.com/')).max(10)
  })).max(200),
  actualExtraCosts: z.number().min(0).optional(),
  actualLabourCosts: z.number().min(0).optional(),
  actualRevenue: z.number().min(0).optional(),
  // Plan 831: ad-hoc purchases outside the planned suppliers
  purchases: z.array(z.strictObject({
    _id: z.string().min(1).max(64),
    store: z.string().trim().min(1).max(80),
    place: z.string().trim().max(80).optional(),
    amount: z.number().min(0),
    note: z.string().trim().max(200).optional(),
    photos: z.array(z.string().url().max(500).startsWith('https://res.cloudinary.com/')).max(10)
  })).max(100).optional(),
  finishedAt: z.number().optional(),
  finishedBy: z.string().optional()
})

/** Plan 851: one step of an event's day schedule; a custom step needs `label`. */
export const eventTimelineStepSchema = z.strictObject({
  _id: z.string().min(1).max(40),
  key: z.enum(['prep', 'loading', 'departure', 'arrival', 'setup', 'serving', 'teardown', 'return', 'custom']),
  label: z.string().trim().min(1).max(60).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  note: z.string().max(120).optional()
})

export const eventTimelineSchema = z.array(eventTimelineStepSchema).max(20)

export const menuEventSchema = z.strictObject({
  ...baseDocShape,
  name: nameField,
  eventType: z.string(),
  eventDate: z.string().optional(),
  // Plan 851: ordinary event field, saved with the editor; a custom step needs `label`
  timeline: eventTimelineSchema.optional(),
  // Plan 833: 24-hour HH:MM, '' = cleared (an update merges, so a cleared time is sent as '')
  startTime: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional(),
  // Plan 833: 24-hour HH:MM, '' = cleared (an update merges, so a cleared time is sent as '')
  serveTime: z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional(),
  servingType: z.string(),
  eventTypeSnapshot: typeSnapshotSchema.optional(),
  servingTypeSnapshot: typeSnapshotSchema.optional(),
  guestCount: z.number(),
  /** @deprecated legacy since plan 440, unused */
  piecesPerPerson: z.number().optional(),
  sections: z.array(z.strictObject({
    _id: z.string(),
    name: z.string(),
    /** Plan 764 (M4): a menu-only section title; `name` is '' while it is set. */
    unlinkedName: z.string().max(60).optional(),
    sortOrder: z.number(),
    items: z.array(z.strictObject({
      recipeId: z.string(),
      recipeType: z.enum(['dish', 'preparation']),
      /** @deprecated legacy since plan 440, unused */
      predictedTakeRate: z.number().optional(),
      derivedPortions: z.number(),
      sellPrice: z.number().optional(),
      foodCostOverride: z.number().optional(),
      /** @deprecated replaced by portionsPerDiner (plan 440); read only as a fallback */
      servingPortions: z.number().optional(),
      portionsPerDiner: z.number().min(0).optional(),
      coefficientOverride: coefficientSchema.optional(),
      /** Plan 614: the name of a dish not built yet (recipeId is ''). */
      unlinkedName: z.string().trim().min(1).max(120).optional()
    }))
  })),
  /** Plan 445 (money field, plan 427): the price per guest quoted to the client. Empty = computed from dish sell prices. */
  pricePerGuest: z.number().min(0).optional(),
  /** Plan 445 (money field): costs beyond food (staff, transport). */
  extraCosts: z.strictObject({
    amount: z.number().min(0),
    note: z.string().max(200).optional()
  }).optional(),
  /** Plan 830 (money field): the staff of the event by role; never a person */
  labour: z.array(labourLineSchema).max(20).optional(),
  /** Plan 852 (money field): the people who work the event; a roster, never pay */
  crew: z.array(crewMemberSchema).max(60).optional(),
  /** Plan 445 (money field): this event's own target and margin; the business settings stay untouched. */
  targetsOverride: z.strictObject({
    profitTargetPct: pctBelow100.optional(),
    safetyMarginPct: pctBelow100.optional()
  }).optional(),
  /** Plan 445: derived cache written by the client on every save (not a money field). */
  pricing: z.strictObject({
    foodCost: z.number(),
    revenue: z.number(),
    /** Plan 828: what the client pays incl. VAT; missing on caches saved before VAT was counted. */
    grossRevenue: z.number().optional(),
    /** Plan 921: the VAT rate the cache was computed with; missing on older caches. */
    vatRatePct: z.number().min(0).max(100).optional(),
    profit: z.number(),
    profitPct: z.number().nullable(),
    partial: z.boolean(),
    computedAt: z.number()
  }).optional(),
  /** @deprecated legacy since plan 445: no longer written */
  financialTargets: z.strictObject({
    targetFoodCostPct: z.number(),
    targetRevenuePerGuest: z.number().optional()
  }).optional(),
  performanceTags: z.strictObject({
    foodCostPct: z.number(),
    primaryServingStyle: z.string()
  }).optional(),
  cuisineTags: z.array(z.string()).optional(),
  createdFromTemplateId: z.string().optional(),
  /** Plan 764: the menu design this menu wears, `'base'` (plan 777) = the plain look; absent = the business default. */
  designId: z.string().optional(),
  /** Plan 764 (D11): printed on the menu (`notes` stays the internal log). */
  subtitle: z.string().max(120).optional(),
  bottomNote: z.string().max(300).optional(),
  /** Plan 764 (D16): the last exported file of this menu. Server-owned. */
  latestExport: z.strictObject({ fileId: z.string(), at: z.number(), designId: z.string() }).optional(),
  logistics: eventLogisticsSchema.optional(),
  /** Plan 442: pipeline stage; optional only so events not yet migrated still validate. Server-owned. */
  stage: z.enum(EVENT_STAGES).optional(),
  stageHistory: z.array(z.strictObject({
    stage: z.enum(EVENT_STAGES),
    at: z.number(),
    by: z.string(),
    byName: z.string(),
    reason: z.enum(NOT_CLOSED_REASONS).optional(),
    reasonText: z.string().max(NOTE_MAX_LENGTH).optional()
  })).optional(),
  closedAt: z.number().optional(),
  notClosedAt: z.number().optional(),
  notClosedReason: z.enum(NOT_CLOSED_REASONS).optional(),
  notClosedText: z.string().max(NOTE_MAX_LENGTH).optional(),
  legacy: z.boolean().optional(),
  notes: z.array(z.strictObject({
    _id: z.string(),
    text: z.string().min(1).max(NOTE_MAX_LENGTH),
    at: z.number(),
    by: z.string(),
    byName: z.string(),
    editedAt: z.number().optional()
  })).optional(),
  /** Plan 446: the planning snapshot; refreshed by saves until "ביצוע", then frozen by the server. */
  planSnapshot: planSnapshotSchema.optional(),
  /** Plan 446 (money fields): what each supplier was really paid. Server-owned (events router). */
  closing: closingSchema.optional(),
  /** Plan 518: phone-intake and site-visit answers. Server-owned (events router, PUT /:id/logistics — plan 519). */
  siteLogistics: z.strictObject({
    answers: z.array(z.strictObject({
      itemKey: z.string().min(1).max(LOGISTICS_LABEL_MAX),
      /** Only on an ad-hoc item typed on the event; `itemKey` is then `adhoc:<id>`. */
      label: z.string().min(1).max(LOGISTICS_LABEL_MAX).optional(),
      phase: z.enum(LOGISTICS_PHASES),
      section: logisticsSectionKeySchema,
      status: z.enum(LOGISTICS_ANSWER_STATUSES),
      quantity: z.number().min(0).max(100000).optional(),
      text: z.string().max(LOGISTICS_TEXT_MAX).optional(),
      payer: z.enum(LOGISTICS_PAYERS).optional(),
      showToClient: z.boolean().optional(),
      at: z.number(),
      by: z.string(),
      byName: z.string()
    })).max(LOGISTICS_ANSWERS_MAX),
    /** Plan 579: questions hidden on this event only (answers stay). */
    hiddenKeys: z.array(z.string().min(1).max(LOGISTICS_LABEL_MAX)).max(LOGISTICS_ANSWERS_MAX).optional(),
    /** Plan 615 (C-LOAD): loading-sheet ticks. Server-owned (written by plan 624). */
    loaded: z.array(z.strictObject({ key: z.string().min(1).max(200), at: z.number(), by: z.string(), byName: z.string() })).max(600).optional(),
    /** Plan 853: what came back after the event, one row per loading-sheet key. Server-owned, written by `PUT /:id/returns`. */
    returns: z.array(z.strictObject({
      key: z.string().min(1).max(200),
      label: z.string().min(1).max(120),
      planned: z.number().int().min(1).max(100000),
      returned: z.number().int().min(0).max(100000),
      missing: z.number().int().min(0).max(100000),
      broken: z.number().int().min(0).max(100000),
      lossCost: z.number().min(0).max(10000000).optional(),
      at: z.number(),
      by: z.string(),
      byName: z.string()
    }).refine(r => r.returned + r.missing + r.broken <= r.planned)).max(300).optional(),
    meetingAt: z.string().optional(),
    meetingWith: z.string().max(80).optional(),
    phaseDone: z.strictObject({
      intake: z.number().optional(),
      site_visit: z.number().optional()
    }).optional()
  }).optional(),
  /** Plan 536 (money field): items the chef moved to another supplier for this event only. */
  supplierMoves: z.array(z.strictObject({
    productId: z.string(),
    fromSupplierId: z.string(),
    toSupplierId: z.string()
  })).max(500).optional(),
  /** Plan 838: guests' dietary needs. Server-owned (events router, PUT /:id/dietary). */
  dietaryNeeds: dietaryNeedsSchema.optional(),
  /** Plan 836: shopping-trip ticks and manual items. Server-owned (events router, PUT /:id/shopping). */
  shopping: z.strictObject({
    taken: z.array(z.strictObject({ key: z.string().min(1).max(200), at: z.number(), by: z.string(), byName: z.string() })).max(600).optional(),
    extras: z.array(z.strictObject({
      id: z.string().min(1).max(60),
      name: z.string().min(1).max(80),
      qtyText: z.string().max(40).optional(),
      note: z.string().max(200).optional(),
      at: z.number(),
      by: z.string(),
      byName: z.string()
    })).max(100).optional()
  }).optional(),
  /** Plan 512: the client record this event is for. clientName / clientPhone stay as a snapshot. */
  clientId: z.string().optional(),
  clientName: nameField.optional(),
  clientPhone: z.string().max(30).optional(),
  deposit: z.strictObject({
    amount: z.number().min(0).optional(),
    date: z.string().optional()
  }).optional(),
  /** Plan 835 (money field): payments on the event; paidDate set = received, else planned. */
  payments: z.array(z.strictObject({
    _id: z.string(),
    amount: z.number().positive(),
    dueDate: z.string().optional(),
    paidDate: z.string().optional(),
    method: z.enum(['cash', 'transfer', 'card', 'bit', 'paybox', 'cheque', 'other']).optional(),
    note: z.string().max(200).optional()
  })).max(100).optional(),
  _masterId: z.string().optional(),
  _userModified: z.boolean().optional()
})
