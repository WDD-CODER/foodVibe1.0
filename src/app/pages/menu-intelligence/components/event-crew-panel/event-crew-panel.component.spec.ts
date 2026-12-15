import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { FormBuilder } from '@angular/forms'
import { provideRouter } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { MenuEvent } from '@models/menu-event.model'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { createMoneyGroup } from '../../menu-money-form.util'
import { EventCrewPanelComponent } from './event-crew-panel.component'

describe('EventCrewPanelComponent (plan 878)', () => {
  it('pressing «הוספת איש צוות» adds one row', async () => {
    await TestBed.configureTestingModule({
      imports: [EventCrewPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        { provide: BusinessService, useValue: { business_: signal(null) } },
        { provide: PermissionService, useValue: { isStaff_: signal(false), can: () => true } },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        { provide: UserMsgService, useValue: {} }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(EventCrewPanelComponent)
    fixture.componentRef.setInput('moneyForm', createMoneyGroup(TestBed.inject(FormBuilder)))
    fixture.componentRef.setInput('event', { name: 'Wedding', sections: [] } as unknown as MenuEvent)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelectorAll('.crew-row').length).toBe(0)

    host.querySelector<HTMLButtonElement>('[data-testid="crew-add"]')!.click()
    fixture.detectChanges()

    expect(host.querySelectorAll('.crew-row').length).toBe(1)
    expect(host.querySelector('[data-testid="crew-name-0"]')).not.toBeNull()
  })
})

describe('EventCrewPanelComponent (plan 894)', () => {
  const TEXTS: Record<string, string> = { crew_total_line: 'מתוכנן {planned} · משובצים {assigned} · חסרים {short}' }
  const rates = [{ key: 'waiter', name: 'מלצר', rate: 50, unit: 'hour' }]
  const waiters = { roleKey: 'waiter', roleName: 'מלצר', count: 2, hours: 5, rate: 50, unit: 'hour' }

  async function setup(labourRates: unknown[], labour: unknown[] = [], crew: unknown[] = []): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [EventCrewPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        { provide: BusinessService, useValue: { business_: signal({ settings: { labourRates } }) } },
        { provide: PermissionService, useValue: { isStaff_: signal(false), can: () => true } },
        { provide: TranslationService, useValue: { translate: (key: string) => TEXTS[key] ?? key } },
        { provide: UserMsgService, useValue: {} }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(EventCrewPanelComponent)
    const form = createMoneyGroup(TestBed.inject(FormBuilder))
    form.controls.labour.setValue(labour as never)
    form.controls.crew.setValue(crew as never)
    fixture.componentRef.setInput('moneyForm', form)
    fixture.componentRef.setInput('event', { name: 'Wedding', sections: [] } as unknown as MenuEvent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }

  const q = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)

  it('with no roles set shows a hint linking to the business settings instead of the role field', async () => {
    const host = await setup([], [], [{ id: 'c1', name: 'דני', roleKey: 'old', roleName: 'טבח' }])
    const hint = q(host, 'crew-no-roles')!
    expect(hint.textContent).toContain('crew_no_roles')
    expect(hint.querySelector('a')!.getAttribute('href')).toBe('/settings?tab=business')
    expect(host.querySelector('app-custom-select')).toBeNull()
    expect(q(host, 'crew-role-0')!.textContent).toContain('טבח')
  })

  it('shows the role field and no hint when roles are set', async () => {
    const host = await setup(rates, [], [{ id: 'c1', name: 'דני' }])
    expect(q(host, 'crew-no-roles')).toBeNull()
    expect(host.querySelector('app-custom-select')).not.toBeNull()
  })

  it('shows the total line and the shortage as soon as labour lines exist', async () => {
    const host = await setup(rates, [waiters], [{ id: 'c1', name: 'דני' }])
    expect(q(host, 'crew-total')!.textContent!.trim()).toBe('מתוכנן 2 · משובצים 0 · חסרים 2')
    expect(q(host, 'crew-role-waiter')!.textContent).toContain('crew_short 2')
  })

  it('counts a named crew row with a role in the total line', async () => {
    const host = await setup(rates, [waiters], [{ id: 'c1', name: 'דני', roleKey: 'waiter', roleName: 'מלצר' }])
    expect(q(host, 'crew-total')!.textContent!.trim()).toBe('מתוכנן 2 · משובצים 1 · חסרים 1')
  })

  it('shows no shortage and no total line without labour lines', async () => {
    const host = await setup(rates, [], [{ id: 'c1', name: 'דני', roleKey: 'waiter', roleName: 'מלצר' }])
    expect(q(host, 'crew-total')).toBeNull()
    expect(host.textContent).not.toContain('crew_short')
    expect(q(host, 'crew-assigned')!.textContent).toContain('crew_assigned 1')
  })
})
