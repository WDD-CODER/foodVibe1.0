import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { VenuesPage } from './venues.page'

describe('VenuesPage', () => {
  it('draws only the outlet, with no tab row on /venues/add (plan 994)', async () => {
    TestBed.configureTestingModule({
      imports: [VenuesPage],
      providers: [provideRouter([{ path: 'venues/add', children: [] }])]
    })
    await TestBed.inject(Router).navigateByUrl('/venues/add')
    const fixture = TestBed.createComponent(VenuesPage)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('router-outlet')).not.toBeNull()
    expect(host.querySelector('nav.venues-nav')).toBeNull()
  })
})
