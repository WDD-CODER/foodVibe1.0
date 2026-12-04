import { z } from 'zod'

/** Plan 840: a support report's message is 5 to 2000 characters. */
export const SUPPORT_MESSAGE_MIN = 5
export const SUPPORT_MESSAGE_MAX = 2000

/** Body of `POST /api/v1/support/reports` (any signed-in user). The server adds the person, business and log lines. */
export const supportReportCreateSchema = z.object({
  kind: z.enum(['problem', 'idea']),
  message: z.string().trim().min(SUPPORT_MESSAGE_MIN).max(SUPPORT_MESSAGE_MAX),
  page: z.string().max(300)
}).strict()

/** Body of `PATCH /api/v1/support/reports/:id` (platform admin only). */
export const supportReportStatusSchema = z.object({
  status: z.enum(['new', 'seen', 'done'])
}).strict()

export type SupportReportCreate = z.infer<typeof supportReportCreateSchema>
export type SupportReportStatus = z.infer<typeof supportReportStatusSchema>['status']

/** One report as the admin list returns it. `emailed` is null when no support email was configured. */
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
  logs: { event: string; message: string; createdAt: number }[]
  status: SupportReportStatus
  emailed: boolean | null
  createdAt: number
}
