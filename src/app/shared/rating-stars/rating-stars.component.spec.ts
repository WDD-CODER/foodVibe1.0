import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { RatingStarsComponent } from './rating-stars.component'

@Component({
  standalone: true,
  imports: [RatingStarsComponent],
  template: '<app-rating-stars [value]="3" [readonly]="readonly" size="sm" />'
})
class HostComponent {
  readonly = false
}

describe('RatingStarsComponent — tap size (plan 817)', () => {
  let fixture: ComponentFixture<HostComponent>

  const stars = (): HTMLButtonElement[] => [...fixture.nativeElement.querySelectorAll('.rating-stars__star')]

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)] })
    fixture = TestBed.createComponent(HostComponent)
  })

  it('gives every star you can press a tap area of at least 24×24', () => {
    fixture.detectChanges()
    expect(stars().length).toBe(5)
    for (const star of stars()) {
      const rect = star.getBoundingClientRect()
      expect(rect.width).toBeGreaterThanOrEqual(23.5)
      expect(rect.height).toBeGreaterThanOrEqual(23.5)
    }
  })

  it('keeps read-only stars compact (they are not tap targets)', () => {
    fixture.componentInstance.readonly = true
    fixture.detectChanges()
    for (const star of stars()) {
      expect(star.disabled).toBeTrue()
      expect(star.getBoundingClientRect().width).toBeLessThan(23.5)
    }
  })
})
