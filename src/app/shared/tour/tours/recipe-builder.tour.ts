import type { TourDef } from '../tour.types'

export const RECIPE_BUILDER_TOUR: TourDef = {
  id: 'recipe-builder',
  route: '/recipe-builder',
  readyAnchor: '[data-tour="rb-header"]',
  steps: [
    { anchor: null, titleKey: 'tour_rb_intro_title', textKey: 'tour_rb_intro_text' },
    {
      anchor: '[data-tour="rb-header"]',
      titleKey: 'tour_rb_header_title',
      textKey: 'tour_rb_header_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="rb-ingredients"]',
      titleKey: 'tour_rb_ingredients_title',
      textKey: 'tour_rb_ingredients_text',
      side: 'bottom'
    },
    {
      anchor: '[data-tour="rb-cost"]',
      titleKey: 'tour_rb_cost_title',
      textKey: 'tour_rb_cost_text',
      side: 'bottom',
      ownerOnly: true
    },
    {
      anchor: '[data-tour="rb-save"]',
      titleKey: 'tour_rb_save_title',
      textKey: 'tour_rb_save_text',
      side: 'top'
    }
  ]
}
