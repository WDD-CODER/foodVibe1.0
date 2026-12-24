import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import {
  RequestKindCardComponent,
  choiceNeedsOptions,
  emptyKindConfig,
  nextCustomKey
} from './request-kind-card.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import type { RequestKindConfig } from '@models/front-desk-profile.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

const q = (key: string) => ({ key, label: key, type: 'text' as const, required: false })

describe('RequestKindCardComponent (plan 553)', () => {
  let fixture: ComponentFixture<RequestKindCardComponent>
  let confirmAnswer: boolean

  function setup(config: RequestKindConfig, disabledWhy: string | null = null): void {
    confirmAnswer = true
    TestBed.configureTestingModule({
      imports: [RequestKindCardComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(confirmAnswer) } },
        {
          provide: TranslationService,
          useValue: {
            translate: (k: string | undefined) => (k === 'fd_q_options_default' ? 'האורחים יראו: {list}' : (k ?? ''))
          }
        }
      ]
    })
    fixture = TestBed.createComponent(RequestKindCardComponent)
    fixture.componentRef.setInput('kind', 'event')
    fixture.componentRef.setInput('config', config)
    fixture.componentRef.setInput('disabledWhy', disabledWhy)
    fixture.detectChanges()
  }

  const el = (): HTMLElement => fixture.nativeElement
  const cfg = (): RequestKindConfig => fixture.componentInstance.config()
  const addBtn = (): HTMLButtonElement => el().querySelector('[data-testid="add-question"]') as HTMLButtonElement

  it('numbers a new question with the lowest free custom key', () => {
    expect(nextCustomKey([])).toBe('custom_1')
    expect(nextCustomKey([q('custom_1'), q('custom_3')])).toBe('custom_2')
  })

  it('adds a question and disables the add button at 12', () => {
    setup({ ...emptyKindConfig(), enabled: true, questions: Array.from({ length: 11 }, (_, i) => q('k' + i)) })
    expect(addBtn().getAttribute('aria-disabled')).toBeNull()
    addBtn().click()
    fixture.detectChanges()
    expect(cfg().questions.length).toBe(12)
    expect(cfg().questions[11].key).toBe('custom_1')
    expect(addBtn().getAttribute('aria-disabled')).toBe('true')
    addBtn().click()
    expect(cfg().questions.length).toBe(12)
  })

  it('removes a question only after the confirm says yes', async () => {
    setup({ ...emptyKindConfig(), enabled: true, questions: [q('a'), q('b')] })
    confirmAnswer = false
    const ask = spyOn(TestBed.inject(ConfirmModalService), 'open').and.callThrough()
    ;(el().querySelector('[data-testid="remove-question"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(ask).toHaveBeenCalledOnceWith('fd_q_remove_confirm', { saveLabel: 'remove' })
    expect(cfg().questions.length).toBe(2)
    confirmAnswer = true
    ;(el().querySelector('[data-testid="remove-question"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(cfg().questions.map((x) => x.key)).toEqual(['b'])
  })

  it('an empty event-type list hints at the default words and does not block saving (plan 934)', () => {
    const eventType = { key: 'event_type', label: 'fd_q_event_type', type: 'choice' as const, required: true }
    setup({ ...emptyKindConfig(), enabled: true, questions: [{ ...eventType, options: [] }] })
    const hint = el().querySelector('[data-testid="default-options"]')
    expect(hint?.textContent).toContain('האורחים יראו: חתונה, בר/בת מצווה, ברית, מסיבה, עסקי, כנסים, פרטי')
    expect(el().querySelectorAll('.rk-options .c-chip').length).toBe(0)
    expect(choiceNeedsOptions({ ...eventType, options: [] })).toBeFalse()
    TestBed.resetTestingModule()
    setup({ ...emptyKindConfig(), enabled: true, questions: [{ ...eventType, options: ['חינה'] }] })
    expect(el().querySelector('[data-testid="default-options"]')).toBeNull()
  })

  it('collapses when off and keeps the questions', () => {
    setup({ ...emptyKindConfig(), enabled: false, questions: [q('a')] })
    expect(el().querySelector('[data-testid="question-row"]')).toBeNull()
    expect(el().querySelector('[data-testid="kind-summary"]')).not.toBeNull()
    expect(cfg().questions.length).toBe(1)
  })

  it('a card that cannot be edited: every control says why and none of them acts (plan 747)', async () => {
    setup({ ...emptyKindConfig(), enabled: true, questions: [q('a'), q('b')] }, 'owner only')
    const controls = Array.from(el().querySelectorAll<HTMLElement>('input, button'))
    expect(controls.length).toBeGreaterThan(10)
    expect(controls.every((c) => c.getAttribute('aria-disabled') === 'true')).toBeTrue()
    const before = cfg()
    ;(el().querySelector('[data-testid="kind-enabled-event"]') as HTMLInputElement).click()
    ;(el().querySelector('[data-testid="remove-question"]') as HTMLButtonElement).click()
    addBtn().click()
    await fixture.whenStable()
    expect(cfg()).toEqual(before)
    expect((el().querySelector('.rk-question input[type="text"]') as HTMLInputElement).readOnly).toBeTrue()
  })
})
