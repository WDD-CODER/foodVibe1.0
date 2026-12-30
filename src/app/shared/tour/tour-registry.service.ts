import { HttpClient } from '@angular/common/http'
import { effect, inject, Injectable, signal, untracked } from '@angular/core'
import { LoggingService } from '@services/logging.service'
import { UserService } from '@services/user.service'
import type { TourDef } from './tour.types'

/** The one tours file, written from the guide pages by `scripts/app-guide.mjs --write`. */
export const TOURS_URL = '/assets/data/tours.he.json'

/** Plan 1033: the guided tours of the app, loaded once when a user is signed in. */
@Injectable({ providedIn: 'root' })
export class TourRegistryService {
  private readonly http_ = inject(HttpClient)
  private readonly userService_ = inject(UserService)
  private readonly logging_ = inject(LoggingService)

  private readonly loaded_ = signal<TourDef[]>([])
  /** Empty until the file arrives, and when it could not be loaded. */
  readonly tours_ = this.loaded_.asReadonly()
  private isAsked_ = false

  constructor() {
    effect(() => {
      if (this.userService_.user_()) untracked(() => this.load_())
    })
  }

  private load_(): void {
    if (this.isAsked_) return
    this.isAsked_ = true
    this.http_.get<TourDef[]>(TOURS_URL).subscribe({
      next: (tours) => this.loaded_.set(tours),
      error: (err) =>
        this.logging_.warn({
          event: 'tour.load.failed',
          message: 'Tours could not be loaded',
          context: { err: String(err?.message ?? err) }
        })
    })
  }
}
