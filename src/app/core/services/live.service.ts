import { Injectable, inject } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { Subject, firstValueFrom } from 'rxjs'
import type { OperatorStepNotice } from '@schemas/ai-operator.schema'
import { environment } from '../../../environments/environment'
import { LoggingService } from './logging.service'
import { UserService } from './user.service'
import { LiveChangeKind, reloadAllLive, routeLiveChange } from './base-entity-data.service'

/** Plan 872: one id per browser tab; the server marks a notice `self` for the tab that made the change. */
export const LIVE_TAB_ID: string =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`

/** Reconnect waits, in milliseconds (the last one repeats). */
export const LIVE_BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000]
/** A tab hidden for longer than this closes its channel and reconnects when it is visible again. */
export const LIVE_HIDDEN_MS = 5 * 60 * 1000

const LIVE_URL = `${environment.apiUrl}/api/v1/live`

type LiveNotice =
  | { type: 'changed'; entity: string; ids: string[]; kind: LiveChangeKind; by: 'self' | 'other' }
  | { type: 'session-ended'; reason: string }
  | OperatorStepNotice

/**
 * Plan 872: the one live connection of this tab (Server-Sent Events). It tells the data services to re-read, and
 * (plan 1059) the assistant's chat which step its turn is on.
 */
@Injectable({ providedIn: 'root' })
export class LiveService {
  private readonly http = inject(HttpClient)
  private readonly user = inject(UserService)
  private readonly logging = inject(LoggingService)
  /**
   * The assistant's working steps. The chat listens here: this service is in the first download, so it must not
   * import the chat, which loads only with the panel.
   */
  readonly operatorSteps$ = new Subject<OperatorStepNotice>()

  private running = false
  private source: EventSource | null = null
  private attempt = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private hiddenTimer: ReturnType<typeof setTimeout> | null = null
  private connectedBefore = false
  private readonly onVisibility = () => this.visibilityChanged()

  /** Starts after sign-in or a business switch; calling it again while running does nothing. */
  start(): void {
    if (this.running) return
    this.running = true
    this.attempt = 0
    this.connectedBefore = false
    document.addEventListener('visibilitychange', this.onVisibility)
    if (document.visibilityState === 'hidden') this.hiddenTimer = setTimeout(() => this.pauseHidden(), LIVE_HIDDEN_MS)
    else void this.connect()
  }

  /** Stops on sign-out. */
  stop(): void {
    this.running = false
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.closeSource()
    this.clearTimers()
  }

  private clearTimers(): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer)
    if (this.hiddenTimer !== null) clearTimeout(this.hiddenTimer)
    this.retryTimer = null
    this.hiddenTimer = null
  }

  private closeSource(): void {
    this.source?.close()
    this.source = null
  }

  private visibilityChanged(): void {
    if (!this.running) return
    if (document.visibilityState === 'hidden') {
      if (this.hiddenTimer === null) this.hiddenTimer = setTimeout(() => this.pauseHidden(), LIVE_HIDDEN_MS)
      return
    }
    if (this.hiddenTimer !== null) {
      clearTimeout(this.hiddenTimer)
      this.hiddenTimer = null
    }
    if (this.source === null && this.retryTimer === null) {
      this.attempt = 0
      void this.connect()
    }
  }

  private pauseHidden(): void {
    this.hiddenTimer = null
    this.closeSource()
    if (this.retryTimer !== null) clearTimeout(this.retryTimer)
    this.retryTimer = null
  }

  /** A new one-use ticket on every connect (also every reconnect), then the stream. */
  private async connect(): Promise<void> {
    if (!this.running) return
    // Plan 886: the user signal may not be filled yet (reload, fast sign-in): try again instead of giving up.
    if (!this.user.isLoggedIn()) {
      this.scheduleRetry()
      return
    }
    this.closeSource()
    try {
      const { ticket } = await firstValueFrom(this.http.post<{ ticket: string }>(`${LIVE_URL}/ticket`, {}))
      if (!this.running) return
      const source = new EventSource(`${LIVE_URL}?ticket=${encodeURIComponent(ticket)}`)
      this.source = source
      source.onopen = () => {
        this.attempt = 0
        // After a reconnect every open list reloads once: what happened meanwhile was missed.
        if (this.connectedBefore) reloadAllLive()
        this.connectedBefore = true
      }
      source.onmessage = (event: MessageEvent<string>) => this.onMessage(event.data)
      // A ticket is used once, so the browser's own reconnect would be refused: close and start again with a new ticket.
      source.onerror = () => {
        if (this.source !== source) return
        this.closeSource()
        this.scheduleRetry()
      }
    } catch {
      this.scheduleRetry()
    }
  }

  private scheduleRetry(): void {
    if (!this.running || this.retryTimer !== null) return
    if (document.visibilityState === 'hidden') return
    const wait = LIVE_BACKOFF_MS[Math.min(this.attempt, LIVE_BACKOFF_MS.length - 1)]
    this.attempt++
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      void this.connect()
    }, wait)
  }

  private onMessage(raw: string): void {
    let notice: LiveNotice
    try {
      notice = JSON.parse(raw) as LiveNotice
    } catch {
      return
    }
    if (notice.type === 'changed') {
      if (notice.by === 'self') return
      routeLiveChange(notice.entity, notice.ids ?? [], notice.kind)
      return
    }
    if (notice.type === 'operator-step') {
      this.operatorSteps$.next(notice)
      return
    }
    if (notice.type === 'session-ended') {
      this.stop()
      this.logging.info({
        event: 'live.session_ended',
        message: 'Live channel: session ended',
        context: { reason: notice.reason }
      })
      // The refresh cookie is cut off too: the refresh answer ends the session through the interceptor, with plan 870's reason.
      this.user.refreshToken().subscribe({ error: () => {} })
    }
  }
}
