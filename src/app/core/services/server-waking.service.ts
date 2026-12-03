import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http'
import { Injectable, Injector, inject, signal } from '@angular/core'
import { Subscription } from 'rxjs'
import { environment } from '../../../environments/environment'
import { API } from '@services/http-storage.adapter'

/** Set on a request the waking watch must ignore (the health probe itself). */
export const SKIP_SERVER_WAKING_WATCH = new HttpContextToken<boolean>(() => false)

/** A request waits this long before the server's health address is asked. */
export const SERVER_WAKING_STALL_MS = 8_000
/** The health address gets this long to answer before the server counts as asleep. */
export const SERVER_WAKING_PATIENCE_MS = 3_000

/** Tells whether the own server looks asleep: a request waits and the health address does not answer quickly. */
@Injectable({ providedIn: 'root' })
export class ServerWakingService {
  // HttpClient is resolved lazily: the interceptor that calls this service runs inside HttpClient's own chain.
  private readonly injector = inject(Injector)
  private readonly isWaking__ = signal(false)
  readonly isWaking_ = this.isWaking__.asReadonly()

  private pending = 0
  private probe: Subscription | null = null
  private patienceTimer: ReturnType<typeof setTimeout> | null = null

  watchStarted(): void {
    this.pending++
  }

  watchEnded(): void {
    this.pending = Math.max(0, this.pending - 1)
    if (this.pending === 0) {
      this.stopProbe()
      this.isWaking__.set(false)
    }
  }

  /** One health probe at a time; called when a watched request has waited too long. */
  startProbe(): void {
    if (this.probe || this.pending === 0) return
    const http = this.injector.get(HttpClient)
    const context = new HttpContext().set(SKIP_SERVER_WAKING_WATCH, true)
    this.patienceTimer = setTimeout(() => {
      this.patienceTimer = null
      if (this.probe && this.pending > 0) this.isWaking__.set(true)
    }, SERVER_WAKING_PATIENCE_MS)
    this.probe = http.get(environment.authApiUrl + API.health, { context }).subscribe({
      next: () => this.probeAnswered(),
      error: (err: { status?: number }) => (err?.status ? this.probeAnswered() : this.probeOffline())
    })
  }

  private probeAnswered(): void {
    this.stopProbe()
    this.isWaking__.set(false)
  }

  // Status 0: the device is offline, not a sleeping server. Show nothing.
  private probeOffline(): void {
    this.stopProbe()
  }

  private stopProbe(): void {
    if (this.patienceTimer) clearTimeout(this.patienceTimer)
    this.patienceTimer = null
    this.probe?.unsubscribe()
    this.probe = null
  }
}
