import { TestBed } from '@angular/core/testing'
import type { MenuEvent } from '@models/menu-event.model'
import { LoggingService } from '@services/logging.service'
import { PlanSnapshotService } from '@services/plan-snapshot.service'
import { StockCountService } from '../../inventory/services/stock-count.service'
import { EventSnapshotService } from './event-snapshot.service'

describe('EventSnapshotService', () => {
  const snapshot = { at: 1, suppliers: [], extraCosts: 0, plannedRevenue: 0, plannedProfit: 0, plannedProfitPct: 0 }
  const event = { _id: 'e1' } as MenuEvent
  const counts = [{ productId: 'p1', baseQuantity: 6 }]
  let buildFor: jasmine.Spy
  let loadOnHand: jasmine.Spy
  let warn: jasmine.Spy

  beforeEach(() => {
    buildFor = jasmine.createSpy('buildFor').and.returnValue(snapshot)
    loadOnHand = jasmine.createSpy('loadOnHand')
    warn = jasmine.createSpy('warn')
    TestBed.configureTestingModule({
      providers: [
        { provide: PlanSnapshotService, useValue: { buildFor } },
        { provide: StockCountService, useValue: { loadOnHand } },
        { provide: LoggingService, useValue: { warn } }
      ]
    })
  })

  it('builds with the counted stock', async () => {
    loadOnHand.and.resolveTo(counts)
    expect(await TestBed.inject(EventSnapshotService).build(event)).toBe(snapshot)
    expect(buildFor).toHaveBeenCalledWith(event, undefined, counts)
  })

  it('a refused read (403) builds with the full amounts and no error toast', async () => {
    loadOnHand.and.rejectWith({ status: 403 })
    await TestBed.inject(EventSnapshotService).build(event)
    expect(buildFor).toHaveBeenCalledWith(event, undefined, [])
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('passes the live plan through', async () => {
    loadOnHand.and.resolveTo([])
    const plan = { eventFoodCost: 1, partial: false }
    await TestBed.inject(EventSnapshotService).build(event, plan)
    expect(buildFor).toHaveBeenCalledWith(event, plan, [])
  })
})
