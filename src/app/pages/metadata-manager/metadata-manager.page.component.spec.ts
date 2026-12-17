import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { MetadataManagerComponent } from './metadata-manager.page.component'
import { UnitRegistryService } from '@services/unit-registry.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { ProductDataService } from '@services/product-data.service'
import { LucideAngularModule, ListChecks } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { signal, type Type } from '@angular/core'
import { TranslationService } from '@services/translation.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { LogisticsItemManagerComponent } from './components/logistics-item-manager/logistics-item-manager.component'
import { AiModelManagerComponent } from './components/ai-model-manager/ai-model-manager.component'
import { CoefficientManagerComponent } from './components/coefficient-manager/coefficient-manager.component'
import { UserManagementComponent } from './components/user-management/user-management.component'
import { BusinessService } from '@services/business.service'
import { TaxonomyStore } from '@services/taxonomy-store.service'

describe('MetadataManagerPageComponent', () => {
  let component: MetadataManagerComponent
  let fixture: ComponentFixture<MetadataManagerComponent>
  let metadataRegistrySpy: jasmine.SpyObj<MetadataRegistryService>
  let productDataSpy: jasmine.SpyObj<ProductDataService>
  let unitRegistrySpy: jasmine.SpyObj<UnitRegistryService>
  let translationMock: { translate: (k: string) => string; updateDictionary: jasmine.Spy }

  // LOGIC CHANGE: Standardized English keys for Mock Signals
  const mockUnits = signal(['gram', 'ml'])
  const mockAllergens = signal(['gluten', 'nuts'])
  const mockCategories = signal(['vegetables', 'meat'])
  const mockLabels = signal([{ key: 'label1', color: '#ccc' }])
  const mockCourses = signal<{ key: string; color: string }[]>([])
  const mockMenuTypes = signal<{ key: string; fields?: string[] }[]>([])
  const mockProducts = signal([])

  beforeEach(async () => {
    // Mocking Services
    // REPLACEMENT: Changed 'allUnits_' to 'allUnitKeys_' to match the refactored Service
    unitRegistrySpy = jasmine.createSpyObj(
      'UnitRegistryService',
      ['getConversion', 'registerUnit', 'renameUnit', 'updateUnitRate'],
      { allUnitKeys_: mockUnits }
    )
    translationMock = { translate: (k: string) => k || '', updateDictionary: jasmine.createSpy('updateDictionary') }
    unitRegistrySpy.getConversion.and.returnValue(1)

    metadataRegistrySpy = jasmine.createSpyObj(
      'MetadataRegistryService',
      ['registerAllergen', 'getLabelColor', 'renameCategory', 'renameMenuType'],
      {
        allAllergens_: mockAllergens,
        allCategories_: mockCategories,
        allLabels_: mockLabels,
        courses_: mockCourses,
        allMenuTypes_: mockMenuTypes
      }
    )
    metadataRegistrySpy.getLabelColor.and.returnValue('#999')

    productDataSpy = jasmine.createSpyObj('ProductDataService', ['reloadFromStorage'], {
      allProducts_: mockProducts
    })

    await TestBed.configureTestingModule({
      imports: [MetadataManagerComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UnitRegistryService, useValue: unitRegistrySpy },
        { provide: MetadataRegistryService, useValue: metadataRegistrySpy },
        { provide: ProductDataService, useValue: productDataSpy },
        { provide: TranslationService, useValue: translationMock }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(MetadataManagerComponent)
    component = fixture.componentInstance
    // The page lists all 14 sections for an owner who is the platform admin; plan 426 / 477 tests below flip this.
    TestBed.inject(UserService)._saveUserLocal({
      _id: 'u1',
      name: 'u',
      email: 'u@x',
      isPlatformAdmin: true,
      businessRole: 'owner'
    })

    fixture.detectChanges()
  })

  // The owner user above is saved to sessionStorage; clear it so later specs do not start signed in (plan 916).
  afterEach(() => {
    TestBed.inject(UserService)._saveUserLocal(null)
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('platform-admin sections (plan 426)', () => {
    const setPlatformAdmin = (isPlatformAdmin: boolean) => {
      TestBed.inject(UserService)._saveUserLocal({ _id: 'u1', name: 'u', email: 'u@x', isPlatformAdmin })
      fixture.detectChanges()
    }
    const tabLabels = () =>
      fixture.debugElement.queryAll(By.css('.mm-jump-nav .c-chip--tab')).map((b) => b.nativeElement.textContent.trim())

    it('hides user management, AI models and their jump tabs when the user is not a platform admin', () => {
      setPlatformAdmin(false)
      const host: HTMLElement = fixture.nativeElement
      expect(host.querySelector('#mm-sec-user')).toBeNull()
      expect(host.querySelector('#mm-sec-ai-models')).toBeNull()
      expect(tabLabels()).not.toContain('user_management')
      expect(tabLabels()).not.toContain('ai_model_manager')
    })

    it('shows them, and their jump tabs, for a platform admin', () => {
      setPlatformAdmin(true)
      const host: HTMLElement = fixture.nativeElement
      expect(host.querySelector('#mm-sec-user')).not.toBeNull()
      expect(host.querySelector('#mm-sec-ai-models')).not.toBeNull()
      expect(tabLabels()).toContain('user_management')
      expect(tabLabels()).toContain('ai_model_manager')
    })
  })

  describe('staff-stages card (plan 477)', () => {
    const setRole = (businessRole: 'owner' | 'staff') => {
      TestBed.inject(UserService)._saveUserLocal({ _id: 'u1', name: 'u', email: 'u@x', businessRole })
      fixture.detectChanges()
    }
    const tabLabels = () =>
      fixture.debugElement.queryAll(By.css('.mm-jump-nav .c-chip--tab')).map((b) => b.nativeElement.textContent.trim())

    it('shows the card and its jump tab to the owner, after the coefficients card', () => {
      setRole('owner')
      const host: HTMLElement = fixture.nativeElement
      const card = host.querySelector('#mm-sec-staff-stages')
      expect(card).not.toBeNull()
      expect(host.querySelector('#mm-sec-coefficients')?.nextElementSibling).toBe(card)
      expect(tabLabels()).toContain('metadata_staff_stages_title')
    })

    it('hides the card and its jump tab from staff', () => {
      setRole('staff')
      const host: HTMLElement = fixture.nativeElement
      expect(host.querySelector('#mm-sec-staff-stages')).toBeNull()
      expect(tabLabels()).not.toContain('metadata_staff_stages_title')
    })
  })

  describe('staff change no list (plan 918)', () => {
    const CARDS = [
      'mm-sec-unit',
      'mm-sec-category',
      'mm-sec-allergen',
      'mm-sec-label',
      'mm-sec-course',
      'mm-sec-preparation',
      'mm-sec-section',
      'mm-sec-station'
    ]
    const host = (): HTMLElement => fixture.nativeElement
    const all = (selector: string): HTMLElement[] => Array.from(host().querySelectorAll<HTMLElement>(selector))
    const locked = (el: Element): boolean => el.getAttribute('aria-disabled') === 'true'
    const setRole = (businessRole: 'owner' | 'staff'): void => {
      TestBed.inject(UserService)._saveUserLocal({ _id: 'u1', name: 'u', email: 'u@x', businessId: 'b1', businessRole })
      fixture.detectChanges()
    }
    /** Every add field, add button and serving-style tick box of the page. */
    const controls = (): HTMLElement[] => [
      ...CARDS.flatMap((id) => all(`#${id} .input-group input, #${id} .input-group button`)),
      ...all('#mm-sec-menu-type .c-card-head button'),
      ...all('#mm-sec-coefficients .coef-add input, #mm-sec-coefficients .coef-add button'),
      ...all('#mm-sec-logistics #logistics-item-text, #mm-sec-logistics .logistics-add-submit'),
      ...all('.menu-type-row input[type="checkbox"]')
    ]

    beforeEach(() => mockMenuTypes.set([{ key: 'buffet', fields: ['serving_portions'] }]))
    afterEach(() => mockMenuTypes.set([]))

    it('every add box, "הוסף" button and serving-style tick box is locked; the lists still show', () => {
      setRole('staff')
      // 8 cards x 2, the menu-type button, the event-type row (3), logistics (2), 5 tick boxes.
      expect(controls().length).toBe(27)
      expect(controls().filter((el) => !locked(el))).toEqual([])
      const box = host().querySelector<HTMLInputElement>('.menu-type-row input[type="checkbox"]')!
      const before = box.checked
      box.click()
      expect(box.checked).toBe(before)
      expect(host().querySelector('#mm-sec-category')?.textContent).toContain('vegetables')
      expect(all('#mm-sec-category button.c-chip--tap')).toEqual([])
      expect(host().querySelector('#mm-sec-category .is-locked lucide-icon')?.getAttribute('aria-label')).toBe(
        'no_permission'
      )
    })

    it('Enter in a locked add box opens nothing', () => {
      setRole('staff')
      const add = spyOn(component, 'onAddMetadata').and.resolveTo()
      host()
        .querySelector('#mm-sec-label .input-group input')!
        .dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }))
      expect(add).not.toHaveBeenCalled()
    })

    it('for the owner they all work', () => {
      setRole('owner')
      expect(controls().length).toBe(27)
      expect(controls().filter(locked)).toEqual([])
      const add = spyOn(component, 'onAddMetadata').and.resolveTo()
      host().querySelector<HTMLButtonElement>('#mm-sec-course .input-group button')!.click()
      expect(add).toHaveBeenCalledTimes(1)
    })
  })

  // Plan 385: the server re-keys referencing documents, so a rename is one term write + a reload.
  it('renames a category through the registry only, then reloads products', async () => {
    metadataRegistrySpy.renameCategory.and.resolveTo()
    productDataSpy.reloadFromStorage.and.resolveTo()
    const rename = (
      component as unknown as {
        confirmAndCascadeRename: (type: string, oldKey: string, newKey: string, scope: string) => Promise<boolean>
      }
    ).confirmAndCascadeRename.bind(component)

    expect(await rename('category', 'meat', 'fish', 'me')).toBe(true)
    expect(metadataRegistrySpy.renameCategory).toHaveBeenCalledOnceWith('meat', 'fish')
    expect(productDataSpy.reloadFromStorage).toHaveBeenCalledTimes(1)
  })

  // Plan 421 - a refused menu-type rename must not touch any menu; the server re-keys on success.
  describe('renaming a menu type', () => {
    type MenuTypeRename = {
      requireSignIn: () => boolean
      onMenuTypeRenameSaved: (o: string, n: string) => Promise<void>
    }
    const page = (): MenuTypeRename => component as unknown as MenuTypeRename
    let menuReload: jasmine.Spy
    let menuWrite: jasmine.Spy

    beforeEach(() => {
      spyOn(page(), 'requireSignIn').and.returnValue(true)
      spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(true)
      const menus = TestBed.inject(MenuEventDataService)
      menuReload = spyOn(menus, 'reloadFromStorage').and.resolveTo()
      menuWrite = spyOn(menus, 'updateMenuEvent').and.resolveTo()
    })

    it('a refused rename (to an existing type) writes no menu and does not reload', async () => {
      metadataRegistrySpy.renameMenuType.and.resolveTo(false)
      await page().onMenuTypeRenameSaved('buffet', 'plated')
      expect(metadataRegistrySpy.renameMenuType).toHaveBeenCalledOnceWith('buffet', 'plated')
      expect(menuWrite).not.toHaveBeenCalled()
      expect(menuReload).not.toHaveBeenCalled()
    })

    it('a successful rename reloads the menus once and writes none from the client', async () => {
      metadataRegistrySpy.renameMenuType.and.resolveTo(true)
      await page().onMenuTypeRenameSaved('buffet', 'banquet')
      expect(menuReload).toHaveBeenCalledTimes(1)
      expect(menuWrite).not.toHaveBeenCalled()
    })

    it('Save in the rename field renames; Cancel and blur call nothing', async () => {
      metadataRegistrySpy.renameMenuType.and.resolveTo(true)
      mockMenuTypes.set([{ key: 'buffet', fields: [] }])
      const host = fixture.nativeElement as HTMLElement
      const comp = component as unknown as { renamingMenuTypeKey_: { set: (v: string | null) => void } }
      const sel = '.menu-type-row app-inline-rename-field'
      comp.renamingMenuTypeKey_.set('buffet')
      fixture.detectChanges()
      const input = host.querySelector<HTMLInputElement>(sel + ' input')
      expect(input).not.toBeNull()
      input!.value = 'banquet'
      input!.dispatchEvent(new FocusEvent('blur'))
      await fixture.whenStable()
      expect(metadataRegistrySpy.renameMenuType).not.toHaveBeenCalled()

      host.querySelectorAll<HTMLButtonElement>(sel + ' button')[1].click()
      fixture.detectChanges()
      expect(host.querySelector(sel)).toBeNull()
      expect(metadataRegistrySpy.renameMenuType).not.toHaveBeenCalled()

      comp.renamingMenuTypeKey_.set('buffet')
      fixture.detectChanges()
      const renameInput = host.querySelector<HTMLInputElement>(sel + ' input')!
      renameInput.value = 'banquet'
      renameInput.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      host.querySelector<HTMLButtonElement>(sel + ' button')!.click()
      await fixture.whenStable()
      expect(metadataRegistrySpy.renameMenuType).toHaveBeenCalledOnceWith('buffet', 'banquet')
    })

    it('MenuEventDataService no longer has updateServingTypeForAll', () => {
      expect('updateServingTypeForAll' in TestBed.inject(MenuEventDataService)).toBeFalse()
    })
  })

  // Plan 377 — the unit edit dialog's save path.
  describe('editing a custom unit', () => {
    type UnitSave = { key: string; hebrewLabel: string; gramRate: number }
    const page = (): {
      requireSignIn: () => boolean
      editingUnit_: { (): UnitSave | null; set: (v: UnitSave | null) => void }
      onUnitEditSaved: (v: UnitSave) => Promise<void>
    } => component as unknown as ReturnType<typeof page>
    const jar: UnitSave = { key: 'jar', hebrewLabel: 'צנצנת', gramRate: 500 }
    let recipeReload: jasmine.Spy
    let dishReload: jasmine.Spy

    beforeEach(() => {
      spyOn(page(), 'requireSignIn').and.returnValue(true)
      unitRegistrySpy.renameUnit.and.resolveTo(true)
      unitRegistrySpy.updateUnitRate.and.resolveTo(true)
      productDataSpy.reloadFromStorage.and.resolveTo()
      recipeReload = spyOn(TestBed.inject(RecipeDataService), 'reloadFromStorage').and.resolveTo()
      dishReload = spyOn(TestBed.inject(DishDataService), 'reloadFromStorage').and.resolveTo()
    })

    it('key + conversion in one save: renames first, then sets the rate on the new key, then reloads all lists', async () => {
      page().editingUnit_.set(jar)
      await page().onUnitEditSaved({ key: 'crate', hebrewLabel: 'קרטון', gramRate: 750 })
      expect(unitRegistrySpy.renameUnit).toHaveBeenCalledOnceWith('jar', 'crate')
      expect(translationMock.updateDictionary).toHaveBeenCalledOnceWith('crate', 'קרטון', 'me')
      expect(unitRegistrySpy.updateUnitRate).toHaveBeenCalledOnceWith('crate', 750)
      expect(unitRegistrySpy.renameUnit).toHaveBeenCalledBefore(unitRegistrySpy.updateUnitRate)
      expect(productDataSpy.reloadFromStorage).toHaveBeenCalledTimes(1)
      expect(recipeReload).toHaveBeenCalledTimes(1)
      expect(dishReload).toHaveBeenCalledTimes(1)
    })

    it('label only: updates the dictionary, no term write, no reload', async () => {
      page().editingUnit_.set(jar)
      await page().onUnitEditSaved({ ...jar, hebrewLabel: 'צנצנת גדולה' })
      expect(translationMock.updateDictionary).toHaveBeenCalledOnceWith('jar', 'צנצנת גדולה', 'me')
      expect(unitRegistrySpy.renameUnit).not.toHaveBeenCalled()
      expect(unitRegistrySpy.updateUnitRate).not.toHaveBeenCalled()
      expect(productDataSpy.reloadFromStorage).not.toHaveBeenCalled()
    })

    it('a failed rename stops the save before the rate or dictionary change', async () => {
      unitRegistrySpy.renameUnit.and.resolveTo(false)
      page().editingUnit_.set(jar)
      await page().onUnitEditSaved({ key: 'crate', hebrewLabel: 'קרטון', gramRate: 750 })
      expect(unitRegistrySpy.updateUnitRate).not.toHaveBeenCalled()
      expect(translationMock.updateDictionary).not.toHaveBeenCalled()
    })

    // Plan 475 — two units may not show the same Hebrew name.
    it('refuses a Hebrew name another unit already shows, and writes nothing', async () => {
      const errorSpy = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      const original = translationMock.translate
      translationMock.translate = (k: string) => (k === 'gram' ? 'גרם' : original(k))
      page().editingUnit_.set(jar)
      await page().onUnitEditSaved({ ...jar, hebrewLabel: ' גרם ' })
      translationMock.translate = original
      expect(errorSpy).toHaveBeenCalledOnceWith('unit_name_taken')
      expect(translationMock.updateDictionary).not.toHaveBeenCalled()
      expect(unitRegistrySpy.renameUnit).not.toHaveBeenCalled()
      expect(unitRegistrySpy.updateUnitRate).not.toHaveBeenCalled()
    })

    it('a key another unit has is refused with unit_name_taken', async () => {
      const errorSpy = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      page().editingUnit_.set(jar)
      await page().onUnitEditSaved({ ...jar, key: 'ml' })
      expect(errorSpy).toHaveBeenCalledOnceWith('unit_name_taken')
      expect(unitRegistrySpy.renameUnit).not.toHaveBeenCalled()
    })

    it('counts a product that uses the unit only as a purchase basis', () => {
      const products = mockProducts as unknown as { set: (v: unknown[]) => void }
      products.set([
        { _id: 'p1', baseUnit: 'kg', purchaseOptions: [{ unitSymbol: 'box', conversionRate: 500, uom: 'jar' }] },
        { _id: 'p2', baseUnit: 'kg', purchaseOptions: [{ unitSymbol: 'bag', conversionRate: 2, uom: 'kg' }] }
      ])
      const count = (component as unknown as { getAffectedCount: (t: string, k: string) => number }).getAffectedCount(
        'unit',
        'jar'
      )
      products.set([])
      expect(count).toBe(1)
    })

    it('a system unit never opens the edit dialog', async () => {
      await component.onRenameMetadata('gram', 'unit')
      expect(page().editingUnit_()).toBeNull()
    })
  })

  describe('leaving with a card draft (plan 783)', () => {
    const logistics = (): LogisticsItemManagerComponent =>
      fixture.debugElement.query(By.directive(LogisticsItemManagerComponent)).componentInstance
    const aiModels = (): { models_: { set: (v: unknown[]) => void }; onDiscard: () => Promise<void> } =>
      fixture.debugElement.query(By.directive(AiModelManagerComponent)).componentInstance
    const draftModel = { name: 'model-a', enabled: true }

    it('hasRealChanges() counts the logistics draft', () => {
      expect(component.hasRealChanges()).toBeFalse()
      logistics().setText('שאלה חדשה')
      expect(component.hasRealChanges()).toBeTrue()
      logistics().setText('')
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('hasRealChanges() counts the AI-model draft', () => {
      expect(component.hasRealChanges()).toBeFalse()
      aiModels().models_.set([draftModel])
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('confirmLeave() asks about a card draft and stays on "no"', async () => {
      const ask = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(false)
      expect(await component.confirmLeave()).toBeTrue()
      expect(ask).not.toHaveBeenCalled()
      logistics().setText('שאלה חדשה')
      expect(await component.confirmLeave()).toBeFalse()
      expect(ask).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
        variant: 'warning',
        saveLabel: 'leave_without_saving'
      })
    })

    it('the AI-model Cancel drops the draft only on yes', async () => {
      const ask = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(false)
      aiModels().models_.set([draftModel])
      await aiModels().onDiscard()
      expect(component.hasRealChanges()).toBeTrue()
      ask.and.resolveTo(true)
      await aiModels().onDiscard()
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('the logistics Cancel drops the draft only on yes', async () => {
      const ask = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(false)
      logistics().setText('שאלה חדשה')
      await logistics().onCancelEdit()
      expect(logistics().draft().text).toBe('שאלה חדשה')
      ask.and.resolveTo(true)
      await logistics().onCancelEdit()
      expect(logistics().draft().text).toBe('')
    })
  })

  describe('leaving with unsaved changes in any section (plan 785)', () => {
    const host = (): HTMLElement => fixture.nativeElement
    const instance = <T>(type: Type<T>): T => fixture.debugElement.query(By.directive(type)).componentInstance
    const typeIn = (selector: string, value: string): void => {
      const input = host().querySelector<HTMLInputElement>(selector)!
      expect(input).withContext(selector).not.toBeNull()
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    /** Nothing is unsaved, then `selector` holds typed text, then it is emptied again. */
    const addFieldCounts = (selector: string): void => {
      expect(component.hasRealChanges()).toBeFalse()
      typeIn(selector, 'ערך חדש')
      expect(component.hasRealChanges()).toBeTrue()
      typeIn(selector, '  ')
      expect(component.hasRealChanges()).toBeFalse()
    }

    for (const [section, id] of [
      ['units', 'mm-sec-unit'],
      ['product categories (taxonomy kind)', 'mm-sec-category'],
      ['allergens (taxonomy kind)', 'mm-sec-allergen'],
      ['recipe labels (taxonomy kind)', 'mm-sec-label'],
      ['courses (taxonomy kind)', 'mm-sec-course'],
      ['preparation categories', 'mm-sec-preparation'],
      ['section categories', 'mm-sec-section'],
      ['stations', 'mm-sec-station']
    ]) {
      it(`${section}: text typed in the add field counts`, () => {
        addFieldCounts(`#${id} .input-group input`)
      })
    }

    it('menu types: a changed name in the open rename field counts', () => {
      mockMenuTypes.set([{ key: 'buffet', fields: [] }])
      const page = component as unknown as { renamingMenuTypeKey_: { set: (v: string) => void } }
      page.renamingMenuTypeKey_.set('buffet')
      fixture.detectChanges()
      expect(component.hasRealChanges()).toBeFalse()
      typeIn('.menu-type-row app-inline-rename-field input', 'banquet')
      expect(component.hasRealChanges()).toBeTrue()
      mockMenuTypes.set([])
    })

    it('units: a changed field in the open unit dialog counts', () => {
      const page = component as unknown as { editingUnit_: { set: (v: unknown) => void } }
      page.editingUnit_.set({ key: 'jar', hebrewLabel: 'צנצנת', gramRate: 250 })
      fixture.detectChanges()
      expect(component.hasRealChanges()).toBeFalse()
      typeIn('#unit-edit-hebrew', 'צנצנת גדולה')
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('coefficients: a changed row counts', () => {
      spyOn(TestBed.inject(TaxonomyStore), 'find').and.returnValue({ key: 'wedding', coefficient: 1 } as never)
      expect(component.hasRealChanges()).toBeFalse()
      instance(CoefficientManagerComponent).onDraftInput('eventType', { key: 'wedding' } as never, '1.5')
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('coefficients: a name or an amount left in the add row counts', () => {
      addFieldCounts('#mm-sec-coefficients .coef-add-name')
      typeIn('#mm-sec-coefficients .coef-add .coef-input', '1.5')
      expect(component.hasRealChanges()).toBeTrue()
      typeIn('#mm-sec-coefficients .coef-add .coef-input', '1')
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('logistics items: a typed question counts', () => {
      expect(component.hasRealChanges()).toBeFalse()
      instance(LogisticsItemManagerComponent).setText('שאלה חדשה')
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('AI models: an unsaved chain counts', () => {
      expect(component.hasRealChanges()).toBeFalse()
      const models = instance(AiModelManagerComponent) as unknown as { models_: { set: (v: unknown[]) => void } }
      models.models_.set([{ name: 'model-a', enabled: true }])
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('user management: a typed AI allowance that differs from the saved one counts', () => {
      const users = instance(UserManagementComponent) as unknown as {
        users_: { set: (v: unknown[]) => void }
        isLoading_: { set: (v: boolean) => void }
      }
      users.isLoading_.set(false)
      users.users_.set([{ _id: 'u2', name: 'n', email: 'n@x', aiAllowance: 50 }])
      fixture.detectChanges()
      const field = '[data-testid="ai-allowance-input"]'
      expect(component.hasRealChanges()).toBeFalse()
      typeIn(field, '80')
      expect(component.hasRealChanges()).toBeTrue()
      typeIn(field, '50')
      expect(component.hasRealChanges()).toBeFalse()
      // An emptied field is not the saved number either.
      typeIn(field, '')
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('staff stages: a tick saves at once, so nothing is left unsaved', async () => {
      const save = spyOn(TestBed.inject(BusinessService), 'updateStaffVisibleStages').and.resolveTo()
      host().querySelector<HTMLInputElement>('#mm-sec-staff-stages input[type="checkbox"]')!.click()
      await fixture.whenStable()
      expect(save).toHaveBeenCalledTimes(1)
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('AI examples sharing: the card has nothing to edit', () => {
      const card = host().querySelector('#mm-sec-ai-share')!
      expect(card).not.toBeNull()
      expect(card.querySelector('input, textarea, select, button')).toBeNull()
    })

    it('asks once per card with unsaved work, one after the other, and stops at the first "stay"', async () => {
      const ask = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(true)
      typeIn('#mm-sec-station .input-group input', 'גריל')
      instance(LogisticsItemManagerComponent).setText('שאלה חדשה')
      expect(await component.confirmLeave()).toBeTrue()
      expect(ask).toHaveBeenCalledTimes(2)

      ask.calls.reset()
      ask.and.resolveTo(false)
      expect(await component.confirmLeave()).toBeFalse()
      expect(ask).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
        variant: 'warning',
        saveLabel: 'leave_without_saving'
      })
    })

    it('empties the label add field once the label is stored, and keeps it when it is not', async () => {
      const add = spyOn(component, 'onAddLabel').and.resolveTo(false)
      const input = document.createElement('input')
      input.value = 'תווית'
      await component.onAddMetadata('תווית', 'label', input)
      expect(input.value).toBe('תווית')
      add.and.resolveTo(true)
      await component.onAddMetadata('תווית', 'label', input)
      expect(input.value).toBe('')
    })
  })

  it('should identify system units via isSystemUnit', () => {
    expect(component.isSystemUnit('gram')).toBe(true)
    expect(component.isSystemUnit('kg')).toBe(true)
    expect(component.isSystemUnit('dish')).toBe(true)
    expect(component.isSystemUnit('jar')).toBe(false)
  })

  // --- Plan 340: compact chips + tap menu, menu-type toggle chips ---

  it('renders every metadata card as tap chips with no per-item action buttons', () => {
    const card = fixture.debugElement.query(By.css('#mm-sec-category'))
    const chips = card.queryAll(By.css('button.c-chip--tap'))
    expect(chips.map((c) => c.nativeElement.textContent.trim())).toEqual(['vegetables', 'meat'])
    expect(fixture.debugElement.queryAll(By.css('.mm-card .c-icon-btn')).length).toBe(0)
    // System units are locked, not tappable.
    const unitCard = fixture.debugElement.query(By.css('#mm-sec-unit'))
    expect(unitCard.queryAll(By.css('button.c-chip--tap')).length).toBe(0)
    expect(unitCard.queryAll(By.css('.c-chip--tap.is-locked')).length).toBe(2)
  })

  it('tapping a chip opens edit/delete; delete routes to onRemoveMetadata and closes the menu', () => {
    const removeSpy = spyOn(component, 'onRemoveMetadata').and.resolveTo()
    const chip = fixture.debugElement.query(By.css('#mm-sec-category button.c-chip--tap')).nativeElement as HTMLElement
    chip.click()
    fixture.detectChanges()

    expect(chip.getAttribute('aria-expanded')).toBe('true')
    const actions = fixture.debugElement.queryAll(By.css('app-row-actions-menu .c-icon-btn'))
    expect(actions.map((a) => a.nativeElement.getAttribute('aria-label'))).toEqual(['edit', 'delete'])
    expect(actions[1].nativeElement.classList).toContain('danger')

    actions[1].nativeElement.click()
    fixture.detectChanges()
    expect(removeSpy).toHaveBeenCalledOnceWith('vegetables', 'category')
    expect(fixture.debugElement.queryAll(By.css('app-row-actions-menu .c-icon-btn')).length).toBe(0)
  })

  it('menu types show all 5 fields in fixed order; toggling saves in ALL_DISH_FIELDS order', async () => {
    mockMenuTypes.set([{ key: 'buffet', fields: ['serving_portions'] }])
    metadataRegistrySpy.getMenuTypeFields = jasmine.createSpy().and.returnValue(['serving_portions'])
    metadataRegistrySpy.updateMenuType = jasmine.createSpy().and.resolveTo()
    fixture.detectChanges()

    const chips = fixture.debugElement.queryAll(By.css('.menu-type-row .c-chip--toggle input'))
    expect(chips.length).toBe(5)
    expect(chips.map((c) => (c.nativeElement as HTMLInputElement).checked)).toEqual([false, false, false, true, false])

    spyOn(component as unknown as { requireSignIn: () => boolean }, 'requireSignIn').and.returnValue(true)
    await component.onToggleMenuTypeField('buffet', 'sell_price')
    expect(metadataRegistrySpy.updateMenuType).toHaveBeenCalledWith('buffet', ['sell_price', 'serving_portions'])

    await component.onToggleMenuTypeField('buffet', 'serving_portions')
    expect(metadataRegistrySpy.updateMenuType).toHaveBeenCalledWith('buffet', [])
    mockMenuTypes.set([])
  })

  // --- Plan 714: the menu types card is a shared panel with shared rows and a shared empty state ---

  it('draws two menu types as two shared list rows', () => {
    mockMenuTypes.set([
      { key: 'buffet', fields: [] },
      { key: 'plated', fields: [] }
    ])
    fixture.detectChanges()
    const card = fixture.debugElement.query(By.css('#mm-sec-menu-type'))
    expect(card.nativeElement.classList.contains('c-glass-panel')).toBeTrue()
    expect(card.queryAll(By.css('.c-list > li.c-list-row')).length).toBe(2)
    expect(card.query(By.css('app-empty-state'))).toBeNull()
    mockMenuTypes.set([])
  })

  it('shows a compact empty state when there are no menu types', () => {
    mockMenuTypes.set([])
    fixture.detectChanges()
    const card = fixture.debugElement.query(By.css('#mm-sec-menu-type'))
    expect(card.queryAll(By.css('.c-list-row')).length).toBe(0)
    expect(card.query(By.css('app-empty-state .c-empty-state--compact'))).not.toBeNull()
  })

  // --- Mobile/tablet jump nav ---

  const JUMP_SECTION_IDS = [
    'mm-sec-unit',
    'mm-sec-category',
    'mm-sec-allergen',
    'mm-sec-label',
    'mm-sec-course',
    'mm-sec-menu-type',
    'mm-sec-coefficients',
    'mm-sec-staff-stages',
    'mm-sec-preparation',
    'mm-sec-section',
    'mm-sec-station',
    'mm-sec-logistics',
    'mm-sec-user',
    'mm-sec-ai-models'
  ]

  it('should render exactly 14 jump-nav tabs in page order', () => {
    const tabs = fixture.debugElement.queryAll(By.css('.mm-jump-nav .c-chip--tab'))
    expect(tabs.length).toBe(14)
    expect(tabs.map((t) => t.nativeElement.textContent.trim())).toEqual([
      'metadata_units_and_conversions_title',
      'metadata_product_categories_title',
      'metadata_global_allergens_title',
      'metadata_recipe_labels_title',
      'metadata_recipe_courses_title',
      'metadata_menu_types_title',
      'metadata_coefficients_title',
      'metadata_staff_stages_title',
      'metadata_prep_categories',
      'metadata_section_categories_title',
      'metadata_stations_title',
      'metadata_logistics_title',
      'user_management',
      'ai_model_manager'
    ])
  })

  it('should give each of the 14 sections a matching stable id', () => {
    for (const id of JUMP_SECTION_IDS) {
      expect(fixture.debugElement.query(By.css(`#${id}`)))
        .withContext(id)
        .not.toBeNull()
    }
  })

  it('keeps every section in natural page order (no CSS order is ever set)', () => {
    for (const id of JUMP_SECTION_IDS) {
      expect(fixture.debugElement.query(By.css(`#${id}`)).nativeElement.style.order)
        .withContext(id)
        .toBe('')
    }
  })

  it('scrolls the target section to the top and centres the tapped chip when its jump-nav tab is clicked', () => {
    const section = fixture.debugElement.query(By.css('#mm-sec-menu-type')).nativeElement as HTMLElement
    const sectionSpy = spyOn(section, 'scrollIntoView')
    const tab = fixture.debugElement.queryAll(By.css('.mm-jump-nav .c-chip--tab'))[5] // Menu Types
    const chipSpy = spyOn(tab.nativeElement as HTMLElement, 'scrollIntoView')
    tab.nativeElement.click()
    fixture.detectChanges()

    expect(sectionSpy).toHaveBeenCalledTimes(1)
    expect((sectionSpy.calls.mostRecent().args[0] as ScrollIntoViewOptions).block).toBe('start')
    expect(chipSpy).toHaveBeenCalledTimes(1)
    expect((chipSpy.calls.mostRecent().args[0] as ScrollIntoViewOptions).inline).toBe('center')
    expect(tab.nativeElement.classList.contains('active')).toBeTrue()
  })

  it('highlights only the last tapped chip', () => {
    const tabs = fixture.debugElement.queryAll(By.css('.mm-jump-nav .c-chip--tab'))
    for (const id of ['#mm-sec-menu-type', '#mm-sec-unit']) {
      spyOn(fixture.debugElement.query(By.css(id)).nativeElement as HTMLElement, 'scrollIntoView')
    }
    tabs.forEach((t) => spyOn(t.nativeElement as HTMLElement, 'scrollIntoView'))
    tabs[5].nativeElement.click()
    fixture.detectChanges()
    tabs[0].nativeElement.click()
    fixture.detectChanges()

    expect(tabs[5].nativeElement.classList.contains('active')).toBeFalse()
    expect(tabs[0].nativeElement.classList.contains('active')).toBeTrue()
  })

  it("renders the jump-nav tabs inside the shared scroll rail (plan 350 — arrows are the rail's job)", () => {
    const rail = fixture.debugElement.query(By.css('app-scroll-rail.mm-jump-nav'))
    expect(rail).not.toBeNull()
    expect(rail.queryAll(By.css('.c-chip--tab')).length).toBe(14)
    expect(fixture.debugElement.query(By.css('.mm-jump-nav-arrow'))).toBeNull()
  })
})
