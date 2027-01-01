import { DestroyRef, Signal, computed, signal, inject } from '@angular/core'
import { Location } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import { StorageService } from './async-storage.service'
import { LoggingService } from './logging.service'
import { LoadingService } from './loading.service'

/** Per-service load options (plan 454): keeps each service's own log event and reload behaviour. */
export interface EntityLoadOptions {
  /** Log event for a failed hydrate (default `crud.entity.hydrate_error`). */
  errorEvent?: string
  /** Log message for a failed hydrate (default `Failed to load <storageKey>`). */
  errorMessage?: string
  /** Empty the list before a reload re-reads storage (recipes, dishes). */
  clearOnReload?: boolean
}

/** Where the last load stands (plan 779). A signed-out answer (401) is `'idle'`, never `'failed'`. */
export type EntityLoadState = 'idle' | 'loading' | 'ready' | 'failed'

/** What a live notice says about the ids it lists (plan 872). */
export type LiveChangeKind = 'create' | 'update' | 'delete' | 'restore'

/** Plan 872: a notice for more ids than this reloads the whole list instead of fetching each one. */
const LIVE_MAX_FETCH = 20
/** Plan 872: notices that arrive within this window become one reload. */
export const LIVE_DEBOUNCE_MS = 300

/** Plan 952: the signed-out booking page (`/book/:slug`) starts no automatic catalog load. */
export function isGuestPage(path: string): boolean {
  return path.startsWith('/book/')
}

/** Every live entity service, by its storage key (the entity name a live notice carries). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const liveRegistry = new Map<string, Set<BaseEntityDataService<any>>>()

/** Plan 1050: the pages that hold their own data, by the entity names they listen to. */
const liveListeners = new Map<string, Set<(ids: string[]) => void>>()

/**
 * Plan 1050: calls `run` when another window changed one of these entities, for a page whose data is not a
 * `BaseEntityDataService` list. Notices within `LIVE_DEBOUNCE_MS` join into one call with all their ids; an empty list
 * means anything may have changed (also after a reconnect). Call it in an injection context; it ends with its owner.
 */
export function onLiveChange(entities: readonly string[], run: (ids: string[]) => void): void {
  const pending = new Set<string>()
  let anything = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const hear = (ids: string[]): void => {
    if (ids.length === 0) anything = true
    for (const id of ids) pending.add(id)
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      const joined = anything ? [] : [...pending]
      anything = false
      pending.clear()
      run(joined)
    }, LIVE_DEBOUNCE_MS)
  }
  for (const entity of entities) liveListeners.set(entity, (liveListeners.get(entity) ?? new Set()).add(hear))
  inject(DestroyRef).onDestroy(() => {
    for (const entity of entities) liveListeners.get(entity)?.delete(hear)
    if (timer !== null) clearTimeout(timer)
  })
}

/** Plan 872: hands a notice to every service and listener of that entity; an entity nobody holds is ignored. */
export function routeLiveChange(entity: string, ids: string[], kind: LiveChangeKind): void {
  for (const service of liveRegistry.get(entity) ?? []) service.onRemoteChange(ids, kind)
  for (const hear of liveListeners.get(entity) ?? []) hear(ids)
}

/** Plan 872: after a reconnect, every loaded list and every listener reloads once to catch what it missed. */
export function reloadAllLive(): void {
  for (const set of liveRegistry.values()) for (const service of set) service.onRemoteChange([], 'update')
  for (const hear of new Set([...liveListeners.values()].flatMap((set) => [...set]))) hear([])
}

/**
 * Abstract base for simple entity data services that:
 *  - store a flat array of T in a single storage collection
 *  - expose the array as a read-only signal (`all_`)
 *  - support reload from storage
 *  - remember whether the last load worked (`loadState_`), so a list never shows a failure as "nothing here"
 *
 * Subclasses provide the storage key and may alias `all_` under an entity-specific name.
 * Pass `autoLoad: false` to defer the initial network fetch until `ensureLoaded()`
 * (e.g. route resolver / first page visit).
 */
export abstract class BaseEntityDataService<T> {
  protected readonly storage = inject(StorageService)
  protected readonly logging = inject(LoggingService)
  private readonly loading_ = inject(LoadingService)

  private readonly store_ = signal<T[]>([])
  private readonly state_ = signal<EntityLoadState>('idle')
  private isLoaded_ = false
  private loadPromise_: Promise<void> | null = null

  /** Read-only view of the entity list. Subclasses may alias this under a domain name. */
  readonly all_: Signal<T[]> = this.store_.asReadonly()

  /** Where the last load stands. */
  readonly loadState_: Signal<EntityLoadState> = this.state_.asReadonly()
  /** True while the last load failed (the list shows a retry). */
  readonly loadFailed_: Signal<boolean> = computed(() => this.state_() === 'failed')

  constructor(
    private readonly storageKey: string,
    autoLoad = true,
    private readonly loadOptions_: EntityLoadOptions = {}
  ) {
    const set = liveRegistry.get(storageKey) ?? new Set()
    set.add(this)
    liveRegistry.set(storageKey, set)
    inject(DestroyRef).onDestroy(() => set.delete(this))
    const guest = isGuestPage(inject(Location).path())
    if (autoLoad && !guest) {
      void this.ensureLoaded()
    }
  }

  private pendingLive_ = new Map<string, LiveChangeKind>()
  private pendingLiveAll_ = false
  private liveTimer_: ReturnType<typeof setTimeout> | null = null

