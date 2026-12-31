import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { DenseGridDirective } from './dense-grid.directive'

// The grid stretches its cards (the default, and what .c-rows-card--fill asks for): the directive must still measure
// each card by its content.
@Component({
  standalone: true,
  imports: [DenseGridDirective],
  template: `
    <div appDenseGrid style="display: grid; gap: 16px" [style.grid-template-columns]="columns_()">
      @for (height of heights_(); track $index) {
        <div class="card"><div [style.height.px]="height"></div></div>
      }
    </div>
  `
})
class TestHostComponent {
  readonly columns_ = signal('100px 100px')
  readonly heights_ = signal([200, 40, 40])
}

describe('DenseGridDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>
  const cards = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('.card'))
  const settle = async (): Promise<void> => {
    fixture.detectChanges()
    await new Promise((done) => setTimeout(done, 100))
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(TestHostComponent)
    document.body.appendChild(fixture.nativeElement)
  })

  afterEach(() => fixture.nativeElement.remove())

  it('keeps each card as tall as its content', async () => {
    await settle()
    expect(cards().map((card) => card.getBoundingClientRect().height)).toEqual([200, 40, 40])
  })

  it('puts the next card in the free place under a short one, one gap below it', async () => {
    await settle()
    const [tall, short, next] = cards().map((card) => card.getBoundingClientRect())
    expect(next.left).toBe(short.left)
    expect(next.top - short.bottom).toBe(16)
    expect(next.bottom).toBeLessThan(tall.bottom)
  })

  it('follows a card that grows, one that shrinks and one that is added', async () => {
    await settle()
    fixture.componentInstance.heights_.set([160, 80, 40, 40])
    await settle()
    const [tall, short, next, added] = cards().map((card) => card.getBoundingClientRect())
    expect([tall.height, short.height, next.height, added.height]).toEqual([160, 80, 40, 40])
    expect(next.top - short.bottom).toBe(16)
  })

  it('changes nothing with one column', async () => {
    fixture.componentInstance.columns_.set('100px')
    await settle()
    expect(cards().every((card) => card.style.gridRowEnd === '' && card.style.alignSelf === '')).toBeTrue()
  })
})
