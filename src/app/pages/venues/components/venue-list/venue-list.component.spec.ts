import { signal, WritableSignal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { ActivatedRoute, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { of } from 'rxjs'
import { VenueListComponent } from './venue-list.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { HeroFabService } from '@services/hero-fab.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import { VenueDataService } from '@services/venue-data.service'
import { VenueProfile } from '@models/venue.model'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

const NO_PERMISSION = 'אין לך הרשאה לפעולה הזו'
const ADD = 'button.c-btn-primary'
const VENUE: VenueProfile = {
  _id: 'v1',
  nameHebrew: 'אולם',
  environmentType: 'professional_kitchen',
  availableInfrastructure: [],
  createdAt: 1
}

describe('VenueListComponent by role (plan 918)', () => {
  let fixture: ComponentFixture<VenueListComponent>
  let router: jasmine.SpyObj<Router>
  let heroFab: jasmine.SpyObj<HeroFabService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let deleteVenue: jasmine.Spy
  let venues_: WritableSignal<VenueProfile[]>
  let loadState_: WritableSignal<string>

  const host = (): HTMLElement => fixture.nativeElement
  const lockOf = (selector: string): string | null =>
    fixture.debugElement.query(By.css(selector)).injector.get(DisabledWhyDirective).appDisabledWhy()

  function create(businessRole: 'owner' | 'staff'): void {
    router = jasmine.createSpyObj('Router', ['navigate', 'createUrlTree', 'serializeUrl'], { events: of() })
    heroFab = jasmine.createSpyObj<HeroFabService>('HeroFabService', ['setPageActions', 'clearPageActions'])
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg'])
    deleteVenue = jasmine.createSpy('deleteVenue').and.resolveTo()
    venues_ = signal([VENUE])
    loadState_ = signal('ready')
    // The list keeps its filters in sessionStorage; each case starts clean.
    sessionStorage.clear()
    TestBed.configureTestingModule({
      imports: [VenueListComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        {
          provide: VenueDataService,
          useValue: {
            allVenues_: venues_,
            loadState_,
            ensureLoaded: () => Promise.resolve(),
            deleteVenue
          }
        },
        { provide: UserService, useValue: { isLoggedIn: signal(true), user_: signal({ businessRole }) } },
        { provide: RequireAuthService, useValue: { requireAuth: () => true } },
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(true) } },
        {
          provide: TranslationService,
          useValue: { translate: (k?: string) => (k === 'no_permission' ? NO_PERMISSION : (k ?? '')) }
        },
        { provide: UserMsgService, useValue: userMsg },
        { provide: HeroFabService, useValue: heroFab },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: {} }, queryParams: of({}) } }
      ]
    })
    fixture = TestBed.createComponent(VenueListComponent)
    fixture.detectChanges()
    // The list writes its filters to the URL as it opens.
    router.navigate.calls.reset()
  }

  it('staff: the add, edit and delete buttons are locked with the reason; a card still opens', async () => {
    create('staff')
    for (const selector of [ADD, '[aria-label="edit"]', '[aria-label="delete"]']) {
      expect(lockOf(selector)).withContext(selector).toBe(NO_PERMISSION)
    }
    host().querySelector<HTMLButtonElement>(ADD)!.click()
    expect(router.navigate).not.toHaveBeenCalled()
    expect(heroFab.setPageActions).toHaveBeenCalledOnceWith([], 'replace')

    await fixture.componentInstance['onBulkDeleteSelected'](['v1'])
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith(NO_PERMISSION)
    expect(deleteVenue).not.toHaveBeenCalled()

    host().querySelector<HTMLElement>('.venue-card')!.click()
    expect(router.navigate).toHaveBeenCalledOnceWith(['/venues/view', 'v1'])
  })

  const cards = () => host().querySelectorAll('.venue-card')
  const empty = () => host().querySelector('app-empty-state')

  for (const state of ['idle', 'loading']) {
    it(`plan 987: ${state} shows one loader, no empty state and no card`, () => {
      create('owner')
      loadState_.set(state)
      fixture.detectChanges()
      expect(host().querySelectorAll('app-loader').length).toBe(1)
      expect(empty()).toBeNull()
      expect(cards().length).toBe(0)
    })
  }

  it('plan 987: no venues yet shows the empty state with an add button that adds a place', () => {
    create('owner')
    venues_.set([])
    fixture.detectChanges()
    expect(empty()?.textContent).toContain('venues_empty')
    expect(host().querySelector('.no-results')).toBeNull()
    empty()!.querySelector('button')!.click()
    expect(router.navigate).toHaveBeenCalledOnceWith(['/venues/add'])
  })

  it('plan 987: no venues yet, for staff: the add button is locked with the reason', () => {
    create('staff')
    venues_.set([])
    fixture.detectChanges()
    expect(lockOf('app-empty-state button')).toBe(NO_PERMISSION)
    empty()!.querySelector('button')!.click()
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('plan 987: venues all filtered out shows no_venues_match without an add button', () => {
    create('owner')
    fixture.componentInstance['searchQuery_'].set('zzz')
    fixture.detectChanges()
    expect(empty()?.textContent).toContain('no_venues_match')
    expect(empty()!.querySelector('button')).toBeNull()
    expect(host().querySelector('.no-results')).toBeNull()
    expect(cards().length).toBe(0)
  })

  it('owner: the add button works', () => {
    create('owner')
    expect(lockOf(ADD)).toBeNull()
    host().querySelector<HTMLButtonElement>(ADD)!.click()
    expect(router.navigate).toHaveBeenCalledOnceWith(['/venues/add'])
  })
})
