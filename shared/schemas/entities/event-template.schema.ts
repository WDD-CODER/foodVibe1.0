import { z } from 'zod'
import { baseDocShape, nameField } from '../base.schema'
import { menuEventSchema } from './menu-event.schema'

/** Plan 832: a saved menu (no client, date, deposit, supplier moves, stage or notes) an owner starts new events from. */
export const eventTemplateSchema = z
  .strictObject({
    ...baseDocShape,
    name: nameField,
    sourceEventId: z.string().optional()
  })
  .extend(
    menuEventSchema.pick({
      eventType: true,
      servingType: true,
      eventTypeSnapshot: true,
      servingTypeSnapshot: true,
      guestCount: true,
      sections: true,
      pricePerGuest: true,
      extraCosts: true,
      targetsOverride: true,
      cuisineTags: true,
      designId: true,
      subtitle: true,
      bottomNote: true,
      logistics: true
    }).shape
  )
