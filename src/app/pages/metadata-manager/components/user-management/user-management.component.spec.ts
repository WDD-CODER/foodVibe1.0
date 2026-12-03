import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { TOOLTIP_HOVER_DELAY_MS } from 'src/app/shared/tooltip/tooltip.directive'
import { signal } from '@angular/core'
import { of, throwError } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { UserManagementComponent } from './user-management.component'
import { UserAdminService } from '@services/user-admin.service'
import { UserService } from '@services/user.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import type { AdminUser } from '@models/admin-user.model'

const OWNER: AdminUser = {
  _id: 'o1',
  name: 'dana',
  email: 'd@x',
  businessId: 'b1',
  businessName: 'מטבח בדיקה',
  businessRole: 'owner'
}
const STAFF: AdminUser = {
  _id: 's1',
  name: 'sam',
  email: 's@x',
  businessId: 'b1',
  businessName: 'מטבח בדיקה',
  businessRole: 'staff'
}
const MINE: AdminUser = {
  _id: 'g1',
  name: 'guest',
  email: 'g@x',
  businessId: 'bg',
  businessName: 'העסק שלי',
  businessRole: 'owner',
  isPlatformAdmin: true
}

describe('UserManagementComponent', () => {
  let fixture: ComponentFixture<UserManagementComponent>
  let component: UserManagementComponent
  let admin: jasmine.SpyObj<UserAdminService>
  let confirm: jasmine.SpyObj<ConfirmModalService>
  let msg: jasmine.SpyObj<UserMsgService>

  beforeEach(async () => {
    admin = jasmine.createSpyObj<UserAdminService>('UserAdminService', [
      'getUsers',
      'deleteUser',
      'setAiAllowance',
      'sendResetLink',
      'setImageAi'
    ])
    admin.getUsers.and.returnValue(of([MINE, OWNER, STAFF]))
    admin.sendResetLink.and.returnValue(of({ ok: true }))
    admin.deleteUser.and.returnValue(of({ ok: true, deletedBusiness: true, usersDeleted: 2 }))
    confirm = jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open', 'openTernary'])
    confirm.open.and.resolveTo(true)
    confirm.openTernary.and.resolveTo('confirm')
    msg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])

    await TestBed.configureTestingModule({
      imports: [UserManagementComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: UserAdminService, useValue: admin },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: UserMsgService, useValue: msg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        {
          provide: UserService,
          useValue: {
            isPlatformAdmin_: signal(true),
            user_: signal({ _id: 'g1', name: 'guest', email: 'g@x', businessId: 'bg', isPlatformAdmin: true })
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(UserManagementComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('lists business name and role chip per row', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? ''
    expect(text).toContain('מטבח בדיקה')
    expect(text).toContain('business_role_owner')
    expect(text).toContain('business_role_staff')
  })

  it('the platform admin chip names itself with the shared tooltip, not the browser title', fakeAsync(() => {
    const chip = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="platform-admin-chip"]'
    )!
    expect(chip.getAttribute('title')).toBeNull()
    expect(chip.getAttribute('aria-label')).toBe('platform_admin')
    chip.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    tick(TOOLTIP_HOVER_DELAY_MS)
    expect(document.body.querySelector('.c-tooltip')?.textContent).toContain('platform_admin')
    chip.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    expect(document.body.querySelector('.c-tooltip')).toBeNull()
  }))

  it('deleting an owner asks, then the learned-data question, then the final confirm; keep deletes with false', async () => {
    await component.onDeleteUser(OWNER)
    expect(confirm.open).toHaveBeenCalledTimes(2)
    expect(confirm.open.calls.argsFor(0)[0]).toContain('delete_business_confirm')
    expect(confirm.openTernary).toHaveBeenCalledOnceWith('delete_business_learned_question', {
      variant: 'danger',
      saveLabel: 'delete_business_learned_keep',
      saveButtonLabel: 'delete_business_learned_erase'
    })
    expect(confirm.open.calls.argsFor(1)[0]).toBe('delete_business_confirm_final')
    expect(admin.deleteUser).toHaveBeenCalledOnceWith('o1', false)
    expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('business_deleted')
  })

  it('"erase it too" adds the note to the final confirm and deletes with true', async () => {
    confirm.openTernary.and.resolveTo('save')
    await component.onDeleteUser(OWNER)
    expect(confirm.open.calls.argsFor(1)[0]).toBe('delete_business_confirm_final delete_business_learned_erase_note')
    expect(admin.deleteUser).toHaveBeenCalledOnceWith('o1', true)
  })

  it('cancel at the learned-data question deletes nothing and skips the final confirm', async () => {
    confirm.openTernary.and.resolveTo('cancel')
    await component.onDeleteUser(OWNER)
    expect(confirm.open).toHaveBeenCalledTimes(1)
    expect(admin.deleteUser).not.toHaveBeenCalled()
  })

  it('the second question for an owner asks for the business name', async () => {
    await component.onDeleteUser(OWNER)
    expect(confirm.open.calls.argsFor(1)[1]?.typedConfirm).toEqual({
      expected: 'מטבח בדיקה',
      labelKey: 'delete_business_type_name'
    })
    expect(confirm.open.calls.argsFor(0)[1]?.typedConfirm).toBeUndefined()
  })

  it('falls back to the user name when the business name is missing or blank', async () => {
    await component.onDeleteUser({ ...OWNER, businessName: undefined })
    await component.onDeleteUser({ ...OWNER, businessName: '   ' })
    expect(confirm.open.calls.argsFor(1)[1]?.typedConfirm?.expected).toBe('dana')
    expect(confirm.open.calls.argsFor(3)[1]?.typedConfirm?.expected).toBe('dana')
  })

  it('a business user with no role gets both questions and the typed name (server rule)', async () => {
    await component.onDeleteUser({ ...OWNER, businessRole: undefined })
    expect(confirm.open).toHaveBeenCalledTimes(2)
    expect(confirm.open.calls.argsFor(1)[1]?.typedConfirm?.expected).toBe('מטבח בדיקה')
  })

  it('a staff delete has no typed confirm', async () => {
    await component.onDeleteUser(STAFF)
    expect(confirm.open.calls.argsFor(0)[1]?.typedConfirm).toBeUndefined()
  })

  it('does not delete when the second question is declined', async () => {
    confirm.open.and.returnValues(Promise.resolve(true), Promise.resolve(false))
    await component.onDeleteUser(OWNER)
    expect(admin.deleteUser).not.toHaveBeenCalled()
  })

  it('deleting a staff user asks once', async () => {
    admin.deleteUser.and.returnValue(of({ ok: true, deletedBusiness: false, usersDeleted: 1 }))
    await component.onDeleteUser(STAFF)
    expect(confirm.open).toHaveBeenCalledTimes(1)
    expect(confirm.openTernary).not.toHaveBeenCalled()
    expect(admin.deleteUser).toHaveBeenCalledOnceWith('s1', false)
    expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('user_deleted')
  })

  it("disables delete on a row of the admin's own business only", () => {
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.c-icon-btn.danger')
    )
    expect(buttons.map((b) => b.getAttribute('aria-disabled'))).toEqual(['true', null, null])
    buttons[0].click()
    expect(confirm.open).not.toHaveBeenCalled()
    document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove())
  })

  describe('the AI allowance on a row (plan 736)', () => {
    const rowOf = (i: number) =>
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="user-card"]')[i]
    const inputOf = (i: number) => rowOf(i).querySelector<HTMLInputElement>('[data-testid="ai-allowance-input"]')!
    const saveOf = (i: number) => rowOf(i).querySelector<HTMLButtonElement>('[data-testid="ai-allowance-save"]')!
    const type = (i: number, value: string) => {
      const input = inputOf(i)
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }

    it('shows the default 100 and the used count; save is absent until the number changes, and gone again when typed back', () => {
      expect(inputOf(1).value).toBe('100')
      expect(rowOf(1).textContent).toContain('admin_ai_allowance_used')
      expect(saveOf(1)).toBeNull()
      type(1, '100')
      expect(saveOf(1)).toBeNull()
      type(1, '7')
      expect(saveOf(1).disabled).toBeFalse()
      type(1, '100')
      expect(saveOf(1)).toBeNull()
    })

    it('sends the PUT with the number and shows the saved numbers', () => {
      admin.setAiAllowance.and.returnValue(of({ ok: true, aiAllowance: 2, aiCallsUsed: 1 }))
      type(1, '2')
      expect(saveOf(1).disabled).toBeFalse()
      saveOf(1).click()
      fixture.detectChanges()
      expect(admin.setAiAllowance).toHaveBeenCalledOnceWith('o1', 2)
      expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('admin_ai_allowance_saved')
      expect(inputOf(1).value).toBe('2')
      expect(saveOf(1)).toBeNull()
    })

    it('a bad number shows the error line and never sends', () => {
      for (const bad of ['-1', '1.5', '100001', '']) {
        type(1, bad)
        expect(saveOf(1).disabled).withContext(bad).toBeTrue() // dirty but invalid: shown, disabled
        expect(rowOf(1).querySelector('[data-testid="ai-allowance-error"]')?.textContent).toContain(
          'admin_ai_allowance_invalid'
        )
        component.onSaveAllowance(OWNER)
      }
      expect(admin.setAiAllowance).not.toHaveBeenCalled()
    })

    it('a failed save shows server_error, keeps the saved number and lets the admin retry', () => {
      admin.setAiAllowance.and.returnValue(throwError(() => new Error('down')))
      type(1, '5')
      saveOf(1).click()
      fixture.detectChanges()
      expect(msg.onSetErrorMsg).toHaveBeenCalledWith('server_error')
      expect(rowOf(1).textContent).not.toContain('admin_ai_allowance_saved')
      expect(saveOf(1).disabled).toBeFalse()
      saveOf(1).click()
      expect(admin.setAiAllowance).toHaveBeenCalledTimes(2)
    })
  })

  describe('the picture switch on a row (plan 808)', () => {
    const chipOf = (i: number) => {
      const rows = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="user-card"]')
      return rows[i].querySelector<HTMLButtonElement>('[data-testid="image-ai-toggle"]')!
    }

    it('shows off, flips to on when pressed and shows the saved toast', () => {
      admin.setImageAi.and.returnValue(of({ ok: true, imageAiEnabled: true }))
      expect(chipOf(1).textContent).toContain('admin_image_ai_off')
      expect(chipOf(1).getAttribute('aria-pressed')).toBe('false')
      chipOf(1).click()
      fixture.detectChanges()
      expect(admin.setImageAi).toHaveBeenCalledOnceWith('o1', true)
      expect(chipOf(1).textContent).toContain('admin_image_ai_on')
      expect(chipOf(1).getAttribute('aria-pressed')).toBe('true')
      expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('settings_saved')
    })

    it('goes back and shows the server error when the save fails', () => {
      admin.setImageAi.and.returnValue(throwError(() => new Error('down')))
      chipOf(1).click()
      fixture.detectChanges()
      expect(msg.onSetErrorMsg).toHaveBeenCalledWith('server_error')
      expect(chipOf(1).textContent).toContain('admin_image_ai_off')
    })
  })

  // Plan 818 - one card per user; the remove button ends the card, apart from the email.
  it('renders one user-card per user with the name, business and controls inside it', () => {
    const cards = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="user-card"]')
    )
    expect(cards.length).toBe(3)
    for (const card of cards) {
      const who = card.querySelector<HTMLElement>('.mm-user-who')!
      const actions = card.querySelector<HTMLElement>('.mm-user-actions')!
      expect(who.querySelector('.user-name')).not.toBeNull()
      expect(who.querySelector('.user-business')).not.toBeNull()
      expect(who.querySelector('.user-email')).not.toBeNull()
      expect(who.querySelector('button')).toBeNull()
      expect(card.querySelector('[data-testid="ai-allowance-input"]')).not.toBeNull()
      expect(actions.querySelector('button.c-icon-btn.danger')).not.toBeNull()
      expect(card.lastElementChild).toBe(actions)
    }
    expect(cards[0].querySelector('[data-testid="platform-admin-chip"]')).not.toBeNull()
  })

  it('shows no email for a staff placeholder address', () => {
    component['users_'].set([{ ...STAFF, email: 's1@staff.foodvibe.invalid' }, OWNER])
    fixture.detectChanges()
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="user-card"]')
    expect(cards[0].textContent).not.toContain('invalid')
    expect(cards[1].textContent).toContain('d@x')
  })

  // Plan 813
  it('a staff address ending in @staff.foodvibe.invalid is not shown', () => {
    component['users_'].set([{ ...STAFF, email: 's1@staff.foodvibe.invalid' }])
    fixture.detectChanges()
    const card = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="user-card"]')!
    const texts = Array.from(card.querySelectorAll('.user-email')).map((e) => e.textContent)
    expect(texts.some((t) => t?.includes('staff.foodvibe.invalid'))).toBe(false)
    expect(card.querySelector('.user-name')).not.toBeNull()
  })

  it('a real email is still shown', () => {
    component['users_'].set([{ ...OWNER, email: 'real@x.com' }])
    fixture.detectChanges()
    const who = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.mm-user-who')!
    expect(who.querySelector('.user-email')?.textContent).toContain('real@x.com')
  })

  // Plan 714
  it('shows the shared loader while the users load, and no rows', () => {
    component['isLoading_'].set(true)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('app-loader')).not.toBeNull()
    expect(host.querySelectorAll('[data-testid="user-card"]').length).toBe(0)
  })

  it('draws two users as two cards', () => {
    component['users_'].set([OWNER, STAFF])
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelectorAll('li[data-testid="user-card"]').length).toBe(2)
    expect(host.querySelector('app-loader')).toBeNull()
  })

  it('shows a compact empty state when there are no users', () => {
    component['users_'].set([])
    fixture.detectChanges()
    expect((fixture.nativeElement as HTMLElement).querySelector('app-empty-state')).not.toBeNull()
  })

  it('plan 801: the reset-link button shows on owner rows with a real email only', () => {
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelectorAll('[data-testid="admin-reset-link"]').length).toBe(2)
    component['users_'].set([{ ...OWNER, email: 'o1@staff.foodvibe.invalid' }, STAFF])
    fixture.detectChanges()
    expect(host.querySelector('[data-testid="admin-reset-link"]')).toBeNull()
  })

  it('plan 801: pressing it sends the link and shows the success toast', () => {
    component.onSendResetLink(OWNER)
    expect(admin.sendResetLink).toHaveBeenCalledOnceWith('o1')
    expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('admin_reset_link_sent')
  })

  it('plan 801: a 429 or 502 shows the failed toast', () => {
    admin.sendResetLink.and.returnValue(throwError(() => ({ status: 502 })))
    component.onSendResetLink(OWNER)
    expect(msg.onSetErrorMsg).toHaveBeenCalledWith('admin_reset_link_failed')
  })
})
