import { inject, Injectable } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'
import type { EventQuote, EventQuoteInput } from '@schemas/entities/event-quote.schema'

const EVENTS_URL = `${environment.apiUrl}${API.events}`

/** One row of the version list (the server sends only these fields). */
export type EventQuoteRow = Pick<
  EventQuote,
  '_id' | 'token' | 'version' | 'createdAt' | 'sentAt' | 'sentVia' | 'status'
> & {
  snapshot: { total: number }
}

/**
 * Plan 829: the client of the quote routes of one event (`/api/v1/events/:id/quotes`). A failed call rejects with the
 * HttpErrorResponse so the panel can read the server's error code (`error.error.error`).
 */
@Injectable({ providedIn: 'root' })
export class EventQuoteService {
  private readonly http = inject(HttpClient)

  private url(eventId: string, rest = ''): string {
    return `${EVENTS_URL}/${eventId}/quotes${rest}`
  }

  list(eventId: string): Promise<EventQuoteRow[]> {
    return firstValueFrom(this.http.get<EventQuoteRow[]>(this.url(eventId)))
  }

  create(eventId: string, input: EventQuoteInput): Promise<EventQuote> {
    return firstValueFrom(this.http.post<EventQuote>(this.url(eventId), input))
  }

  sendEmail(eventId: string, quoteId: string, to: string): Promise<EventQuote> {
    return firstValueFrom(this.http.post<EventQuote>(this.url(eventId, `/${quoteId}/email`), { to }))
  }

  markSent(eventId: string, quoteId: string, via: 'whatsapp' | 'link'): Promise<EventQuote> {
    return firstValueFrom(this.http.post<EventQuote>(this.url(eventId, `/${quoteId}/sent`), { via }))
  }

  withdraw(eventId: string, quoteId: string): Promise<EventQuote> {
    return firstValueFrom(this.http.post<EventQuote>(this.url(eventId, `/${quoteId}/withdraw`), {}))
  }

  /** The client's link: the browser's own origin is the public address on the live site and the slot's address in a slot. */
  linkOf(token: string): string {
    return `${window.location.origin}/q/${token}`
  }
}
