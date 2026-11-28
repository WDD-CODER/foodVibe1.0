import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ImageUp, LucideAngularModule } from 'lucide-angular'
import { menuDesignDraftSchema, type MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { MENU_FONT_CATALOG } from '@schemas/menu-design/menu-font-catalog'
import { MENU_FONTS } from '@schemas/menu-design/menu-fonts'
import { CloudinaryService } from '@services/cloudinary.service'
import { LoggingService } from '@services/logging.service'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MenuDesignerComponent } from './menu-designer.component'

/** Plan 774: the font search of the menu designer, one per slot, over every Google font that writes Hebrew. */
describe('MenuDesignerComponent font search', () => {
  let fixture: ComponentFixture<MenuDesignerComponent>
  let component: MenuDesignerComponent

  const slot = (name: string): HTMLElement => fixture.nativeElement.querySelector(`[data-font-slot="${name}"]`)
  const all = (selector: string): HTMLElement[] => Array.from(slot('dish').querySelectorAll(selector))
  const rows = (): string[] => all('[role="option"]').map((row) => row.textContent!.trim())
  const search = (): HTMLInputElement => slot('dish').querySelector('input')!
  const chosen = (name: string): HTMLElement => slot(name).querySelector('[data-font-chosen]')!
  const design = (): MenuDesignDraft => component.design()
  const preview = (): string => fixture.nativeElement.querySelector('iframe').srcdoc
  const links = (): HTMLLinkElement[] => Array.from(document.head.querySelectorAll('link[data-menu-fonts]'))
  const loaded = (): string[] => links().flatMap((link) => link.getAttribute('data-menu-fonts')!.split('|'))

  const open = (): void => {
    search().dispatchEvent(new Event('focus'))
    fixture.detectChanges()
  }

  const type = (value: string): void => {
    search().value = value
    search().dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  const pickFirst = (): void => {
    all('[role="option"]')[0].click()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    links().forEach((link) => link.remove())
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((key: string | undefined) => key ?? '')

    await TestBed.configureTestingModule({
      imports: [MenuDesignerComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ImageUp })],
      providers: [
        {
          provide: CloudinaryService,
          useValue: jasmine.createSpyObj<CloudinaryService>('CloudinaryService', ['upload'])
        },
        { provide: ModuleService, useValue: { modules_: () => [] } },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg'])
        },
        { provide: TranslationService, useValue: translation },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(MenuDesignerComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('design', baseDesign('classic'))
    fixture.detectChanges()
    // Plan 775: the searches sit in the fine-tune section, which starts closed.
    fixture.nativeElement.querySelector('[data-testid="menu-design-fine-tune"]').click()
    fixture.detectChanges()
  })

  it('has one search per slot, writes each chosen font in itself and keeps the lists closed', () => {
    const slots = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('[data-font-slot]'))
    expect(slots.map((s) => s.dataset['fontSlot'])).toEqual(['title', 'section', 'dish'])
    expect(chosen('dish').textContent?.trim()).toBe('David Libre')
    expect(chosen('dish').style.fontFamily).toContain('David Libre')
    expect(fixture.nativeElement.querySelectorAll('[role="option"]').length).toBe(0)
  })

  it('loads the chosen fonts into the page, and no other', () => {
    expect(loaded()).toEqual(['Frank Ruhl Libre', 'David Libre'])
  })

  it('shows the whole catalog, the curated fonts first as suggestions, each row in its own font', () => {
    open()
    expect(rows().length).toBe(MENU_FONT_CATALOG.length)
    expect(rows().slice(0, MENU_FONTS.length)).toEqual(MENU_FONTS.map((font) => font.family))
    expect(all('.search-combobox__group').map((group) => group.textContent!.trim())).toEqual([
      'menu_design_font_suggested',
      'menu_design_font_more'
    ])
    for (const row of all('[role="option"] span[dir="ltr"]')) {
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
    expect(slot('dish').querySelector('.search-combobox__empty')!.textContent?.trim()).toBe('menu_design_font_no_match')
  })

  it('applies a pick to its slot only, shows it on the sample menu and empties the search', () => {
    open()
    type('gveret')
    pickFirst()
    expect(design().fonts).toEqual({ ...baseDesign('classic').fonts, dish: 'Gveret Levin' })
    expect(preview()).toContain('--md-font-dish: "Gveret Levin", cursive')
    expect(menuDesignDraftSchema.safeParse(design()).success).toBeTrue()
    expect(chosen('dish').textContent?.trim()).toBe('Gveret Levin')
    expect(loaded()).toContain('Gveret Levin')
    expect(search().value).toBe('')
    expect(rows()).toEqual([])
  })

  it('shows the list again on a tap into the search after a pick', () => {
    open()
    pickFirst()
    expect(rows()).toEqual([])
    search().click()
    fixture.detectChanges()
    expect(rows().length).toBe(MENU_FONT_CATALOG.length)
  })

  it('shows the family of an older design saved with a font id', () => {
    const fonts = { ...baseDesign('classic').fonts, dish: 'amatic-sc' }
    fixture.componentRef.setInput('design', { ...baseDesign('classic'), fonts })
    fixture.detectChanges()
    expect(chosen('dish').textContent?.trim()).toBe('Amatic SC')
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
    const before = loaded()

    open()
    expect(seen.length).toBe(MENU_FONT_CATALOG.length)
    expect(loaded()).toEqual(before)
    for (const { row, report } of seen.slice(0, 3)) {
      report(
        [{ isIntersecting: true, target: row } as unknown as IntersectionObserverEntry],
        null as unknown as IntersectionObserver
      )
    }
    setTimeout(() => {
      const first = MENU_FONTS.slice(0, 3).map((font) => font.family)
      expect(links().at(-1)!.getAttribute('data-menu-fonts')).toBe(first.join('|'))
      expect(links().length).toBe(2)
      done()
    })
  })
})
