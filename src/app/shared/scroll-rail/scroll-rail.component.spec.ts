import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { ScrollRailComponent, normalizedScrollStart, railItems, settleShift, sliverTrim } from './scroll-rail.component'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { PHONE_QUERY, TABLET_DOWN_QUERY } from '@utils/breakpoints'

@Component({
  standalone: true,
  imports: [ScrollRailComponent],
  template: `
    <div [attr.dir]="dir()" style="width: 300px">
      <app-scroll-rail>
        @for (i of items(); track i) {
          <span style="display: inline-block; width: 80px; height: 20px">{{ i }}</span>
        }
      </app-scroll-rail>
    </div>
  `
})
class HostComponent {
  readonly items = signal([1, 2])
  readonly dir = signal<'rtl' | 'ltr'>('rtl')
}

describe('ScrollRailComponent', () => {
  let fixture: ComponentFixture<HostComponent>

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    // The test window may be narrower than a phone; these cases are about the computer layout.
    ;(rail() as unknown as { phone_: { set(v: boolean): void } }).phone_.set(false)
    fixture.detectChanges()
  })

  const rail = (): ScrollRailComponent =>
    fixture.debugElement.query(By.directive(ScrollRailComponent)).componentInstance
  const arrow = (side: 'prev' | 'next'): HTMLElement =>
    fixture.debugElement.query(By.css(`.sr-arrow--${side}`)).nativeElement
  const scroller = (): HTMLElement => fixture.debugElement.query(By.css('.sr-scroller')).nativeElement

  function refresh(): void {
    rail().update()
    fixture.detectChanges()
  }

  it('hides both arrows when the content fits', () => {
    refresh()
    expect(arrow('prev').classList).toContain('is-hidden')
    expect(arrow('next').classList).toContain('is-hidden')
  })

  it('shows only the "next" arrow at the start of overflowing RTL content', () => {
    fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
    fixture.detectChanges()
    refresh()
    expect(arrow('prev').classList).toContain('is-hidden')
    expect(arrow('next').classList).not.toContain('is-hidden')
  })

  it('shows "prev" once scrolled toward the end (RTL negative scrollLeft)', () => {
    fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
    fixture.detectChanges()
    const el = scroller()
    el.scrollLeft = -(el.scrollWidth - el.clientWidth)
    refresh()
    expect(arrow('prev').classList).not.toContain('is-hidden')
    expect(arrow('next').classList).toContain('is-hidden')
  })

  it('works the same in LTR', () => {
    fixture.componentInstance.dir.set('ltr')
    fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
    fixture.detectChanges()
    refresh()
    expect(arrow('next').classList).not.toContain('is-hidden')
    const el = scroller()
    el.scrollLeft = el.scrollWidth
    refresh()
    expect(arrow('prev').classList).not.toContain('is-hidden')
    expect(arrow('next').classList).toContain('is-hidden')
  })

  const host = (): HTMLElement => fixture.debugElement.query(By.directive(ScrollRailComponent)).nativeElement

  it('does not mark the host overflowing when the content fits', () => {
    refresh()
    expect(host().classList).not.toContain('is-overflowing')
  })

  it('marks an overflowing host, draws the frame and keeps the arrows outside it (plan 747)', () => {
    fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
    fixture.detectChanges()
    refresh()
    fixture.detectChanges()
    const frame = fixture.debugElement.query(By.css('.sr-frame')).nativeElement as HTMLElement
    expect(host().classList).toContain('is-overflowing')
    expect(frame.classList).toContain('has-frame')
    expect(parseFloat(getComputedStyle(frame).paddingInlineStart)).toBeGreaterThan(0)
    const f = frame.getBoundingClientRect()
    for (const side of ['prev', 'next'] as const) {
      const a = arrow(side).getBoundingClientRect()
      expect(a.right <= f.left + 1 || a.left >= f.right - 1).toBeTrue()
    }
  })

  it('draws the scroll arrows 28px by 28px on a tablet and a computer (plan 974)', () => {
    if (matchMedia(PHONE_QUERY).matches) {
      pending('the test window is a phone width, where the arrows are finger-sized')
      return
    }
    fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
    fixture.detectChanges()
    refresh()
    fixture.detectChanges()
    for (const side of ['prev', 'next'] as const) {
      const box = arrow(side).getBoundingClientRect()
      expect(Math.round(box.width)).toBe(28)
      expect(Math.round(box.height)).toBe(28)
    }
  })

  it('makes the container as wide as its items while they fit (plan 747)', () => {
    refresh()
    const frame = fixture.debugElement.query(By.css('.sr-frame')).nativeElement as HTMLElement
    expect(frame.getBoundingClientRect().width).toBeLessThan(250)
  })

  describe('grab and drag (plan 743)', () => {
    const ptr = (type: string, x: number, pointerType = 'mouse'): PointerEvent =>
      new PointerEvent(type, { pointerId: 1, pointerType, button: 0, clientX: x, bubbles: true })

    beforeEach(() => {
      fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
      fixture.detectChanges()
      refresh()
    })

    function trackClicks(): { count: number } {
      const seen = { count: 0 }
      ;(scroller().children[0] as HTMLElement).addEventListener('click', () => seen.count++)
      return seen
    }

    it('moves scrollLeft with a 30px mouse drag and swallows the click that ends it', () => {
      const el = scroller()
      const seen = trackClicks()
      const before = el.scrollLeft
      el.dispatchEvent(ptr('pointerdown', 100))
      el.dispatchEvent(ptr('pointermove', 130))
      expect(el.scrollLeft).not.toBe(before)
      fixture.detectChanges()
      expect(host().classList).toContain('is-dragging')
      el.dispatchEvent(ptr('pointerup', 130))
      fixture.detectChanges()
      expect(host().classList).not.toContain('is-dragging')
      ;(el.children[0] as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(seen.count).toBe(0)
    })

    it('does not swallow the click after a 2px press', () => {
      const el = scroller()
      const seen = trackClicks()
      el.dispatchEvent(ptr('pointerdown', 100))
      el.dispatchEvent(ptr('pointermove', 102))
      el.dispatchEvent(ptr('pointerup', 102))
      ;(el.children[0] as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(seen.count).toBe(1)
    })

    it('does not track a touch pointer', () => {
      const el = scroller()
      const before = el.scrollLeft
      el.dispatchEvent(ptr('pointerdown', 100, 'touch'))
      el.dispatchEvent(ptr('pointermove', 160, 'touch'))
      expect(el.scrollLeft).toBe(before)
      expect(host().classList).not.toContain('is-dragging')
    })
  })

  describe('phone arrows (plan 743)', () => {
    it('does not render the arrow buttons at phone width (plan 747)', () => {
      fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
      fixture.detectChanges()
      refresh()
      const r = rail() as unknown as { phone_: { set(v: boolean): void } }
      r.phone_.set(true)
      fixture.detectChanges()
      expect(fixture.debugElement.query(By.css('.sr-arrow'))).toBeNull()
      r.phone_.set(false)
      fixture.detectChanges()
      expect(arrow('next').getAttribute('tabindex')).toBeNull()
    })
  })

  describe('the sign of more inside the container (plan 747 round two)', () => {
    const more = (side: 'prev' | 'next'): HTMLElement =>
      fixture.debugElement.query(By.css(`.sr-frame .sr-more--${side}`)).nativeElement
    const setPhone = (value: boolean): void => {
      ;(rail() as unknown as { phone_: { set(v: boolean): void } }).phone_.set(value)
      fixture.detectChanges()
    }

    beforeEach(() => {
      fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
      fixture.detectChanges()
      refresh()
    })

    it('shows no sign while the outside arrow buttons are rendered', () => {
      expect(more('prev').classList).not.toContain('is-shown')
      expect(more('next').classList).not.toContain('is-shown')
    })

    it('shows the sign only on the side that has more at phone width, hidden from assistive tech', () => {
      setPhone(true)
      expect(fixture.debugElement.query(By.css('.sr-arrow'))).toBeNull()
      expect(more('next').classList).toContain('is-shown')
      expect(more('prev').classList).not.toContain('is-shown')
      expect(more('next').getAttribute('aria-hidden')).toBe('true')
      expect(getComputedStyle(more('next')).pointerEvents).toBe('none')
      expect(getComputedStyle(more('prev')).visibility).toBe('hidden')

      const el = scroller()
      el.scrollLeft = -(el.scrollWidth - el.clientWidth)
      refresh()
      expect(more('next').classList).not.toContain('is-shown')
      expect(more('prev').classList).toContain('is-shown')
    })

    it('plan 762: only the side with more shows the sign, as a solid round chevron (the stronger look)', () => {
      setPhone(true)
      const shown = fixture.debugElement.queryAll(By.css('.sr-frame .sr-more.is-shown'))
      expect(shown.length).toBe(1)
      const sign = shown[0].nativeElement as HTMLElement
      expect(sign).toBe(more('next'))
      expect(getComputedStyle(sign).visibility).toBe('visible')
      const badge = sign.querySelector<HTMLElement>('.sr-more__badge')!
      expect(badge).not.toBeNull()
      expect(badge.querySelector('lucide-icon')).not.toBeNull()
      const box = badge.getBoundingClientRect()
      expect(Math.round(box.width)).toBe(Math.round(box.height))
      expect(box.width).toBeGreaterThanOrEqual(24)
      expect(parseFloat(getComputedStyle(badge).borderTopLeftRadius)).toBeGreaterThan(0)
    })

    it('shows no sign when the content fits', () => {
      fixture.componentInstance.items.set([1, 2])
      fixture.detectChanges()
      refresh()
      setPhone(true)
      expect(more('prev').classList).not.toContain('is-shown')
      expect(more('next').classList).not.toContain('is-shown')
    })
  })

  describe('no cut sliver (plan 898)', () => {
    beforeEach(() => {
      fixture.componentInstance.dir.set('ltr')
      fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
      fixture.detectChanges()
      refresh()
    })

    const cut = (side: 'left' | 'right'): number => parseFloat(scroller().style.getPropertyValue(`--sr-cut-${side}`))

    /** Sets the scroller's width so its right edge falls `px` into the third item. */
    function peek(px: number): void {
      const el = scroller()
      const third = railItems(el)[2] as HTMLElement
      const width = third.getBoundingClientRect().left - el.getBoundingClientRect().left + px
      el.style.inlineSize = `${width}px`
      el.style.flex = 'none'
      refresh()
    }

    /** Moves the projected items into one wrapper `div`, as the floor view's time strip does. */
    function wrapItems(): HTMLElement {
      const el = scroller()
      const wrapper = document.createElement('div')
      wrapper.style.display = 'flex'
      wrapper.style.gap = '0.5rem'
      wrapper.style.inlineSize = 'max-content'
      for (const child of Array.from(el.children)) wrapper.appendChild(child)
      el.appendChild(wrapper)
      refresh()
      return wrapper
    }

    it('masks a sliver under 24px at the end edge', () => {
      peek(10)
      expect(cut('right')).toBeGreaterThanOrEqual(10)
      expect(cut('right')).toBeLessThanOrEqual(11)
      expect(cut('left')).toBe(0)
      expect(getComputedStyle(scroller()).maskImage).toContain('linear-gradient')
    })

    it('leaves an item that shows 24px or more', () => {
      peek(40)
      expect(cut('right')).toBe(0)
    })

    it('masks a sliver at the start edge after scrolling', () => {
      const el = scroller()
      const first = el.children[0] as HTMLElement
      el.style.scrollSnapType = 'none'
      el.scrollLeft = first.getBoundingClientRect().right - el.getBoundingClientRect().left - 8
      refresh()
      expect(cut('left')).toBeGreaterThanOrEqual(7)
      expect(cut('left')).toBeLessThanOrEqual(9)
    })

    it('masks a sliver of an item inside a one-child wrapper', () => {
      wrapItems()
      peek(10)
      expect(cut('right')).toBeGreaterThanOrEqual(10)
      expect(cut('right')).toBeLessThanOrEqual(11)
    })

    it('snaps the items inside a one-child wrapper on a phone or tablet', () => {
      if (!matchMedia(TABLET_DOWN_QUERY).matches) {
        pending('the test window is wider than a tablet')
        return
      }
      const wrapper = wrapItems()
      expect(getComputedStyle(scroller()).scrollSnapType).toContain('x')
      for (const item of Array.from(wrapper.children)) {
        expect(getComputedStyle(item).scrollSnapAlign).not.toBe('none')
      }
    })

    it('scrolls an item reached with the keyboard fully into view, and not one that is clicked', () => {
      const el = scroller()
      const last = el.children[7] as HTMLElement
      last.tabIndex = 0
      const spy = spyOn(last, 'scrollIntoView')
      spyOn(last, 'matches').and.returnValue(false)
      last.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      expect(spy).not.toHaveBeenCalled()
      ;(last.matches as jasmine.Spy).and.returnValue(true)
      last.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      expect(spy).toHaveBeenCalledOnceWith({ inline: 'nearest', block: 'nearest' })
    })
  })

  describe('centerChild (plan 468)', () => {
    beforeEach(() => {
      fixture.componentInstance.items.set([1, 2, 3, 4, 5, 6, 7, 8])
      fixture.detectChanges()
      refresh()
    })

    it('asks the browser to centre the child horizontally and not move the page vertically', () => {
      const child = scroller().children[7] as HTMLElement
      const spy = spyOn(child, 'scrollIntoView')
      rail().centerChild(child)
      expect(spy).toHaveBeenCalledTimes(1)
      const opts = spy.calls.mostRecent().args[0] as ScrollIntoViewOptions
      expect(opts.inline).toBe('center')
      expect(opts.block).toBe('nearest')
    })

    it('uses behavior auto with instant: true', () => {
      const child = scroller().children[7] as HTMLElement
      const spy = spyOn(child, 'scrollIntoView')
      rail().centerChild(child, { instant: true })
      expect((spy.calls.mostRecent().args[0] as ScrollIntoViewOptions).behavior).toBe('auto')
    })

    it('puts the fifth of eight children in the middle of a 300 px rail', async () => {
      const child = scroller().children[4] as HTMLElement
      rail().centerChild(child)
      const centred = (): boolean => {
        const r = scroller().getBoundingClientRect()
        const c = child.getBoundingClientRect()
        return Math.abs(c.left + c.width / 2 - (r.left + r.width / 2)) <= 2
      }
      for (let i = 0; i < 60 && !centred(); i++) await new Promise((res) => setTimeout(res, 50))
      expect(centred()).toBeTrue()
    })
  })
})

