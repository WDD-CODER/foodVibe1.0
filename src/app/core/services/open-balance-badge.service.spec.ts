import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { EventStage, MenuEvent } from '@models/menu-event.model'
import type { ModuleKey } from '@schemas/modules-pure'
import { MenuEventDataService } from './menu-event-data.service'
import { ModuleService } from './module.service'
import { OpenBalanceBadgeService } from './open-balance-badge.service'
import { PermissionService } from './permission.service'
import { UserService } from './user.service'

const pricing = { foodCost: 0, revenue: 1000, profit: 0, profitPct: null, partial: false, computedAt: 1 }
const make = (_id: string, stage: EventStage, paid: number) =>
  ({ _id, stage, pricing, deposit: { amount: paid } }) as unknown as MenuEvent

describe('OpenBalanceBadgeService (plan 880)', () => {
  const events = signal<MenuEvent[]>([])
  const modulesOn = signal<ModuleKey[]>(['events'])
  const loggedIn = signal(true)
  const canMoney = signal(true)
  const ensureLoaded = jasmine.createSpy('ensureLoaded')

  const service = () => {
    const badge = TestBed.inject(OpenBalanceBadgeService)
    TestBed.flushEffects()
    return badge
  }

  beforeEach(() => {
    events.set([make('a', 'ordering', 400), make('b', 'finished', 100), make('c', 'finished', 1000)])
    modulesOn.set(['events'])
    loggedIn.set(true)
    canMoney.set(true)
    ensureLoaded.calls.reset()
    ensureLoaded.and.resolveTo()
    TestBed.configureTestingModule({
      providers: [
        { provide: MenuEventDataService, useValue: { allMenuEvents_: events, ensureLoaded } },
        { provide: ModuleService, useValue: { has: (key: ModuleKey) => modulesOn().includes(key) } },
        { provide: UserService, useValue: { isLoggedIn: () => loggedIn() } },
        { provide: PermissionService, useValue: { can: () => canMoney() } }
      ]
    })
  })

  it('counts and totals the events that owe money, and loads the events once', () => {
    const badge = service()
    expect(badge.count_()).toBe(2)
    expect(badge.total_()).toBe(1500)
    expect(ensureLoaded).toHaveBeenCalledTimes(1)
  })

  it('is zero and loads nothing when the user may not edit money', () => {
    canMoney.set(false)
    const badge = service()
    expect(badge.count_()).toBe(0)
    expect(badge.total_()).toBe(0)
    expect(ensureLoaded).not.toHaveBeenCalled()
  })

  it('is zero and loads nothing without the events module or when signed out', () => {
    modulesOn.set([])
    const badge = service()
    expect(badge.count_()).toBe(0)
    modulesOn.set(['events'])
    loggedIn.set(false)
    expect(badge.count_()).toBe(0)
    expect(ensureLoaded).not.toHaveBeenCalled()
  })
})
