import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { ActivatedRoute, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { of } from 'rxjs'
import { SupplierFormComponent } from './supplier-form.component'
import { SupplierDataService } from '@services/supplier-data.service'
import { ReturnToService } from '@services/return-to.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { Supplier } from '@models/supplier.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

const SUPPLIER: Supplier = { _id: 's1', nameHebrew: 'ירקות כהן', deliveryDays: [1], minOrderMov: 0, leadTimeDays: 1 }

// Plan 918: staff open a supplier to read it.
describe('SupplierFormComponent by role (plan 918)', () => {
  function create(businessRole: 'owner' | 'staff') {
    const data = { supplier: SUPPLIER }
    TestBed.configureTestingModule({
      imports: [SupplierFormComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: SupplierDataService, useValue: { allSuppliers_: signal([SUPPLIER]) } },
        { provide: ActivatedRoute, useValue: { data: of(data), snapshot: { data } } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ReturnToService, useValue: { backUrl: () => '/suppliers/list' } },
        { provide: UserService, useValue: { isLoggedIn: signal(true), user_: signal({ businessRole }) } },
        { provide: UserMsgService, useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg']) },
        { provide: RequireAuthService, useValue: { requireAuth: () => true } },
        { provide: TranslationService, useValue: { translate: (k?: string) => k ?? '' } }
      ]
    })
    const fixture = TestBed.createComponent(SupplierFormComponent)
    fixture.detectChanges()
    const inputs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('input'))
    const saveWhy = fixture.debugElement
      .query(By.css('button[type="submit"]'))
      .injector.get(DisabledWhyDirective)
      .appDisabledWhy()
    return { fixture, inputs, saveWhy }
  }

  it('staff see the supplier read-only, with the reason on the save button and nothing unsaved', () => {
    const { fixture, inputs, saveWhy } = create('staff')
    expect(inputs.find((i) => i.id === 'nameHebrew')?.value).toBe('ירקות כהן')
    expect(inputs.every((i) => i.disabled)).toBeTrue()
    expect(saveWhy).toBe('no_permission')
    expect(fixture.componentInstance.hasRealChanges()).toBeFalse()
  })

  it('the owner edits and saves as before', () => {
    const { inputs, saveWhy } = create('owner')
    expect(inputs.some((i) => i.disabled)).toBeFalse()
    expect(saveWhy).toBeNull()
  })
})

describe('SupplierFormComponent page header (plan 990)', () => {
  it('has one title and a back arrow to the supplier list', () => {
    const data = { supplier: null }
    const returnTo = jasmine.createSpyObj<ReturnToService>('ReturnToService', ['goBack', 'backUrl'])
    returnTo.backUrl.and.returnValue('/suppliers/list')
    returnTo.goBack.and.resolveTo()
    TestBed.configureTestingModule({
      imports: [SupplierFormComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: SupplierDataService, useValue: { allSuppliers_: signal([SUPPLIER]) } },
        { provide: ActivatedRoute, useValue: { data: of(data), snapshot: { data } } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ReturnToService, useValue: returnTo },
        { provide: UserService, useValue: { isLoggedIn: signal(true), user_: signal({ businessRole: 'owner' }) } },
        { provide: UserMsgService, useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg']) },
        { provide: RequireAuthService, useValue: { requireAuth: () => true } },
        { provide: TranslationService, useValue: { translate: (k?: string) => k ?? '' } }
      ]
    })
    const fixture = TestBed.createComponent(SupplierFormComponent)
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelectorAll('h1').length).toBe(1)
    const back = el.querySelectorAll<HTMLButtonElement>('.ph-back')
    expect(back.length).toBe(1)
    expect(back[0].getAttribute('aria-label')).toBe('back: suppliers')
    back[0].click()
    expect(returnTo.goBack).toHaveBeenCalledOnceWith(TestBed.inject(ActivatedRoute), '/suppliers/list')
  })
})
