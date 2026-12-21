import { Injectable, signal, computed, inject } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { refusalShownToUser } from '@utils/server-refusal.util'
import { normalizeProductName } from 'src/app/core/utils/product-name.util'
import { Product } from '../models/product.model'
import { Recipe } from '../models/recipe.model'
import { Supplier } from '@models/supplier.model'
import { UserMsgService } from './user-msg.service'
import { UserService } from './user.service'
import { ProductDataService } from './product-data.service'
import { RecipeDataService } from './recipe-data.service'
import { DishDataService } from './dish-data.service'
import { SupplierDataService } from './supplier-data.service'
import { ActivityLogService, ActivityChange } from './activity-log.service'
import { VersionHistoryService } from './version-history.service'
import { LoggingService } from './logging.service'
import { TranslationService } from './translation.service'
import { StorageService } from './async-storage.service'
import { getEffectivePrice, getSupplierIds } from '../utils/product-source.util'
import { isProductNameTaken } from 'src/app/core/utils/product-name-error.util'

@Injectable({
  providedIn: 'root'
})
export class KitchenStateService {
  private productDataService = inject(ProductDataService)
  private recipeDataService = inject(RecipeDataService)
  private dishDataService = inject(DishDataService)
  private supplierDataService = inject(SupplierDataService)
  private userMsgService = inject(UserMsgService)
  private userService = inject(UserService)
  private activityLogService = inject(ActivityLogService)
  private versionHistoryService = inject(VersionHistoryService)
  private logging = inject(LoggingService)
  private translation = inject(TranslationService)
  private storage = inject(StorageService)

  // CORE SIGNALS
  products_ = computed(() => this.productDataService.allProducts_())
  /** Combined recipes (preparations) + dishes for ingredient search and lookup. */
  recipes_ = computed(() => [...this.recipeDataService.allRecipes_(), ...this.dishDataService.allDishes_()])
  /** O(1) id lookups for cost/allergen resolution (plan 303 M1) — rebuilt only when products_ changes. */
  productsById_ = computed(() => new Map(this.products_().map((p) => [p._id, p])))
  /** O(1) id lookups for cost/allergen resolution (plan 303 M1) — rebuilt only when recipes_ changes. */
  recipesById_ = computed(() => new Map(this.recipes_().map((r) => [r._id, r])))
  suppliers_ = computed(() => this.supplierDataService.allSuppliers_())
  /** O(1) id lookups for supplier-name resolution — same rationale as productsById_/recipesById_. */
  suppliersById_ = computed(() => new Map(this.suppliers_().map((s) => [s._id, s])))
  selectedProductId_ = signal<string | null>(null)
  isDrawerOpen_ = signal<boolean>(false)

  // COMPUTED SIGNALS
  lowStockProducts_ = computed(() => this.products_().filter((p) => p.minStockLevel > 0))

  /** Plan 926: waits until the recipes and dishes are in memory; false when either list failed to load. */
  async ensureRecipesLoaded(): Promise<boolean> {
    await Promise.all([this.recipeDataService.ensureLoaded(), this.dishDataService.ensureLoaded()])
    return !this.recipeDataService.loadFailed_() && !this.dishDataService.loadFailed_()
  }

