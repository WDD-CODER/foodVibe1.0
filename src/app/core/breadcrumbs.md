# core — Breadcrumbs

## Purpose

App-wide building blocks: layout components (header, footer, FAB, auth modal, user messages), HTTP interceptors, guards, resolvers, pipes, directives, validators, and small pure utilities. Shared across pages.

## Navigation

| File/Directory | Purpose | Key Exports |
|---------------|---------|-------------|
| `components/` | Header, footer, hero FAB, auth modal, user-msg | → see components/breadcrumbs.md |
| `services/` | Data, state, modals, logging, export, backup | → see services/breadcrumbs.md |
| `models/` | Domain types and interfaces | → see models/breadcrumbs.md |
| `utils/event-copy.util.ts` | What a duplicate or a template keeps and resets (plan 832) | OCCURRENCE_FIELDS, KEPT_FIELDS, buildEventCopy, buildTemplateFromEvent, buildEventFromTemplate |
| `utils/accounting-export.util.ts` | Scanned supplier invoices as balanced journal entries in a generic CSV (plan 865) | buildJournalRows, exportToFile, journalCsv, JOURNAL_COLUMNS |
| `utils/crew-schedule.util.ts` | An event crew roster against its labour lines, the head-count feed and the per-person WhatsApp schedule (plan 852) | crewByRole, feedLabourFromCrew, crewScheduleText, crewScheduleLink |
| `utils/unit-key.util.ts` | A unit's key derived from its Hebrew name, no English-key question (plan 930) | deriveUnitKey |
| `utils/stock-offset.util.ts` | Takes the counted stock off a purchase list: needed, in stock, to order per line (plan 854) | applyStockOffset, nothingToOrder, STOCK_STALE_DAYS |
| `utils/stock-variance.util.ts` | Expected stock and the difference per product between two stock counts: receipts, waste and sales times recipe through the event engine (plan 867) | computeStockVariance, periodDays |
| `utils/price-unit.util.spec.ts` | Specs of the shared `@schemas/units/price-unit`: a price converted inside its unit family and the per-kg / per-liter reading (plans 843, 929) | priceInProductUnit, priceForReading |
| `interceptors/` | HTTP auth header injection; the shared refusal toasts (data 429, 403 `no_permission`, plan 736: the 402 `AI_BUDGET_EXHAUSTED` with the contact email) | authInterceptor |
| `utils/ai-error.util.ts` | AI refusals the screens read: the monthly cap and (plan 736) the user's own AI allowance — short inline key, toast text with the email | aiCapErrorKey, isAiBudgetExhausted, aiBudgetMessage, AI_BUDGET_CONTACT_EMAIL |
| `guards/` | Route activation and pending changes | authGuard, pendingChangesGuard |
| `guards/welcome.guard.ts` | Sends a signed-in user from `/welcome` to `/dashboard` | welcomeGuard |
| `guards/quote-link.guard.ts` | `/q/<token>` on a local slot: forwards the browser to the server quote page (plan 875) | quoteLinkGuard, createQuoteLinkGuard |
| `resolvers/` | Entity fetch for edit routes | productResolver, recipeResolver, equipmentResolver, venueResolver, supplierResolver |
| `pipes/` | Translation and quantity formatting | TranslatePipe, FormatQuantityPipe |
| `directives/` | Focus, scroll, arrow-key reorder, click-outside, textarea grow | SelectOnFocusDirective, FocusByRowDirective, ClickOutSideDirective, ScrollIndicatorsDirective, ReorderKeysDirective, TextareaAutoGrowDirective |
| `validators/item.validators.ts` | Duplicate-name checks for forms | duplicateNameValidator, duplicateEntityNameValidator |
| `engine/` | Pure quantity and cost engine for event lists (plan 433): raw/prep lines, dish and event cost, rounding helpers; its shared 04.1 test fixture lives in the testing folder | computeEventPlan, EventPlanService, chooseSupplier, roundPortions, formatQty, formatMoney, computePortions; engine/month-plan.ts is the monthly counterpart of C-PRICING (the event pricing engine): monthFigures, monthInputOf, breakEven, dishPrice, bandOf (plan 728); engine/merged-plan.ts adds several events' plans together: mergePurchases, mergePrep, changedSinceSent, lineKey, snapshotLines (plan 850) |
| `utils/returning-visitor.util.ts` | `fv_returning` device mark: has someone signed in here before (set on sign-in, cleared on logout) | markReturningVisitor, clearReturningVisitor, isReturningVisitor |
| `utils/table-state.util.ts` | One state per table at one moment (plan 671) and the strip times | tableStatesAt, stripTimes, RESERVED_SOON_MINUTES |
| `utils/assistant-starters.util.ts` | The jobs the assistant's panel starts with, by page, role and modules (plan 1058) | starterKeysFor, STARTER_JOBS |
| `utils/operator-card-format.util.ts` | The operator assistant's plan and its result in the member's words (plan 1014): steps, values, lines, the undo line, the undo card (plan 1055) | buildStepViews, formatOperatorValue, operatorCardTitle, toResultLines, undoIndexOf, operatorResultSummary, operatorConfirmErrorKey |
| `utils/assistant-failure.util.ts` | Why the assistant stopped (plan 702): the Hebrew key of a failure reason for the suggestion bar or the thread note | assistantFailureKey, showAssistantFailure |
| `utils/breakpoints.ts` | The one breakpoint set for the browser code (plans 656, 874), five steps: small phone ≤389, phone 390–599, tablet 600–1023, desktop 1024–1439, large ≥1440 | PHONE_SMALL_MAX, PHONE_MAX, TABLET_MAX, DESKTOP_MAX, PHONE_SMALL_QUERY, PHONE_QUERY, TABLET_QUERY, TABLET_DOWN_QUERY, DESKTOP_QUERY, LARGE_QUERY |
| `utils/supplier-schedule.util.ts` | Supplier terms rules (plan 847): next delivery day, order-by date for an event, minimum-order check, nearest deadline | planSchedule, checkMinimum, earliestDeadline, weekdayOf, addDays |
| `styles/` | Sass partials component styles `@use` (plan 656): `styles/_breakpoints.scss`, the same names as the top of `src/styles.scss` | $break-phone-small-max, $break-phone-max, $break-tablet-min, $break-tablet-max, $break-desktop-min, $break-desktop-max, $break-large-min |
| `utils/` | Pure helpers: auth, export, lists, quantities | require-auth.util, auth-crypto, export.util, list-state.util, panel-preference.util, quantity-step.util, filter-starts-with.util, saving-state.util, unsaved-changes, event-stage-ui.util, logistics-summary.util (plan 521: client summary text, open items), product-name-match.util (plan 463: plural/spelling-forgiving product lookup), month-key.util (plan 726: `YYYY-MM` current / shift / check / Hebrew label), recipe-cycle.util (plan 837: `findRecipeCycle` — the name chain when a sub-recipe leads back to the recipe being edited), recipe-allergens.util (`resolveIngredientAllergens` for a list of lines, `resolveRecipeAllergens` for a recipe), data-quality.util (plan 827: `buildDataQualityReport` — five catalog gap groups) |

## Architecture Context

`core/` sits beside `pages/` and `shared/`. Routes in `app.routes.ts` use guards, resolvers, and interceptors from here; pages inject services and use pipes/directives.

## Patterns & Conventions

- Guards: functional (`authGuard`, `pendingChangesGuard`).
- Resolvers: `ResolveFn` returning entity or null for edit routes.
- Interceptor: functional `HttpInterceptorFn` for bearer tokens.
- Components under `components/`: standalone; header holds primary nav.

## Dependencies

- **Imports from**: `./services`, `./models`, `@angular/common/http`, `@angular/router`, `@angular/core`.
- **Used by**: `app.routes.ts`, `app.config.ts`, `appRoot`, all pages.

## Development Notes

- New entity with edit route: add resolver in `resolvers/`, wire in `app.routes.ts` on `edit/:id`.
- Pending changes: `pendingChangesGuard` on recipe-builder and inventory product form flows.
- Unit tests: many `*.spec.ts` alongside services, resolvers, pipes, directives.


---
*Last updated: 2026-03-22*
*Updated by: breadcrumbs*
