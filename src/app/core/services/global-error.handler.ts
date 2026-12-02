import { ErrorHandler, inject, Injectable, Injector, PLATFORM_ID, untracked } from '@angular/core'
import { isPlatformBrowser } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import { LoggingService } from './logging.service'
import { TranslationService } from './translation.service'
import { UserMsgService } from './user-msg.service'

/** At most one "something went wrong" message in this window (plan 779). */
const TOAST_GAP_MS = 10_000

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private logging = inject(LoggingService)
  private readonly injector_ = inject(Injector)
  private readonly platformId_ = inject(PLATFORM_ID)
  private lastToastAt_: number | null = null

  handleError(err: unknown): void {
    const message = err instanceof Error ? err.message : String(err)
    const stack = err instanceof Error ? err.stack : undefined
    this.logging.error({
      event: 'error.unhandled',
      message,
      context: stack ? { stack } : undefined
    })
    if (typeof window !== 'undefined' && window.console) {
      console.error(err)
    }
    this.tellUser_(err)
  }

  /** A short fixed message, never the error's own text. A signed-out answer (401) belongs to the sign-in flow. */
  private tellUser_(err: unknown): void {
    if (!isPlatformBrowser(this.platformId_)) return
    if (err instanceof HttpErrorResponse && err.status === 401) return
    const now = Date.now()
    if (this.lastToastAt_ !== null && now - this.lastToastAt_ < TOAST_GAP_MS) return
    this.lastToastAt_ = now
    // `untracked`: an error may surface while a computed or a template is being read, where a signal write throws.
    untracked(() => {
      // Read when used: creating the handler early must not create these services (a dependency cycle).
      const translation = this.injector_.get(TranslationService)
      this.injector_.get(UserMsgService).onSetErrorMsg(translation.translate('error_unexpected'))
    })
  }
}
