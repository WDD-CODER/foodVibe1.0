import { signal } from '@angular/core'

/**
 * Reusable expand-all + per-row-expand state for dense chip columns.
 * Plain class — NOT an injectable service. Instantiate inline in the component.
 */
export class CellExpandState {
  readonly isAllExpanded_ = signal(false)
  readonly expandedIds_ = signal<Set<string>>(new Set())

  isExpanded(id: string): boolean {
    return this.isAllExpanded_() || this.expandedIds_().has(id)
  }

  toggleOne(id: string): void {
    this.expandedIds_.update((set) => {
      const next = new Set(set)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  toggleAll(): void {
    this.isAllExpanded_.update((v) => !v)
    this.expandedIds_.set(new Set())
  }

  closeAll(): void {
    this.isAllExpanded_.set(false)
    this.expandedIds_.set(new Set())
  }

  /**
   * Close every row but `id` (kept only when it is open now). Used by a row's outside-press handler: the press on an
   * open row's own chip must leave that row to its own toggle, or the toggle reopens what the press just closed.
   */
  closeAllExcept(id?: string): void {
    const keep = id !== undefined && this.isExpanded(id)
    this.isAllExpanded_.set(false)
    this.expandedIds_.set(keep ? new Set([id]) : new Set())
  }

  reset(): void {
    this.closeAll()
  }
}
