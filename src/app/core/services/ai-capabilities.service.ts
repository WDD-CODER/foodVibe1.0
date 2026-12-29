import { HttpClient } from '@angular/common/http'
import { Injectable, inject, signal } from '@angular/core'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import type { AiCapabilities, AiCapability } from '../models/ai-capabilities.model'
import { API } from './http-storage.adapter'

/**
 * Plan 1020: what the server's AI provider can do, read once after sign-in (the app component calls `load`). While the
 * answer is unknown, or after a failed read, every capability counts as available: the server still refuses.
 */
@Injectable({ providedIn: 'root' })
export class AiCapabilitiesService {
  /** Optional: a component test without HTTP keeps every capability available. */
  private readonly http_ = inject(HttpClient, { optional: true })
  private readonly known_ = signal<AiCapabilities | null>(null)
  private pending_ = false
  /** Moves on every sign-out, so an answer asked for before it is dropped. */
  private session_ = 0

  /** True when the provider lacks it. Reads a signal: usable in a template or a computed. */
  lacks(capability: AiCapability): boolean {
    return this.known_()?.[capability] === false
  }

  async load(): Promise<void> {
    if (!this.http_ || this.pending_ || this.known_()) return
    const session = this.session_
    this.pending_ = true
    try {
      const answer = await firstValueFrom(
        this.http_.get<AiCapabilities>(`${environment.authApiUrl}${API.ai('capabilities')}`)
      )
      if (session === this.session_) this.known_.set(answer)
    } catch {
      // Unknown stays available; the next sign-in or load asks again.
    } finally {
      if (session === this.session_) this.pending_ = false
    }
  }

  reset(): void {
    this.session_++
    this.pending_ = false
    this.known_.set(null)
  }
}
