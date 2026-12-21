import { Injectable, inject, signal, computed } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { ModuleService } from './module.service'
import { StorageService } from './async-storage.service'
import { RecipeDataService } from './recipe-data.service'
import { DishDataService } from './dish-data.service'
import { ProductDataService } from './product-data.service'
import { EquipmentDataService } from './equipment-data.service'
import { VenueDataService } from './venue-data.service'
import { MenuEventDataService } from './menu-event-data.service'
import { SupplierDataService } from './supplier-data.service'
import { ClientDataService } from './client-data.service'
import { MenuDesignDataService } from './menu-design-data.service'
import { UserMsgService } from './user-msg.service'
import { TranslationService } from './translation.service'
import type { VersionEntityType } from './version-history.service'

/** Every collection with a Trash (plan 407: deleted items keep `deletedAt` on the doc itself). */
export type TrashType =
  'dishes' | 'recipes' | 'products' | 'equipment' | 'venues' | 'menuEvents' | 'menuDesigns' | 'suppliers' | 'clients'

export interface TrashItem {
  _id: string
  name: string
  deletedAt: number
  /** Plan 913: how many recipe/dish lines (product) or product prices (supplier) a restore puts back. */
  linkCount?: number
}

export interface TrashSection {
  type: TrashType
  titleKey: string
  /** Set when the type keeps version history (the History button). */
  historyType?: VersionEntityType
}

/** Page order: dishes and recipes first, products, then the rest. */
export const TRASH_SECTIONS: readonly TrashSection[] = [
  { type: 'dishes', titleKey: 'trash_dishes', historyType: 'dish' },
  { type: 'recipes', titleKey: 'trash_recipes', historyType: 'recipe' },
  { type: 'products', titleKey: 'trash_products', historyType: 'product' },
  { type: 'equipment', titleKey: 'trash_equipment' },
  { type: 'venues', titleKey: 'trash_venues' },
  { type: 'menuEvents', titleKey: 'trash_menu_events' },
  { type: 'menuDesigns', titleKey: 'trash_menu_designs' },
  { type: 'suppliers', titleKey: 'trash_suppliers' },
  { type: 'clients', titleKey: 'trash_clients' }
]

const TYPE_BY_HISTORY: Record<VersionEntityType, TrashType> = { dish: 'dishes', recipe: 'recipes', product: 'products' }

type TrashDoc = {
  _id: string
  deletedAt: number
  nameHebrew?: string
  name?: string
  removedFromRecipes?: unknown[]
  unlinkedFromProducts?: unknown[]
}

/** The `messageKey` of a 409 refusal body (`{ error, messageKey }`), or null for any other error. */
function refusalMessageKey(err: unknown): string | null {
  if (!(err instanceof HttpErrorResponse) || err.status !== 409) return null
  const key = (err.error as { messageKey?: unknown } | null)?.messageKey
  return typeof key === 'string' && key ? key : null
}

/** Plan 913: the `eventCount` of a `client_in_use` refusal, for the `{n}` of its message. */
function refusalEventCount(err: unknown): number {
  const n = err instanceof HttpErrorResponse ? (err.error as { eventCount?: unknown } | null)?.eventCount : 0
  return typeof n === 'number' ? n : 0
}

const linkCountOf = (d: TrashDoc): number => (d.removedFromRecipes ?? d.unlinkedFromProducts ?? []).length

const emptyTrash = (): Record<TrashType, TrashItem[]> => ({
  dishes: [],
  recipes: [],
  products: [],
  equipment: [],
  venues: [],
  menuEvents: [],
  menuDesigns: [],
  suppliers: [],
  clients: []
})

@Injectable({ providedIn: 'root' })
export class TrashService {
  private readonly storage = inject(StorageService)
  private readonly userMsg = inject(UserMsgService)
  private readonly modules = inject(ModuleService)
  private readonly translation = inject(TranslationService)

