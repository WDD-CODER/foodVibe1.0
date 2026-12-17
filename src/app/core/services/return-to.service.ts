import { inject, Injectable } from '@angular/core'
import { ActivatedRoute, NavigationBehaviorOptions, Params, Router } from '@angular/router'

/** What a page keeps while the person is away adding something, so it can finish the line on return. */
export interface ReturnToPending {
  spoken: string
  quantity?: number
  unit?: string
}

/** How a page leaves for another page and comes back (plan 782). */
export interface LeaveForOptions {
  queryParams?: Params
  /** The page's typed work, handed back once by `takeDraft(key)`. */
  draft?: { key: string; value: unknown }
}

/**
 * Plans 651 and 782 (leave-and-return): the one shared way to leave a page and come back. A page that sends the
 * person away passes `?returnUrl=` (`leaveFor`); the page it opens goes back there on save or cancel (`goBack`,
 * which reads it through `safeUrl`). Typed work is kept in memory (`keepDraft` / `takeDraft`, or the stock count's
 * `setPending` / `takePending`) until the page takes it back.
 */
@Injectable({ providedIn: 'root' })
export class ReturnToService {
  private readonly router_ = injectRouter()
  private pending_: ReturnToPending | null = null
  private readonly drafts_ = new Map<string, unknown>()
  private skipLeaveQuestion_ = false

  /** The `returnUrl` query value when it is an in-app path (one leading slash), else null. Never an outside address. */
  safeUrl(raw: string | null | undefined): string | null {
    if (typeof raw !== 'string') return null
    if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || raw.includes('://')) return null
    return raw
  }

  /** The page the person is on now, with its query string. */
  here(): string {
    return this.router_.url
  }

  /** Where "back" goes from this route: the safe `returnUrl`, else the page's own fallback. */
  backUrl(route: ActivatedRoute, fallback: string): string {
    return this.safeUrl(route.snapshot?.queryParamMap?.get('returnUrl')) ?? fallback
  }

  /** Goes to `backUrl`. Extra query params are added to the ones the back URL already has. */
  goBack(
    route: ActivatedRoute,
    fallback: string,
    extras?: NavigationBehaviorOptions & { queryParams?: Params }
  ): Promise<boolean> {
    const url = this.backUrl(route, fallback)
    const { queryParams, ...behavior } = extras ?? {}
    if (!queryParams) return this.router_.navigateByUrl(url, behavior)
    const tree = this.router_.parseUrl(url)
    tree.queryParams = { ...tree.queryParams, ...queryParams }
    return this.router_.navigateByUrl(tree, behavior)
  }

  /** Keeps a page's typed work in memory only (never in storage). */
  keepDraft(key: string, value: unknown): void {
    this.drafts_.set(key, value)
  }

  /** Plan 905: the kept work without taking it (a page further down a leave chain reads what its parents kept). */
  peekDraft<T>(key: string): T | null {
    return this.drafts_.has(key) ? (this.drafts_.get(key) as T) : null
  }

  /** The kept work, once; it is forgotten after this call. */
  takeDraft<T>(key: string): T | null {
    if (!this.drafts_.has(key)) return null
    const value = this.drafts_.get(key) as T
    this.drafts_.delete(key)
    return value
  }

  /**
   * Sends the person to another page with `returnUrl` set to this one. The leave question is skipped for this one
   * navigation only: the page keeps its work (the draft) or has nothing typed. A page whose address the router does
   * not know (rewritten with `Location.replaceState`) passes its own `queryParams.returnUrl`.
   */
  async leaveFor(commands: string | unknown[], opts: LeaveForOptions): Promise<boolean> {
    if (opts.draft) this.keepDraft(opts.draft.key, opts.draft.value)
    const queryParams: Params = { returnUrl: this.here(), ...opts.queryParams }
    this.skipLeaveQuestion_ = true
    try {
      if (typeof commands !== 'string') return await this.router_.navigate(commands, { queryParams })
      const tree = this.router_.parseUrl(commands)
      tree.queryParams = { ...tree.queryParams, ...queryParams }
      return await this.router_.navigateByUrl(tree)
    } finally {
      this.skipLeaveQuestion_ = false
    }
  }

  /** True once for the navigation `leaveFor` started; the flag is cleared by this call. */
  consumeSkipLeaveQuestion(): boolean {
    const skip = this.skipLeaveQuestion_
    this.skipLeaveQuestion_ = false
    return skip
  }

  setPending(pending: ReturnToPending): void {
    this.pending_ = pending
  }

  /** The kept line, once; it is forgotten after this call. */
  takePending(): ReturnToPending | null {
    const out = this.pending_
    this.pending_ = null
    return out
  }
}

/**
 * The router. Specs that only keep a pending line build the service with `new`, outside Angular; there is no router
 * to give them, and the methods that need one are never called there.
 */
function injectRouter(): Router {
  try {
    return inject(Router)
  } catch (err) {
    if (err instanceof Error && err.message.includes('NG0203')) return null as unknown as Router
    throw err
  }
}
