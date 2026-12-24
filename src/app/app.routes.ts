import { Route, Routes } from '@angular/router'
import { welcomeGuard } from './core/guards/welcome.guard'
import { homeRedirect } from './pages/welcome/home-redirect'
import { productResolver } from './core/resolvers/product.resolver'
import { recipeResolver } from './core/resolvers/recipe.resolver'
import { equipmentResolver } from './core/resolvers/equipment.resolver'
import { equipmentEnsureLoadedResolver } from './core/resolvers/equipment-ensure-loaded.resolver'
import { venueResolver } from './core/resolvers/venue.resolver'
import { venuesEnsureLoadedResolver } from './core/resolvers/venues-ensure-loaded.resolver'
import { menuEventsEnsureLoadedResolver } from './core/resolvers/menu-events-ensure-loaded.resolver'
import { productionUnitsEnsureLoadedResolver } from '@services/production-unit-data.service'
import { menuSectionCategoriesEnsureLoadedResolver } from './core/resolvers/menu-section-categories-ensure-loaded.resolver'
import { preparationsEnsureLoadedResolver } from './core/resolvers/preparations-ensure-loaded.resolver'
import { kitchenDataEnsureLoadedResolver } from './core/resolvers/kitchen-data-ensure-loaded.resolver'
import { supplierResolver } from './core/resolvers/supplier.resolver'
import { pendingChangesGuard } from './core/guards/pending-changes.guard'
import { authGuard } from './core/guards/auth.guard'
import { quoteLinkGuard } from './core/guards/quote-link.guard'
import { recipeBuilderAccessGuard } from './core/guards/recipe-builder-access.guard'
import { platformAdminGuard } from './core/guards/platform-admin.guard'
import { environment } from '../environments/environment'
import { devCatalogRoutes } from './pages/dev-catalog/dev-catalog.routes'
import { clientsEnsureLoadedResolver } from './core/resolvers/clients-ensure-loaded.resolver'
import { moduleGuard } from './core/guards/module.guard'
import { diagnosisGuard } from './pages/diagnosis/diagnosis.guard'
import { monthlyPlanGuard } from './pages/monthly-plan/monthly-plan.guard'
import { menuDesignsEnsureLoadedResolver } from '@services/menu-design-data.service'

