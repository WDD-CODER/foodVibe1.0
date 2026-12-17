import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { of } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { SupplierFormComponent } from './supplier-form.component'
import { SupplierDataService } from '@services/supplier-data.service'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { ReturnToService } from '@services/return-to.service'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import type { Supplier } from '@models/supplier.model'

const SUPPLIER: Supplier = { _id: 's1', nameHebrew: 'ירקות', deliveryDays: [1], minOrderMov: 0, leadTimeDays: 1 }

describe('SupplierFormComponent permissions (plan 918)', () => {
  let fixture: ComponentFixture<SupplierFormComponent>
  let updateSupplier: jasmine.Spy

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement
  const save = (): HTMLButtonElement => host().querySelector<HTMLButtonElement>('button[type="submit"]')!

  function setup(businessRole: 'owner' | 'staff'): void {
    updateSupplier = jasmine.createSpy('updateSupplier').and.resolveTo()
    TestBed.configureTestingModule({
      imports: [SupplierFormComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: SupplierDataService, useValue: { allSuppliers_: signal([SUPPLIER]), updateSupplier } },
        { provide: TranslationService, useValue: { translate: (k?: string) => k ?? '' } },
        {
          provide: UserService,
          useValue: { isLoggedIn: signal(true), user_: signal({ _id: 'u1', name: 'u', email: 'u@x', businessRole }) }
        },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
        },
        { provide: ReturnToService, useValue: { backUrl: () => '/suppliers/list', goBack: () => Promise.resolve() } },
        { provide: RequireAuthService, useValue: { requireAuth: () => true } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        {
          provide: ActivatedRoute,
          useValue: { data: of({ supplier: SUPPLIER }), snapshot: { data: { supplier: SUPPLIER } } }
        }
      ]
    })
    fixture = TestBed.createComponent(SupplierFormComponent)
    fixture.detectChanges()
  }

  it('staff: the supplier is readable, every field and the save button are locked', () => {
    setup('staff')
    const fields = Array.from(host().querySelectorAll<HTMLInputElement>('form input'))
    expect(fields.length).toBe(14)
    for (const field of fields) expect(field.getAttribute('aria-disabled')).withContext(field.id).toBe('true')
    expect(host().querySelector<HTMLInputElement>('#nameHebrew')?.value).toBe('ירקות')
    expect(host().querySelector<HTMLInputElement>('#nameHebrew')?.readOnly).toBeTrue()
    expect(save().getAttribute('aria-disabled')).toBe('true')
    save().click()
    expect(updateSupplier).not.toHaveBeenCalled()
  })

  it('owner: nothing is locked and the form saves', () => {
    setup('owner')
    expect(host().querySelectorAll('form [aria-disabled="true"]').length).toBe(0)
    save().click()
    expect(updateSupplier).toHaveBeenCalledTimes(1)
  })
})
