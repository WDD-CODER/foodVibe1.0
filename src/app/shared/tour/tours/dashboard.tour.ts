import type { TourDef } from '../tour.types'

export const DASHBOARD_TOUR: TourDef = {
  id: 'dashboard',
  route: '/dashboard',
  readyAnchor: '[data-tour="dash-products"]',
  notWithQuery: 'tab',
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
