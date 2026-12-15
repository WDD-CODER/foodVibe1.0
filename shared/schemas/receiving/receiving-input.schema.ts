import { z } from 'zod'
import type { ReceiptOutcome } from '../entities/goods-receipt.schema'

/** Plan 846: what a member may send when goods arrive. The server owns the outcome, the remaining amount, the status and the credit. */
export const receivingInputSchema = z.strictObject({
  orderId: z.string().min(1).max(64),
  lines: z
    .array(
      z.strictObject({
        lineIndex: z.number().int().min(0).max(1000),
        receivedQty: z.number().min(0).max(100_000),
        rejectedQty: z.number().min(0).max(100_000).optional(),
        substituteName: z.string().trim().max(80).optional(),
        note: z.string().trim().max(200).optional(),
        paidPrice: z.number().min(0).max(100_000).optional()
      })
    )
    .min(1)
    .max(200),
  note: z.string().trim().max(200).optional(),
  closeOrder: z.boolean().optional()
})
export type ReceivingInput = z.infer<typeof receivingInputSchema>

/** The outcome of one line, by one rule for the server and the page. `remaining` is what was still expected. */
export function deriveLineOutcome(line: {
  receivedQty: number
  rejectedQty?: number
  substituteName?: string
  remaining: number
}): ReceiptOutcome {
  if (line.substituteName && line.substituteName.trim() !== '') return 'substitute'
  if ((line.rejectedQty ?? 0) > 0) return 'damaged'
  if (line.receivedQty === 0) return 'not_delivered'
  const diff = Math.round((line.receivedQty - line.remaining) * 1e6) / 1e6
  if (diff < 0) return 'short'
  if (diff > 0) return 'over'
  return 'ok'
}

/** The amount an order line is received in: its pack when it has one, otherwise its own unit. */
export function receivingUnitOf(line: { unit: string; buyQty: number; purchase?: { unit: string; count: number } }): {
  unit: string
  count: number
} {
  return line.purchase
    ? { unit: line.purchase.unit || line.unit, count: line.purchase.count }
    : { unit: line.unit, count: line.buyQty }
}

/** Per order line (by position): what is still expected after the earlier receipts, never below 0. */
export function remainingByLine(
  orderLines: readonly { unit: string; buyQty: number; purchase?: { unit: string; count: number } }[],
  receipts: readonly { lines: readonly { lineIndex: number; receivedQty: number }[] }[]
): number[] {
  const got = new Array<number>(orderLines.length).fill(0)
  for (const receipt of receipts) {
    for (const l of receipt.lines) if (l.lineIndex >= 0 && l.lineIndex < got.length) got[l.lineIndex] += l.receivedQty
  }
  return orderLines.map((l, i) => Math.max(0, Math.round((receivingUnitOf(l).count - got[i]) * 1e6) / 1e6))
}
