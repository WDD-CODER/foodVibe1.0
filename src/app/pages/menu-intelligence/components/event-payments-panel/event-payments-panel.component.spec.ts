import { Component, forwardRef, input, output, signal } from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import type { MenuEvent } from '@models/menu-event.model'
import { EventPaymentsPanelComponent } from './event-payments-panel.component'

@Component({
  selector: 'app-custom-select',
  standalone: true,
  template: '',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectStub), multi: true }]
})
class SelectStub {
  readonly options = input<unknown[]>([])
  readonly translateLabels = input(true)
  readonly placeholder = input('')
  readonly triggerId = input('')
  readonly disabledWhy = input<string | null>(null)
  readonly valueChange = output<string>()
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

describe('EventPaymentsPanelComponent', () => {
  let fixture: ComponentFixture<EventPaymentsPanelComponent>
  let el: HTMLElement
  let store: ReturnType<typeof signal<MenuEvent[]>>
  let update: jasmine.Spy
  let confirmAnswer: boolean
  let allowed: boolean

  const pricing = { foodCost: 0, revenue: 10000, profit: 0, profitPct: null, partial: false, computedAt: 1 }
  const base: MenuEvent = {
    _id: 'e1',
    name: 'חתונה',
    eventType: '',
    servingType: '',
    guestCount: 10,
    sections: [],
    stage: 'deposit_paid',
    pricing,
    deposit: { amount: 3000 }
  }
  const text = () => el.textContent ?? ''
  const button = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(label))

  async function setup(event: MenuEvent = base): Promise<void> {
    store.set([event])
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    allowed = true
    confirmAnswer = true
    store = signal<MenuEvent[]>([base])
    update = jasmine.createSpy('updateMenuEvent').and.resolveTo(undefined)
    await TestBed.configureTestingModule({
      imports: [EventPaymentsPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: MenuEventDataService, useValue: { allMenuEvents_: store.asReadonly(), updateMenuEvent: update } },
        { provide: PermissionService, useValue: { can: () => allowed } },
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(confirmAnswer) } },
        { provide: TranslationService, useValue: { translate: (key: string) => `T:${key}` } },
        { provide: UserMsgService, useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg']) }
      ]
    })
      .overrideComponent(EventPaymentsPanelComponent, {
        remove: { imports: [CustomSelectComponent] },
        add: { imports: [SelectStub] }
      })
      .compileComponents()
    fixture = TestBed.createComponent(EventPaymentsPanelComponent)
    fixture.componentRef.setInput('eventId', 'e1')
    el = fixture.nativeElement
  })

  it('shows the received total and the balance, with the deposit as a read-only row', async () => {
    await setup({ ...base, payments: [{ _id: 'p1', amount: 3000, paidDate: '2026-01-01' }] })
    expect(text()).toContain('₪6,000.00')
    expect(text()).toContain('₪4,000.00')
    expect(text()).toContain('payment_deposit_row')
    expect(el.querySelectorAll('.payment-row').length).toBe(2)
  })

  it('marks an overdue row and shows the overdue amount', async () => {
    await setup({ ...base, payments: [{ _id: 'p1', amount: 500, dueDate: '2020-01-01' }] })
    expect(el.querySelector('.payment-row.is-overdue')).toBeTruthy()
    expect(el.querySelectorAll('.payment-overdue').length).toBe(2)
    expect(text()).toContain('payment_not_paid_yet')
  })

  it('shows the no-price line without a saved price', async () => {
    await setup({ ...base, pricing: undefined })
    expect(text()).toContain('payment_no_price')
    expect(text()).not.toContain('payment_balance')
  })

  it('shows the empty state when there are no payments and no deposit', async () => {
    await setup({ ...base, deposit: undefined })
    expect(el.querySelector('app-empty-state')).toBeTruthy()
  })

  it('adds a row and saves it only when the amount is above 0', async () => {
    await setup()
    button('payment_add')!.click()
    fixture.detectChanges()
    const amount = el.querySelector<HTMLInputElement>('.payment-row--draft input[inputmode="decimal"]')!
    button('payment_save')!.click()
    fixture.detectChanges()
    expect(update).not.toHaveBeenCalled()
    expect(text()).toContain('why_payments_need_amount')

    amount.value = '500'
    amount.dispatchEvent(new Event('input'))
    button('payment_save')!.click()
    await fixture.whenStable()
    const sent = update.calls.mostRecent().args[0] as MenuEvent
    expect(sent.payments?.length).toBe(1)
    expect(sent.payments?.[0].amount).toBe(500)
  })

  it('marks a planned row as paid today', async () => {
    await setup({ ...base, payments: [{ _id: 'p1', amount: 500, dueDate: '2030-01-01' }] })
    button('payment_mark_paid')!.click()
    await fixture.whenStable()
    const sent = update.calls.mostRecent().args[0] as MenuEvent
    expect(sent.payments?.[0].paidDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('removes a row only after the confirmation', async () => {
    await setup({ ...base, payments: [{ _id: 'p1', amount: 500 }] })
    confirmAnswer = false
    el.querySelector<HTMLButtonElement>('.payment-remove')!.click()
    await fixture.whenStable()
    expect(update).not.toHaveBeenCalled()
    confirmAnswer = true
    el.querySelector<HTMLButtonElement>('.payment-remove')!.click()
    await fixture.whenStable()
    expect((update.calls.mostRecent().args[0] as MenuEvent).payments).toEqual([])
  })

  it('shows the toast and keeps the draft when the save fails', async () => {
    update.and.rejectWith({ status: 500 })
    await setup()
    button('payment_add')!.click()
    fixture.detectChanges()
    const amount = el.querySelector<HTMLInputElement>('.payment-row--draft input[inputmode="decimal"]')!
    amount.value = '200'
    amount.dispatchEvent(new Event('input'))
    button('payment_save')!.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(el.querySelector('.payment-row--draft')).toBeTruthy()
  })
})
