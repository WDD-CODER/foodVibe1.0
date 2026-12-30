import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { LoggingService } from '@services/logging.service'
import { UserService } from '@services/user.service'
import { User } from '@models/user.model'
import { TourRegistryService, TOURS_URL } from './tour-registry.service'
import type { TourDef } from './tour.types'

const USER: User = { _id: 'u1', name: 'chef', email: 'c@x.com' }
const TOUR: TourDef = { id: 'a', routes: ['/a'], readyAnchor: 'x', steps: [] }

describe('TourRegistryService (plan 1033)', () => {
  const user = signal<User | null>(null)
  let http: HttpTestingController

  beforeEach(() => {
    user.set(null)
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UserService, useValue: { user_: user } },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['warn']) }
      ]
    })
    http = TestBed.inject(HttpTestingController)
  })

  function signIn(next: User | null): void {
    user.set(next)
    TestBed.flushEffects()
  }

  it('asks for nothing until a user is signed in, and loads the file once', () => {
    const registry = TestBed.inject(TourRegistryService)
    signIn(null)
    http.expectNone(TOURS_URL)
    signIn(USER)
    http.expectOne(TOURS_URL).flush([TOUR])
    expect(registry.tours_()).toEqual([TOUR])
    signIn({ ...USER, _id: 'u2' })
    http.expectNone(TOURS_URL)
  })

  it('a failed load logs tour.load.failed and leaves no tours', () => {
    const registry = TestBed.inject(TourRegistryService)
    signIn(USER)
    http.expectOne(TOURS_URL).flush(null, { status: 404, statusText: 'Not found' })
    expect(registry.tours_()).toEqual([])
    expect(TestBed.inject(LoggingService).warn).toHaveBeenCalledWith(
      jasmine.objectContaining({ event: 'tour.load.failed' })
    )
  })
})
