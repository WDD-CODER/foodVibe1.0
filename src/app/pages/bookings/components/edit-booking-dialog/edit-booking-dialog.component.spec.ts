import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { EditBookingDialogComponent } from './edit-booking-dialog.component'
import { BookingDataService } from '@services/booking-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Booking } from '@models/booking.model'

const BOOKING = { _id: 'bk1', date: '2026-12-15', time: '20:00', partySize: 4 } as unknown as Booking

describe('EditBookingDialogComponent (plan 954)', () => {
  let fixture: ComponentFixture<EditBookingDialogComponent>
  let setWhen: jasmine.Spy
  let closed: jasmine.Spy
  const el = (): HTMLElement => fixture.nativeElement
  const byId = (id: string): HTMLElement | null => el().querySelector(`[data-testid="${id}"]`)
  const save = (): HTMLButtonElement => byId('eb-save') as HTMLButtonElement
  const counter = (): CounterComponent =>
    fixture.debugElement.query(By.directive(CounterComponent)).componentInstance as CounterComponent
  const settle = (): void => {
    tick()
    fixture.detectChanges()
    tick()
    fixture.detectChanges()
  }
  const setParty = (n: number): void => {
    counter().valueChange.emit(n)
    fixture.detectChanges()
  }

  function setup(): void {
    setWhen = jasmine.createSpy('setWhen').and.resolveTo({ ok: true, booking: BOOKING })
    closed = jasmine.createSpy('closed')
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    TestBed.configureTestingModule({
      imports: [EditBookingDialogComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: BookingDataService, useValue: { setWhen } },
        { provide: TranslationService, useValue: translation },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
        }
      ]
    })
    fixture = TestBed.createComponent(EditBookingDialogComponent)
    fixture.componentRef.setInput('booking', BOOKING)
    fixture.componentInstance.closed.subscribe(closed)
    fixture.detectChanges()
    settle()
  }

  it('opens on the date, time and diners of the booking and cannot save with nothing changed', fakeAsync(() => {
    setup()
    expect((el().querySelector('#eb-time') as HTMLInputElement).value).toBe('20:00')
    expect(counter().value()).toBe(4)
    expect(save().getAttribute('aria-disabled')).toBe('true')
    save().click()
    settle()
    expect(setWhen).not.toHaveBeenCalled()
    flush()
  }))

  it('a new number of diners enables save and sends only that field', fakeAsync(() => {
    setup()
    setParty(5)
    expect(save().getAttribute('aria-disabled')).not.toBe('true')
    save().click()
    settle()
    expect(setWhen).toHaveBeenCalledOnceWith('bk1', { partySize: 5 })
    expect(closed).toHaveBeenCalled()
    flush()
  }))

  it('a NO_TABLE answer shows nb_no_table and keeps the dialog open', fakeAsync(() => {
    setup()
    setWhen.and.resolveTo({ ok: false, code: 'NO_TABLE' })
    setParty(5)
    save().click()
    settle()
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('nb_no_table')
    expect(closed).not.toHaveBeenCalled()
    flush()
  }))
})
