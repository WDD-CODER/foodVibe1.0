import { Injectable, inject } from '@angular/core'
import { HttpStorageAdapter } from './http-storage.adapter'

export type EntityId = {
  _id: string
}

/**
 * Thin facade over HttpStorageAdapter. Plan 321 Phase 1 removed the localStorage
 * fallback mode (useBackend/useBackendAuth flags, the backup_<key> mirror, and the
 * artificial query() delay) — every method now delegates to the backend unconditionally.
 * Kept as its own class (rather than inlining HttpStorageAdapter everywhere) so data
 * services have one stable injection point.
 */
@Injectable({
  providedIn: 'root'
})
export class StorageService {
  private httpAdapter = inject(HttpStorageAdapter)

  async query<T>(entityType: string): Promise<T[]> {
    return this.httpAdapter.query<T>(entityType)
  }

  async get<T extends EntityId>(entityType: string, entityId: string): Promise<T> {
    return this.httpAdapter.get<T>(entityType, entityId)
  }

  async post<T>(entityType: string, newEntity: T): Promise<T & EntityId> {
    return this.httpAdapter.post<T>(entityType, newEntity)
  }

  /**
   * TEMPORARY (dev-process-only, see chat 2026-09-26).
   */
  async pushToMaster(entityType: string, entityId: string): Promise<{ masterId: string }> {
    return this.httpAdapter.pushToMaster(entityType, entityId)
  }

  /** Plan 914: keeps a recipe's _id when it becomes a dish (or back). */
  async convertKind(entityType: 'recipes' | 'dishes', entityId: string): Promise<{ converted: boolean }> {
    return this.httpAdapter.convertKind(entityType, entityId)
  }

  /** Mirror of pushToMaster for the delete path. */
  async deleteFromMaster(entityType: string, entityId: string): Promise<void> {
    return this.httpAdapter.deleteFromMaster(entityType, entityId)
  }

  /** Plan 322 M8: strips one product's ingredient line from every other user's own
   *  recipes/dishes. Products only, dev-only, Human-requested. */
  async purgeProductIngredientEverywhere(entityType: string, entityId: string): Promise<void> {
    return this.httpAdapter.purgeProductIngredientEverywhere(entityType, entityId)
  }

  /** Plan 322 M4: the shared Hebrew-dictionary override layer every client merges in at runtime. */
  async getGlobalDictionaryOverrides(): Promise<Record<string, string>> {
    return this.httpAdapter.getGlobalDictionaryOverrides()
  }

  /** Plan 322 M4: admin-only — upserts one key/label pair into the shared global override doc. */
  async putGlobalDictionaryOverride(key: string, hebrewLabel: string): Promise<void> {
    return this.httpAdapter.putGlobalDictionaryOverride(key, hebrewLabel)
  }

  async put<T extends EntityId>(entityType: string, updatedEntity: T): Promise<T> {
    return this.httpAdapter.put<T>(entityType, updatedEntity)
  }

  /** For a Trash type (plan 407) the server soft-deletes: the item lands in Trash. */
  async remove(entityType: string, entityId: string, opts?: { removeFromRecipes?: boolean }): Promise<void> {
    return this.httpAdapter.remove(entityType, entityId, opts)
  }

  /** Removes for good — also out of Trash (plan 407). */
  async removePermanently(entityType: string, entityId: string): Promise<void> {
    return this.httpAdapter.removePermanently(entityType, entityId)
  }

  async trash<T>(entityType: string): Promise<(T & { deletedAt: number })[]> {
    return this.httpAdapter.trash<T>(entityType)
  }

  async restore<T>(entityType: string, entityId: string): Promise<T> {
    return this.httpAdapter.restore<T>(entityType, entityId)
  }

  async restoreAll(entityType: string): Promise<void> {
    return this.httpAdapter.restoreAll(entityType)
  }

  async emptyTrash(entityType: string): Promise<void> {
    return this.httpAdapter.emptyTrash(entityType)
  }

  async queryFiltered<T extends { entityType?: string; entityId?: string }>(
    entityType: string,
    filterEntityType: string,
    filterEntityId: string
  ): Promise<T[]> {
    return this.httpAdapter.queryFiltered<T>(entityType, filterEntityType, filterEntityId)
  }

  /** Lean prefix-match typeahead search (plan 301, Milestone 1). */
  async search<T extends { nameHebrew?: string }>(entityType: string, q: string, limit = 25): Promise<T[]> {
    return this.httpAdapter.search<T>(entityType, q, limit)
  }

  /**
   * Lightweight count (plan 301 M3 / 304 M2) — avoids loading the full collection just
   * to show a dashboard badge. filter mirrors the server's generic.js semantics exactly:
   * 'lowStock' (products, minStockLevel > 0) or 'unapproved' (recipes/dishes,
   * isApproved !== true) — see kitchen-state.service.ts's lowStockProducts_ and
   * dashboard-overview.component.ts's prior unapprovedCount_ computed for the source of truth.
   */
  async count(entityType: string, filter?: 'lowStock' | 'unapproved'): Promise<number> {
    return this.httpAdapter.count(entityType, filter)
  }

  async deleteBulk(entityType: string, ids: string[]): Promise<void> {
    return this.httpAdapter.deleteBulk(entityType, ids)
  }
}