export const routes: Routes = [
  // Plan 338: equipment lives only under /inventory/equipment — old URLs redirect.
  { path: 'equipment', redirectTo: 'inventory/equipment', pathMatch: 'full' },
  { path: 'equipment/list', redirectTo: 'inventory/equipment', pathMatch: 'full' },
  { path: 'equipment/add', redirectTo: 'inventory/equipment/add', pathMatch: 'full' },
  { path: 'equipment/edit/:id', redirectTo: 'inventory/equipment/edit/:id', pathMatch: 'full' },
  {
    path: 'venues',
    canActivate: [authGuard, moduleGuard(['events'])],
    loadComponent: () => import('./pages/venues/venues.page').then(m => m.VenuesPage),
    children: [
      { path: '', redirectTo: 'list', pathMatch: 'full' },
      {
        // Plan 896: the list loads its own venues (it shows its own loader); the form routes below still block.
        path: 'list',
        loadComponent: () => import('./pages/venues/components/venue-list/venue-list.component').then(m => m.VenueListComponent),
        data: { ownLoader: true },
      },
      {
        path: 'add',
        loadComponent: () => import('./pages/venues/components/venue-form/venue-form.component').then(m => m.VenueFormComponent),
        resolve: { venuesLoaded: venuesEnsureLoadedResolver, equipmentLoaded: equipmentEnsureLoadedResolver },
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'view/:id',
        loadComponent: () => import('./pages/venues/components/venue-detail/venue-detail.component').then(m => m.VenueDetailComponent),
        resolve: { venuesLoaded: venuesEnsureLoadedResolver, venue: venueResolver },
      },
      {
        path: 'edit/:id',
        loadComponent: () => import('./pages/venues/components/venue-form/venue-form.component').then(m => m.VenueFormComponent),
        resolve: {
          venuesLoaded: venuesEnsureLoadedResolver,
          venue: venueResolver,
          equipmentLoaded: equipmentEnsureLoadedResolver,
        },
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
    ],
  },
  {
    path: 'inventory',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/inventory/inventory.page').then(m => m.InventoryPage),
    children: [
      { path: '', redirectTo: 'list', pathMatch: 'full' },
      {
        // Plan 908: the products list shows its own loader inside its list frame, so a reload keeps the title and filters.
        path: 'list',
        loadComponent: () => import('./pages/inventory/components/inventory-product-list/inventory-product-list.component').then(m => m.InventoryProductListComponent),
        data: { ownLoader: true },
      },
      {
        path: 'add',
        loadComponent: () => import('./pages/inventory/components/product-form/product-form.component').then(m => m.ProductFormComponent),
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'import',
        loadComponent: () => import('./pages/inventory/components/product-import/product-import.component').then(m => m.ProductImportComponent),
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'import-file',
        loadComponent: () => import('./pages/inventory/components/file-import/file-import.component').then(m => m.FileImportComponent),
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'invoices',
        loadComponent: () => import('./pages/inventory/components/invoices-list/invoices-list.component').then(m => m.InvoicesListComponent),
        canActivate: [authGuard],
      },
      {
        path: 'price-history/:id',
        loadComponent: () => import('./pages/inventory/components/price-history/price-history.component').then(m => m.PriceHistoryComponent),
        resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
        canActivate: [authGuard],
      },
      {
        // Plan 877: the products load first (parent resolver), then the child looks the product up — opened by its
        // address (typed or reloaded) the products are not loaded yet, and the lookup used to send the user to the list.
        path: 'edit/:id',
        resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
        canActivate: [authGuard],
        children: [
          {
            path: '',
            loadComponent: () => import('./pages/inventory/components/product-form/product-form.component').then(m => m.ProductFormComponent),
            resolve: { product: productResolver },
            canDeactivate: [pendingChangesGuard],
          },
        ],
      },
      {
        path: 'equipment',
        loadComponent: () => import('./pages/equipment/components/equipment-list/equipment-list.component').then(m => m.EquipmentListComponent),
        // Plan 896: the list loads its own equipment and shows its own loader.
        data: { ownLoader: true },
        // Plan 498: an open row panel with edited values asks before the user leaves.
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'quality',
        loadComponent: () => import('./pages/inventory/components/data-quality/data-quality.component').then(m => m.DataQualityComponent),
        canActivate: [authGuard],
        // Plan 896: the page loads the catalog itself and shows its own loader.
        data: { ownLoader: true },
      },
      {
        path: 'count',
        loadComponent: () => import('./pages/inventory/components/stock-count/stock-count.component').then(m => m.StockCountComponent),
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'par',
        loadComponent: () => import('./pages/inventory/components/par-levels/par-levels.component').then(m => m.ParLevelsComponent),
        canActivate: [authGuard],
        resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
      },
      {
        path: 'reorder',
        loadComponent: () => import('./pages/inventory/components/reorder/reorder.component').then(m => m.ReorderComponent),
        canActivate: [authGuard],
        data: { ownLoader: true },
      },
      {
        // Plan 862: waste logging.
        path: 'waste',
        loadComponent: () => import('./pages/inventory/components/waste/waste.component').then(m => m.WasteComponent),
        canActivate: [authGuard],
        data: { ownLoader: true },
      },
      {
        // Plan 867: theoretical vs actual stock between two counts (read only).
        path: 'variance',
        loadComponent: () => import('./pages/inventory/components/stock-variance/stock-variance.component').then(m => m.StockVarianceComponent),
        canActivate: [authGuard],
        resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
      },
      {
        path: 'equipment/add',
        loadComponent: () => import('./pages/equipment/components/equipment-form/equipment-form.component').then(m => m.EquipmentFormComponent),
        resolve: { equipmentLoaded: equipmentEnsureLoadedResolver },
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'equipment/edit/:id',
        loadComponent: () => import('./pages/equipment/components/equipment-form/equipment-form.component').then(m => m.EquipmentFormComponent),
        resolve: {
          equipmentLoaded: equipmentEnsureLoadedResolver,
          equipment: equipmentResolver,
        },
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
    ],
  },
  {
    path: 'command-center',
    redirectTo: 'dashboard?tab=metadata',
    pathMatch: 'full',
  },
  {
    path: 'recipe-builder',
    loadComponent: () => import('./pages/recipe-builder/recipe-builder.page').then(m => m.RecipeBuilderPage),
    resolve: {
      equipmentLoaded: equipmentEnsureLoadedResolver,
      preparationsLoaded: preparationsEnsureLoadedResolver,
      kitchenDataLoaded: kitchenDataEnsureLoadedResolver,
    },
    canActivate: [authGuard],
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'recipe-builder/:id',
    loadComponent: () => import('./pages/recipe-builder/recipe-builder.page').then(m => m.RecipeBuilderPage),
    resolve: {
      recipe: recipeResolver,
      equipmentLoaded: equipmentEnsureLoadedResolver,
      preparationsLoaded: preparationsEnsureLoadedResolver,
      kitchenDataLoaded: kitchenDataEnsureLoadedResolver,
    },
    canActivate: [authGuard, recipeBuilderAccessGuard],
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'recipe-book/import',
    loadComponent: () => import('@pages/recipe-book/components/menu-import/menu-import.component').then(m => m.MenuImportComponent),
    canActivate: [authGuard, moduleGuard(['ai_create'])],
    canDeactivate: [pendingChangesGuard],
    resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
  },
  {
    path: 'recipe-book',
    canActivate: [authGuard],
    loadComponent: () => import('@pages/recipe-book/recipe-book.page').then(m => m.RecipeBookPage),
    // Plan 896: the list loads the catalog itself and shows its own loader.
    data: { ownLoader: true },
  },
  {
    path: 'clients',
    loadComponent: () => import('./pages/clients/components/client-list/client-list.component').then(m => m.ClientListComponent),
    canActivate: [authGuard, moduleGuard(['events', 'frontdesk'])],
    data: { ownLoader: true },
  },
  {
    path: 'clients/:id',
    loadComponent: () => import('./pages/clients/components/client-profile/client-profile.component').then(m => m.ClientProfileComponent),
    canActivate: [authGuard, moduleGuard(['events', 'frontdesk'])],
    canDeactivate: [pendingChangesGuard],
    resolve: { clientsLoaded: clientsEnsureLoadedResolver, menuEventsLoaded: menuEventsEnsureLoadedResolver },
  },
  {
    path: 'requests',
    loadComponent: () => import('./pages/requests/requests.page').then(m => m.RequestsPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'inbox',
    loadComponent: () => import('./pages/inbox/inbox.page').then(m => m.InboxPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
  },
  {
    path: 'inbox/:id',
    loadComponent: () => import('./pages/inbox/inbox.page').then(m => m.InboxPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
  },
  {
    path: 'frontdesk/settings',
    loadComponent: () => import('./pages/frontdesk/frontdesk-settings/frontdesk-settings.page').then(m => m.FrontdeskSettingsPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'frontdesk/simulator',
    loadComponent: () => import('./pages/frontdesk/simulator/simulator.page').then(m => m.SimulatorPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
  },
  {
    path: 'frontdesk/floor-plan',
    loadComponent: () => import('./pages/frontdesk/floor-plan/floor-plan.page').then(m => m.FloorPlanPage),
    canActivate: [authGuard, moduleGuard(['tables'])],
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'frontdesk/onboarding',
    loadComponent: () => import('./pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page').then(m => m.FrontDeskOnboardingComponent),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'frontdesk/knowledge',
    loadComponent: () => import('./pages/frontdesk/knowledge/knowledge.page').then(m => m.KnowledgePage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
    data: { ownLoader: true },
  },
  {
    path: 'frontdesk/assistant',
    loadComponent: () => import('./pages/frontdesk/assistant/assistant.page').then(m => m.AssistantPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
  },
  {
    path: 'frontdesk/assistant/runs/:id',
    loadComponent: () => import('./pages/frontdesk/assistant/assistant.page').then(m => m.AssistantPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
  },
  {
    path: 'bookings',
    loadComponent: () => import('./pages/bookings/bookings.page').then(m => m.BookingsPage),
    canActivate: [authGuard, moduleGuard(['frontdesk'])],
  },
  {
    path: 'menu-library',
    canActivate: [authGuard, moduleGuard(['events'])],
    loadComponent: () => import('@pages/menu-library/menu-library.page').then(m => m.MenuLibraryPage),
    // Plan 896: the list loads its events, clients and catalog itself (the ai-menu-modal reads recipes_()/dishes_(),
    // plan 304 M2) and shows its own loader.
    data: { ownLoader: true },
  },
  // Plan 850: events bought and prepped together (module events, any member).
  ...['production-units', 'production-units/:id'].map((path): Route => ({
    path,
    canActivate: [authGuard, moduleGuard(['events'])],
    loadComponent: () => import('@pages/production-units/production-units.page').then(m => m.ProductionUnitsPage),
    resolve: {
      menuEventsLoaded: menuEventsEnsureLoadedResolver,
      kitchenDataLoaded: kitchenDataEnsureLoadedResolver,
      productionUnitsLoaded: productionUnitsEnsureLoadedResolver,
    },
  })),
  {
    path: 'events-calendar',
    canActivate: [authGuard, moduleGuard(['events'])],
    loadComponent: () => import('@pages/events-calendar/events-calendar.page').then(m => m.EventsCalendarPage),
    data: { ownLoader: true },
  },
  // Plan 859: the daily prep sheet by station from the par levels (module dish_analysis, any member).
  {
    path: 'daily-prep',
    loadComponent: () => import('@pages/daily-prep/daily-prep.page').then(m => m.DailyPrepPage),
    canActivate: [authGuard, moduleGuard(['dish_analysis'])],
    data: { ownLoader: true },
  },
  // Plan 851: one day's steps of all live events (module events, any member).
  {
    path: 'day-schedule',
    canActivate: [authGuard, moduleGuard(['events'])],
    loadComponent: () => import('@pages/day-schedule/day-schedule.page').then(m => m.DaySchedulePage),
    data: { ownLoader: true },
  },
  // Plan 848: the live prep sheets of the day across events (module events, any member).
  {
    path: 'prep-sheets',
    loadComponent: () => import('@pages/prep-day/prep-day.page').then(m => m.PrepDayPage),
    canActivate: [authGuard, moduleGuard(['events'])],
    resolve: {
      menuEventsLoaded: menuEventsEnsureLoadedResolver,
      kitchenDataLoaded: kitchenDataEnsureLoadedResolver,
    },
  },
  {
    path: 'menu-intelligence',
    loadComponent: () => import('@pages/menu-intelligence/menu-intelligence.page').then(m => m.MenuIntelligencePage),
    canActivate: [authGuard, moduleGuard(['events'])],
    canDeactivate: [pendingChangesGuard],
    resolve: {
      menuEventsLoaded: menuEventsEnsureLoadedResolver,
      sectionCategoriesLoaded: menuSectionCategoriesEnsureLoadedResolver,
      // Page reads recipes_()/dishes_()/products_() directly for menu authoring — plan 304 M2.
      kitchenDataLoaded: kitchenDataEnsureLoadedResolver,
      clientsLoaded: clientsEnsureLoadedResolver,
    },
  },
  {
    path: 'menu-intelligence/:id',
    loadComponent: () => import('@pages/menu-intelligence/menu-intelligence.page').then(m => m.MenuIntelligencePage),
    canActivate: [authGuard, moduleGuard(['events'])],
    canDeactivate: [pendingChangesGuard],
    resolve: {
      menuEventsLoaded: menuEventsEnsureLoadedResolver,
      sectionCategoriesLoaded: menuSectionCategoriesEnsureLoadedResolver,
      kitchenDataLoaded: kitchenDataEnsureLoadedResolver,
      clientsLoaded: clientsEnsureLoadedResolver,
    },
  },
  // Plan 765: the menu designer. Needs the `menu_design` module only.
  {
    path: 'menu-design',
    loadComponent: () => import('./pages/menu-design/menu-design-list.page').then(m => m.MenuDesignListPage),
    canActivate: [authGuard, moduleGuard(['menu_design'])],
    data: { ownLoader: true },
  },
  {
    path: 'menu-design/new',
    loadComponent: () => import('./pages/menu-design/menu-design-edit.page').then(m => m.MenuDesignEditPage),
    canActivate: [authGuard, moduleGuard(['menu_design'])],
    canDeactivate: [pendingChangesGuard],
    resolve: { designsLoaded: menuDesignsEnsureLoadedResolver },
  },
  {
    path: 'menu-design/:id',
    loadComponent: () => import('./pages/menu-design/menu-design-edit.page').then(m => m.MenuDesignEditPage),
    canActivate: [authGuard, moduleGuard(['menu_design'])],
    canDeactivate: [pendingChangesGuard],
    resolve: { designsLoaded: menuDesignsEnsureLoadedResolver },
  },
  {
    path: 'cook',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/cook-view/cook-view.page').then(m => m.CookViewPage),
    resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
  },
  {
    path: 'cook/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/cook-view/cook-view.page').then(m => m.CookViewPage),
    resolve: { recipe: recipeResolver, kitchenDataLoaded: kitchenDataEnsureLoadedResolver },
    canDeactivate: [pendingChangesGuard],
  },
  {
    path: 'suppliers',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/suppliers/suppliers.page').then(m => m.SuppliersPage),
    children: [
      { path: '', redirectTo: 'list', pathMatch: 'full' },
      {
        path: 'list',
        loadComponent: () => import('./pages/suppliers/components/supplier-list/supplier-list.component').then(m => m.SupplierListComponent),
      },
      {
        path: 'add',
        loadComponent: () => import('./pages/suppliers/components/supplier-form/supplier-form.component').then(m => m.SupplierFormComponent),
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
      {
        path: 'edit/:id',
        loadComponent: () => import('./pages/suppliers/components/supplier-form/supplier-form.component').then(m => m.SupplierFormComponent),
        resolve: { supplier: supplierResolver },
        canActivate: [authGuard],
        canDeactivate: [pendingChangesGuard],
      },
    ],
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/dashboard/dashboard.page').then(m => m.DashboardPage),
    // Plan 482: unsaved coefficients ask before leaving; query-param changes count so a ?tab= switch asks too.
    canDeactivate: [pendingChangesGuard],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  },
  {
    path: 'trash',
    loadComponent: () => import('./pages/trash/trash.page').then(m => m.TrashPage),
    canActivate: [authGuard],
  },
  {
    path: 'settings',
    loadComponent: () => import('./pages/settings/settings.page').then(m => m.SettingsPage),
    canActivate: [authGuard],
    // Plan 498: unsaved values ask before leaving; query-param changes count so a ?tab= switch asks too.
    canDeactivate: [pendingChangesGuard],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  },
  {
    path: 'platform',
    loadComponent: () => import('./pages/platform-dashboard/platform-dashboard.page').then(m => m.PlatformDashboardPage),
    canActivate: [authGuard, platformAdminGuard],
  },
  { path: 'welcome', loadComponent: () => import('./pages/welcome/welcome.page').then(m => m.WelcomePage), canActivate: [welcomeGuard] },
  // Plan 726: the typed monthly dish sales (module dish_analysis; `?month=YYYY-MM`; the server is the real gate).
  {
    path: 'restaurant-menu/sales',
    loadComponent: () => import('./pages/restaurant-menu/dish-sales/dish-sales.page').then(m => m.DishSalesPage),
    canActivate: [authGuard, moduleGuard(['dish_analysis'])],
    canDeactivate: [pendingChangesGuard],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    data: { ownLoader: true },
  },
  // Plan 864: import a month's dish sales from a POS file (module dish_analysis; the server is the real gate).
  {
    path: 'restaurant-menu/sales/import',
    loadComponent: () => import('./pages/restaurant-menu/dish-sales/import/sales-import.component').then(m => m.SalesImportComponent),
    canActivate: [authGuard, moduleGuard(['dish_analysis'])],
    canDeactivate: [pendingChangesGuard],
    data: { ownLoader: true },
  },
  // Plan 725: the restaurant's standing menu (module dish_analysis; the server is the real gate).
  {
    path: 'restaurant-menu',
    loadComponent: () => import('./pages/restaurant-menu/restaurant-menu.page').then(m => m.RestaurantMenuPage),
    canActivate: [authGuard, moduleGuard(['dish_analysis'])],
    // Plan 896: the page loads its menu and the catalog itself and shows its own loader.
    data: { ownLoader: true },
  },
  { path: 'report', loadComponent: () => import('./pages/report/report.page').then(m => m.ReportPage), canActivate: [authGuard] },
  // Plan 634: the consultant's diagnosis (home module consultant_diag; the server is the real gate).
  {
    path: 'diagnosis',
    loadComponent: () => import('./pages/diagnosis/diagnosis.page').then(m => m.DiagnosisPage),
    canActivate: [authGuard, diagnosisGuard],
  },
  {
    path: 'diagnosis/:id',
    loadComponent: () =>
      import('./pages/diagnosis/components/diagnosis-workspace/diagnosis-workspace.component').then(m => m.DiagnosisWorkspaceComponent),
    canActivate: [authGuard, diagnosisGuard],
    resolve: { kitchenLoaded: kitchenDataEnsureLoadedResolver },
    canDeactivate: [pendingChangesGuard],
    // A ?tab= change asks the leave question too, since it drops the open tab.
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  },
  // Plan 727: the monthly plan (module monthly_plan; staff never; the server is the real gate).
  {
    path: 'monthly-plan',
    loadComponent: () => import('./pages/monthly-plan/monthly-plan.page').then(m => m.MonthlyPlanPage),
    canActivate: [authGuard, monthlyPlanGuard],
    canDeactivate: [pendingChangesGuard],
    // A ?month= change asks the leave question too, since it drops the typed values.
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  },
  // Plan 846: receive goods against one purchase order; unsaved typed amounts ask before leaving.
  {
    path: 'receiving/:orderId',
    loadComponent: () => import('./pages/receiving/receiving.page').then(m => m.ReceivingPage),
    canActivate: [authGuard],
    canDeactivate: [pendingChangesGuard],
  },
  // Plan 1007: the operator assistant's chat page. No link to it exists yet (it comes with the module key).
  { path: 'assistant', canActivate: [authGuard], loadComponent: () => import('./pages/assistant/assistant.page').then(m => m.AssistantPage) },
  // Plan 535: dev-only catalog; empty in production, remote and gh-pages builds.
  ...devCatalogRoutes(environment.localDev),
  // Plan 555: the public request pages. `bare` hides the app header, tabs and quick-add button; no guard, no resolver.
  {
    path: 'book/:slug',
    loadComponent: () => import('./pages/public-request/public-request.page').then(m => m.PublicRequestPage),
    data: { bare: true },
  },
  {
    path: 'book/:slug/r/:token',
    loadComponent: () =>
      import('./pages/public-request/public-request-status/public-request-status.page').then(m => m.PublicRequestStatusPage),
    data: { bare: true },
  },
  // Plan 790: the page the emailed password-reset link opens; public, bare.
  {
    path: 'reset-password',
    loadComponent: () => import('./pages/reset-password/reset-password.page').then(m => m.ResetPasswordPage),
    data: { bare: true },
  },
  // Plan 802: the page the emailed staff invitation opens; public, bare, no guard.
  {
    path: 'join/:token',
    loadComponent: () => import('./pages/join/join.page').then(m => m.JoinPage),
    data: { bare: true },
  },
  { path: '', redirectTo: homeRedirect, pathMatch: 'full' },
  { path: 'q/:token', canActivate: [quoteLinkGuard], children: [] },
  { path: '**', redirectTo: 'dashboard' },
]
