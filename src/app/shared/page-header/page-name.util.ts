/** In-app paths and the dictionary key of the page each one opens; the first match wins, so longer paths come first. */
const PAGE_NAMES: readonly (readonly [RegExp, string])[] = [
  [/^\/inventory\/equipment\b/, 'equipment'],
  [/^\/inventory\/invoices\b/, 'invoices'],
  [/^\/inventory\/edit\b/, 'edit_product_title'],
  [/^\/inventory\/add\b/, 'add_product_inventory_title'],
  [/^\/inventory\/import-file\b/, 'file_import_title'],
  [/^\/inventory\/import\b/, 'import_products'],
  [/^\/inventory\/quality\b/, 'data_quality_title'],
  [/^\/inventory\/count\b/, 'stk_title'],
  [/^\/inventory\/par\b/, 'par_title'],
  [/^\/inventory\/reorder\b/, 'reorder_title'],
  [/^\/inventory\/waste\b/, 'waste_title'],
  [/^\/inventory\/variance\b/, 'stock_variance_title'],
  [/^\/inventory\b/, 'product_list'],
  [/^\/suppliers\b/, 'suppliers'],
  [/^\/venues\/view\b/, 'venue_location'],
  [/^\/venues\b/, 'venue_list'],
  [/^\/clients\/[^/]+/, 'client_profile'],
  [/^\/clients\b/, 'clients'],
  [/^\/recipe-builder\b/, 'recipe_builder'],
  [/^\/recipe-book\b/, 'recipe_book'],
  [/^\/menu-library\b/, 'menu_library'],
  [/^\/menu-intelligence\b/, 'menu_intelligence'],
  [/^\/menu-design\b/, 'menu_designs'],
  [/^\/production-units\b/, 'production_units'],
  [/^\/restaurant-menu\/sales\b/, 'dish_sales'],
  [/^\/restaurant-menu\b/, 'restaurant_menu'],
  [/^\/diagnosis\b/, 'diagnosis'],
  [/^\/frontdesk\/onboarding\b/, 'onboarding_title'],
  [/^\/dashboard\b/, 'dashboard']
]

/** The dictionary key of the page an in-app address opens, or null when the address is not a known page. */
export function pageNameKey(url: string | null | undefined): string | null {
  return PAGE_NAMES.find(([path]) => path.test(url ?? ''))?.[1] ?? null
}
