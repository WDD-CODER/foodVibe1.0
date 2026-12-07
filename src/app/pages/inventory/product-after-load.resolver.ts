import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core'
import { ResolveFn } from '@angular/router'
import { Product } from '../../core/models/product.model'
import { productResolver } from '../../core/resolvers/product.resolver'
import { ProductDataService } from '../../core/services/product-data.service'

/**
 * Plan 877: a product's edit page opened by its address (typed or reloaded) runs before the products are loaded, so the
 * plain resolver found nothing and sent the user to the list. Wait for the products, then look the product up.
 */
export const productAfterLoadResolver: ResolveFn<Product | null> = async (route, state) => {
  const productData = inject(ProductDataService)
  const injector = inject(EnvironmentInjector)
  await productData.ensureLoaded()
  return runInInjectionContext(injector, () => productResolver(route, state)) as Product | null
}
