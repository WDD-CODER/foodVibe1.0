import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { Bookmark, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { EventCopyDialogComponent, type EventCopyMode } from './event-copy-dialog.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { EventTemplateDataService } from '@services/event-template-data.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { UserMsgService } from '@services/user-msg.service'
import type { EventTemplate } from '@models/event-template.model'
import type { MenuEvent } from '@models/menu-event.model'

describe('EventCopyDialogComponent (plan 832)', () => {
  let fixture: ComponentFixture<EventCopyDialogComponent>
  let el: HTMLElement
  let eventData: jasmine.SpyObj<MenuEventDataService>
  let templateData: {
    allTemplates_: ReturnType<typeof signal<EventTemplate[]>>
    loadState_: ReturnType<typeof signal<string>>
    ensureLoaded: jasmine.Spy
    retryLoad: jasmine.Spy
    addTemplate: jasmine.Spy
    deleteTemplate: jasmine.Spy
  }
  let userMsg: jasmine.SpyObj<UserMsgService>
  let confirm: jasmine.SpyObj<ConfirmModalService>
  let done: unknown[]
  let cancels: number

  const withClient = {
    _id: 'e1',
    name: 'חתונה',
    eventType: 'wedding',
    servingType: 'plated',
    guestCount: 50,
    sections: [],
    clientId: 'c1',
    clientName: 'דנה'
  } as MenuEvent
  const noClient = { ...withClient, clientId: undefined, clientName: undefined } as MenuEvent
  const template = {
    _id: 't1',
    name: 'תבנית א',
    eventType: 'wedding',
    servingType: 'plated',
    guestCount: 70,
    sections: []
  } as unknown as EventTemplate

  async function open(mode: EventCopyMode, source: MenuEvent | null): Promise<void> {
    fixture = TestBed.createComponent(EventCopyDialogComponent)
    fixture.componentRef.setInput('mode', mode)
    fixture.componentRef.setInput('source', source)
    fixture.componentInstance.done.subscribe((v) => done.push(v))
    fixture.componentInstance.cancelled.subscribe(() => cancels++)
    el = fixture.nativeElement
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const saveButton = () => el.querySelector<HTMLButtonElement>('.c-modal-actions .c-btn-primary')!
  const radios = () => Array.from(el.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
  const nameInput = () => el.querySelector<HTMLInputElement>('#event-copy-name')!

  beforeEach(async () => {
    done = []
    cancels = 0
    eventData = jasmine.createSpyObj<MenuEventDataService>('MenuEventDataService', [
      'duplicateMenuEvent',
      'addMenuEvent'
    ])
    eventData.duplicateMenuEvent.and.resolveTo({ _id: 'new1' } as MenuEvent)
    eventData.addMenuEvent.and.resolveTo({ _id: 'new2' } as MenuEvent)
    templateData = {
      allTemplates_: signal<EventTemplate[]>([template]),
      loadState_: signal('ready'),
      ensureLoaded: jasmine.createSpy('ensureLoaded').and.resolveTo(),
      retryLoad: jasmine.createSpy('retryLoad').and.resolveTo(),
      addTemplate: jasmine.createSpy('addTemplate').and.resolveTo({ _id: 'tNew' }),
      deleteTemplate: jasmine.createSpy('deleteTemplate').and.resolveTo()
    }
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    confirm = jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open'])
    confirm.open.and.resolveTo(true)
    await TestBed.configureTestingModule({
      imports: [EventCopyDialogComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Bookmark })],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MenuEventDataService, useValue: eventData },
        { provide: EventTemplateDataService, useValue: templateData },
        { provide: UserMsgService, useValue: userMsg },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: PermissionService, useValue: { isOwner_: signal(true) } }
      ]
    }).compileComponents()
  })

  it('duplicate: "same client" is the default when the source has a client', async () => {
    await open('duplicate', withClient)
    expect(radios().length).toBe(3)
    expect(radios()[0].checked).toBeTrue()
    saveButton().click()
    await fixture.whenStable()
    expect(eventData.duplicateMenuEvent).toHaveBeenCalledWith('e1', 'same', jasmine.any(String), jasmine.any(String))
    expect(done.length).toBe(1)
  })

  it('duplicate: "same client" is hidden and "none" is the default when the source has no client', async () => {
    await open('duplicate', noClient)
    expect(radios().length).toBe(2)
    expect(radios()[1].checked).toBeTrue()
    saveButton().click()
    await fixture.whenStable()
    expect(eventData.duplicateMenuEvent).toHaveBeenCalledWith('e1', null, jasmine.any(String), jasmine.any(String))
  })

  it('duplicate: the client picker shows only for "another client" and saving waits for a pick', async () => {
    await open('duplicate', withClient)
    expect(el.querySelector('app-client-picker')).toBeNull()
    radios()[1].click()
    fixture.detectChanges()
    expect(el.querySelector('app-client-picker')).not.toBeNull()
    saveButton().click()
    await fixture.whenStable()
    expect(eventData.duplicateMenuEvent).not.toHaveBeenCalled()
  })

  it('duplicate: a failed save keeps the popup open with the typed name and shows the failure toast', async () => {
    eventData.duplicateMenuEvent.and.rejectWith(new Error('x'))
    await open('duplicate', withClient)
    nameInput().value = 'שם שלי'
    nameInput().dispatchEvent(new Event('input'))
    fixture.detectChanges()
    saveButton().click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('event_copy_failed')
    expect(done.length).toBe(0)
    expect(nameInput().value).toBe('שם שלי')
    expect(saveButton().disabled).toBeFalse()
  })

  it('save_template: stores the menu and shows the saved toast', async () => {
    await open('save_template', withClient)
    expect(nameInput().value).toBe('חתונה')
    saveButton().click()
    await fixture.whenStable()
    expect(templateData.addTemplate).toHaveBeenCalledTimes(1)
    expect(templateData.addTemplate.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ name: 'חתונה', sourceEventId: 'e1' })
    )
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('event_template_saved')
    expect(done.length).toBe(1)
  })

  it('from_template: loads the templates, and a picked template creates the event', async () => {
    await open('from_template', null)
    expect(templateData.ensureLoaded).toHaveBeenCalled()
    expect(nameInput()).toBeNull()
    ;(fixture.componentInstance as unknown as { setTemplate(id: string): void }).setTemplate('t1')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(nameInput().value).toBe('תבנית א')
    saveButton().click()
    await fixture.whenStable()
    expect(eventData.addMenuEvent).toHaveBeenCalledTimes(1)
    expect(eventData.addMenuEvent.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ name: 'תבנית א', guestCount: 70, createdFromTemplateId: 't1' })
    )
    expect(done.length).toBe(1)
  })

  it('from_template: no templates shows the empty state with the hint', async () => {
    templateData.allTemplates_.set([])
    await open('from_template', null)
    expect(el.querySelector('app-empty-state')?.textContent).toContain('event_template_empty')
  })

  it('from_template: a failed load shows the retry', async () => {
    templateData.loadState_.set('failed')
    await open('from_template', null)
    el.querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    expect(templateData.retryLoad).toHaveBeenCalled()
  })

  it('from_template: delete asks first and does nothing on cancel', async () => {
    await open('from_template', null)
    ;(fixture.componentInstance as unknown as { setTemplate(id: string): void }).setTemplate('t1')
    fixture.detectChanges()
    confirm.open.and.resolveTo(false)
    el.querySelector<HTMLButtonElement>('[data-testid="template-delete"]')!.click()
    await fixture.whenStable()
    expect(confirm.open).toHaveBeenCalled()
    expect(templateData.deleteTemplate).not.toHaveBeenCalled()
    confirm.open.and.resolveTo(true)
    el.querySelector<HTMLButtonElement>('[data-testid="template-delete"]')!.click()
    await fixture.whenStable()
    expect(templateData.deleteTemplate).toHaveBeenCalledWith('t1')
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('event_template_deleted')
  })

  it('while a save runs, Save and Cancel are blocked and a second press saves nothing', async () => {
    let finish: (v: MenuEvent) => void = () => undefined
    eventData.duplicateMenuEvent.and.returnValue(new Promise<MenuEvent>((r) => (finish = r)))
    await open('duplicate', withClient)
    saveButton().click()
    fixture.detectChanges()
    const cancel = el.querySelector<HTMLButtonElement>('.c-modal-actions .c-btn-ghost')!
    expect(saveButton().getAttribute('aria-disabled')).toBe('true')
    expect(cancel.getAttribute('aria-disabled')).toBe('true')
    saveButton().click()
    expect(eventData.duplicateMenuEvent).toHaveBeenCalledTimes(1)
    finish({ _id: 'new1' } as MenuEvent)
    await fixture.whenStable()
    fixture.detectChanges()
    expect(saveButton().getAttribute('aria-disabled')).toBeNull()
  })

  it('Cancel emits cancelled', async () => {
    await open('duplicate', withClient)
    el.querySelector<HTMLButtonElement>('.c-modal-actions .c-btn-ghost')!.click()
    fixture.detectChanges()
    expect(cancels).toBe(1)
  })
})
