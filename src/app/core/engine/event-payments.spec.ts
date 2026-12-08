import type { EventStage, MenuEvent } from '@models/menu-event.model'
import { eventBalance, isBooked, openBalanceEvents, paymentStatus, receivedNet } from './event-payments'

const TODAY = '2026-12-04'
const pricing = (revenue: number, grossRevenue?: number) => ({
  foodCost: 0,
  revenue,
  grossRevenue,
  profit: 0,
  profitPct: null,
  partial: false,
  computedAt: 0
})
const ev = (extra: Partial<MenuEvent>) => extra as MenuEvent

describe('event-payments', () => {
  it('has no balance without pricing or with a zero price', () => {
    const none = eventBalance(ev({}), TODAY)
    expect(none.hasPrice).toBe(false)
    expect(none.total).toBeNull()
    expect(none.balance).toBe(0)
    expect(eventBalance(ev({ pricing: pricing(0) }), TODAY).hasPrice).toBe(false)
  })

  it('uses revenue when the price has no grossRevenue', () => {
    const b = eventBalance(ev({ pricing: pricing(1000) }), TODAY)
    expect(b.total).toBe(1000)
    expect(b.balance).toBe(1000)
  })

  it('uses grossRevenue when present', () => {
    expect(eventBalance(ev({ pricing: pricing(100, 118) }), TODAY).total).toBe(118)
  })

  it('counts the deposit as received', () => {
    const b = eventBalance(ev({ pricing: pricing(10000), deposit: { amount: 3000 } }), TODAY)
    expect(b.received).toBe(3000)
    expect(b.balance).toBe(7000)
  })

  it('ignores a deposit of 0', () => {
    expect(eventBalance(ev({ pricing: pricing(100), deposit: { amount: 0 } }), TODAY).received).toBe(0)
  })

  it('sums deposit, paid, planned and overdue', () => {
    const b = eventBalance(
      ev({
        pricing: pricing(10000),
        deposit: { amount: 3000 },
        payments: [
          { _id: 'a', amount: 3000, paidDate: TODAY },
          { _id: 'b', amount: 4000, dueDate: '2026-12-11' },
          { _id: 'c', amount: 500, dueDate: '2026-12-01' }
        ]
      }),
      TODAY
    )
    expect(b.received).toBe(6000)
    expect(b.plannedOpen).toBe(4500)
    expect(b.overdue).toBe(500)
    expect(b.balance).toBe(4000)
  })

  it('shows a negative balance when overpaid', () => {
    const b = eventBalance(ev({ pricing: pricing(100), payments: [{ _id: 'a', amount: 150, paidDate: TODAY }] }), TODAY)
    expect(b.balance).toBe(-50)
  })

  it('counts a paid payment with no due date as received', () => {
    const b = eventBalance(ev({ pricing: pricing(100), payments: [{ _id: 'a', amount: 40, paidDate: TODAY }] }), TODAY)
    expect(b.received).toBe(40)
    expect(b.overdue).toBe(0)
  })

  it('does not call today overdue', () => {
    expect(paymentStatus({ dueDate: TODAY }, TODAY)).toBe('planned')
    expect(paymentStatus({ dueDate: '2026-12-03' }, TODAY)).toBe('overdue')
    expect(paymentStatus({ dueDate: '2026-12-03', paidDate: TODAY }, TODAY)).toBe('paid')
    expect(paymentStatus({}, TODAY)).toBe('planned')
  })

  it('rounds float noise', () => {
    const b = eventBalance(
      ev({
        pricing: pricing(1),
        payments: [
          { _id: 'a', amount: 0.1, paidDate: TODAY },
          { _id: 'b', amount: 0.2, paidDate: TODAY }
        ]
      }),
      TODAY
    )
    expect(b.received).toBe(0.3)
  })

  it('converts received money to the no-VAT basis', () => {
    const e = ev({ pricing: pricing(100, 118), payments: [{ _id: 'a', amount: 118, paidDate: TODAY }] })
    expect(receivedNet(e)).toBe(100)
    const partial = ev({ pricing: pricing(100, 118), payments: [{ _id: 'a', amount: 1, paidDate: TODAY }] })
    expect(receivedNet(partial)).toBe(0.85)
  })

  it('leaves received unchanged without grossRevenue', () => {
    expect(receivedNet(ev({ pricing: pricing(100), deposit: { amount: 30 } }))).toBe(30)
    expect(receivedNet(ev({}))).toBe(0)
  })

  it('openBalanceEvents keeps booked events that still owe money, finished included (plan 880)', () => {
    const make = (_id: string, stage: EventStage, extra: Partial<MenuEvent> = {}) =>
      ev({ _id, stage, pricing: pricing(1000), ...extra })
    const open = openBalanceEvents(
      [
        make('owes', 'ordering', { deposit: { amount: 400 } }),
        make('done', 'finished', { deposit: { amount: 100 } }),
        make('paid', 'finished', { deposit: { amount: 1000 } }),
        make('over', 'ordering', { deposit: { amount: 1200 } }),
        make('unpriced', 'ordering', { pricing: undefined }),
        make('quote', 'quote_sent'),
        make('lost', 'not_closed')
      ],
      TODAY
    )
    expect(open.map((o) => o.event._id)).toEqual(['owes', 'done'])
    expect(open.map((o) => o.balance.balance)).toEqual([600, 900])
  })

  it('isBooked covers every stage', () => {
    const expected: Record<EventStage, boolean> = {
      inquiry: false,
      quote_sent: false,
      deposit_paid: true,
      ordering: true,
      execution: true,
      post_production: true,
      finished: true,
      not_closed: false
    }
    for (const [stage, booked] of Object.entries(expected)) {
      expect(isBooked({ stage: stage as EventStage })).toBe(booked)
    }
    expect(isBooked({})).toBe(false)
  })
})
