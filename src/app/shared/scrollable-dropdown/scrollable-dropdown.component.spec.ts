import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { SearchComboboxComponent } from '../search-combobox/search-combobox.component'
import { ScrollableDropdownComponent } from './scrollable-dropdown.component'

/**
 * A short scrolling box with the field at its bottom. The engine's `.c-dropdown` look comes from the global styles,
 * which the test runner loads.
 */
@Component({
  standalone: true,
  imports: [ScrollableDropdownComponent, SearchComboboxComponent],
  template: `
    <div
      class="area"
      style="position: fixed; inset-block-start: 0; inset-inline-start: 0; block-size: 220px; inline-size: 320px; overflow-y: auto"
    >
      <div style="block-size: 180px"></div>
      <div class="field" style="position: relative; min-block-size: 40px; margin-inline: 20px">
        @if (open() && mode() === 'overlay') {
          <app-scrollable-dropdown [maxHeight]="120">
            @for (item of items; track item) {
              <div style="block-size: 30px">{{ item }}</div>
            }
          </app-scrollable-dropdown>
        }
        @if (open() && mode() === 'inline') {
          <app-search-combobox listPosition="inline" [options]="items" [maxHeight]="120" />
        }
      </div>
      @if (hasRoomAfter()) {
        <div class="after" style="block-size: 400px"></div>
      }
    </div>
  `
})
class HostComponent {
  readonly open = signal(false)
  readonly mode = signal<'overlay' | 'inline'>('overlay')
  readonly hasRoomAfter = signal(true)
  readonly items = [1, 2, 3, 4, 5, 6]
}

describe('ScrollableDropdownComponent (plan 781)', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent

  const query = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector) as HTMLElement
  const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))

  async function open(): Promise<void> {
    host.open.set(true)
    fixture.detectChanges()
    await fixture.whenStable()
    // The list reveals itself two frames after its first render.
    for (let i = 0; i < 4; i++) await frame()
  }

  beforeEach(async () => {
    // Instant scrolling, so the scroll position can be read at once.
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList)
    await TestBed.configureTestingModule({
      imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: { translate: (key: string) => key } }]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    document.body.appendChild(fixture.nativeElement)
    // Attaches the view to ApplicationRef so afterNextRender runs.
    fixture.autoDetectChanges()
  })

  afterEach(() => (fixture.nativeElement as HTMLElement).remove())

  it('opens straight down under the field, as wide as it, and scrolls its container until it shows', async () => {
    const area = query('.area')
    expect(area.scrollTop).toBe(0)
    await open()

    const field = query('.field').getBoundingClientRect()
    const list = query('.c-dropdown').getBoundingClientRect()
    expect(area.scrollTop).toBeGreaterThan(0)
    expect(list.top).toBeGreaterThanOrEqual(field.bottom)
    expect(Math.abs(list.left - field.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(list.right - field.right)).toBeLessThanOrEqual(1)
    expect(list.bottom).toBeLessThanOrEqual(area.getBoundingClientRect().bottom)
    // The engine keeps its place: an absolute child of the field, never a floating box.
    expect(getComputedStyle(query('.c-dropdown')).position).toBe('absolute')
    expect(query('.c-dropdown__list').style.maxBlockSize).toBe('')
    expect(query('.c-dropdown__list').getBoundingClientRect().height).toBe(120)
  })

  it('shows the whole list when it is the last thing in its container, without capping it', async () => {
    host.hasRoomAfter.set(false)
    await open()
    const area = query('.area')
    expect(query('.c-dropdown').getBoundingClientRect().bottom).toBeLessThanOrEqual(
      area.getBoundingClientRect().bottom + 1
    )
    expect(query('.c-dropdown__list').getBoundingClientRect().height).toBe(120)
  })

  it('scrolls nothing when the whole list already shows', async () => {
    query('.area').style.blockSize = '600px'
    await open()
    expect(query('.area').scrollTop).toBe(0)
  })

  it('caps the list when nothing can scroll for it', async () => {
    // A fixed box that does not scroll, with the field near the window's bottom.
    const area = query('.area')
    area.style.overflowY = 'visible'
    area.style.insetBlockStart = `${document.documentElement.clientHeight - 320}px`
    await open()

    const list = query('.c-dropdown__list')
    expect(list.style.maxBlockSize).not.toBe('')
    expect(list.getBoundingClientRect().height).toBeLessThan(120)
    expect(list.getBoundingClientRect().height).toBeGreaterThanOrEqual(80)
  })

  it('scrolls an inline search-combobox list (in the page flow) into view too', async () => {
    host.mode.set('inline')
    await open()

    const area = query('.area')
    expect(getComputedStyle(query('.c-dropdown')).position).toBe('static')
    expect(area.scrollTop).toBeGreaterThan(0)
    expect(query('.c-dropdown').getBoundingClientRect().bottom).toBeLessThanOrEqual(
      area.getBoundingClientRect().bottom + 1
    )
  })
})

@Component({
  standalone: true,
  imports: [ScrollableDropdownComponent],
  template: `
    <div class="field" style="position: relative; margin: 20px">
      <app-scrollable-dropdown>
        @for (item of items; track item) {
          <div class="row" style="block-size: 30px">{{ item }}</div>
        }
      </app-scrollable-dropdown>
    </div>
  `
})
class DefaultHostComponent {
  readonly items = Array.from({ length: 20 }, (_, i) => i + 1)
}

describe('ScrollableDropdownComponent default cap (plan 811)', () => {
  it('shows at most five rows when no max height is given', async () => {
    await TestBed.configureTestingModule({
      imports: [DefaultHostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)]
    }).compileComponents()
    const fixture = TestBed.createComponent(DefaultHostComponent)
    document.body.appendChild(fixture.nativeElement)
    fixture.autoDetectChanges()
    await fixture.whenStable()
    const list = (fixture.nativeElement as HTMLElement).querySelector('.c-dropdown__list') as HTMLElement
    expect(list.getBoundingClientRect().height).toBe(150)
    ;(fixture.nativeElement as HTMLElement).remove()
  })
})
