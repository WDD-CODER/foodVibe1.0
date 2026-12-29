import type { TourDef } from '../tour.types'

export const INVENTORY_LIST_TOUR: TourDef = {
  id: 'inventory-list',
  route: '/inventory/list',
  readyAnchor: '[data-tour="inv-search"]',
  steps: [
    { anchor: null, titleKey: 'tour_inv_intro_title', textKey: 'tour_inv_intro_text' },
    {
      anchor: '[data-tour="inv-search"]',
      titleKey: 'tour_inv_search_title',
      textKey: 'tour_inv_search_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="inv-add"]',
      titleKey: 'tour_inv_add_title',
      textKey: 'tour_inv_add_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="inv-price"]',
      titleKey: 'tour_inv_price_title',
      textKey: 'tour_inv_price_text',
      side: 'bottom'
    }
  ]
}
