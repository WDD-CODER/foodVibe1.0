import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ModalShellComponent, ModalShellSize } from './modal-shell.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { ScrollableDropdownComponent } from '../scrollable-dropdown/scrollable-dropdown.component'
import { ChevronDown, ChevronUp, LucideAngularModule } from 'lucide-angular'

@Component({
  standalone: true,
  imports: [ModalShellComponent],
  template: `
    <button id="opener" type="button">opener</button>
    <input id="next" type="text" />
    @if (open_()) {
      <app-modal-shell
        [size]="size_()"
        [titleKey]="'cancel'"
        [dismissible]="dismissible_()"
        [hasChanges]="hasChanges_()"
        [saveAndClose]="saveAndClose_()"
        [zIndex]="zIndex_()"
        [topLayer]="topLayer_()"
        (dismissed)="onDismissed()"
      >
        @switch (content_()) {
          @case ('body') {
            <div class="c-modal-body" id="tall-body">
              @for (n of lines; track n) {
                <p>line {{ n }}</p>
              }
            </div>
            <div class="c-modal-actions" id="tall-actions"><button type="button">save</button></div>
          }
          @case ('plain') {
            <div id="tall-plain">
              @for (n of lines; track n) {
                <p>line {{ n }}</p>
              }
            </div>
          }
          @default {
            <input id="first" type="text" />
            <button id="last" type="button">ok</button>
          }
        }
      </app-modal-shell>
    }
    @if (secondOpen_()) {
      <app-modal-shell (dismissed)="onSecondDismissed()">
        <p>second</p>
      </app-modal-shell>
    }
  `
})
class HostComponent {
  readonly lines = Array.from({ length: 60 }, (_, i) => i + 1)
  readonly content_ = signal<'default' | 'body' | 'plain'>('default')
  readonly open_ = signal(true)
  readonly secondOpen_ = signal(false)
  readonly size_ = signal<ModalShellSize>('sm')
  readonly dismissible_ = signal(true)
  readonly hasChanges_ = signal(false)
  readonly saveAndClose_ = signal<(() => Promise<boolean>) | null>(null)
  readonly zIndex_ = signal<number | string | null>(null)
  readonly topLayer_ = signal(false)
  readonly dismissed_ = signal(0)
  readonly secondDismissed_ = signal(0)

  onDismissed(): void {
    this.dismissed_.update((n) => n + 1)
  }

  onSecondDismissed(): void {
    this.secondDismissed_.update((n) => n + 1)
  }
}

function pressEscape(): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.dispatchEvent(event)
  return event
}

