import { Component } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { LucideAngularModule, ChevronDown, ChevronUp, X } from 'lucide-angular'
import { CustomSelectComponent } from './custom-select.component'
import { TranslationService } from '@services/translation.service'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

describe('CustomSelectComponent', () => {
  let component: CustomSelectComponent
  let fixture: ComponentFixture<CustomSelectComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CustomSelectComponent, LucideAngularModule.pick({ ChevronDown, ChevronUp, X })],
      providers: [{ provide: TranslationService, useValue: { translate: (k: string) => k || '' } }]
    }).compileComponents()

    fixture = TestBed.createComponent(CustomSelectComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('options', [
      { value: 'a', label: 'Option A' },
      { value: 'b', label: 'Option B' }
    ])
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should show selected label when value is set', () => {
    component.writeValue('b')
    fixture.detectChanges()
    const label = fixture.nativeElement.querySelector('.custom-select-label')
    expect(label?.textContent?.trim()).toBe('Option B')
  })

  it('should emit valueChange when option is selected', () => {
    let emitted: string | undefined
    component.valueChange.subscribe((v: string) => {
      emitted = v
    })
    component.writeValue('')
    fixture.detectChanges()
    ;(component as unknown as { select: (v: string) => void }).select('a')
    expect(emitted).toBe('a')
  })

  it('the type-to-filter box shows the focus colour and ring while its input has focus (plan 976)', () => {
    fixture.componentRef.setInput('typeToFilter', true)
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    document.body.appendChild(host)
    const trigger = host.querySelector<HTMLElement>('.custom-select-trigger--input')!
    trigger.style.transition = 'none'
    const probe = document.createElement('div')
    host.appendChild(probe)
    probe.style.border = '1px solid var(--border-focus)'
    const focusColor = getComputedStyle(probe).borderTopColor
    probe.remove()
    trigger.querySelector<HTMLInputElement>('input')!.focus()

    expect(getComputedStyle(trigger).borderTopColor).toBe(focusColor)
    expect(getComputedStyle(trigger).boxShadow).not.toBe('none')
    host.remove()
  })

  describe('free text and its tag (plan 890)', () => {
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement
    const input = (): HTMLInputElement => root().querySelector('input.custom-select-input') as HTMLInputElement
    const tag = (): HTMLButtonElement | null => root().querySelector('[data-testid="select-free-text-tag"]')

    beforeEach(() => {
      fixture.componentRef.setInput('typeToFilter', true)
      fixture.componentRef.setInput('freeTextTag', 'tag_key')
      fixture.detectChanges()
    })

    it('shows the free text while nothing is chosen, with its tag', () => {
      fixture.componentRef.setInput('freeText', 'ספק מהחשבונית')
      fixture.detectChanges()
      expect(input().value).toBe('ספק מהחשבונית')
      expect(tag()?.textContent?.trim()).toBe('tag_key')
      component.writeValue('a')
      fixture.detectChanges()
      expect(input().value).toBe('Option A')
      expect(tag()).toBeNull()
    })

    it('pressing the tag reports the click and changes no value', () => {
      fixture.componentRef.setInput('freeText', 'ספק מהחשבונית')
      fixture.detectChanges()
      const values: string[] = []
      let clicks = 0
      component.valueChange.subscribe((v: string) => values.push(v))
      component.freeTextTagClick.subscribe(() => clicks++)
      tag()!.click()
      fixture.detectChanges()
      expect(clicks).toBe(1)
      expect(values).toEqual([])
      expect(root().querySelector('app-scrollable-dropdown')).toBeNull()
    })

    it('hides the tag while the user types', () => {
      fixture.componentRef.setInput('freeText', 'ספק מהחשבונית')
      fixture.detectChanges()
      input().value = 'op'
      input().dispatchEvent(new Event('input'))
      fixture.detectChanges()
      expect(tag()).toBeNull()
    })

    it('with no free text nothing changes', () => {
      expect(input().value).toBe('')
      expect(tag()).toBeNull()
    })
  })

  it('an option with a hint carries it in the shared tooltip; one without has none (plan 889)', () => {
    fixture.componentRef.setInput('options', [
      { value: 'a', label: 'Option A', hint: 'sold by two' },
      { value: 'b', label: 'Option B' }
    ])
    ;(component as unknown as { isOpen: { set: (v: boolean) => void } }).isOpen.set(true)
    fixture.detectChanges()
    const hints = fixture.debugElement
      .queryAll(By.directive(TooltipDirective))
      .filter((d) => (d.nativeElement as HTMLElement).classList.contains('custom-select-option'))
      .map((d) => d.injector.get(TooltipDirective).appTooltip())
    expect(hints).toEqual(['sold by two', null])
  })

  describe('add option + keyboard (add-option rule)', () => {
    let input: HTMLInputElement
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement

    function type(text: string): void {
      input.value = text
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }

    function press(key: string): KeyboardEvent {
      const e = new KeyboardEvent('keydown', { key, cancelable: true })
      input.dispatchEvent(e)
      fixture.detectChanges()
      return e
    }

    function addRowText(): string {
      return root().querySelector('.custom-select-option--add-new .add-option-row__text')?.textContent?.trim() ?? ''
    }

    function highlighted(): Element | null {
      return root().querySelector('.custom-select-option.highlighted')
    }

    beforeEach(() => {
      fixture.componentRef.setInput('options', [
        { value: 'a', label: 'Apple' },
        { value: 'b', label: 'Banana' },
        { value: '__add_new__', label: 'x' }
      ])
      fixture.componentRef.setInput('typeToFilter', true)
      fixture.componentRef.setInput('addNewValue', '__add_new__')
      fixture.componentRef.setInput('addNewLabelKey', 'add_new_category')
      fixture.componentRef.setInput('allowTypedAdd', true)
      fixture.detectChanges()
      input = root().querySelector('input.custom-select-input') as HTMLInputElement
      input.dispatchEvent(new Event('focus'))
      fixture.detectChanges()
    })

    it('has no clear button in the search variant, even with text typed (plan 896)', () => {
      type('App')
      expect(root().querySelector('app-input-clear')).toBeNull()
    })

    it('shows one add option with the generic key when nothing is typed', () => {
      expect(root().querySelectorAll('.custom-select-option--add-new').length).toBe(1)
      expect(addRowText()).toBe('add_new_category')
    })

    it('shows add "<typed>" for a new name and no add option for an exact match (rule X)', () => {
      type('Cherry')
      expect(addRowText()).toBe('add "Cherry"')
      type(' apple ')
      expect(root().querySelectorAll('.custom-select-option--add-new').length).toBe(0)
      type('apple pie')
      expect(addRowText()).toBe('add "apple pie"')
    })

    it('filters by contains, prefix matches first (rule F)', () => {
      type('an')
      const labels = Array.from(
        root().querySelectorAll('.custom-select-option:not(.custom-select-option--add-new)')
      ).map((el) => el.textContent?.trim())
      expect(labels).toEqual(['Banana'])
    })

    it('highlights the first option, stops at the ends, and points aria-activedescendant at it', () => {
      expect(highlighted()?.textContent?.trim()).toBe('Apple')
      press('ArrowUp')
      expect(highlighted()?.textContent?.trim()).toBe('Apple')
      for (let i = 0; i < 5; i++) press('ArrowDown')
      expect(highlighted()?.classList).toContain('custom-select-option--add-new')
      expect(input.getAttribute('aria-activedescendant')).toMatch(/-opt-2$/)
    })

    it('Enter on the add option emits the typed name, then the sentinel', () => {
      const chosen: string[] = []
      const values: string[] = []
      component.addNewChosen.subscribe((v: string) => chosen.push(v))
      component.valueChange.subscribe((v: string) => values.push(v))
      type('Cherry')
      press('Enter')
      expect(chosen).toEqual(['Cherry'])
      expect(values).toEqual(['__add_new__'])
    })

    it('without allowTypedAdd the add option stays generic and emits ""', () => {
      fixture.componentRef.setInput('allowTypedAdd', false)
      const chosen: string[] = []
      component.addNewChosen.subscribe((v: string) => chosen.push(v))
      type('Cherry')
      expect(addRowText()).toBe('add_new_category')
      press('Enter')
      expect(chosen).toEqual([''])
    })

    it('Escape closes the list; Tab closes without blocking the browser focus move', () => {
      press('Escape')
      expect(root().querySelector('app-scrollable-dropdown')).toBeNull()
      press('ArrowDown')
      expect(root().querySelector('app-scrollable-dropdown')).not.toBeNull()
      const tab = press('Tab')
      expect(tab.defaultPrevented).toBeFalse()
      expect(root().querySelector('app-scrollable-dropdown')).toBeNull()
    })
  })

  describe('button mode inside a page that moves focus on keys (rule K)', () => {
    @Component({
      standalone: true,
      imports: [CustomSelectComponent],
      template: '<app-custom-select [options]="opts" (keydown)="pageKeys.push($any($event).key)" />'
    })
    class PageHostComponent {
      opts = [
        { value: 'a', label: 'Option A' },
        { value: 'b', label: 'Option B' }
      ]
      pageKeys: string[] = []
    }

    it('arrows and Enter drive the list, never the page handler; Tab still reaches the page', () => {
      const host = TestBed.createComponent(PageHostComponent)
      host.detectChanges()
      const trigger = (host.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement
      const press = (key: string): void => {
        trigger.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
        host.detectChanges()
      }
      press('ArrowDown')
      press('ArrowDown')
      press('Enter')
      expect(host.componentInstance.pageKeys).toEqual([])
      press('Tab')
      expect(host.componentInstance.pageKeys).toEqual(['Tab'])
    })
  })

  describe('slow mouse click on an option (plan 459 A1)', () => {
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement
    let trigger: HTMLElement

    beforeEach(() => {
      fixture.componentRef.setInput('options', [
        { value: 'a', label: 'Apple' },
        { value: 'b', label: 'Banana' },
        { value: '__add_new__', label: 'x' }
      ])
      fixture.componentRef.setInput('addNewValue', '__add_new__')
      fixture.componentRef.setInput('allowTypedAdd', true)
      fixture.detectChanges()
      trigger = root().querySelector('button.custom-select-trigger') as HTMLElement
      trigger.click()
      fixture.detectChanges()
    })

    function option(i: number): HTMLElement {
      return root().querySelectorAll('.custom-select-option')[i] as HTMLElement
    }

    it('mousedown on an option is default-prevented so focus stays on the trigger', () => {
      const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      option(0).dispatchEvent(e)
      expect(e.defaultPrevented).toBeTrue()
    })

    it('a long press keeps the list open and the later click selects', fakeAsync(() => {
      const values: string[] = []
      component.valueChange.subscribe((v: string) => values.push(v))
      option(1).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
      tick(500)
      fixture.detectChanges()
      expect(root().querySelector('app-scrollable-dropdown')).not.toBeNull()
      option(1).click()
      fixture.detectChanges()
      expect(values).toEqual(['b'])
    }))

    it('the add option is also protected and still emits the typed name, then the sentinel', fakeAsync(() => {
      trigger.click()
      fixture.componentRef.setInput('typeToFilter', true)
      fixture.detectChanges()
      const input = root().querySelector('input.custom-select-input') as HTMLInputElement
      input.dispatchEvent(new Event('focus'))
      fixture.detectChanges()
      input.value = 'Cherry'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      const log: string[] = []
      component.addNewChosen.subscribe((v: string) => log.push('chosen:' + v))
      component.valueChange.subscribe((v: string) => log.push('value:' + v))
      const add = root().querySelector('.custom-select-option--add-new') as HTMLElement
      const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      add.dispatchEvent(e)
      expect(e.defaultPrevented).toBeTrue()
      tick(500)
      add.click()
      expect(log).toEqual(['chosen:Cherry', 'value:__add_new__'])
    }))
  })

  describe('Space in a type-to-filter box (plan 459 A3)', () => {
    it('types a space: not default-prevented and nothing is picked', () => {
      fixture.componentRef.setInput('typeToFilter', true)
      fixture.detectChanges()
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        'input.custom-select-input'
      ) as HTMLInputElement
      input.dispatchEvent(new Event('focus'))
      fixture.detectChanges()
      const values: string[] = []
      component.valueChange.subscribe((v: string) => values.push(v))
      const e = new KeyboardEvent('keydown', { key: ' ', cancelable: true, bubbles: true })
      input.dispatchEvent(e)
      fixture.detectChanges()
      expect(e.defaultPrevented).toBeFalse()
      expect(values).toEqual([])
    })
  })

  describe('focus handed back by a closing popup (plan 451 P0)', () => {
    const isOpen = (): boolean => (component as unknown as { isOpen: () => boolean }).isOpen()

    it('a type-to-filter input does not reopen its list when focus is restored to it', () => {
      fixture.componentRef.setInput('typeToFilter', true)
      fixture.detectChanges()
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        'input.custom-select-input'
      ) as HTMLInputElement
      input.setAttribute('data-restore-focus', '')
      input.dispatchEvent(new Event('focus'))
      input.removeAttribute('data-restore-focus')
      fixture.detectChanges()
      expect(isOpen()).toBeFalse()
      input.dispatchEvent(new Event('focus'))
      fixture.detectChanges()
      expect(isOpen()).toBeTrue()
    })

    it('a button trigger does not reopen its list when focus is restored to it', () => {
      const trigger = (fixture.nativeElement as HTMLElement).querySelector(
        'button.custom-select-trigger'
      ) as HTMLButtonElement
      trigger.setAttribute('data-restore-focus', '')
      trigger.dispatchEvent(new Event('focus'))
      trigger.removeAttribute('data-restore-focus')
      fixture.detectChanges()
      expect(isOpen()).toBeFalse()
    })
  })

  it('closes its list on a pointer-down outside, even when a popup stops the event (plan 804)', () => {
    const stop = (e: Event): void => e.stopPropagation()
    document.body.addEventListener('pointerdown', stop)
    ;(component as unknown as { isOpen: { set: (v: boolean) => void } }).isOpen.set(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('app-scrollable-dropdown')).not.toBeNull()
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    fixture.detectChanges()
    document.body.removeEventListener('pointerdown', stop)
    expect(fixture.nativeElement.querySelector('app-scrollable-dropdown')).toBeNull()
  })
})