@Component({
  standalone: true,
  imports: [ScrollRailComponent],
  template: `
    <div [attr.dir]="dir()" [style.width.px]="width()">
      <app-scroll-rail>
        @for (i of items(); track i) {
          <a style="display: inline-block; width: 80px; height: 20px">{{ i }}</a>
        }
      </app-scroll-rail>
    </div>
  `
})
class WholeItemsHostComponent {
  readonly width = signal(330)
  readonly items = signal([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  readonly dir = signal<'rtl' | 'ltr'>('rtl')
}

describe('ScrollRailComponent whole items (plan 970)', () => {
  let fixture: ComponentFixture<WholeItemsHostComponent>

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    await TestBed.configureTestingModule({
      imports: [WholeItemsHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()
    fixture = TestBed.createComponent(WholeItemsHostComponent)
    fixture.detectChanges()
    ;(rail() as unknown as { phone_: { set(v: boolean): void } }).phone_.set(false)
    settle()
  })

  const rail = (): ScrollRailComponent =>
    fixture.debugElement.query(By.directive(ScrollRailComponent)).componentInstance
  const el = (selector: string): HTMLElement => fixture.debugElement.query(By.css(selector)).nativeElement
  const trim = (): number => parseFloat(el('.sr-frame').style.marginInlineEnd) || 0

  /** The arrows take room only after a first measure, so measure until the layout stops moving. */
  function settle(): void {
    for (let i = 0; i < 3; i++) {
      rail().update()
      fixture.detectChanges()
    }
  }

  function setWidth(width: number): void {
    fixture.componentInstance.width.set(width)
    fixture.detectChanges()
    settle()
  }

  /** The visible parts that are slivers at either edge of the row. */
  function slivers(): number[] {
    const view = el('.sr-scroller').getBoundingClientRect()
    return railItems(el('.sr-scroller'))
      .map((item) => {
        const box = item.getBoundingClientRect()
        const visible = Math.min(box.right, view.right) - Math.max(box.left, view.left)
        return visible < box.width - 1 ? visible : 0
      })
      .filter((visible) => visible >= 1 && visible < 16)
  }

  function scrollTo(edge: 'start' | 'end'): void {
    const scroller = el('.sr-scroller')
    scroller.style.scrollSnapType = 'none'
    const sign = fixture.componentInstance.dir() === 'rtl' ? -1 : 1
    scroller.scrollLeft = edge === 'start' ? 0 : sign * scroller.scrollWidth
    settle()
  }

  for (const dir of ['rtl', 'ltr'] as const) {
    it(`leaves no sliver in a ${dir} row, at its start and scrolled to its end`, () => {
      fixture.componentInstance.dir.set(dir)
      let trimmed = 0
      // One item and its gap is 88px, so these widths put the edge at every place in an item.
      for (let width = 330; width <= 420; width += 3) {
        setWidth(width)
        scrollTo('start')
        expect(slivers()).withContext(`${width}px at the start`).toEqual([])
        if (trim()) trimmed++
        scrollTo('end')
        expect(slivers()).withContext(`${width}px at the end`).toEqual([])
      }
      expect(trimmed).toBeGreaterThan(0)
    })
  }

  it('keeps the same trim over repeated measures and a 1px resize and back', () => {
    for (let width = 330; width <= 420; width += 3) {
      setWidth(width)
      const first = trim()
      rail().update()
      rail().update()
      expect(trim()).withContext(`${width}px measured again`).toBe(first)
      setWidth(width + 1)
      const wider = trim()
      rail().update()
      expect(trim())
        .withContext(`${width + 1}px measured again`)
        .toBe(wider)
      setWidth(width)
      expect(trim()).withContext(`${width}px again`).toBe(first)
    }
  })

  for (const dir of ['rtl', 'ltr'] as const) {
    it(`rests a ${dir} row on whole items after a jump (plan 992)`, () => {
      fixture.componentInstance.dir.set(dir)
      for (let width = 330; width <= 420; width += 3) {
        setWidth(width)
        for (const index of [0, 2, 4, 6, 9]) {
          rail().centerChild(railItems(el('.sr-scroller'))[index] as HTMLElement, { instant: true })
          rail().update()
          expect(slivers())
            .withContext(`${width}px, item ${index + 1}`)
            .toEqual([])
        }
      }
    })
  }

  it('makes a one-letter tab chip at least 44px by 44px (plan 992)', () => {
    if (!matchMedia(TABLET_DOWN_QUERY).matches) {
      pending('the test window is wider than a tablet')
      return
    }
    const chip = document.body.appendChild(document.createElement('button'))
    chip.className = 'c-chip c-chip--tab'
    chip.textContent = 'א'
    const box = chip.getBoundingClientRect()
    chip.remove()
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  })

  it('does not trim a row whose items all fit', () => {
    fixture.componentInstance.items.set([1, 2])
    fixture.detectChanges()
    settle()
    expect(trim()).toBe(0)
  })
})

describe('sliverTrim (plan 970)', () => {
  const spans = [0, 88, 176, 264].map((start) => ({ start, size: 80 }))

  it('takes off the visible part of a sliver', () => {
    expect(sliverTrim(spans, 186, 344)).toBe(10)
  })

  it('leaves an item that shows enough, and a row that fits', () => {
    expect(sliverTrim(spans, 216, 344)).toBe(0)
    expect(sliverTrim(spans, 344, 344)).toBe(0)
  })
})

describe('settleShift (plan 992)', () => {
  const spans = Array.from({ length: 10 }, (_, i) => ({ start: i * 80, size: 80 }))

  function slivers(position: number): number[] {
    return spans
      .flatMap(({ start, size }) => [position + 330 - start, start + size - position])
      .filter((visible) => visible >= 1 && visible < 16)
  }

  it('moves off a sliver at either edge, from any place in the row, and never past an end', () => {
    for (let position = 3; position < 467; position++) {
      const to = position + settleShift(spans, 330, 800, position)
      expect(slivers(to)).withContext(`from ${position}`).toEqual([])
      expect(to).toBeGreaterThanOrEqual(0)
      expect(to).toBeLessThanOrEqual(470)
    }
  })

  it('hides the sliver by its visible part', () => {
    // 10px of the first item at the inline start.
    expect(settleShift(spans, 360, 800, 70)).toBe(10)
  })

  it('returns 0 when nothing is cut, and at the start and the end of the row', () => {
    // The fifth item centred: 45px of an item shows at each edge.
    expect(settleShift(spans, 330, 800, 195)).toBe(0)
    expect(settleShift(spans, 330, 800, 0)).toBe(0)
    expect(settleShift(spans, 330, 800, 470)).toBe(0)
  })
})

describe('railItems (plan 898)', () => {
  /** An element `tag` holding the given children. */
  function node(tag: string, ...children: HTMLElement[]): HTMLElement {
    const el = document.createElement(tag)
    for (const child of children) el.appendChild(child)
    return el
  }

  it('returns the children of a row of items', () => {
    expect(railItems(node('div', node('a'), node('button'), node('span'))).length).toBe(3)
  })

  it('returns the children of a one-child wrapper', () => {
    expect(railItems(node('div', node('div', node('button'), node('button')))).length).toBe(2)
  })

  it('keeps a lone button or link as the one item', () => {
    expect(railItems(node('div', node('button', node('span')))).length).toBe(1)
    expect(railItems(node('div', node('a', node('span')))).length).toBe(1)
  })
})

describe('normalizedScrollStart', () => {
  it('maps RTL negative scrollLeft and LTR positive scrollLeft to distance from the start', () => {
    expect(normalizedScrollStart(0, true)).toBe(0)
    expect(normalizedScrollStart(-120, true)).toBe(120)
    expect(normalizedScrollStart(120, false)).toBe(120)
    expect(normalizedScrollStart(-5, false)).toBe(0)
  })
})
