import type { EventPayment, EventStage, MenuEvent } from '@models/menu-event.model'
import { roundMoney } from './rounding'

/** Plan 835: what was received on an event and what is still owed. Pure; the one place that decides it. */

export type PaymentStatus = 'paid' | 'planned' | 'overdue'

export interface EventBalance {
  /** Price incl. VAT (`grossRevenue`, else `revenue`); null without a saved price */
  total: number | null
  hasPrice: boolean
  received: number
  plannedOpen: number
  overdue: number
  /** total - received; negative = overpaid; 0 without a price */
  balance: number
}

/** The stages of a booked event: "deposit_paid" up to "finished" ("not_closed" is not booked). */
const BOOKED_STAGES: readonly EventStage[] = ['deposit_paid', 'ordering', 'execution', 'post_production', 'finished']

export function isBooked(event: Pick<MenuEvent, 'stage'>): boolean {
  return !!event.stage && BOOKED_STAGES.includes(event.stage)
}

/** ISO date strings compare as text. */
export function paymentStatus(payment: Pick<EventPayment, 'paidDate' | 'dueDate'>, todayIso: string): PaymentStatus {
  if (payment.paidDate) return 'paid'
  if (payment.dueDate && payment.dueDate < todayIso) return 'overdue'
  return 'planned'
}

type BalanceInput = Pick<MenuEvent, 'pricing' | 'deposit' | 'payments'>

export function eventBalance(event: BalanceInput, todayIso: string): EventBalance {
  const priced = event.pricing?.grossRevenue ?? event.pricing?.revenue
  const total = typeof priced === 'number' && priced > 0 ? priced : null
  const depositAmount = event.deposit?.amount ?? 0
  let received = depositAmount > 0 ? depositAmount : 0
  let plannedOpen = 0
  let overdue = 0
  for (const payment of event.payments ?? []) {
    const status = paymentStatus(payment, todayIso)
    if (status === 'paid') {
      received += payment.amount
    } else {
      plannedOpen += payment.amount
      if (status === 'overdue') overdue += payment.amount
    }
  }
  received = roundMoney(received)
  return {
    total: total === null ? null : roundMoney(total),
    hasPrice: total !== null,
    received,
    plannedOpen: roundMoney(plannedOpen),
    overdue: roundMoney(overdue),
    balance: total === null ? 0 : roundMoney(total - received)
  }
}

export interface OpenBalanceEvent {
  event: MenuEvent
  balance: EventBalance
}

/** Plan 880: the booked events (finished included) that still owe money. The list and the header share this rule. */
export function openBalanceEvents(events: readonly MenuEvent[], todayIso: string): OpenBalanceEvent[] {
  const open: OpenBalanceEvent[] = []
  for (const event of events) {
    if (!isBooked(event)) continue
    const balance = eventBalance(event, todayIso)
    if (balance.hasPrice && balance.balance > 0) open.push({ event, balance })
  }
  return open
}

/** Received money on the revenue-without-VAT basis (the closing's actual revenue). */
export function receivedNet(event: BalanceInput): number {
  const { received } = eventBalance(event, '')
  const net = event.pricing?.revenue
  const gross = event.pricing?.grossRevenue
  if (net && gross && net > 0 && gross > 0) return roundMoney(received * (net / gross))
  return received
}
