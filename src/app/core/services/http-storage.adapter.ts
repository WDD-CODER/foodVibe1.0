import { Injectable, Injector, inject } from '@angular/core'
import { HttpClient, HttpHeaders } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { MODULE_OF_TYPE } from '@schemas/modules-pure'
import { environment } from '../../../environments/environment'
import type { ModuleService } from './module.service'

/** Plan 456 — every backend path in one place. Paths only: each caller keeps its own base
 *  (`environment.apiUrl` or `environment.authApiUrl`) in front, exactly as before. */
const API_ROOT = '/api/v1'
export const API = {
  data: (type: string) => `${API_ROOT}/data/${type}`,
  ai: (path: string) => `${API_ROOT}/ai/${path}`,
  auth: (path: string) => `${API_ROOT}/auth/${path}`,
  admin: (path: string) => `${API_ROOT}/admin/${path}`,
  access: (path: string) => `${API_ROOT}/access/${path}`,
  diag: (path?: string) => (path ? `${API_ROOT}/diag/${path}` : `${API_ROOT}/diag`),
  monthPlans: (path?: string) => (path ? `${API_ROOT}/month-plans/${path}` : `${API_ROOT}/month-plans`),
  business: (path?: string) => (path ? `${API_ROOT}/business/${path}` : `${API_ROOT}/business`),
  stats: (path: string) => `${API_ROOT}/stats/${path}`,
  stock: (path: string) => `${API_ROOT}/stock/${path}`,
  // Plan 846: goods receiving; no path is the receipt POST.
  receiving: (path?: string) => (path ? `${API_ROOT}/receiving/${path}` : `${API_ROOT}/receiving`),
  // Plan 862: waste logging; no path is the list GET and the entry POST.
  waste: (path?: string) => (path ? `${API_ROOT}/waste/${path}` : `${API_ROOT}/waste`),
  // Plan 855: mails a saved supplier order.
  purchaseOrders: (path: string) => `${API_ROOT}/purchase-orders/${path}`,
  productImport: (path: string) => `${API_ROOT}/product-import/${path}`,
  // Plan 849: suppliers and clients added in bulk from a customer's file.
  customerImport: (path: string) => `${API_ROOT}/customer-import/${path}`,
  priceHistory: `${API_ROOT}/price-history`,
  files: (id: string) => `${API_ROOT}/files/${id}`,
  /** Plan 885: keeps a source file. */
  filesRoot: `${API_ROOT}/files`,
  events: `${API_ROOT}/events`,
  requests: `${API_ROOT}/requests`,
  bookings: `${API_ROOT}/bookings`,
  floorPlan: (path?: string) => (path ? `${API_ROOT}/floor-plan/${path}` : `${API_ROOT}/floor-plan`),
  waitlist: (path?: string) => (path ? `${API_ROOT}/waitlist/${path}` : `${API_ROOT}/waitlist`),
  conversations: `${API_ROOT}/conversations`,
  assistantRuns: `${API_ROOT}/assistant-runs`,
  sim: (path: string) => `${API_ROOT}/sim/${path}`,
  public: (path: string) => `${API_ROOT}/public/${path}`,
  log: `${API_ROOT}/log`,
  health: `${API_ROOT}/health`
} as const

/** Mirrors EntityId from async-storage.service.ts — kept local to avoid circular import. */
type EntityId = { _id: string }

/**
 * sessionStorage key where the JWT is stored after login.
 *
 * Security decision (standards-security.md §Requirement 3):
 * "No password, hash, or token ever written to localStorage."
 * JWT tokens are credentials; sessionStorage is mandatory. This means the
 * token is cleared automatically when the browser tab is closed, which is
 * the intended behaviour — it prevents silent persistent-login across
 * separate browser sessions while still supporting the 30-day JWT expiry
 * when the same tab/session remains open.
 * localStorage was rejected because it survives tab close and browser
 * restart, violating the credential-storage prohibition in the standard.
 */
const TOKEN_KEY = 'fv_token'

/**
 * recipes and dishes share one v2 schema and carry no kind field — the collection says which
 * they are (Plan 321 G1). The client still uses recipeType in memory, so it is attached when
 * reading and stripped when writing (the strict server schema would reject it).
 */
