import type { Client } from '@models/client.model'
import type { EventTemplate } from '@models/event-template.model'
import type { MenuEvent } from '@models/menu-event.model'

/**
 * Plan 832: the one place that decides what a copy of an event keeps and what it resets.
 * `OCCURRENCE_FIELDS` belong to one occasion (or to the server / the client link) and never travel to a copy
 * `KEPT_FIELDS` are the menu. A test asserts every key of the event schema is in one of the two lists, so a
 * field added later (payments, event time) cannot slip through unclassified.
 */
export const OCCURRENCE_FIELDS = [
  'eventDate',
  'startTime',
  'serveTime',
  'deposit',
  'payments',
  'supplierMoves',
  'pricing',
  'planSnapshot',
  'closing',
  'siteLogistics',
  'timeline',
  // Plan 852: the crew of one occasion (names and phones) never travels to a copy or a template
  'crew',
  'latestExport',
  'stage',
  'stageHistory',
  'closedAt',
  'notClosedAt',
  'notClosedReason',
  'notClosedText',
  'notes',
  'legacy',
  'createdAt',
  'updatedAt',
  '_id',
  '_masterId',
  '_userModified',
  'userId',
  'businessId',
  'createdBy',
  'schemaVersion',
  'deletedAt',
  'deletedBy',
  'clientId',
  'clientName',
  'clientPhone'
] as const

/** The menu: what a copy keeps. */
export const KEPT_FIELDS = [
  'dietaryNeeds',
  'shopping',
  'name',
  'eventType',
  'servingType',
  'eventTypeSnapshot',
  'servingTypeSnapshot',
  'guestCount',
  'sections',
  'pricePerGuest',
  'extraCosts',
  'labour',
  'targetsOverride',
  'cuisineTags',
  'designId',
  'subtitle',
  'bottomNote',
  'logistics',
  // deprecated legacy fields, kept as stored
  'piecesPerPerson',
  'financialTargets',
  'performanceTags',
  'createdFromTemplateId'
] as const

/** The fields a template stores (the menu only). */
const TEMPLATE_FIELDS = [
  'eventType',
  'servingType',
  'eventTypeSnapshot',
  'servingTypeSnapshot',
  'guestCount',
  'sections',
  'pricePerGuest',
  'extraCosts',
  'targetsOverride',
  'cuisineTags',
  'designId',
  'subtitle',
  'bottomNote',
  'logistics'
] as const

const NAME_MAX = 200

export type ClientChoice = Client | 'same' | null

function clientFields(client: Client): Pick<MenuEvent, 'clientId' | 'clientName' | 'clientPhone'> {
  return {
    clientId: client._id,
    clientName: client.name,
    ...(client.phone && { clientPhone: client.phone })
  }
}

function deepCopy<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T)
}

/** The body of a duplicated event: the menu of `source`, none of its occasion, the client by `client`. */
export function buildEventCopy(source: MenuEvent, client: ClientChoice, copySuffix: string): Omit<MenuEvent, '_id'> {
  const skip = new Set<string>(OCCURRENCE_FIELDS)
  const kept: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source)) {
    if (!skip.has(key) && value !== undefined) kept[key] = deepCopy(value)
  }
  const copy = {
    ...kept,
    name: `${source.name} (${copySuffix})`.slice(0, NAME_MAX),
    createdFromTemplateId: source._id
  } as Omit<MenuEvent, '_id'>
  if (client === 'same') {
    if (source.clientId) {
      copy.clientId = source.clientId
      if (source.clientName) copy.clientName = source.clientName
      if (source.clientPhone) copy.clientPhone = source.clientPhone
    }
  } else if (client) {
    Object.assign(copy, clientFields(client))
  }
  return copy
}

/** The body of a template saved from `event`: the menu only. */
export function buildTemplateFromEvent(event: MenuEvent, name: string): Omit<EventTemplate, '_id'> {
  const body: Record<string, unknown> = { name: name.trim().slice(0, NAME_MAX), sourceEventId: event._id }
  for (const key of TEMPLATE_FIELDS) {
    const value = event[key]
    if (value !== undefined) body[key] = deepCopy(value)
  }
  return body as unknown as Omit<EventTemplate, '_id'>
}

/** The body of a new event started from `template`. */
export function buildEventFromTemplate(
  template: EventTemplate,
  options: { name: string; client: Client | null; date?: string }
): Omit<MenuEvent, '_id'> {
  const body: Record<string, unknown> = {}
  for (const key of TEMPLATE_FIELDS) {
    const value = template[key]
    if (value !== undefined) body[key] = deepCopy(value)
  }
  body['name'] = options.name.trim().slice(0, NAME_MAX)
  body['createdFromTemplateId'] = template._id
  if (options.date) body['eventDate'] = options.date
  if (options.client) Object.assign(body, clientFields(options.client))
  return body as unknown as Omit<MenuEvent, '_id'>
}
