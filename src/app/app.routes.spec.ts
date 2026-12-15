import { Route } from '@angular/router'
import { routes } from './app.routes'

/** Plan 896: list routes do not block on the catalog (the page shows its own loader); edit routes still do. */

const CATALOG_RESOLVERS = [
  'kitchenDataLoaded',
  'kitchenLoaded',
  'menuEventsLoaded',
  'clientsLoaded',
  'equipmentLoaded',
  'designsLoaded',
  'preparationsLoaded',
  'knowledgeLoaded',
  'venuesLoaded'
]

/** Every route with its full path (parent paths joined). */
function flatten(list: Route[], prefix = ''): { path: string; route: Route }[] {
  return list.flatMap((route) => {
    const path = [prefix, route.path ?? ''].filter(Boolean).join('/')
    return [{ path, route }, ...flatten(route.children ?? [], path)]
  })
}

const table = flatten(routes)
const find = (path: string): Route => {
  const hit = table.find((r) => r.path === path)
  if (!hit) throw new Error('no route ' + path)
  return hit.route
}
const blockers = (path: string): string[] =>
  Object.keys(find(path).resolve ?? {}).filter((k) => CATALOG_RESOLVERS.includes(k))

/** The routes whose page loads its own data and shows its own loader. */
const NON_BLOCKING = [
  'inventory/quality',
  'inventory/reorder',
  'inventory/waste',
  'inventory/equipment',
  'recipe-book',
  'clients',
  'menu-library',
  'events-calendar',
  'daily-prep',
  'day-schedule',
  'menu-design',
  'restaurant-menu',
  'restaurant-menu/sales',
  'restaurant-menu/sales/import',
  'frontdesk/knowledge',
  'venues/list'
]

/** Kept blocking: they patch a form from the catalog or cost from it on first paint. */
const KEEPS_BLOCKING = [
  'recipe-builder',
  'recipe-builder/:id',
  'cook',
  'cook/:id',
  'inventory/edit/:id',
  'inventory/price-history/:id',
  'menu-intelligence',
  'menu-intelligence/:id',
  'menu-design/new',
  'menu-design/:id',
  'clients/:id',
  'venues/edit/:id',
  'inventory/equipment/edit/:id',
  'inventory/equipment/add',
  // Their pages are outside this plan's scope (par-levels, stock-variance, prep-day) or cost from the catalog on first paint.
  'inventory/par',
  'inventory/variance',
  'prep-sheets',
  'recipe-book/import',
  'diagnosis/:id'
]

describe('app routes (plan 896)', () => {
  for (const path of NON_BLOCKING) {
    it(`${path} has no blocking catalog resolver and marks its own loader`, () => {
      expect(blockers(path)).withContext(path).toEqual([])
      expect(find(path).data?.['ownLoader']).withContext(path).toBeTrue()
    })
  }

  for (const path of KEEPS_BLOCKING) {
    it(`${path} still blocks until its data is loaded`, () => {
      expect(blockers(path).length).withContext(path).toBeGreaterThan(0)
      expect(find(path).data?.['ownLoader']).withContext(path).toBeUndefined()
    })
  }
})
