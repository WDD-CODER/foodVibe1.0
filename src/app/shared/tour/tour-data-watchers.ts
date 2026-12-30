import { inject } from '@angular/core'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'

/**
 * For a step drawn from data that arrives after the readyAnchor: run in an injection context, it returns a check
 * that is true once that data is in. An auto-start waits for it.
 */
export type TourDataWatcher = () => () => boolean

/** The owner's setup card is drawn only after the setup status arrives: ask for it too, and wait for the answer. */
function watchSetupStatus(): () => boolean {
  const permission = inject(PermissionService)
  const businesses = inject(BusinessService)
  let isAsked = false
  let hasArrived = false
  const arrived = () => (hasArrived = true)
  return () => {
    if (!permission.can('editSettings')) return true
    if (!isAsked && businesses.business_()) {
      isAsked = true
      void businesses.loadSetupStatus().then(arrived, arrived)
    }
    return hasArrived
  }
}

/** By tour id. The tours themselves come from a file; what a tour waits for stays code. */
export const TOUR_DATA_WATCHERS: Partial<Record<string, TourDataWatcher>> = { dashboard: watchSetupStatus }
