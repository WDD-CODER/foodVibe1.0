import { z } from 'zod'

/** Plan 829: a client price quote of one event — an immutable, numbered snapshot with its own link token. Server-only collection `eventQuotes`. */
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const quoteSectionSchema = z.strictObject({
  title: z.string().max(80),
  dishes: z.array(z.string().max(120)).max(60)
})

/** What a client may see of an event: never a cost, profit, margin, supplier or recipe detail. */
export const eventQuoteSnapshotSchema = z.strictObject({
  businessName: z.string().max(200),
  eventName: z.string().max(200),
  eventDate: dateKey.optional(),
  eventType: z.string().max(80).optional(),
  venueName: z.string().max(200).optional(),
  clientName: z.string().max(200).optional(),
  guestCount: z.number().int().min(1),
  pricePerGuest: z.number().min(0),
  vatRatePct: z.number().min(0).max(100),
  total: z.number(),
  vatAmount: z.number(),
  netTotal: z.number(),
  sections: z.array(quoteSectionSchema).max(20),
  inclusions: z.string().max(1000).optional(),
  paymentTerms: z.string().max(500).optional(),
  contactLine: z.string().max(120).optional(),
  note: z.string().max(500).optional(),
  validUntil: dateKey
})

export const QUOTE_SENT_VIA = ['email', 'whatsapp', 'link'] as const
export const QUOTE_STATUSES = ['active', 'withdrawn'] as const

export const eventQuoteSchema = z.strictObject({
  _id: z.string().min(1),
  businessId: z.string().min(1),
  eventId: z.string().min(1),
  version: z.number().int().min(1),
  token: z.string().length(32),
  snapshot: eventQuoteSnapshotSchema,
  status: z.enum(QUOTE_STATUSES),
  createdAt: z.number(),
  createdBy: z.string().min(1),
  createdByName: z.string(),
  sentAt: z.number().optional(),
  sentVia: z.enum(QUOTE_SENT_VIA).optional(),
  sentTo: z.string().max(200).optional(),
  withdrawnAt: z.number().optional()
})

/** What the browser sends: the snapshot without the two fields the server decides, plus the validity in days. */
export const eventQuoteInputSchema = z.strictObject({
  ...eventQuoteSnapshotSchema.omit({ businessName: true, validUntil: true }).shape,
  validityDays: z.number().int().min(1).max(90)
})

export type EventQuote = z.infer<typeof eventQuoteSchema>
export type EventQuoteInput = z.infer<typeof eventQuoteInputSchema>
export type EventQuoteSnapshot = z.infer<typeof eventQuoteSnapshotSchema>
