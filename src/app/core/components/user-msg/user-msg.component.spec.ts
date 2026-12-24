import { ComponentFixture, TestBed } from '@angular/core/testing'
import { UserMsg } from './user-msg.component'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { signal } from '@angular/core'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

describe('UserMsg', () => {
  let fixture: ComponentFixture<UserMsg>
  let mockUserMsgService: jasmine.SpyObj<UserMsgService>

  // Signal to simulate service state
  const msgSignal = signal<{ txt: string; type: string; undo?: () => void } | null>(null)

  beforeEach(async () => {
    mockUserMsgService = jasmine.createSpyObj('UserMsgService', ['CloseMsg'])
    // Cast to any to override the readonly property for testing
    ;(mockUserMsgService as any).msg_ = msgSignal

    await TestBed.configureTestingModule({
      imports: [UserMsg, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: UserMsgService, useValue: mockUserMsgService },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(UserMsg)
    fixture.detectChanges()
  })

  afterEach(() => {
    msgSignal.set(null)
  })

  it('should not render anything when msg_ is null', () => {
    msgSignal.set(null)
    fixture.detectChanges()
    const container = fixture.debugElement.query(By.css('.user-msg'))
    expect(container).toBeNull()
  })

  it('should render message text and apply correct class when msg_ exists', () => {
    const testMsg = { txt: 'Operation Successful', type: 'success' }
    msgSignal.set(testMsg)
    fixture.detectChanges()

    const container = fixture.debugElement.query(By.css('.user-msg'))
    const textElement = fixture.debugElement.query(By.css('p'))

    expect(container).toBeTruthy()
    expect(container.nativeElement.classList).toContain('success')
    expect(textElement.nativeElement.textContent).toContain('Operation Successful')
  })

  it('should apply "error" class for error type messages', () => {
    msgSignal.set({ txt: 'Error occurred', type: 'error' })
    fixture.detectChanges()

    const container = fixture.debugElement.query(By.css('.user-msg'))
    expect(container.nativeElement.classList).toContain('error')
  })

  it('should call CloseMsg on service when clicked', () => {
    msgSignal.set({ txt: 'Click me', type: 'success' })
    fixture.detectChanges()

    const container = fixture.debugElement.query(By.css('.user-msg'))
    container.triggerEventHandler('click', new MouseEvent('click'))

    expect(mockUserMsgService.CloseMsg).toHaveBeenCalled()
  })

  it('should verify signal reactivity in the template', () => {
    // Initial state: hidden
    expect(fixture.debugElement.query(By.css('.user-msg'))).toBeNull()

    // Update signal
    msgSignal.set({ txt: 'Reactive Update', type: 'success' })
    fixture.detectChanges()

    // Now visible
    expect(fixture.debugElement.query(By.css('.user-msg'))).toBeTruthy()
    expect(fixture.debugElement.query(By.css('p')).nativeElement.textContent).toContain('Reactive Update')
  })

  it('takes the box out of the DOM when the message becomes null (plan 1003)', () => {
    msgSignal.set({ txt: 'Saved', type: 'success' })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.user-msg')).not.toBeNull()

    msgSignal.set(null)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.user-msg')).toBeNull()
  })

  describe('the undo button (plan 785)', () => {
    const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('.undo-btn')

    it('shows the undo icon beside its text', () => {
      msgSignal.set({ txt: 'removed', type: 'success', undo: () => {} })
      fixture.detectChanges()

      expect(button().querySelector('lucide-icon[name="undo-2"] svg')).not.toBeNull()
      expect(button().textContent!.trim()).not.toBe('')
    })

    for (const type of ['success', 'error', 'warning', 'info']) {
      it(`wears the ${type} toast's own text colour on no background`, () => {
        msgSignal.set({ txt: 'removed', type, undo: () => {} })
        fixture.detectChanges()

        const toast: HTMLElement = fixture.nativeElement.querySelector('.user-msg')
        const style = getComputedStyle(button())
        expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
        expect(style.color).toBe(getComputedStyle(toast).color)
        expect(style.borderTopColor).toBe(style.color)
      })
    }
  })

  describe('the info and error looks (plan 986)', () => {
    const show = (type: string): HTMLElement => {
      const host: HTMLElement = fixture.nativeElement
      const tokens: Record<string, string> = {
        '--color-danger': 'rgb(220, 38, 38)',
        '--color-info': 'rgb(14, 165, 233)',
        '--bg-glass-strong': 'rgb(255, 255, 255)',
        '--color-text-main': 'rgb(11, 31, 29)',
        '--space-4': '16px'
      }
      for (const [name, value] of Object.entries(tokens)) host.style.setProperty(name, value)
      msgSignal.set({ txt: 'x', type })
      fixture.detectChanges()
      return host.querySelector('.user-msg') as HTMLElement
    }

    it('draws an info message as a light notice with an info edge', () => {
      const box = show('info')
      const style = getComputedStyle(box)
      expect(box.classList).toContain('info')
      expect(style.backgroundColor).toBe('rgb(255, 255, 255)')
      expect(style.color).toBe('rgb(11, 31, 29)')
      expect(style.borderTopColor).toBe('rgb(14, 165, 233)')
    })

    it('keeps an error message red', () => {
      expect(getComputedStyle(show('error')).backgroundColor).toBe('rgb(220, 38, 38)')
    })

    for (const type of ['info', 'error']) {
      it(`keeps the ${type} box in its place`, () => {
        const style = getComputedStyle(show(type))
        expect(style.position).toBe('fixed')
        expect(style.insetBlockStart).toBe('16px')
      })
    }
  })

  it('renders the text, the error class and one undo button for an error that can be undone', () => {
    msgSignal.set({ txt: 'x', type: 'error', undo: jasmine.createSpy('undo') })
    fixture.detectChanges()

    const toast: HTMLElement = fixture.nativeElement.querySelector('.user-msg')
    expect(toast.classList).toContain('error')
    expect(toast.querySelector('p')!.textContent).toContain('x')
    expect(toast.querySelectorAll('.undo-btn').length).toBe(1)
  })

  it('wraps a 200-character unbroken message inside the toast', () => {
    msgSignal.set({ txt: 'א'.repeat(200), type: 'success' })
    fixture.detectChanges()

    const el: HTMLElement = fixture.debugElement.query(By.css('.user-msg')).nativeElement
    expect(getComputedStyle(el).overflowWrap).toBe('anywhere')
    expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
  })
})