  async saveProduct(product: Product): Promise<Product> {
    const isUpdate = !!(product._id && product._id.trim() !== '')

    // Plan 484: same name rule as the form; an update that keeps the saved name is never refused.
    const name = normalizeProductName(product.nameHebrew)
    const saved = isUpdate ? this.products_().find((p) => p._id === product._id) : undefined
    const keepsName = !!saved && normalizeProductName(saved.nameHebrew) === name
    const isDuplicate =
      !keepsName && this.products_().some((p) => normalizeProductName(p.nameHebrew) === name && p._id !== product._id)

    if (isDuplicate) {
      this.userMsgService.onSetErrorMsg(this.translation.translate('product_duplicate_name_error'))
      throw new Error('Duplicate product name')
    }

    if (isUpdate) {
      const previous = this.products_().find((p) => p._id === product._id) ?? null
      const changes = previous ? this.buildProductChanges(previous, product) : []

      try {
        await this.productDataService.updateProduct(product)
        this.userMsgService.onSetSuccessMsg(this.translation.translate('product_updated_success'))
        this.activityLogService.recordActivity({
          action: 'updated',
          entityType: 'product',
          entityId: product._id,
          entityName: product.nameHebrew,
          changes
        })
        if (previous) {
          void this.versionHistoryService
            .addVersion({
              entityType: 'product',
              entityId: previous._id,
              entityName: previous.nameHebrew,
              snapshot: previous,
              changes
            })
            .catch((err) => {
              this.logging.error({
                event: 'crud.versionHistory.addVersion_fireAndForget_error',
                message: 'Version history write failed after product save',
                context: { err }
              })
            })
        }
        return product
      } catch (err) {
        this.logging.error({ event: 'crud.products.update_error', message: 'Product update error', context: { err } })
        // Plan 485: the server names a name clash; show it instead of the generic error.
        // Plan 540: a data-API refusal was already toasted by the interceptor.
        if (!refusalShownToUser(err)) {
          this.userMsgService.onSetErrorMsg(
            this.translation.translate(
              isProductNameTaken(err) ? 'product_duplicate_name_error' : 'product_update_error'
            )
          )
        }
        throw err
      }
    }

    // Create path – use saved product to get the new _id
    try {
      const saved = await this.productDataService.addProduct(product as Omit<Product, '_id'>)
      this.userMsgService.onSetSuccessMsg(this.translation.translate('product_added_success'))
      this.activityLogService.recordActivity({
        action: 'created',
        entityType: 'product',
        entityId: saved._id,
        entityName: saved.nameHebrew,
        changes: []
      })
      return saved
    } catch (err) {
      this.logging.error({ event: 'crud.products.add_error', message: 'Product add error', context: { err } })
      if (!refusalShownToUser(err)) {
        this.userMsgService.onSetErrorMsg(
          this.translation.translate(isProductNameTaken(err) ? 'product_duplicate_name_error' : 'product_add_error')
        )
      }
      throw err
    }
  }

  /** Build structured change list between two products for activity log. */
  private buildProductChanges(prev: Product, next: Product): ActivityChange[] {
    const changes: ActivityChange[] = []

    if (prev.nameHebrew !== next.nameHebrew) {
      changes.push({
        field: 'name',
        label: 'activity_field_name',
        from: prev.nameHebrew,
        to: next.nameHebrew
      })
    }
    const prevPrice = getEffectivePrice(prev)
    const nextPrice = getEffectivePrice(next)
    if (prevPrice !== nextPrice) {
      changes.push({
        field: 'price',
        label: 'activity_field_price',
        from: `${prevPrice} ₪`,
        to: `${nextPrice} ₪`
      })
    }
    if (prev.baseUnit !== next.baseUnit) {
      changes.push({
        field: 'unit',
        label: 'activity_field_unit',
        from: prev.baseUnit,
        to: next.baseUnit
      })
    }
    const prevSupp = getSupplierIds(prev).slice().sort().join(',')
    const nextSupp = getSupplierIds(next).slice().sort().join(',')
    if (prevSupp !== nextSupp) {
      changes.push({
        field: 'supplier',
        label: 'activity_field_supplier',
        from: prevSupp || undefined,
        to: nextSupp || undefined
      })
    }
    const prevCat = (prev.categories ?? []).slice().sort().join(',')
    const nextCat = (next.categories ?? []).slice().sort().join(',')
    if (prevCat !== nextCat) {
      changes.push({
        field: 'category',
        label: 'activity_field_category',
        from: prevCat || undefined,
        to: nextCat || undefined
      })
    }
    const prevAll = (prev.allergens ?? []).slice().sort().join(',')
    const nextAll = (next.allergens ?? []).slice().sort().join(',')
    if (prevAll !== nextAll) {
      changes.push({
        field: 'allergens',
        label: 'activity_field_allergens',
        from: prevAll || undefined,
        to: nextAll || undefined
      })
    }
    if ((prev.minStockLevel ?? 0) !== (next.minStockLevel ?? 0)) {
      changes.push({
        field: 'min_stock_level',
        label: 'activity_field_min_stock',
        from: String(prev.minStockLevel ?? 0),
        to: String(next.minStockLevel ?? 0)
      })
    }
    if ((prev.expiryDaysDefault ?? 0) !== (next.expiryDaysDefault ?? 0)) {
      changes.push({
        field: 'expiry_days_default',
        label: 'activity_field_expiry_days',
        from: String(prev.expiryDaysDefault ?? 0),
        to: String(next.expiryDaysDefault ?? 0)
      })
    }
    if (Math.abs((prev.yieldFactor ?? 1) - (next.yieldFactor ?? 1)) > 0.001) {
      changes.push({
        field: 'yield_factor',
        label: 'activity_field_yield_factor',
        from: String(prev.yieldFactor ?? 1),
        to: String(next.yieldFactor ?? 1)
      })
    }
    const prevUnits = (prev.purchaseOptions ?? []).map((o) => o.unitSymbol).join(', ')
    const nextUnits = (next.purchaseOptions ?? []).map((o) => o.unitSymbol).join(', ')
    if (prevUnits !== nextUnits) {
      changes.push({
        field: 'purchase_options',
        label: 'activity_field_purchase_options',
        from: prevUnits || undefined,
        to: nextUnits || undefined
      })
    }
    return changes
  }

