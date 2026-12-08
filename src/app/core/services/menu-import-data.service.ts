import { Injectable, inject } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import type { MenuImport, MenuImportChange } from '../models/menu-import.model'
import { BaseEntityDataService } from './base-entity-data.service'
import { UserService } from './user.service'

const ENTITY = 'menuImports'
const LOCAL_PREFIX = 'fv_menu_import:'
/** The server record follows a change after this pause, so a burst of changes is one write. */
export const MENU_IMPORT_SAVE_DELAY_MS = 600

/**
 * Plan 882: the kept menu imports. Every change is written to a browser copy at once (key per business and import) and
 * to the server shortly after; opening takes the newer of the two. A failed server save never blocks the page: the
 * browser copy stays and is sent again by the next change or the next opening.
 */
@Injectable({ providedIn: 'root' })
export class MenuImportDataService extends BaseEntityDataService<MenuImport> {
  private readonly user_ = inject(UserService)

  private readonly onServer_ = new Set<string>()
  private readonly unsent_ = new Map<string, MenuImport>()
  private timer_: ReturnType<typeof setTimeout> | null = null
  private sending_: Promise<void> = Promise.resolve()

  constructor() {
    super(ENTITY, false)
  }

  /** The signed-in user's latest import, when it is not done yet. */
  async loadOpen(): Promise<MenuImport | null> {
    await this.flush()
    const userId = this.user_.user_()?._id
    if (!userId) return null

    const byId = new Map<string, MenuImport>()
    try {
      for (const doc of await this.storage.query<MenuImport>(ENTITY)) {
        this.onServer_.add(doc._id)
        byId.set(doc._id, doc)
      }
    } catch (err) {
      this.logFailure_('crud.menu_import.load_error', 'Failed to load menu imports', err)
    }
    const newerHere = new Set<string>()
    for (const copy of this.localCopies_()) {
      const stored = byId.get(copy._id)
      if (stored && stored.updatedAt >= copy.updatedAt) continue
      byId.set(copy._id, copy)
      newerHere.add(copy._id)
    }

    const latest = [...byId.values()].filter((d) => d.createdBy === userId).sort((a, b) => b.createdAt - a.createdAt)[0]
    if (!latest) return null
    // The server is behind the browser copy: send it again.
    if (newerHere.has(latest._id)) this.queue_(latest)
    return latest.done ? null : latest
  }

  /** The browser copy of one import, or null. */
  localCopy(importId: string): MenuImport | null {
    return this.localCopies_().find((d) => d._id === importId) ?? null
  }

  /** Writes the browser copy now and the server record shortly after. */
  change(change: MenuImportChange): void {
    const user = this.user_.user_()
    if (!user?.businessId || !user._id) return
    const previous = this.localCopy(change._id)
    const doc: MenuImport = {
      ...change,
      businessId: user.businessId,
      createdBy: previous?.createdBy ?? user._id,
      // Never older than the copy it replaces, whatever this device's clock says.
      updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1)
    }
    this.writeLocal_(doc)
    this.queue_(doc)
  }

  /** Sends what is waiting and answers when the server has it (or refused it). Never throws. */
  flush(): Promise<void> {
    if (this.timer_ !== null) clearTimeout(this.timer_)
    this.timer_ = null
    this.sending_ = this.sending_.then(() => this.send_())
    return this.sending_
  }

  private queue_(doc: MenuImport): void {
    this.unsent_.set(doc._id, doc)
    if (this.timer_ !== null) clearTimeout(this.timer_)
    this.timer_ = setTimeout(() => void this.flush(), MENU_IMPORT_SAVE_DELAY_MS)
  }

  private async send_(): Promise<void> {
    const waiting = [...this.unsent_.values()]
    this.unsent_.clear()
    for (const doc of waiting) {
      // The business was switched while this waited: it stays in the browser until that business is open again.
      if (doc.businessId !== this.user_.user_()?.businessId) continue
      try {
        const saved = await this.write_(doc)
        this.onServer_.add(doc._id)
        // Unchanged since it was sent: the copy now carries the server's time (a done one is not needed any more).
        if (this.localCopy(doc._id)?.updatedAt !== doc.updatedAt) continue
        if (doc.done) this.removeLocal_(doc)
        else this.writeLocal_({ ...doc, updatedAt: saved.updatedAt })
      } catch (err) {
        this.logFailure_('crud.menu_import.save_error', 'Failed to save menu import', err)
      }
    }
  }

  private async write_(doc: MenuImport): Promise<MenuImport> {
    const body = {
      _id: doc._id,
      createdAt: doc.createdAt,
      fileName: doc.fileName,
      rows: doc.rows,
      done: doc.done,
      ...(doc.sourceFileId && { sourceFileId: doc.sourceFileId })
    } as MenuImport
    const put = () => this.storage.put<MenuImport>(ENTITY, body)
    const post = () => this.storage.post<MenuImport>(ENTITY, body)
    const isKnown = this.onServer_.has(doc._id)
    try {
      return await (isKnown ? put() : post())
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      if (isKnown && status === 404) return post()
      if (!isKnown && status === 409) return put()
      throw err
    }
  }

  private localKey_(doc: Pick<MenuImport, '_id' | 'businessId'>): string {
    return `${LOCAL_PREFIX}${doc.businessId}:${doc._id}`
  }

  private localCopies_(): MenuImport[] {
    const businessId = this.user_.user_()?.businessId
    if (!businessId) return []
    const prefix = `${LOCAL_PREFIX}${businessId}:`
    const copies: MenuImport[] = []
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(prefix)) continue
        const doc = JSON.parse(localStorage.getItem(key) ?? 'null') as MenuImport | null
        if (doc && Array.isArray(doc.rows)) copies.push(doc)
      }
    } catch {
      /* storage is off or a copy is broken: the server record is used */
    }
    return copies
  }

  private writeLocal_(doc: MenuImport): void {
    try {
      localStorage.setItem(this.localKey_(doc), JSON.stringify(doc))
    } catch {
      /* storage is full or off: the server record still follows */
    }
  }

  private removeLocal_(doc: MenuImport): void {
    try {
      localStorage.removeItem(this.localKey_(doc))
    } catch {
      /* nothing to remove */
    }
  }

  /** A signed-out answer (401) is handled by the auth interceptor, so it is not logged here. */
  private logFailure_(event: string, message: string, err: unknown): void {
    if (err instanceof HttpErrorResponse && err.status === 401) return
    this.logging.error({ event, message, context: { err } })
  }
}
