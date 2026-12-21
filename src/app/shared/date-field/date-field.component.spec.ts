import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslationService } from '@services/translation.service'
import { DateFieldComponent } from './date-field.component'

@Component({
  standalone: true,
  imports: [DateFieldComponent],
  template: `<app-date-field
    inputId="d"
    [(value)]="iso_"
    [(invalid)]="bad_"
    [disabled]="disabled_()"
    [variant]="variant_()"
    (committed)="commits_.push($event)"
  />`
})
class HostComponent {
  readonly iso_ = signal('')
  readonly bad_ = signal(false)
  readonly disabled_ = signal(false)
  readonly variant_ = signal<'filled' | 'outline'>('filled')
  readonly commits_: string[] = []
}

describe('DateFieldComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent
  let el: HTMLElement

  const text = () => el.querySelector<HTMLInputElement>('.date-field-text')!
  const picker = () => el.querySelector<HTMLInputElement>('.date-field-picker')!
  const type = (value: string) => {
    text().value = value
    text().dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  const create = async (coarse: boolean, hover = !coarse) => {
    const fake = (query: string) =>
      ({
        matches: (coarse && query.includes('coarse')) || (hover && query.includes('hover: hover')),
        media: query
      }) as MediaQueryList
    if (jasmine.isSpy(window.matchMedia)) (window.matchMedia as jasmine.Spy).and.callFake(fake)
    else spyOn(window, 'matchMedia').and.callFake(fake)
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: TranslationService, useValue: { translate: (key: string) => `T:${key}` } }]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    el = fixture.nativeElement
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await create(false)
  })

  it('adds the outline class only when the variant is outline', () => {
    expect(text().classList.contains('c-input--outline')).toBeFalse()
    host.variant_.set('outline')
    fixture.detectChanges()
    expect(text().classList.contains('c-input--outline')).toBeTrue()
  })

  it('keeps the hidden picker as tall as the field, out of pointer and Tab reach, inside a .c-input-stack', () => {
    const wrap = document.createElement('div')
    wrap.className = 'c-input-stack'
    document.body.appendChild(wrap)
    wrap.appendChild(el)
    expect(picker().offsetHeight).toBe(text().offsetHeight)
    expect(picker().offsetHeight).toBeGreaterThanOrEqual(24)
    expect(getComputedStyle(picker()).pointerEvents).toBe('none')
    expect(picker().tabIndex).toBe(-1)
    wrap.remove()
  })

  it('shows typed digits as day/month/year and emits the ISO date', () => {
    type('25122026')
    expect(text().value).toBe('25/12/2026')
    expect(host.iso_()).toBe('2026-12-25')
    expect(host.bad_()).toBeFalse()
    expect(el.querySelector('.c-field-error')).toBeNull()
  })

  it('emits nothing while the date is incomplete, without an error', () => {
    type('2512')
    expect(text().value).toBe('25/12')
    expect(host.iso_()).toBe('')
    expect(host.bad_()).toBeFalse()
  })

  it('flags a half-typed date once the user leaves the field', () => {
    type('251226')
    expect(text().value).toBe('25/12/26')
    expect(host.bad_()).toBeFalse()
    text().dispatchEvent(new Event('change'))
    fixture.detectChanges()
    expect(host.iso_()).toBe('')
    expect(host.bad_()).toBeTrue()
    expect(el.querySelector('.c-field-error')?.textContent).toContain('T:date_invalid')
  })

  it('flags an impossible date and emits nothing', () => {
    type('31022026')
    expect(text().value).toBe('31/02/2026')
    expect(host.iso_()).toBe('')
    expect(host.bad_()).toBeTrue()
    expect(el.querySelector('.c-field-error')?.textContent).toContain('T:date_invalid')
    expect(text().classList).toContain('c-input--invalid')
  })

  it('clears the value and the error when the text is edited back to a partial date', () => {
    type('25122026')
    type('2512202')
    expect(host.iso_()).toBe('')
    expect(host.bad_()).toBeFalse()
  })

  it('writes an outside value into the text', async () => {
    host.iso_.set('2027-01-09')
    fixture.detectChanges()
    await fixture.whenStable()
    expect(text().value).toBe('09/01/2027')
  })

  it('fills the same field from the calendar picker', () => {
    picker().value = '2026-03-04'
    picker().dispatchEvent(new Event('change'))
    fixture.detectChanges()
    expect(host.iso_()).toBe('2026-03-04')
    expect(text().value).toBe('04/03/2026')
  })

  it('has no calendar button', () => {
    expect(el.querySelector('.date-field-btn')).toBeNull()
    expect(el.querySelector('button')).toBeNull()
  })

  it('opens the browser picker when the field is clicked on a fine pointer', () => {
    const spy = spyOn(picker(), 'showPicker' as never)
    text().click()
    expect(spy).toHaveBeenCalled()
    expect(text().readOnly).toBeFalse()
  })

  it('opens nothing when a disabled field is clicked', () => {
    host.disabled_.set(true)
    fixture.detectChanges()
    const spy = spyOn(picker(), 'showPicker' as never)
    text().click()
    expect(spy).not.toHaveBeenCalled()
  })

  const wrapper = () => el.querySelector<HTMLElement>('.date-field')!

  it('opens the picker once for a press on the field beside the text', () => {
    const spy = spyOn(picker(), 'showPicker' as never)
    wrapper().click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('opens the picker once for a press on the text', () => {
    const spy = spyOn(picker(), 'showPicker' as never)
    text().click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('opens the picker once when the field sits inside a <label>', () => {
    const label = document.createElement('label')
    document.body.appendChild(label)
    label.appendChild(el)
    const spy = spyOn(picker(), 'showPicker' as never)
    wrapper().click()
    expect(spy).toHaveBeenCalledTimes(1)
    label.remove()
  })

  it('opens nothing when a field blocked with a reason is pressed', async () => {
    const blocked = TestBed.createComponent(DateFieldComponent)
    blocked.componentRef.setInput('disabledWhy', 'not yours')
    blocked.detectChanges()
    const root: HTMLElement = blocked.nativeElement
    const spy = spyOn(root.querySelector<HTMLInputElement>('.date-field-picker')!, 'showPicker' as never)
    root.querySelector<HTMLElement>('.date-field')!.click()
    root.querySelector<HTMLInputElement>('.date-field-text')!.click()
    expect(spy).not.toHaveBeenCalled()
  })

  it('commits only when the user finishes, not on every key', () => {
    type('2512')
    text().dispatchEvent(new Event('change'))
    type('25122026')
    expect(host.commits_).toEqual([])
    text().dispatchEvent(new Event('change'))
    type('')
    text().dispatchEvent(new Event('change'))
    picker().value = '2026-03-04'
    picker().dispatchEvent(new Event('change'))
    expect(host.commits_).toEqual(['2026-12-25', '', '2026-03-04'])
  })

  it('disables the text and the native picker', () => {
    host.disabled_.set(true)
    fixture.detectChanges()
    expect(text().disabled).toBeTrue()
    expect(picker().disabled).toBeTrue()
  })

  describe('on a coarse pointer (phone)', () => {
    beforeEach(() => {
      TestBed.resetTestingModule()
    })

    beforeEach(async () => {
      await create(true)
    })

    it('stretches the native date input over the field and makes the text display-only', () => {
      expect(picker().classList).toContain('date-field-picker--touch')
      expect(picker().tabIndex).not.toBe(-1)
      expect(picker().id).toBe('d')
      expect(text().readOnly).toBeTrue()
      expect(text().getAttribute('inputmode')).toBeNull()
      expect(text().id).toBe('')
    })

    it('does not call showPicker on a tap: the tap reaches the native input itself', () => {
      const spy = spyOn(picker(), 'showPicker' as never)
      text().click()
      picker().click()
      expect(spy).not.toHaveBeenCalled()
    })

    it('opens the picker once for a press on the native input of a touch screen with a mouse', async () => {
      TestBed.resetTestingModule()
      await create(true, true)
      const spy = spyOn(picker(), 'showPicker' as never)
      picker().click()
      expect(spy).toHaveBeenCalledTimes(1)
    })

    it('stretches the calendar indicator over the whole native input', () => {
      // In the full suite another spec can leave a cross-origin sheet (a web font) in the document:
      // reading its rules throws a SecurityError, so such sheets are skipped
      const rulesOf = (sheet: CSSStyleSheet): CSSRule[] => {
        try {
          return Array.from(sheet.cssRules)
        } catch {
          return []
        }
      }
      const rules = Array.from(document.styleSheets).flatMap(rulesOf)
      const rule = rules.find(
        (r): r is CSSStyleRule =>
          r instanceof CSSStyleRule &&
          r.selectorText.includes('date-field-picker--touch') &&
          r.selectorText.includes('::-webkit-calendar-picker-indicator')
      )
      expect(rule).toBeDefined()
      expect(rule!.style.position).toBe('absolute')
      expect(rule!.style.inlineSize).toBe('100%')
      expect(rule!.style.blockSize).toBe('100%')
    })

    it('sets the value, the dd/mm/yyyy text and commits when a day is picked', () => {
      picker().value = '2026-03-04'
      picker().dispatchEvent(new Event('change'))
      fixture.detectChanges()
      expect(host.iso_()).toBe('2026-03-04')
      expect(text().value).toBe('04/03/2026')
      expect(host.commits_).toEqual(['2026-03-04'])
    })

    it('opens nothing when disabled', () => {
      host.disabled_.set(true)
      fixture.detectChanges()
      expect(picker().disabled).toBeTrue()
    })
  })
})
