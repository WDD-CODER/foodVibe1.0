import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { FormBuilder } from '@angular/forms'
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
