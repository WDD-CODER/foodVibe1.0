import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { ScrollableDropdownComponent } from './scrollable-dropdown.component'

// Plan 781: a list opens straight down under its field, as wide as the field, and the nearest scroll area scrolls
// down just enough to show it whole.
@Component({
  standalone: true,
  imports: [ScrollableDropdownComponent],
  template: `
    <div class="box" style="position: fixed; top: 0; left: 0; width: 240px; height: 300px; overflow-y: auto">
      <div style="height: 240px"></div>
      <div class="field" [class.inline]="inline()" style="position: relative; margin-inline: 20px; height: 30px">
        @if (open()) {
          <app-scrollable-dropdown [maxHeight]="200">
            <div style="height: 200px">options</div>
          </app-scrollable-dropdown>
        }
      </div>
      <div style="height: 400px"></div>
    </div>
  `,
  // Inline mode (search-combobox listPosition="inline") keeps the list in the page flow.
  styles: ['.inline ::ng-deep .c-dropdown { position: static; }']
})
class HostComponent {
  readonly open = signal(false)
  readonly inline = signal(false)
}

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))

describe('ScrollableDropdownComponent (plan 781)', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)]
    }).compileComponents()
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    fixture.autoDetectChanges()
  })

  const el = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector) as HTMLElement

  async function openList(): Promise<jasmine.Spy> {
    const scroll = spyOn(el('.box'), 'scrollTo')
    host.open.set(true)
    fixture.detectChanges()
    await fixture.whenStable()
    await nextFrame()
    return scroll
  }

  it('on open, scrolls its box down just enough and stays straight under the field, as wide as it', async () => {
    const scroll = await openList()

    const field = el('.field').getBoundingClientRect()
    const panel = el('.c-dropdown').getBoundingClientRect()
    expect(scroll).toHaveBeenCalledTimes(1)
    // The list bottom (field bottom 270 + 4 px gap + 200 px list) plus the 8 px margin, less the box's 300 px.
    expect((scroll.calls.mostRecent().args[0] as ScrollToOptions).top).toBe(Math.ceil(panel.bottom + 8 - 300))
    expect(panel.top).toBeGreaterThanOrEqual(field.bottom)
    expect(Math.abs(panel.left - field.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(panel.right - field.right)).toBeLessThanOrEqual(1)
    // The engine's place is untouched: no flip, no side shift.
    expect(getComputedStyle(el('.c-dropdown')).position).toBe('absolute')
    expect(el('.c-dropdown').style.top).toBe('')
  })

  it('inline mode also scrolls itself into view', async () => {
    host.inline.set(true)
    fixture.detectChanges()
    const scroll = await openList()

    expect(getComputedStyle(el('.c-dropdown')).position).toBe('static')
    expect(scroll).toHaveBeenCalledTimes(1)
    expect((scroll.calls.mostRecent().args[0] as ScrollToOptions).top).toBeGreaterThan(0)
  })

  it('a list that already shows scrolls nothing', async () => {
    el('.box').style.height = '700px'
    const scroll = await openList()
    expect(scroll).not.toHaveBeenCalled()
    expect(el('.c-dropdown__list').style.maxBlockSize).toBe('')
  })
})
