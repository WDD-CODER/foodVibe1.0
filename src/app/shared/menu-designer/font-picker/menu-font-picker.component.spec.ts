import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { MENU_FONT_CATALOG } from '@schemas/menu-design/menu-font-catalog'
import { MENU_FONTS } from '@schemas/menu-design/menu-fonts'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MenuFontPickerComponent } from './menu-font-picker.component'

describe('MenuFontPickerComponent', () => {
  let fixture: ComponentFixture<MenuFontPickerComponent>
  let picks: string[]

  const el = <T extends HTMLElement = HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector)
  const all = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector))
  const rows = (): string[] => all('[role="option"]').map((row) => row.textContent!.trim())
  const groups = (): string[] => all('.search-combobox__group').map((group) => group.textContent!.trim())
  const search = (): HTMLInputElement => el<HTMLInputElement>('input')

  const open = (): void => {
    search().dispatchEvent(new Event('focus'))
    fixture.detectChanges()
  }

  const type = (value: string): void => {
    search().value = value
    search().dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  beforeEach(async () => {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((key: string | undefined) => key ?? '')

    await TestBed.configureTestingModule({
      imports: [MenuFontPickerComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [{ provide: TranslationService, useValue: translation }]
    }).compileComponents()

    fixture = TestBed.createComponent(MenuFontPickerComponent)
    fixture.componentRef.setInput('value', 'Rubik Dirt')
    fixture.componentRef.setInput('labelKey', 'menu_design_font_dish')
    fixture.componentRef.setInput('inputId', 'dish-font')
    picks = []
    fixture.componentInstance.picked.subscribe((family) => picks.push(family))
    fixture.detectChanges()
  })

  it('writes the chosen font in itself and keeps the list closed until the search is used', () => {
    const current = el('.menu-font-picker__current')
    expect(current.textContent?.trim()).toBe('Rubik Dirt')
    expect(current.style.fontFamily).toContain('Rubik Dirt')
    expect(rows()).toEqual([])
  })

  it('shows the whole catalog, the curated fonts first as suggestions', () => {
    open()
    expect(rows().length).toBe(MENU_FONT_CATALOG.length)
    expect(rows().slice(0, MENU_FONTS.length)).toEqual(MENU_FONTS.map((font) => font.family))
    expect(groups()).toEqual(['menu_design_font_suggested', 'menu_design_font_more'])
  })

  it('writes every row in its own font', () => {
    open()
    for (const row of all('.menu-font-picker__option')) {
      expect(row.style.fontFamily).toContain(row.textContent!.trim())
    }
  })

  it('filters the full catalog while typing', () => {
    open()
    type('gveret')
    expect(rows()).toEqual(['Gveret Levin'])
    type('dirt')
    expect(rows()).toEqual(['Rubik Dirt'])
    type('no such font')
    expect(rows()).toEqual([])
    expect(el('.search-combobox__empty').textContent?.trim()).toBe('menu_design_font_no_match')
  })

  it('emits the picked family and empties the search', () => {
    open()
    type('gveret')
    el('[role="option"]').click()
    fixture.detectChanges()
    expect(picks).toEqual(['Gveret Levin'])
    expect(search().value).toBe('')
    expect(rows()).toEqual([])
  })

  it('shows the list again on a tap into the search after a pick', () => {
    open()
    el('[role="option"]').click()
    fixture.detectChanges()
    expect(rows()).toEqual([])
    search().click()
    fixture.detectChanges()
    expect(rows().length).toBe(MENU_FONT_CATALOG.length)
  })

  it('loads the font of a row only once the row is on screen', (done) => {
    const seen: { row: Element; report: IntersectionObserverCallback }[] = []
    spyOn(window, 'IntersectionObserver').and.callFake(function (report: IntersectionObserverCallback) {
      const observer = {
        observe: (row: Element) => seen.push({ row, report }),
        disconnect: () => undefined
      }
      return observer as unknown as IntersectionObserver
    })
    document.head.querySelectorAll('link[data-menu-fonts]').forEach((link) => link.remove())
    const loaded = (): string[] =>
      Array.from(document.head.querySelectorAll('link[data-menu-fonts]')).map((link) =>
        link.getAttribute('data-menu-fonts')!
      )

    open()
    expect(seen.length).toBe(MENU_FONT_CATALOG.length)
    for (const { row, report } of seen.slice(0, 3)) {
      report(
        [{ isIntersecting: true, target: row } as unknown as IntersectionObserverEntry],
        null as unknown as IntersectionObserver
      )
    }
    setTimeout(() => {
      expect(loaded()).toEqual([
        MENU_FONTS.slice(0, 3)
          .map((font) => font.family)
          .join('|')
      ])
      done()
    })
  })

  it('shows the family of an older design saved with a font id', () => {
    fixture.componentRef.setInput('value', 'david-libre')
    fixture.detectChanges()
    expect(el('.menu-font-picker__current').textContent?.trim()).toBe('David Libre')
  })

  it('loads the chosen font into the page', () => {
    const loaded = Array.from(document.head.querySelectorAll('link[data-menu-fonts]')).flatMap((link) =>
      link.getAttribute('data-menu-fonts')!.split('|')
    )
    expect(loaded).toContain('Rubik Dirt')
  })
})