const RECIPE_TYPE_BY_COLLECTION: Record<string, 'dish' | 'preparation'> = { recipes: 'preparation', dishes: 'dish' }

function fromServer<T>(entityType: string, doc: T): T {
  const recipeType = RECIPE_TYPE_BY_COLLECTION[entityType]
  return recipeType && doc && typeof doc === 'object' ? ({ ...doc, recipeType } as T) : doc
}

function toServer<T>(entityType: string, doc: T): T {
  if (!(entityType in RECIPE_TYPE_BY_COLLECTION) || !doc || typeof doc !== 'object') return doc
  const { recipeType: _recipeType, ...rest } = doc as T & { recipeType?: unknown }
  return rest as T
}

/**
 * HTTP adapter that implements the StorageService interface — every operation
 * goes to the REST API. StorageService (async-storage.service.ts) is a thin
 * facade over this class (Plan 321 Phase 1 removed the old localStorage fallback
 * mode, so there is no longer a runtime choice between the two).
 *
 * HttpClient is resolved lazily via Injector so constructing this service doesn't
 * force an HttpClient provider on every consumer at construction time.
 *
 * Endpoints:
 *   query        → GET    /api/v1/data/:entityType
 *   get          → GET    /api/v1/data/:entityType/:id
 *   post         → POST   /api/v1/data/:entityType        (server assigns _id unless the body already has one — see generic.js)
 *   put          → PUT    /api/v1/data/:entityType/:id
 *   remove       → DELETE /api/v1/data/:entityType/:id        (Trash types: soft delete, plan 407)
 *   removePermanently → DELETE /api/v1/data/:entityType/:id?permanent=true
 *   trash        → GET    /api/v1/data/:entityType/trash
 *   restore      → PUT    /api/v1/data/:entityType/:id/restore
 *   restoreAll   → PUT    /api/v1/data/:entityType/trash/restore-all
 *   emptyTrash   → DELETE /api/v1/data/:entityType/trash
 *   queryFiltered → GET   /api/v1/data/:entityType?filterEntityType=&filterEntityId=
 *   deleteBulk   → DELETE /api/v1/data/:entityType/bulk   (body: { ids })
 *   search        → GET   /api/v1/data/:entityType/search?q=&limit=
 */
@Injectable({ providedIn: 'root' })
export class HttpStorageAdapter {
  private readonly injector_ = inject(Injector)
  private base = environment.apiUrl

  private get http(): HttpClient {
    return this.injector_.get(HttpClient)
  }

  /**
   * Plan 620: true when the type belongs to a module this business does not have — the caller returns an empty result
   * and sends no request (the server would answer 403 MODULE_OFF). Types with no module are not delayed.
   * ModuleService is read at call time through the injector (no constructor injection, no cycle).
   */
  private async moduleOff_(entityType: string): Promise<boolean> {
    if (!(entityType in MODULE_OF_TYPE)) return false
    const { ModuleService: ModuleServiceToken } = await import('./module.service')
    const modules: ModuleService = this.injector_.get(ModuleServiceToken)
    await modules.ready()
    return !modules.hasType(entityType)
  }

  // ---------------------------------------------------------------------------
  // Token helper
  // ---------------------------------------------------------------------------

  private headers(): HttpHeaders {
    const token = sessionStorage.getItem(TOKEN_KEY)
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders()
  }

  // ---------------------------------------------------------------------------
  // Public interface — matches StorageService exactly
  // ---------------------------------------------------------------------------

  /** Returns all entities of a given type. */
  async query<T>(entityType: string): Promise<T[]> {
    if (await this.moduleOff_(entityType)) return []
    const docs = await firstValueFrom(
      this.http.get<T[]>(`${this.base}${API.data(entityType)}`, { headers: this.headers(), withCredentials: true })
    )
    return docs.map((d) => fromServer(entityType, d))
  }

