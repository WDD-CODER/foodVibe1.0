import { inject } from '@angular/core'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import type { TourDef } from '../tour.types'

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

export const DASHBOARD_TOUR: TourDef = {
  id: 'dashboard',
  route: '/dashboard',
  readyAnchor: '[data-tour="dash-products"]',
  notWithQuery: 'tab',
  watchData: watchSetupStatus,
  steps: [
    { anchor: null, titleKey: 'tour_dash_welcome_title', textKey: 'tour_dash_welcome_text' },
    {
      anchor: '[data-tour="dash-setup"]',
      titleKey: 'tour_dash_setup_title',
      textKey: 'tour_dash_setup_text',
      side: 'bottom',
      ownerOnly: true
    },
    {
      anchor: '[data-tour="dash-products"]',
      titleKey: 'tour_dash_products_title',
      textKey: 'tour_dash_products_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="dash-recipes"]',
      titleKey: 'tour_dash_recipes_title',
      textKey: 'tour_dash_recipes_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="header-support"]',
      titleKey: 'tour_dash_support_title',
      textKey: 'tour_dash_support_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="header-guide"]',
      titleKey: 'tour_dash_guide_title',
      textKey: 'tour_dash_guide_text',
      side: 'bottom'
    }
  ]
}
