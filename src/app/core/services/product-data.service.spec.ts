import { TestBed, fakeAsync, tick } from '@angular/core/testing'
import { ProductDataService } from './product-data.service'
import { StorageService } from './async-storage.service'
import { Product } from '../models/product.model'

describe('ProductDataService', () => {
  let service: ProductDataService
  let storageSpy: jasmine.SpyObj<StorageService>

  const ENTITY = 'products'

  const mockProducts: Product[] = [
    {
      _id: '1',
      nameHebrew: 'Tomato',
      categories: ['Veg'],
      sources: [],
      allergens: ['dairy'],
      baseUnit: 'gram',
      purchaseOptions: [],
      yieldFactor: 1,
      minStockLevel: 0,
      expiryDaysDefault: 0
    } as Product,
    {
      _id: '2',
      nameHebrew: 'Cucumber',
      categories: ['Veg'],
      sources: [],
      allergens: ['dairy'],
      baseUnit: 'gram',
      purchaseOptions: [],
      yieldFactor: 1,
      minStockLevel: 0,
      expiryDaysDefault: 0
    } as Product
  ]

  beforeEach(fakeAsync(() => {
    storageSpy = jasmine.createSpyObj('StorageService', ['query', 'get', 'post', 'put', 'remove'])

    // Crucial: The constructor calls query() immediately
    storageSpy.query.and.returnValue(Promise.resolve(mockProducts))
    storageSpy.get.and.returnValue(Promise.resolve(mockProducts[0]))

    TestBed.configureTestingModule({
      providers: [ProductDataService, { provide: StorageService, useValue: storageSpy }]
    })

    service = TestBed.inject(ProductDataService)

    // Resolve the constructor's loadInitialData() before ANY test runs
    tick()
  }))

  it('should be created and load initial data', () => {
    expect(service).toBeTruthy()
    expect(service.allProducts_().length).toBe(mockProducts.length)
    expect(service.allProducts_()[0].nameHebrew).toBe('Tomato')
    expect(service.allProducts_()[0].categories).toEqual(['Veg'])
    expect(storageSpy.query).toHaveBeenCalledWith(ENTITY)
  })

  it('keeps createdBy on a loaded product (staff edit lock needs the creator id)', fakeAsync(() => {
    storageSpy.query.and.returnValue(Promise.resolve([{ ...mockProducts[0], createdBy: 'u1' }]))
    const fresh = TestBed.runInInjectionContext(() => new ProductDataService())
    tick()
    expect(fresh.allProducts_()[0].createdBy).toBe('u1')
  }))

  it('keeps sourceFileId on a loaded product, so its source file can be opened (plan 885)', fakeAsync(() => {
    storageSpy.query.and.returnValue(Promise.resolve([{ ...mockProducts[0], sourceFileId: 'f1' }]))
    const fresh = TestBed.runInInjectionContext(() => new ProductDataService())
    tick()
    expect(fresh.allProducts_()[0].sourceFileId).toBe('f1')
  }))

  it('keeps pendingUnits on a loaded product, so a waiting purchase unit can be finished (plan 881)', fakeAsync(() => {
    const pendingUnits = [{ unitSymbol: 'crate', price: 54, at: 1 }]
    storageSpy.query.and.returnValue(Promise.resolve([{ ...mockProducts[0], pendingUnits }]))
    const fresh = TestBed.runInInjectionContext(() => new ProductDataService())
    tick()
    expect(fresh.allProducts_()[0].pendingUnits).toEqual(pendingUnits)
  }))

  it('keeps par on a loaded product, so the reorder page sees it after a reload (plan 908)', fakeAsync(() => {
    const par = { base: 60, byWeekday: [null, null, null, null, null, 80, null] }
    storageSpy.query.and.returnValue(Promise.resolve([{ ...mockProducts[0], par }]))
    const fresh = TestBed.runInInjectionContext(() => new ProductDataService())
    tick()
    expect(fresh.allProducts_()[0].par).toEqual(par)
  }))

  it('plan 941 (F-037): seven stored targets all come back from the base load and from the search', fakeAsync(() => {
    const targets: [string, number][] = [
      ['chicken', 25],
      ['beef', 15],
      ['cucumbers', 6],
      ['tomatoes', 20],
      ['potatoes', 25],
      ['onion', 10],
      ['basil', 1]
    ]
    const rows = targets.map(([name, base], i) => ({
      ...mockProducts[0],
      _id: `p${i}`,
      nameHebrew: name,
      par: { base },
      ...(i < 2 ? { vatZeroRated: i === 0 } : {})
    }))
    storageSpy.query.and.returnValue(Promise.resolve(rows))
    ;(storageSpy as unknown as { search: jasmine.Spy }).search = jasmine.createSpy('search').and.resolveTo(rows)
    const fresh = TestBed.runInInjectionContext(() => new ProductDataService())
    tick()
    expect(fresh.allProducts_().map((p) => p.par)).toEqual(rows.map((r) => r.par))
    expect(fresh.allProducts_().map((p) => p.vatZeroRated)).toEqual([true, false, ...Array(5).fill(undefined)])
    let found: Product[] = []
    fresh.searchProducts('x').then((r) => (found = r))
    tick()
    expect(found.map((p) => p.par)).toEqual(rows.map((r) => r.par))
  }))

  describe('Computed Signals', () => {
    it('should compute allTopCategories_ correctly without duplicates', () => {
      expect(service.allTopCategories_()).toEqual(['Veg'])
    })

    it('should compute allAllergens_ correctly and deduplicate', () => {
      expect(service.allAllergens_()).toEqual(['dairy'])
    })
  })

  describe('CRUD Operations', () => {
    it('should update an existing product in the signal', fakeAsync(() => {
      const updatedProduct = {
        ...mockProducts[0],
        nameHebrew: 'Rotten Tomato',
        categories: ['Veg'],
        supplierIds_: []
      } as Product
      storageSpy.get.and.returnValue(Promise.resolve(mockProducts[0]))
      storageSpy.put.and.returnValue(Promise.resolve(updatedProduct))

      service.updateProduct(updatedProduct)
      tick()

      const result = service.allProducts_().find((p) => p._id === '1')
      expect(result?.nameHebrew).toBe('Rotten Tomato')
    }))

    it('should delete a product and remove it from the signal', fakeAsync(() => {
      storageSpy.remove.and.returnValue(Promise.resolve())

      service.deleteProduct('1')
      tick() // Resolve the storage.remove promise

      expect(service.allProducts_().length).toBe(1)
      expect(service.allProducts_().find((p) => p._id === '1')).toBeUndefined()
    }))
  })
})