  /**
   * Returns entities of a given type filtered by document entityType/entityId fields
   * (e.g. VERSION_HISTORY scoped to one recipe/dish/product).
   */
  async queryFiltered<T>(entityType: string, filterEntityType: string, filterEntityId: string): Promise<T[]> {
    if (await this.moduleOff_(entityType)) return []
    const params = new URLSearchParams({
      filterEntityType,
      filterEntityId
    })
    return firstValueFrom(
      this.http.get<T[]>(`${this.base}${API.data(entityType)}?${params.toString()}`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
  }

  /**
   * Lean prefix-match typeahead search (plan 301, Milestone 1). Returns only the
   * server's lean projection for the entity type, not full documents — the point
   * is a small response regardless of collection size.
   */
  async search<T>(entityType: string, q: string, limit = 25): Promise<T[]> {
    if (await this.moduleOff_(entityType)) return []
    const params = new URLSearchParams({ q, limit: String(limit) })
    return firstValueFrom(
      this.http.get<T[]>(`${this.base}${API.data(entityType)}/search?${params.toString()}`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
  }

  /**
   * Lightweight count (plan 301 M3 / 304 M2) — for dashboard stats that don't need
   * the full collection loaded. Mirrors the server's `filter=lowStock|unapproved`.
   * A reply without a number rejects, so a caller that adds two counts can never show NaN (plan 985).
   */
  async count(entityType: string, filter?: string): Promise<number> {
    if (await this.moduleOff_(entityType)) return 0
    const params = filter ? `?${new URLSearchParams({ filter }).toString()}` : ''
    const body = await firstValueFrom(
      this.http.get<unknown>(`${this.base}${API.data(entityType)}/count${params}`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
    const count = (body as { count?: unknown } | null)?.count
    if (typeof count !== 'number' || !Number.isFinite(count)) throw new Error('count reply has no number')
    return count
  }

  /**
   * Deletes many entities by _id in one request (user-scoped on the server).
   */
  async deleteBulk(entityType: string, ids: string[]): Promise<void> {
    await firstValueFrom(
      this.http.delete<unknown>(`${this.base}${API.data(entityType)}/bulk`, {
        headers: this.headers(),
        withCredentials: true,
        body: { ids }
      })
    )
  }

  /** Returns one entity by id. Throws if not found (404 → HttpErrorResponse). */
  async get<T extends EntityId>(entityType: string, entityId: string): Promise<T> {
    const doc = await firstValueFrom(
      this.http.get<T>(`${this.base}${API.data(entityType)}/${entityId}`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
    return fromServer(entityType, doc)
  }

  /**
   * Creates a new entity. The server assigns `_id` (Plan 321 Phase 1 — a single
   * server-side id generator replaces the old client-picked-id convention).
   * Use the `_id` on the resolved doc, not one picked beforehand.
   */
  async post<T>(entityType: string, newEntity: T): Promise<T & EntityId> {
    const saved = await firstValueFrom(
      this.http.post<T & EntityId>(`${this.base}${API.data(entityType)}`, toServer(entityType, newEntity), {
        headers: this.headers(),
        withCredentials: true
      })
    )
    return fromServer(entityType, saved)
  }

  /** Updates one entity. Uses updatedEntity._id as the path parameter. */
  async put<T extends EntityId>(entityType: string, updatedEntity: T): Promise<T> {
    const saved = await firstValueFrom(
      this.http.put<T>(
        `${this.base}${API.data(entityType)}/${updatedEntity._id}`,
        toServer(entityType, updatedEntity),
        {
          headers: this.headers(),
          withCredentials: true
        }
      )
    )
    return fromServer(entityType, saved)
  }

  /**
   * TEMPORARY (dev-process-only, see chat 2026-09-26): pushes the caller's own
   * saved copy onto its linked __master__ document so the change reaches every
   * user on next sync. Open to any signed-in user for now — restrict/remove
   * once this dev pass is done.
   */
  async pushToMaster(entityType: string, entityId: string): Promise<{ masterId: string }> {
    return firstValueFrom(
      this.http.put<{ ok: boolean; masterId: string }>(
        `${this.base}${API.data(entityType)}/${entityId}/push-to-master`,
        {},
        { headers: this.headers(), withCredentials: true }
      )
    )
  }

  /** Plan 914: moves a recipe to dishes (or back) with the same _id; the server also updates the events that use it. */
  async convertKind(entityType: 'recipes' | 'dishes', entityId: string): Promise<{ converted: boolean }> {
    return firstValueFrom(
      this.http.put<{ ok: boolean; converted: boolean }>(
        `${this.base}${API.data(entityType)}/${entityId}/convert`,
        {},
        { headers: this.headers(), withCredentials: true }
      )
    )
  }

  /** Mirror of pushToMaster for the delete path: removes the caller's linked
   *  __master__ copy so future/unsynced users stop receiving it. */
  async deleteFromMaster(entityType: string, entityId: string): Promise<void> {
    await firstValueFrom(
      this.http.put<unknown>(
        `${this.base}${API.data(entityType)}/${entityId}/delete-from-master`,
        {},
        { headers: this.headers(), withCredentials: true }
      )
    )
  }

  /** Plan 322 M8: strips a deleted product's ingredient line from every OTHER user's
   *  own recipes/dishes that reference their own cloned copy of the same shared
   *  product. Products only, dev-only, Human-requested — reaches into other users'
   *  own documents, unlike deleteFromMaster above. */
  async purgeProductIngredientEverywhere(entityType: string, entityId: string): Promise<void> {
    await firstValueFrom(
      this.http.put<unknown>(
        `${this.base}${API.data(entityType)}/${entityId}/purge-ingredient-everywhere`,
        {},
        { headers: this.headers(), withCredentials: true }
      )
    )
  }

  /** Plan 322 M4: the shared '__global__' Hebrew-dictionary override layer (admin-writable, everyone reads). */
  async getGlobalDictionaryOverrides(): Promise<Record<string, string>> {
    const { items } = await firstValueFrom(
      this.http.get<{ items: Record<string, string> }>(`${this.base}${API.data('DICTIONARY_OVERRIDES')}/global`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
    return items
  }

  /** Plan 322 M4: admin-only — upserts one key/label pair into the shared global override doc. */
  async putGlobalDictionaryOverride(key: string, hebrewLabel: string): Promise<void> {
    await firstValueFrom(
      this.http.put<unknown>(
        `${this.base}${API.data('DICTIONARY_OVERRIDES')}/global`,
        { key, hebrewLabel },
        { headers: this.headers(), withCredentials: true }
      )
    )
  }

  /** Removes one entity by id. For a Trash type (plan 407) the server soft-deletes it into Trash. */
  async remove(entityType: string, entityId: string, opts?: { removeFromRecipes?: boolean }): Promise<void> {
    // Plan 913: for a product the server strips its recipe and dish lines itself and remembers them for a restore.
    const query = opts?.removeFromRecipes ? '?removeFromRecipes=true' : ''
    await firstValueFrom(
      this.http.delete<void>(`${this.base}${API.data(entityType)}/${entityId}${query}`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
  }

  /** Removes one entity for good — also out of Trash (plan 407). */
  async removePermanently(entityType: string, entityId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(`${this.base}${API.data(entityType)}/${entityId}?permanent=true`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
  }

  /** The caller's deleted items of one type, newest first (plan 407). */
  async trash<T>(entityType: string): Promise<(T & { deletedAt: number })[]> {
    if (await this.moduleOff_(entityType)) return []
    const docs = await firstValueFrom(
      this.http.get<(T & { deletedAt: number })[]>(`${this.base}${API.data(entityType)}/trash`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
    return docs.map((d) => fromServer(entityType, d))
  }

  /** Brings one item back from Trash; returns it as stored. */
  async restore<T>(entityType: string, entityId: string): Promise<T> {
    const doc = await firstValueFrom(
      this.http.put<T>(
        `${this.base}${API.data(entityType)}/${entityId}/restore`,
        {},
        {
          headers: this.headers(),
          withCredentials: true
        }
      )
    )
    return fromServer(entityType, doc)
  }

  /** Brings every item of one type back from Trash. */
  async restoreAll(entityType: string): Promise<void> {
    if (await this.moduleOff_(entityType)) return
    await firstValueFrom(
      this.http.put<unknown>(
        `${this.base}${API.data(entityType)}/trash/restore-all`,
        {},
        {
          headers: this.headers(),
          withCredentials: true
        }
      )
    )
  }

  /** Removes every item of one type in Trash for good. */
  async emptyTrash(entityType: string): Promise<void> {
    if (await this.moduleOff_(entityType)) return
    await firstValueFrom(
      this.http.delete<unknown>(`${this.base}${API.data(entityType)}/trash`, {
        headers: this.headers(),
        withCredentials: true
      })
    )
  }
}
