import { Injectable, Signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { BaseEntityDataService } from './base-entity-data.service'
import type { EventTemplate } from '@models/event-template.model'

const ENTITY = 'eventTemplates'

/** Plan 832: saved menus an owner starts new events from. Loaded when the template popup opens (`ensureLoaded()`). */
@Injectable({ providedIn: 'root' })
export class EventTemplateDataService extends BaseEntityDataService<EventTemplate> {
  readonly allTemplates_: Signal<EventTemplate[]> = this.all_

  constructor() {
    super(ENTITY, false, {
      errorEvent: 'crud.eventTemplates.hydrate_error',
      errorMessage: 'Failed to load event templates'
    })
  }

  async addTemplate(body: Omit<EventTemplate, '_id'>): Promise<EventTemplate> {
    try {
      const saved = await this.storage.post<EventTemplate>(ENTITY, body as EventTemplate)
      this.updateItems((list) => [...list, saved])
      return saved
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) throw err
      this.logging.error({
        event: 'crud.eventTemplate.create_error',
        message: 'Failed to save template',
        context: { err }
      })
      throw err
    }
  }

  async deleteTemplate(_id: string): Promise<void> {
    try {
      await this.storage.remove(ENTITY, _id)
      this.updateItems((list) => list.filter((t) => t._id !== _id))
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) throw err
      this.logging.error({
        event: 'crud.eventTemplate.delete_error',
        message: 'Failed to delete template',
        context: { err }
      })
      throw err
    }
  }
}
