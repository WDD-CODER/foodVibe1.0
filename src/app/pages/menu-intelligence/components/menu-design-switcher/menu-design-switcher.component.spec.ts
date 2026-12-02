import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule, Palette } from 'lucide-angular'
import type { MenuDesign } from '@models/menu-design.model'
import { TranslationService } from '@services/translation.service'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MenuDesignSwitcherComponent } from './menu-design-switcher.component'

const design = (_id: string, name: string) => ({ ...baseDesign('modern'), _id, name }) as MenuDesign

describe('MenuDesignSwitcherComponent', () => {
  let fixture: ComponentFixture<MenuDesignSwitcherComponent>
  let picked: string[]
  let edits: number

  const root = () => fixture.nativeElement as HTMLElement
  const pill = () => root().querySelector('[data-testid="menu-design-switcher"]') as HTMLButtonElement
  const rows = () => Array.from(root().querySelectorAll<HTMLElement>('[role="option"]'))
  const rowTexts = () => rows().map((row) => row.textContent?.trim())

  async function render(designs: MenuDesign[], current: MenuDesign | null): Promise<void> {
    fixture.componentRef.setInput('designs', designs)
    fixture.componentRef.setInput('current', current)
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function open(): Promise<void> {
    pill().click()
    await settle()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuDesignSwitcherComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Palette })],
      providers: [{ provide: TranslationService, useValue: { translate: (key: string) => key } }]
    }).compileComponents()
    fixture = TestBed.createComponent(MenuDesignSwitcherComponent)
    document.body.appendChild(root())
    picked = []
    edits = 0
    fixture.componentInstance.picked.subscribe((id) => picked.push(id))
    fixture.componentInstance.editChosen.subscribe(() => edits++)
  })

  afterEach(() => root().remove())

  const wedding = design('d1', 'Wedding')
  const lunch = design('d2', 'Lunch')

  it('names the current design on the pill', async () => {
    await render([wedding, lunch], lunch)
    expect(pill().textContent?.trim()).toBe('Lunch')
    expect(rows().length).toBe(0)
  })

  it('lists the plain look, the designs, then "edit designs"; a pick emits its id and gives focus back', async () => {
    await render([wedding, lunch], wedding)
    await open()
    expect(rowTexts()).toEqual(['menu_design_base_name', 'Wedding', 'Lunch', 'menu_design_edit_designs'])

    rows()[2].click()
    await settle()

    expect(picked).toEqual(['d2'])
    expect(rows().length).toBe(0)
    expect(document.activeElement).toBe(pill())
  })

  it('emits base for the plain look', async () => {
    await render([wedding, lunch], wedding)
    await open()
    rows()[0].click()
    await settle()
    expect(picked).toEqual(['base'])
  })

  it('keeps "edit designs" under a search and emits editChosen for it', async () => {
    await render([wedding, lunch], wedding)
    await open()
    const search = root().querySelector('#menu-design-search') as HTMLInputElement
    search.value = 'lun'
    search.dispatchEvent(new Event('input'))
    await settle()
    expect(rowTexts()).toEqual(['Lunch', 'menu_design_edit_designs'])

    rows()[1].click()
    await settle()

    expect(edits).toBe(1)
    expect(picked).toEqual([])
  })

  it('names the plain look on the pill and offers it when the business has no design', async () => {
    await render([], null)
    expect(pill().textContent?.trim()).toBe('menu_design_base_name')
    await open()
    expect(rowTexts()).toEqual(['menu_design_base_name', 'menu_design_edit_designs'])
  })

  it('closes on Escape and gives focus back to the pill', async () => {
    await render([wedding], wedding)
    await open()
    const search = root().querySelector('#menu-design-search') as HTMLInputElement
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await settle()
    expect(root().querySelector('#menu-design-search')).toBeNull()
    expect(document.activeElement).toBe(pill())
  })
})