  async deleteProduct(_id: string, opts?: { removeFromRecipes?: boolean }): Promise<void> {
    const existing = this.products_().find((p) => p._id === _id)
    const entityName = existing?.nameHebrew ?? _id

    try {
      const exists = this.products_().some((p) => p._id === _id)
      if (!exists) throw new Error('NOT_FOUND')

      await (opts ? this.productDataService.deleteProduct(_id, opts) : this.productDataService.deleteProduct(_id))
      // Plan 913: the server took the lines out of recipes and dishes; read them again so no screen shows the old ones.
      if (opts?.removeFromRecipes) {
        await Promise.all([this.recipeDataService.reloadFromStorage(), this.dishDataService.reloadFromStorage()])
      }
      this.userMsgService.onSetSuccessMsg(this.translation.translate('product_deleted_success'))
      this.activityLogService.recordActivity({
        action: 'deleted',
        entityType: 'product',
        entityId: _id,
        entityName
      })
    } catch (err) {
      this.logging.error({ event: 'crud.products.delete_error', message: 'Product delete error', context: { err } })
      const key = (err as Error | null)?.message === 'NOT_FOUND' ? 'item_not_found_error' : 'delete_error_generic'
      this.userMsgService.onSetErrorMsg(this.translation.translate(key))
      throw err
    }
  }

  // RECIPE / DISH CRUD
  async deleteRecipe(recipe: Recipe): Promise<void> {
    const isDish = recipe.recipeType === 'dish' || !!(recipe.prepItems?.length || recipe.prepCategories?.length)
    try {
      if (isDish) await this.dishDataService.deleteDish(recipe._id)
      else await this.recipeDataService.deleteRecipe(recipe._id)
      const msg = this.translation.translate(isDish ? 'dish_deleted_success' : 'recipe_deleted_success')
      this.userMsgService.onSetSuccessMsg(msg)
      this.activityLogService.recordActivity({
        action: 'deleted',
        entityType: isDish ? 'dish' : 'recipe',
        entityId: recipe._id,
        entityName: recipe.nameHebrew
      })
    } catch (err) {
      this.logging.error({ event: 'crud.recipes.delete_error', message: 'Recipe/dish delete error', context: { err } })
      const errorMsg = this.translation.translate(isDish ? 'dish_delete_error' : 'recipe_delete_error')
      this.userMsgService.onSetErrorMsg(errorMsg)
      throw new Error(errorMsg)
    }
  }

