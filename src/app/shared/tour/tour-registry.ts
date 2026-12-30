import type { TourDef } from './tour.types'
import { DASHBOARD_TOUR } from './tours/dashboard.tour'
import { INVENTORY_LIST_TOUR } from './tours/inventory-list.tour'
import { RECIPE_BUILDER_TOUR } from './tours/recipe-builder.tour'

/** Every guided tour of the app (plan 1031). A new tour is one file under `tours/` and one entry here. */
export const TOURS: TourDef[] = [DASHBOARD_TOUR, INVENTORY_LIST_TOUR, RECIPE_BUILDER_TOUR]
