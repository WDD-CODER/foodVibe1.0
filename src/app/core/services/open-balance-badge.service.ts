import { computed, effect, inject, Injectable, untracked } from '@angular/core'
import { openBalanceEvents } from '../engine/event-payments'
import { todayIso } from '../utils/date-input.util'
import { MenuEventDataService } from './menu-event-data.service'
import { ModuleService } from './module.service'
import { PermissionService } from './permission.service'
import { UserService } from './user.service'

/**
 * Plan 880: the one root signal for the events that still owe money, read by the header. Built like
 * `FrontDeskBadgeService`: it loads the events once a user who may see the money is signed in. Zero for everyone else,
 * and no load at all.
 */
@Injectable({ providedIn: 'root' })
export class OpenBalanceBadgeService {
  private readonly events = inject(MenuEventDataService)
  private readonly user = inject(UserService)
  private readonly modules = inject(ModuleService)
  private readonly permission = inject(PermissionService)

  private readonly isAllowed_ = computed(
    () =>
      this.user.isLoggedIn() && this.modules.has('events') && this.permission.can('editMoney', { type: 'menuEvents' })
  )
  private readonly open_ = computed(() =>
    this.isAllowed_() ? openBalanceEvents(this.events.allMenuEvents_(), todayIso()) : []
  )

  readonly count_ = computed(() => this.open_().length)
  readonly total_ = computed(() => this.open_().reduce((sum, { balance }) => sum + balance.balance, 0))

  constructor() {
    effect(() => {
      if (!this.isAllowed_()) return
      untracked(() => void this.events.ensureLoaded())
    })
  }
}