describe('ModalShellComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent

  const query = <T extends HTMLElement>(selector: string): T | null =>
    fixture.nativeElement.querySelector(selector) as T | null

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
  })

  afterEach(() => {
    host.open_.set(false)
    host.secondOpen_.set(false)
    fixture.detectChanges()
    fixture.nativeElement.remove()
  })

  it('renders the engine overlay and a labelled dialog card', () => {
    const card = query('.c-modal-overlay > .c-modal-card')
    expect(card).not.toBeNull()
    expect(card!.getAttribute('role')).toBe('dialog')
    expect(card!.getAttribute('aria-modal')).toBe('true')
    const heading = query('.c-modal-card h3')
    expect(heading).not.toBeNull()
    expect(card!.getAttribute('aria-labelledby')).toBe(heading!.id)
  })

  it('applies the size class', () => {
    expect(query('.c-modal-card')!.classList.contains('c-modal-card--md')).toBeFalse()
    host.size_.set('md')
    fixture.detectChanges()
    expect(query('.c-modal-card')!.classList.contains('c-modal-card--md')).toBeTrue()
    host.size_.set('fluid')
    fixture.detectChanges()
    expect(query('.c-modal-card')!.classList.contains('c-modal-card--fluid')).toBeTrue()
  })

  it('is never a bottom sheet (plan 720): no sheet classes, the overlay centres the card', () => {
    expect(query('.c-modal-overlay')!.classList.contains('m-sheet')).toBeFalse()
    expect(query('.c-modal-card')!.classList.contains('m-sheet-card')).toBeFalse()
    expect(getComputedStyle(query('.c-modal-overlay')!).alignItems).toBe('center')
  })

  describe('a tall popup fits the window (plan 720)', () => {
    const show = async (content: 'body' | 'plain') => {
      host.size_.set('md')
      host.content_.set(content)
      fixture.detectChanges()
      await fixture.whenStable()
    }

    /* Plan 807 decides how a tall popup scrolls: the card never scrolls, the body (app-scroll-area) does. */
    const expectFitsAndBodyScrolls = () => {
      const cardEl = query('.c-modal-card')!
      const card = cardEl.getBoundingClientRect()
      expect(card.top).toBeGreaterThanOrEqual(0)
      expect(card.bottom).toBeLessThanOrEqual(window.innerHeight)
      expect(query('.c-modal-card h3')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(0)
      expect(cardEl.scrollHeight).toBeLessThanOrEqual(cardEl.clientHeight)
      const scroller = query('.modal-shell-body .c-scroll-area')!
      expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
    }

    it('keeps the heading in view and scrolls the body with the app arrows when the content has a .c-modal-body', async () => {
      await show('body')
      expectFitsAndBodyScrolls()
    })

    it('scrolls the body, not the card, when the content has no .c-modal-body', async () => {
      await show('plain')
      expectFitsAndBodyScrolls()
    })
  })

  it('Escape emits dismissed once', () => {
    pressEscape()
    expect(host.dismissed_()).toBe(1)
  })

  it('a backdrop click emits dismissed, a click inside the card does not', () => {
    query('.c-modal-card')!.click()
    expect(host.dismissed_()).toBe(0)
    query('.c-modal-overlay')!.click()
    expect(host.dismissed_()).toBe(1)
  })

  describe('hasChanges (plan 498)', () => {
    let confirmModal: ConfirmModalService
    let askSpy: jasmine.Spy

    const settle = () => new Promise<void>((resolve) => setTimeout(resolve))

    beforeEach(() => {
      confirmModal = TestBed.inject(ConfirmModalService)
      askSpy = spyOn(confirmModal, 'open').and.resolveTo(false)
      host.hasChanges_.set(true)
      fixture.detectChanges()
    })

    it('Escape asks first and stays open when the user keeps editing', async () => {
      pressEscape()
      await settle()
      expect(askSpy).toHaveBeenCalledTimes(1)
      expect(host.dismissed_()).toBe(0)
    })

    it('Escape emits dismissed after the user agrees to discard', async () => {
      askSpy.and.resolveTo(true)
      pressEscape()
      await settle()
      expect(host.dismissed_()).toBe(1)
    })

    it('a backdrop click asks the same question', async () => {
      askSpy.and.resolveTo(true)
      query('.c-modal-overlay')!.click()
      await settle()
      expect(askSpy).toHaveBeenCalledTimes(1)
      expect(host.dismissed_()).toBe(1)
    })

    it('does not stack a second question while one is open', async () => {
      pressEscape()
      pressEscape()
      await settle()
      expect(askSpy).toHaveBeenCalledTimes(1)
    })

    it('without edits Escape closes at once and never asks', async () => {
      host.hasChanges_.set(false)
      fixture.detectChanges()
      pressEscape()
      await settle()
      expect(askSpy).not.toHaveBeenCalled()
      expect(host.dismissed_()).toBe(1)
    })
  })

  describe('requestClose (plan 780: the popup Cancel / X)', () => {
    let askSpy: jasmine.Spy
    let askThreeSpy: jasmine.Spy

    const shell = () =>
      fixture.debugElement.query(By.directive(ModalShellComponent)).componentInstance as ModalShellComponent

    beforeEach(() => {
      const confirmModal = TestBed.inject(ConfirmModalService)
      askSpy = spyOn(confirmModal, 'open').and.resolveTo(false)
      askThreeSpy = spyOn(confirmModal, 'openTernary').and.resolveTo('cancel')
    })

    it('without edits emits dismissed at once and never asks', () => {
      void shell().requestClose()
      expect(askSpy).not.toHaveBeenCalled()
      expect(host.dismissed_()).toBe(1)
    })

    it('with edits asks, stays open on "stay" and emits dismissed on "leave"', async () => {
      host.hasChanges_.set(true)
      fixture.detectChanges()
      await shell().requestClose()
      expect(askSpy).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
        variant: 'warning',
        saveLabel: 'leave_without_saving'
      })
      expect(host.dismissed_()).toBe(0)
      askSpy.and.resolveTo(true)
      await shell().requestClose()
      expect(host.dismissed_()).toBe(1)
    })

    it('does nothing while not dismissible', async () => {
      host.hasChanges_.set(true)
      host.dismissible_.set(false)
      fixture.detectChanges()
      await shell().requestClose()
      expect(askSpy).not.toHaveBeenCalled()
      expect(host.dismissed_()).toBe(0)
    })

    it('with saveAndClose offers the third button and saves instead of emitting dismissed', async () => {
      const save = jasmine.createSpy('save').and.resolveTo(true)
      askThreeSpy.and.resolveTo('save')
      host.hasChanges_.set(true)
      host.saveAndClose_.set(save)
      fixture.detectChanges()
      await shell().requestClose()
      expect(askThreeSpy).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
        variant: 'warning',
        saveLabel: 'leave_without_saving',
        saveButtonLabel: 'save_and_leave'
      })
      expect(askSpy).not.toHaveBeenCalled()
      expect(save).toHaveBeenCalledTimes(1)
      expect(host.dismissed_()).toBe(0)
    })
  })

  it('does nothing on Escape or backdrop click while not dismissible', () => {
    host.dismissible_.set(false)
    fixture.detectChanges()
    pressEscape()
    query('.c-modal-overlay')!.click()
    expect(host.dismissed_()).toBe(0)
  })

  it('Escape only closes the top-most shell', () => {
    host.secondOpen_.set(true)
    fixture.detectChanges()
    pressEscape()
    expect(host.secondDismissed_()).toBe(1)
    expect(host.dismissed_()).toBe(0)
    host.secondOpen_.set(false)
    fixture.detectChanges()
    pressEscape()
    expect(host.dismissed_()).toBe(1)
  })

  it('moves focus into the card on open and back to the opener on close', async () => {
    host.open_.set(false)
    fixture.detectChanges()
    const opener = query<HTMLButtonElement>('#opener')!
    opener.focus()
    host.open_.set(true)
    fixture.detectChanges()
    await fixture.whenStable()
    expect(query('.c-modal-card')!.contains(document.activeElement)).toBeTrue()
    host.open_.set(false)
    fixture.detectChanges()
    expect(document.activeElement).toBe(opener)
  })

  it('keeps focus where the caller moved it before the popup closed', async () => {
    host.open_.set(false)
    fixture.detectChanges()
    const opener = query<HTMLButtonElement>('#opener')!
    const next = query<HTMLInputElement>('#next')!
    opener.focus()
    host.open_.set(true)
    fixture.detectChanges()
    await fixture.whenStable()
    next.focus()
    host.open_.set(false)
    fixture.detectChanges()
    expect(document.activeElement).toBe(next)
  })

  it('Tab on the last field wraps to the first, Shift+Tab on the first wraps to the last', () => {
    const first = query<HTMLInputElement>('#first')!
    const last = query<HTMLButtonElement>('#last')!
    spyOnProperty(first, 'offsetParent').and.returnValue(document.body)
    spyOnProperty(last, 'offsetParent').and.returnValue(document.body)
    last.focus()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    last.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBeTrue()
    expect(document.activeElement).toBe(first)
    const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    first.dispatchEvent(shiftTab)
    expect(shiftTab.defaultPrevented).toBeTrue()
    expect(document.activeElement).toBe(last)
  })

  it('puts a token zIndex on the overlay inline style', () => {
    host.zIndex_.set('var(--z-modal-nested)')
    fixture.detectChanges()
    expect(query<HTMLElement>('.c-modal-overlay')!.style.zIndex).toBe('var(--z-modal-nested)')
  })

  it('has no popover attribute by default', () => {
    expect(query('.c-modal-overlay')!.hasAttribute('popover')).toBeFalse()
  })

  it('opens in the top layer when topLayer is true', async () => {
    host.open_.set(false)
    fixture.detectChanges()
    host.topLayer_.set(true)
    host.open_.set(true)
    fixture.detectChanges()
    await fixture.whenStable()
    const overlay = query('.c-modal-overlay')!
    if (typeof overlay.showPopover !== 'function') return pending('popover not supported')
    expect(overlay.matches(':popover-open')).toBeTrue()
  })
})

