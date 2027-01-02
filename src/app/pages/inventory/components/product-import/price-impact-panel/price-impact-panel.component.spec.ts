import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslationService } from '@services/translation.service'
import { PriceImpactPanelComponent, PriceImpactRow } from './price-impact-panel.component'

const row = (n: number, extra: Partial<PriceImpactRow> = {}): PriceImpactRow => ({
  id: `r${n}`,
  name: `מתכון ${n}`,
  isDish: false,
  before: 10,
  after: 10.32,
  changePct: 3.2,
  ...extra
})

describe('PriceImpactPanelComponent', () => {
  let fixture: ComponentFixture<PriceImpactPanelComponent>
  const render = (rows: PriceImpactRow[]) => {
    fixture.componentRef.setInput('rows', rows)
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PriceImpactPanelComponent],
      providers: [{ provide: TranslationService, useValue: { translate: (key: string) => key } }]
    })
    fixture = TestBed.createComponent(PriceImpactPanelComponent)
  })

  it('lists name, tag, before, after and the percent', () => {
    const el = render([row(1, { isDish: true })])
    const text = el.querySelector('[data-testid="price-impact-row"]')?.textContent ?? ''
    expect(text).toContain('מתכון 1')
    expect(text).toContain('dish')
    expect(text).toContain('₪10.00')
    expect(text).toContain('₪10.32')
    expect(text).toContain('+3.2%')
  })

  it('a row is a shared row with the name and tag, three values and its suggestion (plan 1043)', () => {
    const el = render([row(1, { isDish: true, suggestions: [{ dishName: 'פסטה', price: 147.5, raiseBy: 29.5 }] })])
    const item = el.querySelector('li.c-rows__row')!
    expect(item.querySelector('.c-rows__name')?.textContent).toContain('מתכון 1')
    expect(item.querySelector('.c-rows__name')?.textContent).toContain('dish')
    expect(item.querySelectorAll('.c-rows__value').length).toBe(3)
    expect(item.querySelector('[data-testid="price-impact-suggestion"]')).not.toBeNull()
  })

  it('shows the first 30 rows and one closing line with the rest', () => {
    const el = render(Array.from({ length: 33 }, (_, n) => row(n)))
    expect(el.querySelectorAll('[data-testid="price-impact-row"]').length).toBe(30)
    expect(el.querySelector('[data-testid="price-impact-more"]')).not.toBeNull()
  })

  it('a row with a suggestion shows both amounts; a row without shows none', () => {
    const el = render([
      row(1, { isDish: true, suggestions: [{ dishName: 'פסטה', price: 147.5, raiseBy: 29.5 }] }),
      row(2, { isDish: true })
    ])
    const blocks = el.querySelectorAll('[data-testid="price-impact-suggestion"]')
    expect(blocks.length).toBe(1)
    const text = blocks[0].textContent ?? ''
    expect(text).toContain('פסטה')
    expect(text).toContain('₪147.50')
    expect(text).toContain('₪29.50')
    expect(text).toContain('price_impact_suggested')
    expect(text).toContain('price_impact_raise_by')
  })

  it('shows the one line when no recipe got dearer', () => {
    const el = render([])
    expect(el.querySelector('[data-testid="price-impact-none"]')?.textContent).toContain('price_impact_none')
    expect(el.querySelectorAll('[data-testid="price-impact-row"]').length).toBe(0)
  })
})
