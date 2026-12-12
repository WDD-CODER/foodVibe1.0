import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import type { EventTimelineStep } from '@models/menu-event.model'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { TimeFieldComponent } from 'src/app/shared/time-field/time-field.component'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { EventTimelinePanelComponent } from './event-timeline-panel.component'

const step = (_id: string, key: EventTimelineStep['key'], time: string): EventTimelineStep => ({ _id, key, time })

describe('EventTimelinePanelComponent (plan 894)', () => {
  let fixture: ComponentFixture<EventTimelinePanelComponent>
  let emitted: EventTimelineStep[][]

  async function setup(steps: EventTimelineStep[]): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [EventTimelinePanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        { provide: ConfirmModalService, useValue: {} },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(EventTimelinePanelComponent)
    fixture.componentRef.setInput('steps', steps)
    emitted = []
    // Like the editor: the emitted list comes back as the input.
    fixture.componentInstance.stepsChange.subscribe((next) => {
      emitted.push(next)
      fixture.componentRef.setInput('steps', next)
    })
    fixture.detectChanges()
    toggle()
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement
  const fields = (): TimeFieldComponent[] =>
    fixture.debugElement.queryAll(By.directive(TimeFieldComponent)).map((d) => d.componentInstance)
  const times = (): string[] => fields().map((f) => f.value())

  function toggle(): void {
    host().querySelector<HTMLButtonElement>('.timeline-toggle')!.click()
    fixture.detectChanges()
  }

  function typeTime(index: number, time: string): void {
    fields()[index].committed.emit(time)
    fixture.detectChanges()
  }

  function addStep(): void {
    host().querySelector<HTMLButtonElement>('.c-chip-group button')!.click()
    fixture.detectChanges()
  }

  const day = (): EventTimelineStep[] => [
    step('a', 'arrival', '17:00'),
    step('b', 'setup', '18:00'),
    step('c', 'serving', '19:00')
  ]

  it('keeps the rows in place while a time that sorts earlier is typed, and sorts them on close', async () => {
    await setup(day())
    typeTime(2, '16:00')
    expect(times()).toEqual(['17:00', '18:00', '16:00'])
    expect(emitted.at(-1)!.map((s) => s.time)).toEqual(['16:00', '17:00', '18:00'])

    toggle()
    toggle()
    expect(times()).toEqual(['16:00', '17:00', '18:00'])
  })

  it('gives a new step a time one hour after the latest step', async () => {
    await setup(day())
    addStep()
    expect(times()).toEqual(['17:00', '18:00', '19:00', '20:00'])
  })

  it('does not pass 23:59 for a new step', async () => {
    await setup([step('a', 'serving', '23:30')])
    addStep()
    expect(times()).toEqual(['23:30', '23:59'])
  })

  it('gives the first step 12:00', async () => {
    await setup([])
    addStep()
    expect(times()).toEqual(['12:00'])
  })

  it('names each time field by its own step kind', async () => {
    await setup(day())
    const labels = Array.from(host().querySelectorAll('input.time-field-text')).map((i) => i.getAttribute('aria-label'))
    expect(labels).toEqual(['timeline_step_arrival', 'timeline_step_setup', 'timeline_step_serving'])
  })
})