  /** A list that already loaded must pick up a restored item; one that never loaded will fetch it anyway. */
  private readonly lists: Record<TrashType, { hasLoaded(): boolean; reloadFromStorage(): Promise<void> }> = {
    dishes: inject(DishDataService),
    recipes: inject(RecipeDataService),
    products: inject(ProductDataService),
    equipment: inject(EquipmentDataService),
    venues: inject(VenueDataService),
    menuEvents: inject(MenuEventDataService),
    menuDesigns: inject(MenuDesignDataService),
    suppliers: inject(SupplierDataService),
    clients: inject(ClientDataService)
  }

  private readonly items_ = signal<Record<TrashType, TrashItem[]>>(emptyTrash())
  readonly items = this.items_.asReadonly()

  /** Plan 620: the sections of the types whose module is on (`venues`, `menuEvents`, `menuDesigns`, `clients` are gated). */
  readonly sections_ = computed(() => TRASH_SECTIONS.filter(({ type }) => this.modules.hasType(type)))

  readonly hasAnyTrash = computed(() => Object.values(this.items_()).some((list) => list.length > 0))

  async loadTrash(): Promise<void> {
    const lists = await Promise.all(
      this.sections_().map(async ({ type }) => {
        const docs = await this.storage.trash<TrashDoc>(type)
        return [
          type,
          docs.map((d) => {
            const linkCount = linkCountOf(d)
            return {
              _id: d._id,
              name: d.nameHebrew ?? d.name ?? '',
              deletedAt: d.deletedAt,
              ...(linkCount > 0 && { linkCount })
            }
          })
        ] as const
      })
    )
    this.items_.set({ ...emptyTrash(), ...Object.fromEntries(lists) })
  }

  /** Plan 966: the deleted products still in the bin (a recipe row offers to restore one); `keep` narrows them. */
  async productIdsInTrash(keep: (doc: object) => boolean = () => true): Promise<ReadonlySet<string>> {
    const docs = await this.storage.trash<TrashDoc>('products')
    return new Set(docs.filter(keep).map((d) => d._id))
  }

  async restore(type: TrashType, _id: string): Promise<void> {
    try {
      await this.storage.restore(type, _id)
    } catch (err) {
      // Plan 545: a refused restore (a client whose phone is taken) names its reason; nothing is restored.
      const key = refusalMessageKey(err)
      if (!key) throw err
      this.userMsg.onSetErrorMsg(this.translation.translate(key))
      await this.loadTrash()
      return
    }
    await this.afterRestore(type, 'trash_restored_msg')
  }

  async dispose(type: TrashType, _id: string): Promise<void> {
    try {
      await this.storage.removePermanently(type, _id)
    } catch (err) {
      // Plan 913: a client that events use is refused; the message names how many events.
      const key = refusalMessageKey(err)
      if (!key) throw err
      this.userMsg.onSetErrorMsg(this.translation.translate(key).replace('{n}', String(refusalEventCount(err))))
      await this.loadTrash()
      return
    }
    this.userMsg.onSetSuccessMsg(this.translation.translate('trash_disposed_msg'))
    await this.loadTrash()
  }

  async restoreAll(type: TrashType): Promise<void> {
    await this.storage.restoreAll(type)
    await this.afterRestore(type, 'trash_restored_all_msg')
  }

  async disposeAll(type: TrashType): Promise<void> {
    await this.storage.emptyTrash(type)
    this.userMsg.onSetSuccessMsg(this.translation.translate('trash_disposed_all_msg'))
    await this.loadTrash()
  }

  /** Version-history "restore this version" on a trashed item: bring the item back first. */
  restoreFor(historyType: VersionEntityType, _id: string): Promise<void> {
    return this.restore(TYPE_BY_HISTORY[historyType], _id)
  }

  private async afterRestore(type: TrashType, msgKey: string): Promise<void> {
    const list = this.lists[type]
    if (list.hasLoaded()) await list.reloadFromStorage()
    // Plan 913: a product restore puts its lines back into recipes and dishes; a supplier restore puts its prices back on products.
    const changed: TrashType[] = type === 'products' ? ['recipes', 'dishes'] : type === 'suppliers' ? ['products'] : []
    for (const other of changed) {
      if (this.lists[other].hasLoaded()) await this.lists[other].reloadFromStorage()
    }
    this.userMsg.onSetSuccessMsg(this.translation.translate(msgKey))
    await this.loadTrash()
  }
}
