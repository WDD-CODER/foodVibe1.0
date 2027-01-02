import dictionary from '../../../../public/assets/data/dictionary.json'
import type { ModuleKey } from '@schemas/modules-pure'
import { STARTER_JOBS, starterKeysFor, type StarterKey, type StarterRole } from './assistant-starters.util'

// That each job has an eval case of its own is held by server/test/operator-proposal-view.test.js, which can read files.
describe('starterKeysFor (plan 1058)', () => {
  const ALL: readonly ModuleKey[] = ['events', 'frontdesk']
  const keysFor = (route: string, role: StarterRole | undefined, modules: readonly ModuleKey[]): StarterKey[] =>
    starterKeysFor({ route, role, modules })
  const keys = (route: string, role: StarterRole = 'owner', modules = ALL): StarterKey[] =>
    keysFor(route, role, modules)

  it('puts the jobs of the page first', () => {
    expect(keys('/inventory/waste')).toEqual([
      'op_start_waste_event',
      'op_start_waste_log',
      'op_start_short_stock',
      'op_start_last_event'
    ])
    expect(keys('/suppliers/list')[0]).toBe('op_start_new_supplier')
    expect(keys('/inventory/edit/p1')[0]).toBe('op_start_price')
    expect(keys('/inventory/price-history/p1?x=1')[0]).toBe('op_start_price')
    expect(keys('/menu-intelligence/e1')[0]).toBe('op_start_last_event')
  })

  it('gives a page without jobs of its own the general ones', () => {
    expect(keys('/dashboard')).toEqual([
      'op_start_waste_event',
      'op_start_short_stock',
      'op_start_last_event',
      'op_start_waste_log'
    ])
  })

  it('never offers what the member may not do', () => {
    for (const route of ['/dashboard', '/suppliers/list', '/inventory/edit/p1', '/menu-library']) {
      for (const role of ['staff', undefined] as const) {
        const staff = keysFor(route, role, ALL)
        expect(staff).not.toContain('op_start_new_supplier')
        expect(staff).not.toContain('op_start_price')
      }
      const noEvents = keys(route, 'owner', [])
      expect(noEvents.filter((key) => 'module' in STARTER_JOBS[key])).toEqual([])
    }
    expect(keys('/inventory/edit/p1', 'consultant')[0]).toBe('op_start_price')
  })

  it('always has 3 or 4 jobs, each with its words', () => {
    const general = (dictionary as unknown as { general: Record<string, string> }).general
    for (const route of ['/dashboard', '/inventory/list', '/inventory/waste', '/suppliers/list', '/events-calendar']) {
      for (const role of ['owner', 'staff'] as const) {
        for (const modules of [ALL, []]) {
          const found = keys(route, role, modules)
          expect(found.length).toBeGreaterThanOrEqual(3)
          expect(found.length).toBeLessThanOrEqual(4)
          for (const key of found) expect(general[key]).withContext(key).toBeTruthy()
        }
      }
    }
  })
})
