import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ListRowCheckboxComponent } from './list-row-checkbox.component'

@Component({
  standalone: true,
  imports: [ListRowCheckboxComponent],
  template: '<div [style.--row-checkbox-size]="size"><app-list-row-checkbox /></div>'
})
class HostComponent {
  size: string | null = null
}

describe('ListRowCheckboxComponent (plan 658)', () => {
  let fixture: ComponentFixture<HostComponent>

  const box = (): HTMLInputElement => fixture.nativeElement.querySelector('input[type="checkbox"]')

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] })
    fixture = TestBed.createComponent(HostComponent)
  })

  it('takes its size from --row-checkbox-size', () => {
    fixture.componentInstance.size = '2rem'
    fixture.detectChanges()
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    expect(parseFloat(getComputedStyle(box()).width)).toBeCloseTo(2 * rem, 0)
    expect(parseFloat(getComputedStyle(box()).height)).toBeCloseTo(2 * rem, 0)
  })

  it('keeps its default size when the property is not set', () => {
    fixture.detectChanges()
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const width = parseFloat(getComputedStyle(box()).width)
    expect(width).toBeLessThan(1 * rem)
    expect(width).toBeGreaterThan(0)
  })

  it('gives the control a tap area of at least 24×24 with the small box inside it (plan 817)', () => {
    fixture.detectChanges()
    const control: HTMLElement = fixture.nativeElement.querySelector('.list-row-checkbox')
    const area = control.getBoundingClientRect()
    expect(area.width).toBeGreaterThanOrEqual(23.5)
    expect(area.height).toBeGreaterThanOrEqual(23.5)
    // The drawn box keeps its size and lies inside the tap area.
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const drawn = box().getBoundingClientRect()
    expect(drawn.width).toBeLessThan(1 * rem)
    expect(drawn.left).toBeGreaterThanOrEqual(area.left)
    expect(drawn.right).toBeLessThanOrEqual(area.right)
    expect(drawn.top).toBeGreaterThanOrEqual(area.top)
    expect(drawn.bottom).toBeLessThanOrEqual(area.bottom)
  })
})
