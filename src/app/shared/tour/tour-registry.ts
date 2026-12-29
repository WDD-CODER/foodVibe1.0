import type { TourDef } from './tour.types'
import { DASHBOARD_TOUR } from './tours/dashboard.tour'

/** Every guided tour of the app (plan 1031). A new tour is one file under `tours/` and one entry here. */
export const TOURS: TourDef[] = [DASHBOARD_TOUR]
