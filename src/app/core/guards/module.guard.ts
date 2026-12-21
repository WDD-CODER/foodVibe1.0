import { inject } from '@angular/core'
import { CanActivateFn, Router } from '@angular/router'
import type { ModuleKey } from '@schemas/modules-pure'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'

/**
 * Plan 620: a screen of a module the business does not have goes back to the dashboard. The server is the real gate.
 * Plan 932: the redirect says so once ("not open for your business, ask the FoodVibe team").
 */
export const moduleGuard =
  (keys: readonly ModuleKey[]): CanActivateFn =>
  async () => {
    const user = inject(UserService)
    const modules = inject(ModuleService)
    const router = inject(Router)
    const userMsg = inject(UserMsgService)
    const translation = inject(TranslationService)
    if (!user.user_()) return true
    await modules.ready()
    if (modules.has(keys)) return true
    userMsg.onSetErrorMsg(translation.translate('module_closed_page'))
    return router.createUrlTree(['/dashboard'])
  }