  async permanentlyDeleteRecipe(recipe: Recipe): Promise<void> {
    const user = this.userService.user_()
    if (!user) throw new Error('NOT_AUTHENTICATED')
    if (!this.userService.isPlatformAdmin_()) throw new Error('NOT_AUTHORIZED')
    const isDish = recipe.recipeType === 'dish' || !!(recipe.prepItems?.length || recipe.prepCategories?.length)
    try {
      if (isDish) await this.dishDataService.permanentlyDeleteDish(recipe._id)
      else await this.recipeDataService.permanentlyDeleteRecipe(recipe._id)
      this.userMsgService.onSetSuccessMsg(
        this.translation.translate(isDish ? 'dish_deleted_permanently' : 'recipe_deleted_permanently')
      )
      this.activityLogService.recordActivity({
        action: 'deleted',
        entityType: isDish ? 'dish' : 'recipe',
        entityId: recipe._id,
        entityName: recipe.nameHebrew
      })
    } catch (err) {
      this.logging.error({
        event: 'crud.recipes.permanent_delete_error',
        message: 'Recipe/dish permanent delete error',
        context: { err }
      })
      this.userMsgService.onSetErrorMsg(this.translation.translate('permanent_delete_error'))
      throw new Error('permanentDelete failed')
    }
  }

  async saveRecipe(input: Recipe): Promise<Recipe> {
    const recipe = this.withoutNullLogistics(input)
    const isDish = this.isDishOnSave(recipe)
    const isUpdate = !!(recipe._id && recipe._id.trim() !== '')
    const previous = isUpdate ? this.recipes_().find((r) => r._id === recipe._id) : null
    const previousIsDish = previous ? this.isDishOnSave(previous) : false
    const typeChanged = isUpdate && !!previous && previousIsDish !== isDish
    const entityType = isDish ? ('dish' as const) : ('recipe' as const)
    const previousEntityType = previousIsDish ? ('dish' as const) : ('recipe' as const)

    const fallbackErrorKey = isDish
      ? isUpdate
        ? 'dish_update_error'
        : 'dish_save_error'
      : isUpdate
        ? 'recipe_update_error'
        : 'error_saving_recipe'

    try {
      const saved = await this.writeRecipe(recipe, { isDish, isUpdate, typeChanged, previous })
      const msgKey = typeChanged
        ? 'recipe_type_changed_saved'
        : isDish
          ? isUpdate
            ? 'dish_updated_success'
            : 'dish_saved_success'
          : isUpdate
            ? 'recipe_updated_success'
            : 'recipe_saved_success'
      this.userMsgService.onSetSuccessMsg(this.translation.translate(msgKey))
      const changes = isUpdate && previous ? this.buildRecipeChanges(previous, saved) : []
      this.activityLogService.recordActivity({
        action: typeChanged ? 'created' : isUpdate ? 'updated' : 'created',
        entityType: isDish ? 'dish' : 'recipe',
        entityId: saved._id,
        entityName: saved.nameHebrew,
        changes
      })
      if (isUpdate && previous) {
        void this.versionHistoryService
          .addVersion({
            entityType: typeChanged ? previousEntityType : entityType,
            entityId: previous._id,
            entityName: previous.nameHebrew,
            snapshot: previous,
            changes: this.buildRecipeChanges(previous, recipe)
          })
          .catch((err) => {
            this.logging.error({
              event: 'crud.versionHistory.addVersion_fireAndForget_error',
              message: 'Version history write failed after recipe/dish save',
              context: { err }
            })
          })
      }
      return saved
    } catch (err: unknown) {
      this.logging.error({ event: 'crud.recipes.save_error', message: 'Recipe/dish save error', context: { err } })
      // Plan 540: the interceptor already toasted a data-API refusal; an HTTP error never shows its English text.
      if (err instanceof HttpErrorResponse) {
        if (!refusalShownToUser(err)) this.userMsgService.onSetErrorMsg(this.translation.translate(fallbackErrorKey))
        throw err
      }
      const msg =
        (err && typeof err === 'object' && (err as { error?: { message?: string } }).error?.message) ||
        (err instanceof Error ? err.message : null) ||
        this.translation.translate(fallbackErrorKey)
      this.userMsgService.onSetErrorMsg(String(msg))
      throw err instanceof Error ? err : new Error(String(msg))
    }
  }