@Component({
  standalone: true,
  imports: [ModalShellComponent, ScrollableDropdownComponent],
  template: `
    <app-scrollable-dropdown class="outside" [maxHeight]="120">
      <div class="opt">outside</div>
    </app-scrollable-dropdown>
    <app-modal-shell>
      <input id="field" type="text" />
      <div style="position: relative">
        <app-scrollable-dropdown class="inside" [maxHeight]="120">
          @for (n of options_; track n) {
            <div class="opt">option {{ n }}</div>
          }
        </app-scrollable-dropdown>
      </div>
      <div style="block-size: 2000px"></div>
      <button id="save" type="button">save</button>
    </app-modal-shell>
  `
})
class ListHostComponent {
  readonly options_ = Array.from({ length: 60 }, (_, i) => i + 1)
}

describe('ModalShellComponent — body and lists (plan 807)', () => {
  let fixture: ComponentFixture<ListHostComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ListHostComponent, LucideAngularModule.pick({ ChevronUp, ChevronDown })],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents()
    fixture = TestBed.createComponent(ListHostComponent)
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
    await fixture.whenStable()
  })

  afterEach(() => fixture.nativeElement.remove())

  const el = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector) as HTMLElement

  it('renders the projected body inside app-scroll-area, which scrolls with no browser scroll bar', () => {
    const area = el('.c-modal-card > app-scroll-area .c-scroll-area')
    expect(area).not.toBeNull()
    expect(area.contains(el('#field'))).toBeTrue()
    expect(area.contains(el('#save'))).toBeTrue()
    expect(getComputedStyle(area).scrollbarWidth).toBe('none')
    expect(getComputedStyle(el('.c-modal-card')).overflowY).toBe('visible')
  })

  it('keeps the card inside the window: the body scrolls, not the card', () => {
    const card = el('.c-modal-card').getBoundingClientRect()
    expect(card.bottom).toBeLessThanOrEqual(window.innerHeight + 1)
    const area = el('.c-scroll-area')
    expect(area.scrollHeight).toBeGreaterThan(area.clientHeight)
  })

  it('caps an open list at five rows and keeps its box inside the body (plan 811)', async () => {
    const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))
    // Attaches the view to ApplicationRef so the list's afterNextRender runs.
    fixture.autoDetectChanges()
    for (let i = 0; i < 6; i++) await frame()
    await new Promise<void>((resolve) => setTimeout(resolve, 800))
    const list = el('.inside .c-dropdown__list')
    const rowHeight = el('.inside .opt').getBoundingClientRect().height
    expect(getComputedStyle(el('.inside .c-dropdown')).position).toBe('absolute')
    expect(list.getBoundingClientRect().height).toBeLessThanOrEqual(rowHeight * 5 + 1)
    expect(getComputedStyle(list).overflowY).toBe('auto')
    const box = el('.inside .c-dropdown').getBoundingClientRect()
    const area = el('.c-scroll-area').getBoundingClientRect()
    expect(box.top).toBeGreaterThanOrEqual(area.top - 1)
    expect(box.bottom).toBeLessThanOrEqual(area.bottom + 1)
  })

  it('leaves a list outside a popup as it was: floating, capped and scrolling', () => {
    expect(getComputedStyle(el('.outside .c-dropdown')).position).toBe('absolute')
    expect(getComputedStyle(el('.outside .c-dropdown__list')).overflowY).toBe('auto')
  })
})
