import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Component, input, output, signal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { provideRouter } from '@angular/router'
import { stubFinePointer } from 'src/testing/fine-pointer'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { EventStageBarComponent } from './event-stage-bar.component'
import { EventPipelineService } from '@services/event-pipeline.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { ClientDataService } from '@services/client-data.service'
import { EventSnapshotService } from '../../services/event-snapshot.service'
import { EventClosingDialogComponent } from '../event-closing-dialog/event-closing-dialog.component'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import type { MenuEvent } from '@models/menu-event.model'
import type { Client } from '@models/client.model'

@Component({ selector: 'app-event-closing-dialog', standalone: true, template: '<i class="closing-stub"></i>' })
class ClosingDialogStub {
  readonly eventId = input.required<string>()
  readonly closed = output<void>()
}

describe('EventStageBarComponent', () => {
  let fixture: ComponentFixture<EventStageBarComponent>
  let el: HTMLElement
  let store: ReturnType<typeof signal<MenuEvent[]>>
  let pipeline: jasmine.SpyObj<EventPipelineService>
  let userMsg: jasmine.SpyObj<UserMsgService>
  let eventData: { allMenuEvents_: unknown; updateMenuEvent: jasmine.Spy }
  let allowed: Record<string, boolean>
  let isStaff: boolean
  let clients: Client[]
  let confirmAnswer: boolean
  let snapshots: { build: jasmine.Spy }
  let confirmOpen: jasmine.Spy
  const snapshot = { at: 9, suppliers: [], extraCosts: 0, plannedRevenue: 0, plannedProfit: 0, plannedProfitPct: 0 }

  const base: MenuEvent = {
    _id: 'e1',
    name: 'אירוע',
    eventType: '',
    servingType: '',
    guestCount: 10,
    sections: [],
    stage: 'inquiry',
    eventDate: '2026-12-01'
  }

  const stageLink = (key: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('.stage-link')).find((b) => b.textContent?.includes(`T:${key}`))!
  const pills = () => Array.from(el.querySelectorAll<HTMLButtonElement>('.stage-tab'))
  const pill = (stage: string) => pills().find((p) => p.textContent?.trim() === `T:event_stage_${stage}`)!

  async function setup(event: MenuEvent = base): Promise<void> {
    store.set([event])
    fixture.detectChanges()
    await fixture.whenStable()
  }

  beforeEach(async () => {
    stubFinePointer()
    confirmAnswer = true
    confirmOpen = jasmine.createSpy('open').and.callFake(() => Promise.resolve(confirmAnswer))
    allowed = { changeStage: true, edit: true, editMoney: true }
    isStaff = false
    clients = [
      { _id: 'c1', name: 'דנה', phone: '0521234567', phoneNormalized: '0521234567', clientType: 'private' },
      { _id: 'c2', name: 'רוני', phone: '0539999999', phoneNormalized: '0539999999', clientType: 'private' }
    ] as Client[]
    store = signal<MenuEvent[]>([base])
    snapshots = { build: jasmine.createSpy('build').and.resolveTo(snapshot) }
    pipeline = jasmine.createSpyObj<EventPipelineService>('EventPipelineService', ['changeStage', 'finish'])
    pipeline.changeStage.and.resolveTo({ ok: true, event: base })
    pipeline.finish.and.resolveTo({ ok: true, event: base })
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
    eventData = {
      allMenuEvents_: store.asReadonly(),
      updateMenuEvent: jasmine.createSpy('updateMenuEvent').and.resolveTo(base)
    }
    await TestBed.configureTestingModule({
      imports: [EventStageBarComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MenuEventDataService, useValue: eventData },
        { provide: EventPipelineService, useValue: pipeline },
        { provide: EventSnapshotService, useValue: snapshots },
        {
          provide: ClientDataService,
          useValue: { allClients_: () => clients, getClientById: (id: string) => clients.find((c) => c._id === id) }
        },
        {
          provide: PermissionService,
          useValue: { can: (action: string) => allowed[action], isOwner_: () => true, isStaff_: () => isStaff }
        },
        { provide: TranslationService, useValue: { translate: (key: string) => `T:${key}` } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } }
      ]
    })
      .overrideComponent(EventStageBarComponent, {
        remove: { imports: [EventClosingDialogComponent] },
        add: { imports: [ClosingDialogStub] }
      })
      .compileComponents()
    fixture = TestBed.createComponent(EventStageBarComponent)
    fixture.componentRef.setInput('eventId', 'e1')
    el = fixture.nativeElement
  })

  it('shows the seven stages in order plus "not closed", with the current one marked', async () => {
    await setup()
    expect(pills().length).toBe(8)
    expect(pill('inquiry').classList).toContain('active')
    expect(pill('quote_sent').classList).not.toContain('active')
  })

  it('moves the event when a stage is clicked', async () => {
    await setup()
    pill('quote_sent').click()
    expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'quote_sent' })
  })

  describe('a typed deposit (plan 938)', () => {
    const quoted: MenuEvent = { ...base, stage: 'quote_sent' }
    const typeAmount = async (value: string) => {
      fixture.componentInstance['onDepositAmountChange'](value)
      await fixture.whenStable()
    }

    it('saves 5000 and moves the event to "deposit paid"', async () => {
      await setup(quoted)
      await typeAmount('5000')
      expect(eventData.updateMenuEvent).toHaveBeenCalledWith(jasmine.objectContaining({ deposit: { amount: 5000 } }))
      expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'deposit_paid' })
      expect(eventData.updateMenuEvent).toHaveBeenCalledBefore(pipeline.changeStage)
    })

    it('with no event date saves the deposit, keeps the stage and says why', async () => {
      await setup({ ...quoted, eventDate: undefined })
      await typeAmount('5000')
      expect(eventData.updateMenuEvent).toHaveBeenCalled()
      expect(pipeline.changeStage).not.toHaveBeenCalled()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_needs_date')
    })

    const still: [string, MenuEvent, string][] = [
      ['a deposit of 0', quoted, '0'],
      ['an emptied box', { ...quoted, deposit: { amount: 100 } }, ''],
      ['an event already in "ordering"', { ...base, stage: 'ordering' }, '5000']
    ]
    for (const [title, event, value] of still) {
      it(title + ' moves nothing', async () => {
        await setup(event)
        await typeAmount(value)
        expect(eventData.updateMenuEvent).toHaveBeenCalled()
        expect(pipeline.changeStage).not.toHaveBeenCalled()
        expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
      })
    }

    it('a user who may not change the stage moves nothing', async () => {
      allowed['changeStage'] = false
      await setup(quoted)
      await typeAmount('5000')
      expect(eventData.updateMenuEvent).toHaveBeenCalled()
      expect(pipeline.changeStage).not.toHaveBeenCalled()
    })

    it('a failed save moves nothing', async () => {
      eventData.updateMenuEvent.and.rejectWith({ status: 500 })
      await setup(quoted)
      await typeAmount('5000')
      expect(pipeline.changeStage).not.toHaveBeenCalled()
    })
  })

  describe('finish from the bar (plan 493)', () => {
    const click = async () => {
      pill('finished').click()
      await fixture.whenStable()
    }

    it('lets the owner pick "finished" on a live event: the pill is not locked', async () => {
      await setup()
      expect(pill('finished').classList).not.toContain('is-locked')
      expect(pill('finished').getAttribute('aria-disabled')).toBeNull()
    })

    it('asks first, and on yes finishes with the snapshot when the event has no frozen one', async () => {
      await setup()
      await click()
      expect(confirmOpen).toHaveBeenCalledWith('stage_finish_confirm', { saveLabel: 'closing_finish' })
      expect(pipeline.finish).toHaveBeenCalledWith('e1', snapshot)
      expect(pipeline.changeStage).not.toHaveBeenCalled()
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('T:stage_changed')
      fixture.detectChanges()
      expect(el.querySelector('app-event-closing-dialog')).toBeNull()
    })

    it('sends no snapshot when the event already has a frozen one', async () => {
      await setup({ ...base, stage: 'execution', planSnapshot: { ...snapshot, frozenAt: 5 } })
      await click()
      expect(snapshots.build).not.toHaveBeenCalled()
      expect(pipeline.finish).toHaveBeenCalledWith('e1', undefined)
    })

    it('on no calls nothing', async () => {
      confirmAnswer = false
      await setup()
      await click()
      expect(pipeline.finish).not.toHaveBeenCalled()
      expect(pipeline.changeStage).not.toHaveBeenCalled()
    })

    it('staff (no editMoney) get the owner-only toast and no confirm, and the pill is locked', async () => {
      allowed['editMoney'] = false
      await setup()
      expect(pill('finished').classList).toContain('is-locked')
      expect(pill('finished').getAttribute('aria-disabled')).toBe('true')
      await click()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_finish_owner_only')
    })

    it('an event with no date before "deposit paid" gets the date toast and no confirm', async () => {
      await setup({ ...base, eventDate: undefined })
      await click()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(pipeline.finish).not.toHaveBeenCalled()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_finish_needs_date')
    })

    it('a lost deal ("not closed") gets its own toast and no confirm', async () => {
      await setup({ ...base, stage: 'not_closed' })
      await click()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_finish_from_not_closed')
    })

    it('a finished event ignores the click', async () => {
      await setup({ ...base, stage: 'finished' })
      await click()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
    })
  })

  it('refuses "deposit paid" for an event with no date, without calling the server', async () => {
    await setup({ ...base, eventDate: undefined })
    pill('deposit_paid').click()
    expect(pipeline.changeStage).not.toHaveBeenCalled()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_needs_date')
  })

  it('"not closed" opens the reason dialog and sends the reason on save', async () => {
    await setup()
    pill('not_closed').click()
    fixture.detectChanges()
    expect(el.querySelector('app-not-closed-dialog')).toBeTruthy()
    el.querySelectorAll<HTMLInputElement>('app-not-closed-dialog input[type="radio"]')[0].click()
    fixture.detectChanges()
    el.querySelector<HTMLButtonElement>('app-not-closed-dialog .c-modal-actions .c-btn-primary')!.click()
    expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'not_closed', reason: 'price', reasonText: '' })
  })

  it('"not closed" is refused from a later stage', async () => {
    await setup({ ...base, stage: 'deposit_paid' })
    pill('not_closed').click()
    expect(el.querySelector('app-not-closed-dialog')).toBeNull()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_not_closed_from')
  })

  it('is read-only for someone who may not change the stage', async () => {
    allowed['changeStage'] = false
    await setup()
    expect(pill('quote_sent').getAttribute('aria-disabled')).toBe('true')
    pill('quote_sent').click()
    expect(pipeline.changeStage).not.toHaveBeenCalled()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('T:stage_not_allowed')
  })

  it('locks the deposit fields unless the user may edit money, but keeps them visible', async () => {
    allowed['editMoney'] = false
    await setup({ ...base, deposit: { amount: 2000 } })
    stageLink('deposit_details').click()
    fixture.detectChanges()
    const amount = el.querySelector<HTMLInputElement>('#stage-deposit-amount')!
    expect(amount.getAttribute('aria-disabled')).toBe('true')
    expect(amount.readOnly).toBeTrue()
    expect(amount.value).toBe('2000')
  })

  it('plan 917: a staff user has no deposit link, chip or fields', async () => {
    allowed['editMoney'] = false
    isStaff = true
    await setup({ ...base, deposit: { amount: 15000, date: '2026-11-01' } })
    expect(stageLink('deposit_details')).toBeUndefined()
    expect(el.querySelector('.stage-link-summary')).toBeNull()
    expect(el.querySelector('#stage-deposit-amount')).toBeNull()
    expect(el.textContent).not.toContain('15,000')
    expect(el.textContent).not.toContain('2026-11-01')
  })

  it('plan 917: the owner keeps the deposit chip', async () => {
    await setup({ ...base, deposit: { amount: 15000, date: '2026-11-01' } })
    expect(stageLink('deposit_details')).toBeDefined()
    expect(el.querySelector('.stage-link-summary')?.textContent).toContain('2026-11-01')
  })

  describe('client row (plan 516)', () => {
    const chips = () => Array.from(el.querySelectorAll('.client-chip')).map((c) => c.textContent?.trim())
    const changeButton = () => el.querySelector<HTMLButtonElement>('.client-row button')

    it('shows the linked client from the client list as one name chip', async () => {
      await setup({ ...base, clientId: 'c1', clientName: 'ישן', clientPhone: '000' })
      expect(chips()).toEqual(['דנה'])
      expect(changeButton()!.textContent).toContain('T:client_change')
    })

    it('draws the current stage as a shared tab chip marked active (plan 717)', async () => {
      await setup()
      const current = pill('inquiry')
      expect(current.classList).toContain('c-chip')
      expect(current.classList).toContain('c-chip--tab')
      expect(current.classList).toContain('active')
    })

    it('gives the client chip the chip base class (plan 717)', async () => {
      await setup({ ...base, clientId: 'c1' })
      expect(el.querySelector('a.client-chip')?.classList).toContain('c-chip')
    })

    it('shows the compact empty state when the event has no client (plan 717)', async () => {
      await setup()
      expect(el.querySelector('.client-row app-empty-state')).not.toBeNull()
      expect(el.querySelector('.client-chip')).toBeNull()
    })

    it('the client chip links to the client profile (plan 551)', async () => {
      await setup({ ...base, clientId: 'c1' })
      expect(el.querySelector('a.client-chip')?.getAttribute('href')).toBe('/clients/c1')
    })

    it('a legacy event without a client id keeps a plain chip (plan 551)', async () => {
      await setup({ ...base, clientName: 'שרה' })
      expect(el.querySelector('a.client-chip')).toBeNull()
      expect(el.querySelector('span.client-chip')?.textContent?.trim()).toBe('שרה')
    })

    it('falls back to the snapshot name for an unlinked event', async () => {
      await setup({ ...base, clientName: 'שרה', clientPhone: '0501112222' })
      expect(chips()).toEqual(['שרה'])
      expect(changeButton()!.textContent).toContain('T:client_link')
    })

    it('hides the change button from staff', async () => {
      allowed['edit'] = false
      await setup({ ...base, clientId: 'c1' })
      expect(changeButton()).toBeNull()
      expect(chips().length).toBe(1)
    })

    it('saves clientId, clientName and clientPhone when a client is picked, then closes the picker', async () => {
      await setup({ ...base, clientId: 'c1' })
      changeButton()!.click()
      fixture.detectChanges()
      expect(el.querySelector('app-client-picker app-search-combobox')).toBeTruthy()
      const input = el.querySelector<HTMLInputElement>('app-search-combobox input')!
      input.value = 'רוני'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      el.querySelector<HTMLElement>('app-search-combobox [role="option"]')!.click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(eventData.updateMenuEvent).toHaveBeenCalledWith({
        ...base,
        clientId: 'c2',
        clientName: 'רוני',
        clientPhone: '0539999999'
      })
      expect(el.querySelector('app-search-combobox')).toBeNull()
    })
  })

  it('lists the stage history newest first with who and when', async () => {
    await setup({
      ...base,
      stageHistory: [
        { stage: 'inquiry', at: 1000, by: 'u1', byName: 'דן' },
        { stage: 'quote_sent', at: 2000, by: 'u1', byName: 'דן' }
      ]
    })
    stageLink('stage_history').click()
    fixture.detectChanges()
    const rows = Array.from(el.querySelectorAll('.stage-history-stage')).map((r) => r.textContent?.trim())
    expect(rows).toEqual(['T:event_stage_quote_sent', 'T:event_stage_inquiry'])
  })

  describe('deposit paid (plan 467)', () => {
    const dialog = () => el.querySelector('app-deposit-paid-dialog')
    const fill = async (date: string, amount: string): Promise<void> => {
      const d = el.querySelector<HTMLInputElement>('app-deposit-paid-dialog #deposit-paid-date')!
      d.value = date
      d.dispatchEvent(new Event('input'))
      const a = el.querySelector<HTMLInputElement>('app-deposit-paid-dialog #deposit-paid-amount')!
      a.value = amount
      a.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const save = () => el.querySelector<HTMLButtonElement>('app-deposit-paid-dialog .c-modal-actions .c-btn-primary')!

    let order: string[]

    beforeEach(() => {
      order = []
      eventData.updateMenuEvent.and.callFake(async () => {
        order.push('deposit')
        return base
      })
      pipeline.changeStage.and.callFake(async (_id, change) => {
        order.push('stage')
        store.update((list) => list.map((e) => ({ ...e, stage: change.stage })))
        return { ok: true, event: base }
      })
    })

    it('asks the owner for the payment and moves nothing until it is saved', async () => {
      await setup({ ...base, stage: 'quote_sent' })
      pill('deposit_paid').click()
      fixture.detectChanges()
      await fixture.whenStable()
      expect(dialog()).toBeTruthy()
      expect(pipeline.changeStage).not.toHaveBeenCalled()
      expect(eventData.updateMenuEvent).not.toHaveBeenCalled()
    })

    it('saves the stage move first and then the deposit', async () => {
      await setup({ ...base, stage: 'quote_sent' })
      pill('deposit_paid').click()
      fixture.detectChanges()
      await fixture.whenStable()
      await fill('05012027', '500')
      save().click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'deposit_paid' })
      expect(eventData.updateMenuEvent).toHaveBeenCalledTimes(1)
      const sent = eventData.updateMenuEvent.calls.mostRecent().args[0] as MenuEvent
      expect(sent.deposit).toEqual({ date: '2027-01-05', amount: 500 })
      expect(sent.stage).toBe('deposit_paid')
      expect(order).toEqual(['stage', 'deposit'])
      expect(dialog()).toBeNull()
    })

    it('keeps the amount already on the event when only the date is new', async () => {
      await setup({ ...base, stage: 'quote_sent', deposit: { amount: 100, date: '2026-01-01' } })
      pill('deposit_paid').click()
      fixture.detectChanges()
      await fixture.whenStable()
      await fill('05012027', '300')
      save().click()
      await fixture.whenStable()
      const sent = eventData.updateMenuEvent.calls.mostRecent().args[0] as MenuEvent
      expect(sent.deposit).toEqual({ date: '2027-01-05', amount: 300 })
    })

    it('saves no deposit when the stage move fails', async () => {
      pipeline.changeStage.and.resolveTo({ ok: false } as never)
      await setup({ ...base, stage: 'quote_sent' })
      pill('deposit_paid').click()
      fixture.detectChanges()
      await fixture.whenStable()
      await fill('05012027', '500')
      save().click()
      await fixture.whenStable()
      expect(pipeline.changeStage).toHaveBeenCalled()
      expect(eventData.updateMenuEvent).not.toHaveBeenCalled()
    })

    it('moves nothing when the owner cancels', async () => {
      await setup({ ...base, stage: 'quote_sent' })
      pill('deposit_paid').click()
      fixture.detectChanges()
      await fixture.whenStable()
      el.querySelector<HTMLButtonElement>('app-deposit-paid-dialog .c-btn-ghost')!.click()
      fixture.detectChanges()
      expect(dialog()).toBeNull()
      expect(pipeline.changeStage).not.toHaveBeenCalled()
      expect(eventData.updateMenuEvent).not.toHaveBeenCalled()
    })

    it('lets staff (no money edit) move straight through with no dialog', async () => {
      allowed['editMoney'] = false
      await setup({ ...base, stage: 'quote_sent' })
      pill('deposit_paid').click()
      fixture.detectChanges()
      expect(dialog()).toBeNull()
      expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'deposit_paid' })
      expect(eventData.updateMenuEvent).not.toHaveBeenCalled()
    })
  })

  describe('scroll rail (plan 467)', () => {
    it('puts the stage pills in the shared scroll rail', async () => {
      await setup()
      expect(el.querySelectorAll('app-scroll-rail .stage-tab').length).toBe(8)
      expect(el.querySelectorAll('app-scroll-rail .c-chip--red').length).toBe(1)
    })

    it('brings the current stage into view when the screen opens', async () => {
      const spy = spyOn(Element.prototype, 'scrollIntoView')
      await setup({ ...base, stage: 'ordering' })
      await fixture.whenStable()
      const current = el.querySelector('.stage-tab.active')!
      expect(spy.calls.all().some((c) => c.object === current)).toBeTrue()
    })
  })

  describe('closing (plan 446)', () => {
    const closingLink = () =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('.stage-link')).find((b) =>
        b.textContent?.includes('T:event_closing_open')
      )

    it('attaches the planning snapshot when entering "ordering"', async () => {
      await setup({ ...base, stage: 'deposit_paid' })
      pill('ordering').click()
      await fixture.whenStable()
      expect(snapshots.build).toHaveBeenCalled()
      expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'ordering', planSnapshot: snapshot })
    })

    it('attaches nothing for a stage that keeps no snapshot', async () => {
      await setup()
      pill('quote_sent').click()
      expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'quote_sent' })
    })

    it('does not rebuild a frozen snapshot', async () => {
      await setup({ ...base, stage: 'execution', planSnapshot: { ...snapshot, frozenAt: 5 } })
      pill('ordering').click()
      expect(snapshots.build).not.toHaveBeenCalled()
      expect(pipeline.changeStage).toHaveBeenCalledWith('e1', { stage: 'ordering' })
    })

    it('opens the closing dialog by itself after entering "post_production"', async () => {
      await setup({ ...base, stage: 'execution' })
      pill('post_production').click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(el.querySelector('app-event-closing-dialog')).toBeTruthy()
    })

    it('shows «סגירת אירוע» from "execution" on, not before', async () => {
      await setup({ ...base, stage: 'ordering' })
      expect(closingLink()).toBeUndefined()
      store.set([{ ...base, stage: 'execution' }])
      fixture.detectChanges()
      expect(closingLink()).toBeTruthy()
      closingLink()!.click()
      fixture.detectChanges()
      expect(el.querySelector('app-event-closing-dialog')).toBeTruthy()
    })

    it('marks "finished" as the current stage once the event is finished', async () => {
      await setup({ ...base, stage: 'finished' })
      expect(pill('finished').classList).toContain('active')
      expect(closingLink()).toBeTruthy()
    })
  })
})
