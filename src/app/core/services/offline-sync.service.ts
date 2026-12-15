import { computed, inject, Injectable, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { LoggingService } from './logging.service'
import { UserService } from './user.service'

/** One unsent piece of work: the latest write of `kind` for `key`. */
export interface OfflineEntry {
  kind: string
  key: string
  payload: unknown
  /** When the work was done (milliseconds); the newest write of a key replaces the older one. */
  queuedAt: number
}

interface CachedRead {
  at: number
  value: unknown
}

interface Store {
  queue: OfflineEntry[]
  cache: Record<string, CachedRead>
}

/** Sends one entry; throws the HTTP error when the server did not take it. */
export type OfflineFlusher = (entry: OfflineEntry) => Promise<unknown>

/** How often a waiting queue tries again while the page is open. */
export const OFFLINE_RETRY_MS = 30_000
/** The answers that mean the server will never take this entry: it is dropped with a warning. */
const DROP_STATUSES: readonly number[] = [400, 403, 404, 409]
const STORAGE_PREFIX = 'fv_offline_'

/**
 * Plan 869 (P-12): keeps unsent work and the last read of a list on the phone, per signed-in user, and sends the work
 * when the connection is back. It stores ids, quantities, units, keys and times only — never a token, a password, an
 * email or a phone number — and every storage access is guarded: a blocked or full store leaves it working in memory.
 */
@Injectable({ providedIn: 'root' })
export class OfflineSyncService {
  private readonly user_ = inject(UserService)
  private readonly logging_ = inject(LoggingService)

  private readonly online__ = signal(typeof navigator === 'undefined' ? true : navigator.onLine !== false)
  /** True when the browser says online and the last request did not fail for lack of signal. */
  readonly online_ = this.online__.asReadonly()
  private readonly version_ = signal(0)
  private readonly stores_ = new Map<string, Store>()
  private readonly flushers_ = new Map<string, OfflineFlusher>()
  private timer_: ReturnType<typeof setInterval> | null = null
  private flushing_: Promise<boolean> | null = null

  /** The number of unsent entries of the signed-in user. */
  readonly pending_ = computed(() => {
    this.version_()
    const id = this.user_.user_()?._id
    return id ? this.store_(id).queue.length : 0
  })

  constructor() {
    if (typeof window === 'undefined') return
    window.addEventListener('online', () => {
      this.online__.set(true)
      void this.flush()
    })
    window.addEventListener('offline', () => this.online__.set(false))
  }

  /**
   * True for a request that got no answer at all (status 0) or timed out. 504 is how the app's service worker (and a
   * gateway) reports a request that never reached the server.
   */
  static isNetworkError(err: unknown): boolean {
    if (err instanceof HttpErrorResponse) return err.status === 0 || err.status === 504
    return typeof err === 'object' && err !== null && (err as { name?: string }).name === 'TimeoutError'
  }

  /** Tells the helper a request failed for lack of signal. */
  reportNetworkError(): void {
    this.online__.set(false)
  }

  /** Tells the helper a request got an answer from the server. */
  reportReachable(): void {
    if (typeof navigator === 'undefined' || navigator.onLine !== false) this.online__.set(true)
  }

  /** Keeps `payload` as the one entry of `kind` + `key`; a second call replaces the first. */
  queue(kind: string, key: string, payload: unknown): void {
    const id = this.user_.user_()?._id
    if (!id) return
    const store = this.store_(id)
    const entry: OfflineEntry = { kind, key, payload, queuedAt: Date.now() }
    const at = store.queue.findIndex((e) => e.kind === kind && e.key === key)
    if (at >= 0) store.queue[at] = entry
    else store.queue.push(entry)
    this.persist_(id)
    this.ensureTimer_()
  }

  /** The unsent entries of `kind` (a copy, oldest first). */
  queued(kind: string): OfflineEntry[] {
    this.version_()
    const id = this.user_.user_()?._id
    return id ? this.store_(id).queue.filter((e) => e.kind === kind) : []
  }

  /** True when `kind` + `key` is waiting to be sent. */
  has(kind: string, key: string): boolean {
    return this.queued(kind).some((e) => e.key === key)
  }

  remove(kind: string, key: string): void {
    const id = this.user_.user_()?._id
    if (!id) return
    const store = this.store_(id)
    const at = store.queue.findIndex((e) => e.kind === kind && e.key === key)
    if (at < 0) return
    store.queue.splice(at, 1)
    this.persist_(id)
  }

  /** Keeps the answer of a list read with the time it was read. */
  cacheWrite(key: string, value: unknown): void {
    const id = this.user_.user_()?._id
    if (!id) return
    this.store_(id).cache[key] = { at: Date.now(), value }
    this.persist_(id)
  }

  cacheRead<T>(key: string): { value: T; at: number } | null {
    const id = this.user_.user_()?._id
    const hit = id ? this.store_(id).cache[key] : undefined
    return hit ? { value: hit.value as T, at: hit.at } : null
  }

  /** The page that owns `kind` says how one entry of it is sent. */
  registerFlusher(kind: string, fn: OfflineFlusher): void {
    this.flushers_.set(kind, fn)
  }

  /**
   * Sends the waiting entries in order. Stops at the first network error and keeps the rest; an entry leaves the queue
   * only after the server answered it (or refused it with 400, 403, 404 or 409, which is logged and dropped).
   * Resolves true when no network error stopped the run.
   */
  flush(): Promise<boolean> {
    if (!this.flushing_) {
      this.flushing_ = this.flushNow_().finally(() => {
        this.flushing_ = null
      })
    }
    return this.flushing_
  }

  private async flushNow_(): Promise<boolean> {
    const id = this.user_.user_()?._id
    if (!id) return true
    for (const entry of [...this.store_(id).queue]) {
      const send = this.flushers_.get(entry.kind)
      if (!send) continue
      try {
        await send(entry)
        this.reportReachable()
        this.removeExact_(id, entry)
      } catch (err) {
        if (OfflineSyncService.isNetworkError(err)) {
          this.online__.set(false)
          return false
        }
        const status = err instanceof HttpErrorResponse ? err.status : 0
        if (DROP_STATUSES.includes(status)) {
          this.logging_.warn({
            event: 'offline.entry_dropped',
            message: 'A queued change was refused by the server and dropped',
            context: { kind: entry.kind, status: String(status) }
          })
          this.removeExact_(id, entry)
          continue
        }
        // Any other answer (401 after a failed refresh, 500): keep it and try again later.
        return true
      }
    }
    return true
  }

  /** Removes the entry only when it was not replaced by a newer write while it was being sent. */
  private removeExact_(id: string, entry: OfflineEntry): void {
    const store = this.store_(id)
    const at = store.queue.findIndex((e) => e.kind === entry.kind && e.key === entry.key)
    if (at >= 0 && store.queue[at].queuedAt === entry.queuedAt) {
      store.queue.splice(at, 1)
      this.persist_(id)
    }
  }

  private ensureTimer_(): void {
    if (this.timer_ !== null || typeof window === 'undefined') return
    this.timer_ = setInterval(() => {
      if (this.pending_() === 0) {
        if (this.timer_ !== null) clearInterval(this.timer_)
        this.timer_ = null
        return
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void this.flush()
    }, OFFLINE_RETRY_MS)
  }

  private store_(id: string): Store {
    const known = this.stores_.get(id)
    if (known) return known
    const store = this.read_(id)
    this.stores_.set(id, store)
    if (store.queue.length > 0) this.ensureTimer_()
    return store
  }

  private read_(id: string): Store {
    const empty: Store = { queue: [], cache: {} }
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + id)
      if (!raw) return empty
      const parsed = JSON.parse(raw) as Partial<Store>
      return {
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
        cache: parsed.cache && typeof parsed.cache === 'object' ? parsed.cache : {}
      }
    } catch {
      return empty
    }
  }

  private persist_(id: string): void {
    this.version_.update((v) => v + 1)
    try {
      localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(this.store_(id)))
    } catch {
      // Blocked or full: the entries live in memory for this page only.
    }
  }
}