  /**
   * Plan 872: another person changed these ids. Several notices within 300 ms become one reload. A list that is not
   * loaded, or that the person cannot read (a failed load), ignores the notice. Empty or many ids reload the whole list.
   */
  onRemoteChange(ids: string[], kind: LiveChangeKind): void {
    if (!this.isLoaded_ || this.state_() !== 'ready') return
    if (ids.length === 0 || ids.length > LIVE_MAX_FETCH) this.pendingLiveAll_ = true
    else for (const id of ids) this.pendingLive_.set(id, kind)
    if (this.liveTimer_ !== null) clearTimeout(this.liveTimer_)
    this.liveTimer_ = setTimeout(() => {
      this.liveTimer_ = null
      void this.flushLive_()
    }, LIVE_DEBOUNCE_MS)
  }

  private async flushLive_(): Promise<void> {
    const all = this.pendingLiveAll_ || this.pendingLive_.size > LIVE_MAX_FETCH
    const pending = new Map(this.pendingLive_)
    this.pendingLiveAll_ = false
    this.pendingLive_.clear()
    if (all) {
      await this.reloadQuietly_()
      return
    }
    const gone = [...pending].filter(([, kind]) => kind === 'delete').map(([id]) => id)
    const fetched = [...pending].filter(([, kind]) => kind !== 'delete').map(([id]) => id)
    try {
      const rows: (T | null)[] = await Promise.all(
        fetched.map((id): Promise<T | null> =>
          this.storage.get<{ _id: string }>(this.storageKey, id).then(
            (row) => row as unknown as T,
            (err: unknown) => {
              if (err instanceof HttpErrorResponse && err.status === 404) return null
              throw err
            }
          )
        )
      )
      const missing = fetched.filter((_, i) => rows[i] === null)
      const fresh = rows.filter((row): row is T => row !== null).map((row) => this.normalizeRow(row))
      const drop = new Set([...gone, ...missing])
      this.store_.update((items) => {
        const rowId = (row: T) => (row as { _id?: string })._id
        const kept = items.filter((row) => !drop.has(rowId(row) ?? ''))
        for (const row of fresh) {
          const at = kept.findIndex((existing) => rowId(existing) === (row as { _id?: string })._id)
          if (at >= 0) kept[at] = row
          else kept.push(row)
        }
        return kept
      })
    } catch {
      await this.reloadQuietly_()
    }
  }

  /** A reload that shows no loader and keeps the list on screen when it fails. */
  private async reloadQuietly_(): Promise<void> {
    if (this.loadPromise_) return
    try {
      const data = await this.storage.query<T>(this.storageKey)
      if (Array.isArray(data)) this.store_.set(data.map((row) => this.normalizeRow(row)))
    } catch {
      /* the list stays as it is; the next notice or the person's own action reloads it */
    }
  }

  /** True after at least one successful (or attempted) hydrate. */
  hasLoaded(): boolean {
    return this.isLoaded_
  }

  /**
   * Loads from storage once. Safe to call repeatedly — concurrent callers share one promise.
   */
  async ensureLoaded(): Promise<void> {
    if (this.isLoaded_) return
    if (this.loadPromise_) return this.loadPromise_
    this.loadPromise_ = this.loadInitialData().finally(() => {
      this.isLoaded_ = true
      this.loadPromise_ = null
    })
    return this.loadPromise_
  }

  /**
   * Re-read from storage and refresh the signal (e.g. after demo data load). With `force` (after a write), a load
   * already in flight is not enough: it is awaited, then storage is read again. A forced read keeps the list on screen.
   */
  async reloadFromStorage(options?: { force?: boolean }): Promise<void> {
    if (this.loadPromise_) {
      // A load is already in flight — e.g. this service was just constructed via
      // injector.get() and its constructor's autoLoad hasn't resolved yet. Await
      // it instead of firing a redundant concurrent fetch for the same data.
      await this.loadPromise_
      if (!options?.force) return
      // A load that started meanwhile began after this call, so it already reads the new data.
      if (this.loadPromise_) return this.loadPromise_
    }
    this.isLoaded_ = false
    this.loadPromise_ = null
    if (this.loadOptions_.clearOnReload && !options?.force) this.store_.set([])
    await this.ensureLoaded()
  }

  /** The retry of a list whose load failed. */
  retryLoad(): Promise<void> {
    return this.reloadFromStorage()
  }

  /** For a subclass with its own load. */
  protected setLoadState_(state: EntityLoadState): void {
    this.state_.set(state)
  }

  protected updateItems(updater: (current: T[]) => T[]): void {
    this.store_.update(updater)
  }

  protected currentItems(): T[] {
    return this.store_()
  }

  /** Turns one stored row into T on load (legacy-field migrations). Default: as stored. */
  protected normalizeRow(row: T): T {
    return row
  }

  private async loadInitialData(): Promise<void> {
    this.setLoadState_('loading')
    try {
      const data = await this.loading_.track(this.storage.query<T>(this.storageKey))
      this.store_.set(Array.isArray(data) ? data.map((row) => this.normalizeRow(row)) : [])
      this.setLoadState_('ready')
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        this.setLoadState_('idle')
        return
      }
      this.logging.error({
        event: this.loadOptions_.errorEvent ?? 'crud.entity.hydrate_error',
        message: this.loadOptions_.errorMessage ?? `Failed to load ${this.storageKey}`,
        context: { err }
      })
      this.setLoadState_('failed')
    }
  }
}
