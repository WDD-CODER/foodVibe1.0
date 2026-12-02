import { Signal, computed, signal, inject } from '@angular/core'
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
    if (autoLoad) {
      void this.ensureLoaded()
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

  /** Re-read from storage and refresh the signal (e.g. after demo data load). */
  async reloadFromStorage(): Promise<void> {
    if (this.loadPromise_) {
      // A load is already in flight — e.g. this service was just constructed via
      // injector.get() and its constructor's autoLoad hasn't resolved yet. Await
      // it instead of firing a redundant concurrent fetch for the same data.
      await this.loadPromise_
      return
    }
    this.isLoaded_ = false
    this.loadPromise_ = null
    if (this.loadOptions_.clearOnReload) this.store_.set([])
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
