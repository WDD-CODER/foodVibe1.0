import { TestBed } from '@angular/core/testing'
import { ServerWakingService } from './server-waking.service'

describe('ServerWakingService (plan 795)', () => {
  it('starts not waking and stays so when no watch is pending', () => {
    const service = TestBed.inject(ServerWakingService)
    expect(service.isWaking_()).toBeFalse()
    service.watchEnded()
    expect(service.isWaking_()).toBeFalse()
  })
})
