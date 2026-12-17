import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { of } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { VenueListComponent } from './venue-list.component'
import { VenueDataService } from '@services/venue-data.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { LoggingService } from '@services/logging.service'
import { HeroFabService } from '@services/hero-fab.service'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import type { VenueProfile } from '@models/venue.model'

const NO_PERMISSION = 'אין לך הרשאה לפעולה הזו'
const VENUE: VenueProfile = {
  _id: 'v1',
  nameHebrew: 'אולם',
  environmentType: 'professional_kitchen',
  availableInfrastructure: [],
  createdAt: 1
}

describe('VenueListComponent permissions (plan 918)', () => {
  let fixture: ComponentFixture<VenueListComponent>
  let router: jasmine.SpyObj<Router>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let deleteVenue: jasmine.Spy

  const buttons = (selector: string): HTMLButtonElement[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(selector))
  const why = (): string | null =>
    (fixture.componentInstance as unknown as { lockWhy_: () => string | null }).lockWhy_()

  function setup(businessRole: 'owner' | 'staff'): void {
    router = jasmine.createSpyObj<Router>('Router', ['navigate', 'createUrlTree', 'serializeUrl'], { events: of() })
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg'])
    deleteVenue = jasmine.createSpy('deleteVenue').and.resolveTo()
    const translate = (k?: string): string => (k === 'no_permission' ? NO_PERMISSION : (k ?? ''))
    TestBed.configureTestingModule({
      imports: [VenueListComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        {
          provide: VenueDataService,
          useValue: {
            allVenues_: signal([VENUE]),
            loadState_: signal('ready'),
            ensureLoaded: () => Promise.resolve(),
            deleteVenue
          }
        },
        { provide: TranslationService, useValue: { translate } },
        {
          provide: UserService,
          useValue: { isLoggedIn: signal(true), user_: signal({ _id: 'u1', name: 'u', email: 'u@x', businessRole }) }
        },
        { provide: UserMsgService, useValue: userMsg },
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(true) } },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['error', 'info']) },
        {
          provide: HeroFabService,
          useValue: jasmine.createSpyObj('HeroFabService', ['setPageActions', 'clearPageActions'])
        },
        { provide: RequireAuthService, useValue: { requireAuth: () => true } },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: {} }, queryParams: of({}) } }
      ]
    })
    // The list keeps its last search in sessionStorage; another spec may have left one.
    sessionStorage.clear()
    fixture = TestBed.createComponent(VenueListComponent)
    fixture.detectChanges()
    // The list writes its filters to the address once; only the clicks below count.
    router.navigate.calls.reset()
  }

  it('staff: the add, edit and delete buttons are locked with the reason and do nothing', () => {
    setup('staff')
    const locked = [...buttons('.c-btn-primary'), ...buttons('.venue-card-actions button')]
    expect(locked.length).toBe(3)
    locked[0].focus()
    expect(document.body.querySelector('.c-tooltip')?.textContent).toContain(NO_PERMISSION)
    for (const button of locked) {
      expect(button.getAttribute('aria-disabled')).toBe('true')
      button.click()
    }
    expect(why()).toBe('no_permission')
    expect(router.navigate).not.toHaveBeenCalled()
    expect(deleteVenue).not.toHaveBeenCalled()
  })

  it('staff: the selection bar deletes nothing and says why', async () => {
    setup('staff')
    const list = fixture.componentInstance as unknown as { onBulkDeleteSelected: (ids: string[]) => Promise<void> }
    await list.onBulkDeleteSelected(['v1'])
    expect(deleteVenue).not.toHaveBeenCalled()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledOnceWith(NO_PERMISSION)
  })

  it('owner: the add button opens the form', () => {
    setup('owner')
    const add = buttons('.c-btn-primary')[0]
    expect(add.getAttribute('aria-disabled')).toBeNull()
    add.click()
    expect(router.navigate).toHaveBeenCalledOnceWith(['/venues/add'])
  })
})