  /** The chosen type wins; only a record with no `recipeType` is judged by its prep rows. */
  private isDishOnSave(recipe: Recipe): boolean {
    if (recipe.recipeType) return recipe.recipeType === 'dish'
    return !!(recipe.prepItems?.length || recipe.prepCategories?.length)
  }

  /** The data-service write behind saveRecipe: a type change moves the record (same _id), then saves the form content. */
  private async writeRecipe(
    recipe: Recipe,
    mode: { isDish: boolean; isUpdate: boolean; typeChanged: boolean; previous: Recipe | null | undefined }
  ): Promise<Recipe> {
    const { isDish, isUpdate, typeChanged, previous } = mode
    if (typeChanged && previous) {
      await this.storage.convertKind(isDish ? 'recipes' : 'dishes', previous._id)
      await Promise.all([
        this.recipeDataService.reloadFromStorage({ force: true }),
        this.dishDataService.reloadFromStorage({ force: true })
      ])
      return isDish ? this.dishDataService.updateDish(recipe) : this.recipeDataService.updateRecipe(recipe)
    }
    if (isDish) {
      return isUpdate
        ? this.dishDataService.updateDish(recipe)
        : this.dishDataService.addDish(recipe as Omit<Recipe, '_id'>)
    }
    return isUpdate
      ? this.recipeDataService.updateRecipe(recipe)
      : this.recipeDataService.addRecipe(recipe as Omit<Recipe, '_id'>)
  }

  /** Build structured change list between two recipes/dishes for activity log. */
  private buildRecipeChanges(prev: Recipe, next: Recipe): ActivityChange[] {
    const changes: ActivityChange[] = []

    if (prev.nameHebrew !== next.nameHebrew) {
      changes.push({
        field: 'name',
        label: 'activity_field_name',
        from: prev.nameHebrew,
        to: next.nameHebrew
      })
    }
    if ((prev.ingredients?.length ?? 0) !== (next.ingredients?.length ?? 0)) {
      changes.push({
        field: 'ingredients_count',
        label: 'activity_field_ingredients_count',
        from: String(prev.ingredients?.length ?? 0),
        to: String(next.ingredients?.length ?? 0)
      })
    }
    if ((prev.steps?.length ?? 0) !== (next.steps?.length ?? 0)) {
      changes.push({
        field: 'steps_count',
        label: 'activity_field_steps_count',
        from: String(prev.steps?.length ?? 0),
        to: String(next.steps?.length ?? 0)
      })
    }
    if ((prev.yieldAmount ?? 0) !== (next.yieldAmount ?? 0) || (prev.yieldUnit ?? '') !== (next.yieldUnit ?? '')) {
      changes.push({
        field: 'yield',
        label: 'activity_field_yield',
        from: `${prev.yieldAmount ?? 0} ${prev.yieldUnit ?? ''}`.trim(),
        to: `${next.yieldAmount ?? 0} ${next.yieldUnit ?? ''}`.trim()
      })
    }
    if ((prev.prepItems?.length ?? 0) !== (next.prepItems?.length ?? 0)) {
      changes.push({
        field: 'prep_items',
        label: 'activity_field_prep_items',
        from: String(prev.prepItems?.length ?? 0),
        to: String(next.prepItems?.length ?? 0)
      })
    }
    if ((prev.course ?? '') !== (next.course ?? '')) {
      changes.push({
        field: 'course',
        label: 'activity_field_course',
        from: prev.course || 'no_course',
        to: next.course || 'no_course'
      })
    }
    const prevLabels = [...(prev.labels ?? [])].sort()
    const nextLabels = [...(next.labels ?? [])].sort()
    if (prevLabels.join(',') !== nextLabels.join(',')) {
      changes.push({
        field: 'labels',
        label: 'activity_field_labels',
        from: prevLabels.join(', '),
        to: nextLabels.join(', ')
      })
    }
    return changes
  }

