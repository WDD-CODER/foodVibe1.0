import { z } from 'zod'

/**
 * Plan 840 — a problem report or an idea sent from the app's "Report a problem" dialog.
 * The browser sends only the kind, the message and the screen; the server adds the person, the business and the
 * person's own recent log lines.
 */
export const SUPPORT_MESSAGE_MIN = 5
export const SUPPORT_MESSAGE_MAX = 2000

/** Body of `POST /api/v1/support/reports` (every signed-in role). */
export const supportReportCreateSchema = z.object({
  kind: z.enum(['problem', 'idea']),
  message: z.string().trim().min(SUPPORT_MESSAGE_MIN).max(SUPPORT_MESSAGE_MAX),
  page: z.string().max(300)
}).strict()

export type SupportReportCreate = z.infer<typeof supportReportCreateSchema>

/** Body of `PATCH /api/v1/support/reports/:id` (platform admin only). */
export const supportReportStatusSchema = z.object({
  status: z.enum(['new', 'seen', 'done'])
}).strict()

export type SupportReportStatus = z.infer<typeof supportReportStatusSchema>['status']

/** One recent log line of the reporter, attached by the server. */
export interface SupportReportLog {
  event: string
  message: string
  createdAt: number
}

/** A stored report, as the platform admin's list returns it. */
export interface SupportReport {
  _id: string
  kind: 'problem' | 'idea'
  message: string
  page: string
  userId: string
  userName: string
  role: string
  businessId: string
  businessName: string
  logs: SupportReportLog[]
  status: SupportReportStatus
  emailed: boolean | null
  createdAt: number
}
