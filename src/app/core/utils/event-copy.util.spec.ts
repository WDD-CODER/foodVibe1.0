import { menuEventSchema } from '@schemas/entities'
import type { Client } from '@models/client.model'
import type { EventTemplate } from '@models/event-template.model'
import type { MenuEvent } from '@models/menu-event.model'
import {
  KEPT_FIELDS,
  OCCURRENCE_FIELDS,
  buildEventCopy,
  buildEventFromTemplate,
  buildTemplateFromEvent
} from './event-copy.util'

const SOURCE = {
  _id: 'e1',
  name: 'חתונה',
  eventType: 'wedding',
  servingType: 'plated',
  guestCount: 80,
  eventDate: '2026-12-01',
  sections: [{ _id: 's1', name: 'ראשונות', sortOrder: 0, items: [] }],
  pricePerGuest: 300,
  deposit: { amount: 500, date: '2026-11-01' },
  supplierMoves: [{ productId: 'p', fromSupplierId: 'a', toSupplierId: 'b' }],
  pricing: { foodCost: 1, revenue: 2, profit: 1, profitPct: 50, partial: false, computedAt: 1 },
  stage: 'deposit_paid',
  notes: [{ _id: 'n', text: 'x', at: 1, by: 'u', byName: 'u' }],
  clientId: 'c1',
  clientName: 'דנה',
  clientPhone: '050',
  createdAt: 1,
  updatedAt: 2,
  businessId: 'b',
  userId: 'u'
} as unknown as MenuEvent

const OTHER = { _id: 'c2', name: 'רון', phone: '052' } as Client

describe('event-copy.util', () => {
  it('classifies every key of the event schema', () => {
    const known = new Set<string>([...OCCURRENCE_FIELDS, ...KEPT_FIELDS])
    const missing = Object.keys(menuEventSchema.shape).filter((key) => !known.has(key))
    expect(missing).toEqual([])
  })

  it('a copy resets the occasion and keeps the menu', () => {
    const copy = buildEventCopy(SOURCE, null, 'עותק') as unknown as Record<string, unknown>
    for (const key of [
      'eventDate',
      'deposit',
      'supplierMoves',
      'pricing',
      'stage',
      'notes',
      'clientId',
      '_id',
      'createdAt'
    ]) {
      expect(copy[key]).toBeUndefined()
    }
    expect(copy['name']).toBe('חתונה (עותק)')
    expect(copy['guestCount']).toBe(80)
    expect(copy['pricePerGuest']).toBe(300)
    expect(copy['sections']).toEqual(SOURCE.sections)
    expect(copy['sections']).not.toBe(SOURCE.sections)
    expect(copy['createdFromTemplateId']).toBe('e1')
  })

  it('a copy and a template never carry the crew (plan 852)', () => {
    const withCrew = { ...SOURCE, crew: [{ id: 'm1', name: 'דני', phone: '0501234567' }] } as MenuEvent
    expect(OCCURRENCE_FIELDS).toContain('crew')
    expect(buildEventCopy(withCrew, 'same', 'עותק').crew).toBeUndefined()
    expect((buildTemplateFromEvent(withCrew, 'T') as unknown as Record<string, unknown>)['crew']).toBeUndefined()
  })

  it('the client follows the choice', () => {
    expect(buildEventCopy(SOURCE, 'same', 'עותק').clientId).toBe('c1')
    expect(buildEventCopy(SOURCE, 'same', 'עותק').clientName).toBe('דנה')
    expect(buildEventCopy(SOURCE, OTHER, 'עותק')).toEqual(
      jasmine.objectContaining({ clientId: 'c2', clientName: 'רון', clientPhone: '052' })
    )
    expect(buildEventCopy(SOURCE, null, 'עותק').clientId).toBeUndefined()
  })

  it('"same" on an event without a client sets none', () => {
    const rest = { ...SOURCE, clientId: undefined, clientName: undefined, clientPhone: undefined } as MenuEvent
    expect(buildEventCopy(rest, 'same', 'עותק').clientId).toBeUndefined()
  })

  it('cuts the copy name to 200 characters', () => {
    const long = { ...SOURCE, name: 'א'.repeat(200) } as MenuEvent
    expect(buildEventCopy(long, null, 'עותק').name.length).toBe(200)
  })

  it('a template holds the menu only', () => {
    const template = buildTemplateFromEvent(SOURCE, ' חתונה ') as unknown as Record<string, unknown>
    expect(template['name']).toBe('חתונה')
    expect(template['sourceEventId']).toBe('e1')
    expect(template['guestCount']).toBe(80)
    for (const key of ['eventDate', 'deposit', 'clientId', 'stage', 'notes', 'pricing', 'supplierMoves']) {
      expect(template[key]).toBeUndefined()
    }
  })

  it('an event from a template carries the menu, the id, the date and the client', () => {
    const template = { ...buildTemplateFromEvent(SOURCE, 'T'), _id: 't1' } as EventTemplate
    const body = buildEventFromTemplate(template, { name: 'חדש', client: OTHER, date: '2027-01-01' })
    expect(body).toEqual(
      jasmine.objectContaining({
        name: 'חדש',
        guestCount: 80,
        createdFromTemplateId: 't1',
        eventDate: '2027-01-01',
        clientId: 'c2'
      })
    )
    const bare = buildEventFromTemplate(template, { name: 'חדש', client: null })
    expect(bare.eventDate).toBeUndefined()
    expect(bare.clientId).toBeUndefined()
  })
})
