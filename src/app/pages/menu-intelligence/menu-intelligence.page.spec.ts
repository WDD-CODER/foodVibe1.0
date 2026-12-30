import { Location } from '@angular/common'
import { Component, NO_ERRORS_SCHEMA, forwardRef, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import {
  ControlValueAccessor,
  FormArray,
  FormBuilder,
  FormGroup,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule
} from '@angular/forms'
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router'
import { LucideAngularModule, Palette } from 'lucide-angular'
import { EMPTY } from 'rxjs'
import { TextareaAutoGrowDirective } from '@directives/textarea-auto-grow.directive'
import type { MenuDesign } from '@models/menu-design.model'
import type { MenuEvent } from '@models/menu-event.model'
import type { ModuleKey } from '@schemas/modules-pure'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { AddItemModalService } from '@services/add-item-modal.service'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { ExportService } from '@services/export.service'
import { HeroFabService } from '@services/hero-fab.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuDesignDataService } from '@services/menu-design-data.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { MenuEventTypeService } from '@services/menu-event-type.service'
import { MenuIntelligenceService } from '@services/menu-intelligence.service'
import { MenuSectionCategoriesService } from '@services/menu-section-categories.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { AiMenuModalService } from 'src/app/shared/ai-menu-modal/ai-menu-modal.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { EventPlanService } from '../../core/engine/event-plan.service'
import { MenuDesignSwitcherComponent } from './components/menu-design-switcher/menu-design-switcher.component'
import { MenuIntelligencePage } from './menu-intelligence.page'
import { MenuAiFlowService } from './services/menu-ai-flow.service'
import { MenuEventSaveService } from './services/menu-event-save.service'
import { MenuPickerSearchService } from './services/menu-picker-search.service'
import { MenuPortionsService } from './services/menu-portions.service'
import type { TourDef } from '../../shared/tour/tour.types'

/** Stands in for the serving-style dropdown, which only has to accept the form control. */
@Component({
  selector: 'app-custom-select',
  standalone: true,
  template: '',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectStubComponent), multi: true }]
})
class SelectStubComponent implements ControlValueAccessor {
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

/** The parts of the page these cases reach into. */
interface PageUnderTest {
  form_: FormGroup
  buildEventFromForm(): Omit<MenuEvent, '_id'>
  hasRealChanges(): boolean
  saveAndWait(): Promise<boolean>
  openDesigner(): Promise<void>
  liveEvent_(): MenuEvent
}

const design = (_id: string, name: string, createdAt: number): MenuDesign =>
  ({
    ...baseDesign('classic'),
    fixedTexts: { businessName: 'Business ' + name, contactLine: 'Contact ' + name },
    logo: { url: 'https://res.cloudinary.com/demo/logo.png', size: 'l', placement: 'top' },
    _id,
    name,
    createdAt
  }) as MenuDesign

const storedEvent = (extra: Partial<MenuEvent> = {}): MenuEvent => ({
  _id: 'ev1',
  name: 'Dinner',
  eventType: 'wedding',
  servingType: 'plated_course',
  guestCount: 40,
  sections: [{ _id: 's1', name: 'starters', sortOrder: 1, items: [] }],
  subtitle: 'A summer evening',
  bottomNote: 'Prices include VAT',
  ...extra
})

describe('MenuIntelligencePage — menu design (plan 769)', () => {
  let fixture: ComponentFixture<MenuIntelligencePage>
  let page: PageUnderTest
  let userMsg: jasmine.SpyObj<UserMsgService>
  let updateMenuEvent: jasmine.Spy
  let navigate: jasmine.Spy
  let ensureLoaded: jasmine.Spy
  let planFor: jasmine.Spy

  const businessDoc = signal<{ menuDesign: { defaultDesignId: string }; settings?: { vatRatePct: number } }>({
    menuDesign: { defaultDesignId: 'd2' }
  })
  /** A third design with a picture; the address answers nothing, so the sheet keeps the A4 picture shape. */
  const pictured = {
    ...design('d3', 'Picture', 3),
    background: {
      kind: 'image',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/none-777.png',
      imageFit: 'cover',
      veil: 0.3
    }
  } as MenuDesign

  async function render(
    options: {
      modules?: ModuleKey[]
      event?: MenuEvent
      loadFails?: boolean
      /** The read of the saved event itself fails (plan 878). */
      eventFails?: boolean
      defaultDesignId?: string
      /** The address is the new-menu one: no `:id`, as before a first save. */
      noRouteId?: boolean
      /** The event is also in the loaded list (the page's stored copy). */
      listed?: boolean
    } = {}
  ): Promise<void> {
    businessDoc.set({ menuDesign: { defaultDesignId: options.defaultDesignId ?? 'd2' } })
    const modules: ModuleKey[] = options.modules ?? ['events', 'menu_design']
    const event = options.event ?? storedEvent()
    const loadFailed = signal(false)
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
    updateMenuEvent = jasmine.createSpy('updateMenuEvent').and.callFake(async (saved: MenuEvent) => saved)
    navigate = jasmine.createSpy('navigate').and.resolveTo(true)
    planFor = jasmine.createSpy('planFor').and.returnValue({})
    ensureLoaded = jasmine.createSpy('ensureLoaded').and.callFake(async () => loadFailed.set(!!options.loadFails))

    await TestBed.configureTestingModule({
      imports: [MenuIntelligencePage, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Palette })],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap(options.noRouteId ? {} : { id: event._id }),
              queryParamMap: convertToParamMap({})
            }
          }
        },
        // The real one would rewrite the test runner's own address.
        { provide: Location, useValue: { replaceState: () => undefined } },
        { provide: Router, useValue: { events: EMPTY, navigate, url: '/menu-intelligence/m1' } },
        { provide: KitchenStateService, useValue: { recipes_: signal([]), products_: signal([]) } },
        {
          provide: MenuEventDataService,
          useValue: {
            allMenuEvents_: signal(options.listed ? [event] : []),
            getMenuEventById: async () => {
              if (options.eventFails) throw new Error('500')
              return event
            },
            updateMenuEvent,
            addMenuEvent: async (added: Omit<MenuEvent, '_id'>) => ({ ...added, _id: 'new1' })
          }
        },
        { provide: MenuIntelligenceService, useValue: { hydrateDerivedPortions: (e: unknown) => e } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: AddItemModalService, useValue: {} },
        { provide: MetadataRegistryService, useValue: { allMenuTypes_: signal([]), getMenuTypeFields: () => [] } },
        { provide: MenuSectionCategoriesService, useValue: { sectionCategories_: signal([]) } },
        { provide: MenuEventTypeService, useValue: { allEventTypes_: signal([]) } },
        { provide: EventPlanService, useValue: { planFor, costFor: () => ({ cost: 0 }) } },
        { provide: ExportService, useValue: {} },
        { provide: HeroFabService, useValue: { setPageActions: () => {}, clearPageActions: () => {} } },
        { provide: ConfirmModalService, useValue: {} },
        { provide: AiMenuModalService, useValue: {} },
        { provide: MenuEventSaveService, useValue: { prepareForSave: (e: unknown) => e } },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        { provide: ModuleService, useValue: { has: (key: ModuleKey) => modules.includes(key) } },
        {
          provide: MenuDesignDataService,
          useValue: {
            allDesigns_: signal([design('d1', 'Wedding', 1), design('d2', 'Lunch', 2), pictured]),
            loadFailed_: loadFailed,
            ensureLoaded
          }
        },
        { provide: BusinessService, useValue: { business_: businessDoc } }
      ]
    })
      .overrideComponent(MenuIntelligencePage, {
        set: {
          // The page's own markup with only the pieces these cases read; the other children stay unknown tags.
          imports: [
            ReactiveFormsModule,
            TranslatePipe,
            TextareaAutoGrowDirective,
            MenuDesignSwitcherComponent,
            SelectStubComponent
          ],
          schemas: [NO_ERRORS_SCHEMA],
          providers: [
            { provide: MenuAiFlowService, useValue: { init: () => {} } },
            { provide: MenuPickerSearchService, useValue: { dish: { query: () => '' } } },
            {
              provide: MenuPortionsService,
              useValue: {
                bind: () => {},
                remember: () => {},
                at: () => undefined,
                snapshots: () => ({}),
                byItem: () => new Map()
              }
            }
          ]
        }
      })
      .compileComponents()

    fixture = TestBed.createComponent(MenuIntelligencePage)
    page = fixture.componentInstance as unknown as PageUnderTest
    await settle()
  }

  async function settle(): Promise<void> {
    for (let pass = 0; pass < 3; pass++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
    fixture.detectChanges()
  }

  /** Opens the switcher and picks the row of this name. */
  async function pickDesign(name: string): Promise<void> {
    switcher()!.click()
    await settle()
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]'))
    rows.find((row) => row.textContent?.trim() === name)!.click()
    await settle()
  }

  const query = <T extends Element = HTMLElement>(selector: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(selector)
  const paper = () => query('.paper')!
  const switcher = () => query('[data-testid="menu-design-switcher"]')
  const subtitleInput = () => query<HTMLInputElement>('#menu-focus-subtitle')
  const noteBox = () => query<HTMLTextAreaElement>('.menu-bottom-note')

  describe('plan 923: a new event opens on the Israel day', () => {
    afterEach(() => jasmine.clock().uninstall())

    for (const [moment, day] of [
      ['2026-12-16T22:30:00Z', '2026-12-17'],
      ['2026-12-31T22:30:00Z', '2027-01-01']
    ]) {
      it(`at ${moment} the date box holds ${day}`, async () => {
        jasmine.clock().mockDate(new Date(moment))

        await render({ noRouteId: true })

        expect(page.form_.value.eventDate).toBe(day)
      })
    }
  })

  it('plan 878: a failed event load shows the error with retry, not an empty menu', async () => {
    await render({ eventFails: true })

    expect(query('app-empty-state')).not.toBeNull()
    expect(query('.paper')).toBeNull()
    expect(page.hasRealChanges()).toBeFalse()
  })

  it('plan 925: the live event carries the saved id, so the engine finds the stored supplier moves', async () => {
    await render()

    expect(page.liveEvent_()._id).toBe('ev1')
    expect(planFor.calls.mostRecent().args[0]._id).toBe('ev1')
  })

  it('plan 921: saving a finished event again keeps the VAT rate of its stored cache', async () => {
    const pricing = {
      foodCost: 0,
      revenue: 4237.29,
      grossRevenue: 5000,
      profit: 4237.29,
      profitPct: 100,
      partial: false,
      computedAt: 1
    }
    await render({
      listed: true,
      event: storedEvent({ stage: 'finished', guestCount: 50, pricePerGuest: 118, pricing })
    })

    businessDoc.set({ ...businessDoc(), settings: { vatRatePct: 17 } })
    query<HTMLButtonElement>('.pill--save')!.click()
    await settle()

    const saved = updateMenuEvent.calls.mostRecent().args[0] as MenuEvent
    expect(saved.pricing?.vatRatePct).toBe(18)
    expect(saved.pricing?.revenue).toBeCloseTo(5000, 2)
  })

  it('plan 925: a new menu has an empty id', async () => {
    await render({ noRouteId: true })

    expect(page.liveEvent_()._id).toBe('')
  })

  describe('plan 938: every course needs a name, on the first save too', () => {
    const fb = new FormBuilder()
    const courses = () => page.form_.get('sections') as FormArray<FormGroup>
    const addDish = (course: number) =>
      (courses().at(course).get('items') as FormArray).push(
        fb.group({ recipeId: ['r1'], recipeType: ['dish'], unlinkedName: [''] })
      )
    const emptyCourse = () => fb.group({ _id: ['s2'], name: [''], sortOrder: [2], items: fb.array<FormGroup>([]) })
    const save = async () => {
      query<HTMLButtonElement>('.pill--save')!.click()
      await settle()
    }
    const heading = () => query('#section-title-0')!
    const line = () => query('.section-header .c-field-error')

    it('refuses the first save and marks the heading, then saves once named, and again with 14 guests', async () => {
      await render({ noRouteId: true })
      const add = spyOn(TestBed.inject(MenuEventDataService), 'addMenuEvent').and.callFake(async (event) => ({
        ...event,
        _id: 'new1'
      }))
      page.form_.patchValue({ guestCount: 12 })
      addDish(0)

      await save()

      expect(add).not.toHaveBeenCalled()
      expect(heading().classList).toContain('is-missing')
      expect(line()!.textContent?.trim()).toBe('menu_section_needs_name')
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('menu_missing_fields: menu_field_course_name')

      courses().at(0).get('name')!.setValue('מנות עיקריות')
      await settle()
      expect(heading().classList).not.toContain('is-missing')
      expect(line()).toBeNull()
      await save()
      expect(add).toHaveBeenCalledTimes(1)
      const added = add.calls.mostRecent().args[0]

      TestBed.resetTestingModule()
      await render({ event: { ...added, _id: 'ev1' } })
      page.form_.patchValue({ guestCount: 14 })
      await save()
      expect(updateMenuEvent.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ guestCount: 14 }))
    })

    it('drops a course with no name and no dish, and saves', async () => {
      await render()
      courses().push(emptyCourse())

      await save()

      const saved = updateMenuEvent.calls.mostRecent().args[0] as MenuEvent
      expect(saved.sections.map((s) => s.name)).toEqual(['starters'])
    })

    it('refuses a course added without the rule (the AI builds them so)', async () => {
      await render()
      courses().push(emptyCourse())
      addDish(1)

      await save()

      expect(updateMenuEvent).not.toHaveBeenCalled()
      expect(query('#section-title-1')!.classList).toContain('is-missing')
      expect(heading().classList).not.toContain('is-missing')
    })
  })

  describe('with the menu_design module off', () => {
    it('shows the plain sheet, no switcher and no printed texts, and asks for no designs', async () => {
      await render({ modules: ['events'] })

      expect(paper().classList).not.toContain('paper--designed')
      expect(paper().getAttribute('style') ?? '').not.toContain('--md-')
      expect(switcher()).toBeNull()
      expect(subtitleInput()).toBeNull()
      expect(noteBox()).toBeNull()
      expect(query('.sheet-logo')).toBeNull()
      expect(query('.info-menu-divider')!.textContent?.trim()).toBe('✦')
      expect(ensureLoaded).not.toHaveBeenCalled()
    })

    it('keeps the stored design and texts in the saved menu', async () => {
      await render({ modules: ['events'], event: storedEvent({ designId: 'd1' }) })

      expect(page.buildEventFromForm()).toEqual(
        jasmine.objectContaining({
          designId: 'd1',
          subtitle: 'A summer evening',
          bottomNote: 'Prices include VAT'
        })
      )
    })

    it('needs the events module too', async () => {
      await render({ modules: ['menu_design'] })

      expect(paper().classList).not.toContain('paper--designed')
      expect(subtitleInput()).toBeNull()
      expect(ensureLoaded).not.toHaveBeenCalled()
    })
  })

  describe('with both modules on', () => {
    it('paints the business default design on the sheet, with the switcher and both texts', async () => {
      await render()

      expect(paper().classList).toContain('paper')
      expect(paper().classList).toContain('paper--designed')
      expect(paper().classList).toContain('paper--frame-double')
      expect(paper().style.getPropertyValue('--md-page')).toBe(baseDesign('classic').colors.page)
      expect(paper().style.getPropertyValue('--paper-sheet')).toBe('var(--md-page)')
      expect(query('.dish-list')!.style.getPropertyValue('--font-serif')).toBe('var(--md-font-dish)')
      expect(query('.dish-list')!.style.getPropertyValue('--color-ink')).toBe('var(--md-text)')
      expect(switcher()!.textContent?.trim()).toBe('Lunch')
      expect(subtitleInput()).not.toBeNull()
      expect(noteBox()).not.toBeNull()
      expect(query('.sheet-logo')!.classList).toContain('sheet-logo--l')
      expect(query('.sheet-business')!.textContent?.trim()).toBe('Business Lunch')
      expect(query('.sheet-contact')!.textContent?.trim()).toBe('Contact Lunch')
    })

    it('loads each font of the design once', async () => {
      await render()

      const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[data-menu-fonts]'))
      const families = links.flatMap((link) => link.getAttribute('data-menu-fonts')!.split('|'))
      expect(families).toContain('Frank Ruhl Libre')
      expect(families).toContain('David Libre')
      expect(new Set(families).size).toBe(families.length)
    })

    it('loads the subtitle and bottom note from the event and writes them back', async () => {
      await render()

      expect(subtitleInput()!.value).toBe('A summer evening')
      expect(noteBox()!.value).toBe('Prices include VAT')
      const built = page.buildEventFromForm()
      expect(built.subtitle).toBe('A summer evening')
      expect(built.bottomNote).toBe('Prices include VAT')
      expect(page.hasRealChanges()).toBeFalse()
    })

    it('writes neither text for a menu that has none', async () => {
      await render({ event: storedEvent({ subtitle: undefined, bottomNote: undefined }) })

      const built = page.buildEventFromForm()
      expect('subtitle' in built).toBeFalse()
      expect('bottomNote' in built).toBeFalse()
    })

    it('shows the current default on a menu without a design and writes it on save, without a change before', async () => {
      await render()

      expect(switcher()!.textContent?.trim()).toBe('Lunch')
      expect(page.hasRealChanges()).toBeFalse()
      expect(page.buildEventFromForm().designId).toBe('d2')
    })

    it('keeps the saved design when the default changes afterwards', async () => {
      await render()
      await page.saveAndWait()
      expect(updateMenuEvent.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ designId: 'd2' }))

      businessDoc.set({ menuDesign: { defaultDesignId: 'd1' } })
      await settle()

      expect(switcher()!.textContent?.trim()).toBe('Lunch')
      expect(page.buildEventFromForm().designId).toBe('d2')
      expect(page.hasRealChanges()).toBeFalse()
    })

    it('writes the worn design in place of a deleted one', async () => {
      await render({ event: storedEvent({ designId: 'gone' }) })

      expect(page.buildEventFromForm().designId).toBe('d2')
    })

    it('writes base for a menu that wears the plain look', async () => {
      await render({ event: storedEvent({ designId: 'base' }) })

      expect(switcher()!.textContent?.trim()).toBe('menu_design_base_name')
      expect(paper().classList).toContain('paper--designed')
      expect(query('.sheet-business')).toBeNull()
      expect(page.buildEventFromForm().designId).toBe('base')
    })

    it('writes base for a menu without a design when the default is the plain look', async () => {
      await render({ defaultDesignId: 'base' })

      expect(page.buildEventFromForm().designId).toBe('base')
    })

    it('puts the bottom note, then the contact line, last on the sheet', async () => {
      await render()

      const footer = query('.paper-inner')!.lastElementChild!
      expect(footer.classList).toContain('sheet-footer')
      expect(Array.from(footer.children).map((child) => child.className.split(' ')[0])).toEqual([
        'menu-bottom-note',
        'sheet-contact'
      ])
      expect(footer.querySelector('[data-testid="menu-bottom-note"]')).not.toBeNull()
    })

    it('sends a cleared text as empty, so the update does not keep the old one', async () => {
      await render()
      page.form_.patchValue({ subtitle: '' })

      await page.saveAndWait()

      expect(updateMenuEvent.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({ subtitle: '', bottomNote: 'Prices include VAT' })
      )
    })

    it('switching the design sets designId, repaints the sheet and marks the form dirty', async () => {
      await render()
      expect(page.form_.dirty).toBeFalse()

      await pickDesign('Wedding')

      expect(page.form_.get('designId')!.value).toBe('d1')
      expect(page.form_.dirty).toBeTrue()
      expect(page.hasRealChanges()).toBeTrue()
      expect(page.buildEventFromForm().designId).toBe('d1')
      expect(switcher()!.textContent?.trim()).toBe('Wedding')
      expect(query('.sheet-business')!.textContent?.trim()).toBe('Business Wedding')
    })

    it('switching to the plain look writes base and marks the form dirty', async () => {
      await render()

      await pickDesign('menu_design_base_name')

      expect(page.form_.dirty).toBeTrue()
      expect(page.buildEventFromForm().designId).toBe('base')
      expect(switcher()!.textContent?.trim()).toBe('menu_design_base_name')
    })

    it('opens the designer on the worn design without saving an unchanged menu', async () => {
      await render()

      await page.openDesigner()

      expect(updateMenuEvent).not.toHaveBeenCalled()
      expect(navigate).toHaveBeenCalledWith(['/menu-design', 'd2'], {
        queryParams: { returnUrl: '/menu-intelligence/m1' }
      })
    })

    it('a menu saved here for the first time is the designer return address (plan 782)', async () => {
      await render({ noRouteId: true })
      page.form_.patchValue({ subtitle: 'New' })

      await page.openDesigner()

      expect(navigate.calls.mostRecent().args[1]).toEqual({ queryParams: { returnUrl: '/menu-intelligence/new1' } })
    })

    it('saves a changed menu before opening the designer', async () => {
      await render()
      page.form_.patchValue({ subtitle: 'New' })

      await page.openDesigner()

      expect(updateMenuEvent).toHaveBeenCalledBefore(navigate)
      expect(navigate).toHaveBeenCalledWith(['/menu-design', 'd2'], {
        queryParams: { returnUrl: '/menu-intelligence/m1' }
      })
    })

    it('lays a picture over a sheet of at least an A4 page, with the bottom note on its bottom edge', async () => {
      await render({ event: storedEvent({ designId: 'd3', bottomNote: 'Note' }) })
      const host = fixture.nativeElement as HTMLElement
      host.style.display = 'block'
      host.style.inlineSize = '600px'
      document.body.appendChild(host)
      await settle()

      const style = getComputedStyle(paper())
      const box = paper().getBoundingClientRect()
      const note = query('.sheet-contact')!.getBoundingClientRect()
      expect(style.borderImageSource).toContain('none-777.png')
      expect(style.borderImageRepeat).toBe('stretch round')
      expect(parseFloat(style.borderImageWidth)).toBeCloseTo(box.width * 0.31114, 0)
      expect(parseFloat(style.paddingBottom)).toBeCloseTo(box.width * 0.31114, 0)
      expect(box.height).toBeGreaterThanOrEqual(box.width * 1.414)
      expect(box.bottom - note.bottom).toBeGreaterThanOrEqual(0)
      // The frame of the design lies between the last line and the bottom padding.
      const frame = parseFloat(getComputedStyle(query('.paper-inner')!).borderBottomWidth)
      expect(box.bottom - note.bottom).toBeLessThanOrEqual(parseFloat(style.paddingBottom) + frame + 1)
      host.remove()
    })

    it('keeps the plain paper and shows an error when the designs cannot load', async () => {
      await render({ loadFails: true })

      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('menu_design_load_failed')
      expect(paper().classList).not.toContain('paper--designed')
      expect(switcher()).toBeNull()
      expect(subtitleInput()).not.toBeNull()
    })
  })
})

describe('event editor tour for staff (plan 1034)', () => {
  it('has no step that speaks of money', async () => {
    const tours = (await (await fetch('/assets/data/tours.he.json')).json()) as TourDef[]
    const steps = tours.find((t) => t.id === 'event-editor')!.steps.filter((s) => !s.ownerOnly)
    expect(steps.filter((s) => /עלות|מחיר|רווח|₪/.test(s.title + ' ' + s.text))).toEqual([])
  })
})