  /** Legacy recipes can carry `logistics: null`, which the schema rejects (a row action like
   *  favorite / rating / approve sends the stored doc back). Send an empty baseline ("no
   *  equipment") instead so the save validates (plans 340, 403). */
  private withoutNullLogistics(recipe: Recipe): Recipe {
    return recipe.logistics === null ? { ...recipe, logistics: { baseline: [] } } : recipe
  }

  /** Shared by cascadeClear*FromAll: applies one doc's update via the raw per-collection
   *  update method (not saveRecipe(), which would fire one toast per affected doc for a bulk
   *  cascade) while still recording activity-log + version-history entries, matching what
   *  saveRecipe does minus the toast. */
  private async applyCascadeUpdate(previous: Recipe, updated: Recipe): Promise<void> {
    const isDish = previous.recipeType === 'dish' || !!(previous.prepItems?.length || previous.prepCategories?.length)
    const toSave = this.withoutNullLogistics(updated)
    const saved = isDish
      ? await this.dishDataService.updateDish(toSave)
      : await this.recipeDataService.updateRecipe(toSave)
    const changes = this.buildRecipeChanges(previous, saved)
    this.activityLogService.recordActivity({
      action: 'updated',
      entityType: isDish ? 'dish' : 'recipe',
      entityId: saved._id,
      entityName: saved.nameHebrew,
      changes
    })
    try {
      await this.versionHistoryService.addVersion({
        entityType: isDish ? 'dish' : 'recipe',
        entityId: previous._id,
        entityName: previous.nameHebrew,
        snapshot: previous,
        changes
      })
    } catch (err) {
      this.logging.error({
        event: 'crud.versionHistory.addVersion_fireAndForget_error',
        message: 'Version history write failed after cascade update',
        context: { err }
      })
    }
  }

  /** Cascade-clear a deleted label key from every recipe/dish that references it — both the
   *  manual labels array and the auto-computed autoLabels array (a label surviving in
   *  autoLabels after its registry entry is gone would reintroduce the orphan-label bug
   *  fixed in plan 320). Returns the number of items updated. */
  async cascadeClearLabelFromAll(labelKey: string): Promise<number> {
    const affected = this.recipes_().filter(
      (r) => (r.labels ?? []).includes(labelKey) || (r.autoLabels ?? []).includes(labelKey)
    )
    for (const recipe of affected) {
      const updated: Recipe = {
        ...recipe,
        labels: (recipe.labels ?? []).filter((l) => l !== labelKey),
        autoLabels: (recipe.autoLabels ?? []).filter((l) => l !== labelKey)
      }
      await this.applyCascadeUpdate(recipe, updated)
    }
    return affected.length
  }

  /** Cascade-clear a deleted course key back to '' (the existing "no course" sentinel) on
   *  every recipe/dish that has it set. Returns the number of items updated. */
  async cascadeClearCourseFromAll(courseKey: string): Promise<number> {
    const affected = this.recipes_().filter((r) => r.course === courseKey)
    for (const recipe of affected) {
      await this.applyCascadeUpdate(recipe, { ...recipe, course: '' })
    }
    return affected.length
  }

  // Plan 913: the product-delete cascade (one write per recipe) is gone: the server strips and remembers the lines
  // in one request (deleteProduct with removeFromRecipes).

  // SUPPLIER CRUD
  async addSupplier(supplier: Omit<Supplier, '_id'>): Promise<Supplier> {
    return this.supplierDataService.addSupplier(supplier)
  }
}
