import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideHttpClient } from '@angular/common/http'
import { KitchenStateService } from './kitchen-state.service'
import { ProductDataService } from './product-data.service'
import { RecipeDataService } from './recipe-data.service'
import { DishDataService } from './dish-data.service'
import { SupplierDataService } from './supplier-data.service'
import { UserMsgService } from './user-msg.service'
import { Product } from '../models/product.model'
import { Recipe } from '../models/recipe.model'
import { Supplier } from '@models/supplier.model'
import { signal, WritableSignal } from '@angular/core'
import { ActivityLogService } from './activity-log.service'
import { StorageService } from './async-storage.service'

describe('KitchenStateService', () => {
  let service: KitchenStateService
  let productDataSpy: jasmine.SpyObj<ProductDataService>
  let recipeDataSpy: jasmine.SpyObj<RecipeDataService>
  let userMsgSpy: jasmine.SpyObj<UserMsgService>
  let activityLogSpy: jasmine.SpyObj<ActivityLogService>

  const mockAllItemsSignal: WritableSignal<any[]> = signal<any[]>([])
  const mockRecipesSignal: WritableSignal<Recipe[]> = signal<Recipe[]>([])
  const mockDishesSignal: WritableSignal<Recipe[]> = signal<Recipe[]>([])
  const mockSuppliersSignal: WritableSignal<Supplier[]> = signal<Supplier[]>([])

  const createMockProduct = (_id: string): Product => ({
    _id,
    nameHebrew: 'מוצר בדיקה',
    categories: ['Dry'],
    sources: [{ supplierId: 's1', price: 10, addedAt: Date.now() }],
    purchaseOptions: [],
    baseUnit: 'gram',
    yieldFactor: 1,
    allergens: [],
    minStockLevel: 0,
    expiryDaysDefault: 3
  })

  beforeEach(() => {
    mockAllItemsSignal.set([])
    mockRecipesSignal.set([])

    const iSpy = jasmine.createSpyObj('ProductDataService', ['addProduct', 'updateProduct', 'deleteProduct'], {
      allProducts_: mockAllItemsSignal
    })
    iSpy.allProducts_ = mockAllItemsSignal

    const rSpy = jasmine.createSpyObj(
      'RecipeDataService',
      ['addRecipe', 'updateRecipe', 'getRecipeById', 'reloadFromStorage', 'deleteRecipe'],
      {
        allRecipes_: mockRecipesSignal
      }
    )
    rSpy.allRecipes_ = mockRecipesSignal

    const dSpy = jasmine.createSpyObj(
      'DishDataService',
      ['addDish', 'updateDish', 'getDishById', 'reloadFromStorage'],
      {
        allDishes_: mockDishesSignal
      }
    )
    dSpy.allDishes_ = mockDishesSignal

    const uSpy = jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])

    const supplierSpy = jasmine.createSpyObj('SupplierDataService', ['addSupplier'], {
      allSuppliers_: mockSuppliersSignal
    })
    supplierSpy.addSupplier.and.callFake(async (s: Omit<Supplier, '_id'>) => {
      const saved = { ...s, _id: 's1' } as Supplier
      mockSuppliersSignal.set([...mockSuppliersSignal(), saved])
      return saved
    })

    const aSpy = jasmine.createSpyObj('ActivityLogService', ['recordActivity'])
    const storageSpy = jasmine.createSpyObj('StorageService', ['convertKind'])
    storageSpy.convertKind.and.resolveTo({ converted: true })
    ;(rSpy.reloadFromStorage as jasmine.Spy).and.resolveTo()
    ;(dSpy.reloadFromStorage as jasmine.Spy).and.resolveTo()

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        KitchenStateService,
        { provide: ProductDataService, useValue: iSpy },
        { provide: RecipeDataService, useValue: rSpy },
        { provide: DishDataService, useValue: dSpy },
        { provide: SupplierDataService, useValue: supplierSpy },
        { provide: UserMsgService, useValue: uSpy },
        { provide: StorageService, useValue: storageSpy },
        { provide: ActivityLogService, useValue: aSpy }
      ]
    })

    service = TestBed.inject(KitchenStateService)
    productDataSpy = TestBed.inject(ProductDataService) as jasmine.SpyObj<ProductDataService>
    recipeDataSpy = TestBed.inject(RecipeDataService) as jasmine.SpyObj<RecipeDataService>
    userMsgSpy = TestBed.inject(UserMsgService) as jasmine.SpyObj<UserMsgService>
    activityLogSpy = TestBed.inject(ActivityLogService) as jasmine.SpyObj<ActivityLogService>
  })

  describe('plan 926: ensureRecipesLoaded', () => {
    const wire = (recipeFailed: boolean, dishFailed: boolean) => {
      const order: string[] = []
      const recipeData = TestBed.inject(RecipeDataService) as any
      const dishData = TestBed.inject(DishDataService) as any
      recipeData.ensureLoaded = async () => void order.push('recipes')
      dishData.ensureLoaded = async () => void order.push('dishes')
      recipeData.loadFailed_ = () => recipeFailed
      dishData.loadFailed_ = () => dishFailed
      return order
    }

    it('waits for both lists and answers true when they are loaded', async () => {
      const order = wire(false, false)
      expect(await service.ensureRecipesLoaded()).toBeTrue()
      expect(order.sort()).toEqual(['dishes', 'recipes'])
    })

    it('answers false when the recipes failed to load', async () => {
      wire(true, false)
      expect(await service.ensureRecipesLoaded()).toBeFalse()
    })

    it('answers false when the dishes failed to load', async () => {
      wire(false, true)
      expect(await service.ensureRecipesLoaded()).toBeFalse()
    })
  })

  describe('Initialization & Sync', () => {
    it('should sync products_ signal when ProductDataService signal updates', () => {
      const mockRawItem = {
        _id: 'p1',
        nameHebrew: 'Tomato',
        categories: ['Veg']
      } as any

      // Update signal and trigger Angular effects
      mockAllItemsSignal.set([mockRawItem])
      TestBed.flushEffects()

      expect(service.products_().length).toBe(1)
      expect(service.products_()[0].nameHebrew).toBe('Tomato')
    })
  })

  describe('Product CRUD', () => {
    it('should call saveProduct (add) and show success message', (done) => {
      const product = createMockProduct('') // Empty ID triggers add
      const savedProduct = { ...product, _id: 'p-new' }
      productDataSpy.addProduct.and.returnValue(Promise.resolve(savedProduct))

      // FIXED: Method name in service is saveProduct
      void service.saveProduct(product).then(() => {
        expect(productDataSpy.addProduct).toHaveBeenCalled()
        expect(userMsgSpy.onSetSuccessMsg).toHaveBeenCalledWith('product_added_success')
        expect(activityLogSpy.recordActivity).toHaveBeenCalled()
        done()
      })
    })

    it('plan 484: an update that keeps the name saves even when a twin has it', async () => {
      const mine = { ...createMockProduct('p1'), nameHebrew: 'מלפפון' }
      const twin = { ...createMockProduct('p2'), nameHebrew: 'מלפפון' }
      mockAllItemsSignal.set([mine, twin])
      TestBed.flushEffects()
      productDataSpy.updateProduct.and.returnValue(Promise.resolve())
      await service.saveProduct({ ...mine, buy_price_global_: 5 } as Product)
      expect(productDataSpy.updateProduct).toHaveBeenCalled()
      expect(userMsgSpy.onSetErrorMsg).not.toHaveBeenCalledWith('product_duplicate_name_error')
    })

    it('plan 484: an update renamed to a taken name is refused', async () => {
      const mine = { ...createMockProduct('p1'), nameHebrew: 'מלפפון' }
      const other = { ...createMockProduct('p2'), nameHebrew: 'כרובית' }
      mockAllItemsSignal.set([mine, other])
      TestBed.flushEffects()
      await expectAsync(service.saveProduct({ ...mine, nameHebrew: ' כרובית' })).toBeRejected()
      expect(productDataSpy.updateProduct).not.toHaveBeenCalled()
      expect(userMsgSpy.onSetErrorMsg).toHaveBeenCalledWith('product_duplicate_name_error')
    })

    it('plan 485: a server name clash shows the duplicate-name message', async () => {
      mockAllItemsSignal.set([])
      TestBed.flushEffects()
      productDataSpy.addProduct.and.returnValue(
        Promise.reject(new HttpErrorResponse({ status: 409, error: { error: 'PRODUCT_NAME_TAKEN' } }))
      )
      await expectAsync(service.saveProduct({ ...createMockProduct(''), nameHebrew: 'מלפפון' })).toBeRejected()
      expect(userMsgSpy.onSetErrorMsg).toHaveBeenCalledWith('product_duplicate_name_error')
    })

    it('plan 913: deleting with removeFromRecipes passes the flag and reloads recipes and dishes', async () => {
      mockAllItemsSignal.set([createMockProduct('p-del')])
      productDataSpy.deleteProduct.and.returnValue(Promise.resolve())
      const recipeData = TestBed.inject(RecipeDataService) as unknown as { reloadFromStorage?: jasmine.Spy }
      const dishData = TestBed.inject(DishDataService) as unknown as { reloadFromStorage?: jasmine.Spy }
      recipeData.reloadFromStorage = jasmine.createSpy('reloadRecipes').and.resolveTo()
      dishData.reloadFromStorage = jasmine.createSpy('reloadDishes').and.resolveTo()
      await service.deleteProduct('p-del', { removeFromRecipes: true })
      expect(productDataSpy.deleteProduct).toHaveBeenCalledWith('p-del', { removeFromRecipes: true })
      expect(recipeData.reloadFromStorage).toHaveBeenCalled()
      expect(dishData.reloadFromStorage).toHaveBeenCalled()
    })

    it('should delete product if exists and show success', (done) => {
      const mockProduct = createMockProduct('p-del')
      mockAllItemsSignal.set([mockProduct])

      // FIXED: ProductDataService uses deleteProduct
      productDataSpy.deleteProduct.and.returnValue(Promise.resolve())

      void service.deleteProduct('p-del').then(() => {
        expect(productDataSpy.deleteProduct).toHaveBeenCalledWith('p-del')
        expect(userMsgSpy.onSetSuccessMsg).toHaveBeenCalledWith('product_deleted_success')
        expect(activityLogSpy.recordActivity).toHaveBeenCalled()
        done()
      })
    })

    it('should throw error and show message if deleting non-existent product', (done) => {
      mockAllItemsSignal.set([])
      TestBed.flushEffects()

      service.deleteProduct('none').catch((err: Error) => {
        expect(err.message).toBe('NOT_FOUND')
        // FIX: Align with the actual string in kitchen-state.service.ts
        expect(userMsgSpy.onSetErrorMsg).toHaveBeenCalledWith('item_not_found_error')
        done()
      })
    })
  })

  describe('plan 540: refused saves', () => {
    const refusal = () =>
      new HttpErrorResponse({
        status: 400,
        url: '/api/v1/data/products/p1',
        error: { error: 'Validation failed', issues: [] }
      })

    it('a 400 on saveProduct adds no toast of its own (the interceptor shows the one)', async () => {
      const mine = createMockProduct('p1')
      mockAllItemsSignal.set([mine])
      TestBed.flushEffects()
      productDataSpy.updateProduct.and.returnValue(Promise.reject(refusal()))
      await expectAsync(service.saveProduct({ ...mine, buy_price_global_: 5 } as Product)).toBeRejected()
      expect(userMsgSpy.onSetErrorMsg).not.toHaveBeenCalled()
    })

    it('a 500 on saveRecipe shows the Hebrew fallback and rethrows the original error', async () => {
      const boom = new HttpErrorResponse({ status: 500, url: '/api/v1/data/recipes', statusText: 'x' })
      recipeDataSpy.addRecipe.and.returnValue(Promise.reject(boom))
      const recipe = {
        _id: '',
        nameHebrew: 'H',
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'portion'
      } as unknown as Recipe
      await expectAsync(service.saveRecipe(recipe)).toBeRejectedWith(boom)
      expect(userMsgSpy.onSetErrorMsg).toHaveBeenCalledOnceWith('error_saving_recipe')
    })

    it('a 400 on saveRecipe adds no toast and rethrows the original error', async () => {
      const bad = refusal()
      recipeDataSpy.addRecipe.and.returnValue(Promise.reject(bad))
      const recipe = {
        _id: '',
        nameHebrew: 'H',
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'portion'
      } as unknown as Recipe
      await expectAsync(service.saveRecipe(recipe)).toBeRejectedWith(bad)
      expect(userMsgSpy.onSetErrorMsg).not.toHaveBeenCalled()
    })
  })

  describe('plan 914: a type change keeps the record id', () => {
    it('converts, keeps the _id, and neither deletes nor adds without the id', async () => {
      const prep = {
        _id: 'sauce',
        nameHebrew: 'רוטב',
        ingredients: [],
        steps: [],
        yieldAmount: 4,
        yieldUnit: 'dish',
        recipeType: 'preparation'
      } as unknown as Recipe
      mockRecipesSignal.set([prep])
      const dishDataSpy = TestBed.inject(DishDataService) as jasmine.SpyObj<DishDataService>
      const storage = TestBed.inject(StorageService) as jasmine.SpyObj<StorageService>
      dishDataSpy.updateDish.and.callFake((d: Recipe) => Promise.resolve(d))
      const asDish = {
        ...prep,
        recipeType: 'dish',
        prepItems: [{ preparationName: 'x', categoryName: 'c', quantity: 1, unit: 'unit' }]
      } as unknown as Recipe

      const saved = await service.saveRecipe(asDish)

      expect(storage.convertKind).toHaveBeenCalledWith('recipes', 'sauce')
      expect(dishDataSpy.updateDish).toHaveBeenCalledWith(jasmine.objectContaining({ _id: 'sauce' }))
      expect(saved._id).toBe('sauce')
      expect(dishDataSpy.addDish).not.toHaveBeenCalled()
      expect(recipeDataSpy.addRecipe).not.toHaveBeenCalled()
      expect(recipeDataSpy.deleteRecipe).not.toHaveBeenCalled()
      expect(userMsgSpy.onSetSuccessMsg).toHaveBeenCalledWith('recipe_type_changed_saved')
    })
  })

  describe('plan 963: the chosen type wins and the lists are read again', () => {
    const prepRows = [{ preparationName: 'x', categoryName: 'c', quantity: 1, unit: 'unit' }]
    const record = (_id: string, extra: object): Recipe =>
      ({
        _id,
        nameHebrew: _id,
        ingredients: [],
        steps: [],
        yieldAmount: 4,
        yieldUnit: 'dish',
        ...extra
      }) as unknown as Recipe
    let dishData: jasmine.SpyObj<DishDataService>
    let storage: jasmine.SpyObj<StorageService>

    beforeEach(() => {
      mockDishesSignal.set([])
      dishData = TestBed.inject(DishDataService) as jasmine.SpyObj<DishDataService>
      storage = TestBed.inject(StorageService) as jasmine.SpyObj<StorageService>
      for (const spy of [dishData.updateDish, dishData.addDish, recipeDataSpy.updateRecipe]) {
        spy.and.callFake((r) => Promise.resolve(r as Recipe))
      }
    })

    afterEach(() => mockDishesSignal.set([]))

    it('a preparation saved as a dish with no prep rows is moved and updated as a dish', async () => {
      mockRecipesSignal.set([record('sauce', { recipeType: 'preparation' })])

      await service.saveRecipe(record('sauce', { recipeType: 'dish' }))

      expect(storage.convertKind).toHaveBeenCalledWith('recipes', 'sauce')
      expect(dishData.updateDish).toHaveBeenCalled()
      expect(recipeDataSpy.updateRecipe).not.toHaveBeenCalled()
      expect(dishData.addDish).not.toHaveBeenCalled()
    })

    it('a dish saved as a preparation while it still holds prep rows is moved back', async () => {
      mockDishesSignal.set([record('d1', { recipeType: 'dish', prepItems: prepRows })])

      await service.saveRecipe(record('d1', { recipeType: 'preparation', prepItems: prepRows }))

      expect(storage.convertKind).toHaveBeenCalledWith('dishes', 'd1')
      expect(recipeDataSpy.updateRecipe).toHaveBeenCalled()
      expect(dishData.updateDish).not.toHaveBeenCalled()
      expect(userMsgSpy.onSetSuccessMsg).toHaveBeenCalledWith('recipe_type_changed_saved')
    })

    it('a record with no recipeType is a dish when it has prep rows', async () => {
      mockDishesSignal.set([record('d1', { prepItems: prepRows })])

      await service.saveRecipe(record('d1', { prepItems: prepRows }))

      expect(storage.convertKind).not.toHaveBeenCalled()
      expect(dishData.updateDish).toHaveBeenCalled()
    })

    for (const move of [
      { from: 'preparation', to: 'dish' },
      { from: 'dish', to: 'preparation' }
    ] as const) {
      it(`after a move from ${move.from} both lists are read again and hold the record once`, async () => {
        const source = move.from === 'dish' ? mockDishesSignal : mockRecipesSignal
        const target = move.to === 'dish' ? mockDishesSignal : mockRecipesSignal
        source.set([record('sauce', { recipeType: move.from })])
        const recipeReload = recipeDataSpy.reloadFromStorage as jasmine.Spy
        const dishReload = dishData.reloadFromStorage as jasmine.Spy
        const sourceReload = move.from === 'dish' ? dishReload : recipeReload
        const targetReload = move.to === 'dish' ? dishReload : recipeReload
        sourceReload.and.callFake(async () => source.set([]))
        targetReload.and.callFake(async () => target.set([record('sauce', { recipeType: move.to })]))

        await service.saveRecipe(record('sauce', { recipeType: move.to }))

        expect(recipeReload).toHaveBeenCalledWith({ force: true })
        expect(dishReload).toHaveBeenCalledWith({ force: true })
        expect(service.recipes_().map((r) => [r._id, r.recipeType])).toEqual([['sauce', move.to]])
      })
    }
  })

  describe('Recipe CRUD', () => {
    it('should call addRecipe for preparation and show success message', (done) => {
      const recipe = {
        _id: '',
        nameHebrew: 'Hummus',
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'portion',
        defaultStation: '',
        isApproved: true
      } as Recipe
      recipeDataSpy.addRecipe.and.returnValue(Promise.resolve({ ...recipe, _id: 'r1' }))

      void service.saveRecipe(recipe).then(() => {
        expect(recipeDataSpy.addRecipe).toHaveBeenCalled()
        expect(userMsgSpy.onSetSuccessMsg).toHaveBeenCalledWith('recipe_saved_success')
        expect(activityLogSpy.recordActivity).toHaveBeenCalled()
        done()
      })
    })

    it('should call addDish for dish and show success message', (done) => {
      const dish = {
        _id: '',
        nameHebrew: 'Salad',
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'מנה',
        defaultStation: '',
        isApproved: true,
        prepItems: [{ preparationName: 'Chopped lettuce', categoryName: 'veg', quantity: 1, unit: 'unit' }]
      } as Recipe
      const dishDataSpy = TestBed.inject(DishDataService) as jasmine.SpyObj<DishDataService>
      dishDataSpy.addDish.and.returnValue(Promise.resolve({ ...dish, _id: 'd1' }))

      void service.saveRecipe(dish).then(() => {
        expect(dishDataSpy.addDish).toHaveBeenCalled()
        expect(userMsgSpy.onSetSuccessMsg).toHaveBeenCalledWith('dish_saved_success')
        expect(activityLogSpy.recordActivity).toHaveBeenCalled()
        done()
      })
    })

    it('should send an empty logistics baseline instead of a legacy null (plan 403)', (done) => {
      const legacy = {
        _id: 'r1',
        nameHebrew: 'Hummus',
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'portion',
        defaultStation: '',
        isApproved: true,
        logistics: null
      } as unknown as Recipe
      recipeDataSpy.updateRecipe.and.callFake((r: Recipe) => Promise.resolve(r))

      void service.saveRecipe(legacy).then(() => {
        expect(recipeDataSpy.updateRecipe).toHaveBeenCalledWith(
          jasmine.objectContaining({ logistics: { baseline: [] } })
        )
        done()
      })
    })
  })

  describe('Direct State Updates', () => {
    it('should sync recipes_ from RecipeDataService and DishDataService', () => {
      const recipe: Recipe = {
        _id: 'r1',
        nameHebrew: 'Hummus',
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'portion',
        defaultStation: '',
        isApproved: true
      }
      const dish: Recipe = {
        _id: 'd1',
        nameHebrew: 'Salad',
        prepItems: [],
        ingredients: [],
        steps: [],
        yieldAmount: 1,
        yieldUnit: 'portion',
        defaultStation: '',
        isApproved: true
      }
      mockRecipesSignal.set([recipe])
      mockDishesSignal.set([dish])
      TestBed.flushEffects()
      expect(service.recipes_()).toContain(recipe)
      expect(service.recipes_()).toContain(dish)
    })

    it('should update suppliers_ signal with valid type conversion', async () => {
      const supplierInput = {
        nameHebrew: 'Osem',
        deliveryDays: [1],
        minOrderMov: 100,
        leadTimeDays: 1
      } as Omit<Supplier, '_id'>
      const saved = await service.addSupplier(supplierInput)
      expect(saved._id).toBeDefined()
      expect(service.suppliers_().some((s) => s.nameHebrew === 'Osem')).toBe(true)
    })
  })
})
