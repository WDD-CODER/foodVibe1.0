# Component families — what to reuse before you build

The single list of FoodVibe's shared pieces ("families"): for each job, which piece to use, where it lives, and
the page-local copies that still exist. Before you create any component, util, pipe, service or `.c-*` class,
find its family here and follow the decision ladder in `docs/agent/standards-reuse.md`. ADR:
`docs/brain/decisions/0024-reuse-layer.md`.

See every UI family live at `/dev/catalog` (dev builds only, plan 535).

Which pieces make a whole page, and how pages behave: `docs/agent/house-style.md` (page recipes and behaviour rules).

Reuse enforced from plan: 459

How this file is checked:

- `node scripts/reuse-lint.mjs --check-registry` fails when a backticked repo path below no longer exists, or when a
  lint rule in `scripts/lib/registry-families.mjs` names a family that has no `###` heading here. A plan that
  renames, moves or removes a listed piece (451–458) updates this file in the same branch.
- `node scripts/reuse-lint.mjs --diff=<base>` warns when a diff adds a new copy of a family (rules in
  `scripts/lib/registry-families.mjs`).
- `node scripts/scope-check.mjs --reuse --plan=<p>` blocks a plan (numbered 459 or later, or any plan that has the
  section) whose `## Reuse Check` is missing or incomplete.

Each family: `Status` (`stable` = use it as is; `converging` = a refactor plan is removing the copies) · `Use` (base
path · selector or symbol) · `When` · `Inputs / variants` · `Known copies` (counted on the mvp-review branch
`1953dcb5`, 2026-10-21; the audit numbers were from `8ffda3d2`) and the plan that removes them.

Optional field `Design changes`, written by `/design-port` Step 6 when a family's look changed:
`- Design changes: <YYYY-MM-DD> <handoff slug> — <what changed> — base | variant <name> — re-checked: <screens>`.

## UI families

### search-combobox — a search box with a results list

- Status: stable — plan 452 moved the six page-local shells onto it
- Use: `src/app/shared/search-combobox/` · `app-search-combobox` — a text field, a clear (X), a listbox of results and one
  add option. It owns the keyboard (rule K: first row highlighted, arrows stop at the ends, Enter picks, Escape closes,
  Tab closes), rule F (contains, prefix first), rule X (an exact name hides the add row) and the add label; the page owns
  what a pick or an add does (`(picked)`, `(addChosen)`: rule W opens the add window, rule M announces it).
- Pick one value of a short fixed list instead: `src/app/shared/custom-select/` · `app-custom-select` (CVA;
  `typeToFilter`, `allowTypedAdd`, `addNewValue`, `addNewLabelKey`, `variant`; plan 890: `freeText` shows a name in the
  field while nothing is chosen, with a clickable `freeTextTag` / `freeTextTagHint` reporting `(freeTextTagClick)` —
  typeToFilter only).
- Plan 890: freeText / freeTextTag inputs and freeTextTagClick output on app-custom-select — the in-field name and tag.
- When: the user types to find an item (or a new one) and picks it — recipe/product/ingredient search, dish and category
  pickers, equipment search. Server searches pass `[clientFilter]="false"`; rich rows use an `<ng-template>` child.
- Inputs / variants: `options`, `[(query)]`, `[(open)]`, `labelOf`, `keyOf`, `clientFilter`, `minChars`, `maxResults`,
  `knownOptions`, `addLabelKey`, `addOnlyTyped`, `emptyKey`, `groupOf`, `variant: 'box' | 'plain'`, `listPosition`,
  `multiline`, `handleTab`, `closeOnOutsideClick`. Keyboard + search logic: `KeyedPickerSearch` in
  `src/app/core/utils/keyed-picker-search.util.ts`; the add option: `src/app/core/utils/add-option.util.ts`
  (add-option rule in `docs/agent/standards-domain.md`).
- Building blocks (use only inside a shared base, never in a page): `src/app/shared/scrollable-dropdown/`
  (`app-scrollable-dropdown`), `src/app/shared/add-option-row/` (`app-add-option-row`).
- Plan 781: lists open straight down; `app-scrollable-dropdown` reveals itself with `revealBelow` (the page or the
  popup scrolls so the whole list shows; it never flips above or moves sideways).
- Known copies: none page-local. Users: `src/app/pages/menu-intelligence/menu-intelligence.page.html` (event type + section
  category), `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html`,
  `src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.html`,
  `src/app/pages/recipe-builder/components/ingredient-search/ingredient-search.component.html`,
  `src/app/pages/recipe-builder/components/preparation-search/preparation-search.component.html`,
  `src/app/pages/recipe-builder/recipe-builder.page.html` (with
  `src/app/pages/recipe-builder/services/recipe-logistics-picker.service.ts`). The page-local dish text store is
  `src/app/pages/menu-intelligence/services/menu-picker-search.service.ts`. Also `src/app/shared/client-picker/`
  (`app-client-picker`, plan 546).

### client-picker — find, show or add one client

- Status: stable (plan 546)
- Use: `src/app/shared/client-picker/` · `app-client-picker` (built on `app-search-combobox`: search by name/phone, the picked client
  as a name inside the field with an X, and for an owner the add-client view); the add fields live in
  `src/app/shared/client-form/` · `app-client-form` (name, phone, "עוד פרטים"; saves through `ClientDataService.addClient()`, or through `updateClient()` in edit mode when it gets a `client` input, plan 551).
  `NewInquiryDialogComponent` takes `initialClient` to open with a client picked (plan 551).
- When: any screen that links a record to a client (new-inquiry dialog, event stage bar, the client section).
- Inputs / variants: `selected`, `inputId`, `variant: 'box' | 'plain'`, `closeOnOutsideClick`, `allowAdd` (false: no add row, a merge target), `exclude` (client ids left out); outputs `picked`, `cleared`,
  `addingChange`, `escaped`, `outsideClick`; method `back()` (leave the add view, true when it did).
- Known copies: none.

### multi-pick — pick several values, shown as chips

- Status: converging — plan 452 kept both bases; `chip-search-dropdown` is deprecated pending the Human's answer (ADR 0025)
- Use: `src/app/shared/custom-multi-select/` · `app-custom-multi-select` (CVA) — the base for new code.
- Second base (same job, **deprecated**): `src/app/shared/chip-search-dropdown/` · `app-chip-search-dropdown` (product form:
  category, supplier, allergens). It converts to `custom-multi-select` only after the behaviours listed in ADR 0025 exist there.
- When: the value is a list (allergens, labels, categories) and the user adds/removes chips.
- Known copies: none page-local; two bases for one job.
- Plan 892: `app-stock-area-editor` (`stock-area-editor.component`, `src/app/pages/inventory/components/stock-count/stock-area-editor/`) adds several products to a storage area at once; it applies the picks when the list closes (`ngModelOptions` `updateOn: 'blur'`).

### modal-shell — the popup frame

- Status: converged (plans 451, 704, 711, 713)
- Use: `src/app/shared/modal-shell/` · `app-modal-shell` (role=dialog, aria-modal, Escape for the top-most
  popup only, focus in / trap / restore, `dismissible` while busy, `[hasChanges]` = Escape / backdrop / `requestClose()` ask before discarding typed edits (plans 498, 780), `titleKey` / `labelledBy` / `labelKey` for the
  accessible name). It renders the `.c-modal-overlay` / `.c-modal-card` engines from `src/styles.scss`; put
  `.c-modal-body` / `.c-modal-actions` inside it. Simple yes/no: `src/app/shared/confirm-modal/` · `app-confirm-modal`.
  `ConfirmModalService.open(msg, { typedConfirm })` — confirm waits for an exact typed text (plan 486).
- Close request (plan 780): ModalShellComponent.requestClose() (a public method on the existing shell). A popup's
  Cancel / X call `shell.requestClose()` (a child component injects the shell optionally); never the close handler
  directly.
- Body and lists (plan 807): the projected content sits in `app-scroll-area` (arrows, no browser scroll bar); the card
  grows up to the screen height and never scrolls itself. An open `app-scrollable-dropdown` list lies in the body's
  flow (no scroll of its own), so it grows the popup instead of hanging outside it. A card class that sets a `gap`
  keeps its gapped column inside the body. Do not set `overflow` or a `max-block-size` on the card.
- When: any popup. Render the shell inside the owner's `@if (isOpen)`; never draw `.c-modal-overlay` by hand.
- Stacking: `[zIndex]` takes a `--z-*` token (`src/styles.scss`, plan 538); `[topLayer]` puts a popup in the browser top layer (the confirm popup uses both, so a question is always in front).
- Always centred (plan 720): no bottom sheet at any width — the shell has no `sheet` input. Height: never taller than the window (`--modal-max-block`: `dvh`, safe areas, keyboard). Put the content as title → `.c-modal-body` → `.c-modal-actions` straight inside the shell; the body scrolls and the title and actions stay. Content without a `.c-modal-body` makes the whole card scroll. A card that sizes itself through `cardClass` keeps `max-block-size` ≤ `var(--modal-max-block)` and a scrolling part. Guard: `scripts/lib/modal-guard.mjs` (`bottom-sheet`, `top-sheet`, `sheet-binding`, `modal-no-scroll`), run by `scripts/test/style-720.test.mjs`.
- Defaults (on, the Human, 2026-11-26): `modal-centered` and `modal-scrollable` in `_shared/product-defaults.md`. The old bottom-sheet rules (`.m-sheet`, `.m-sheet-card`, `.inline-edit-panel.as-modal`) were removed from `src/styles.scss` by plan 757; the guard has no allow entry for them.
- Plan 832: `src/app/shared/event-copy-dialog/` · `app-event-copy-dialog` (input `mode`: `duplicate` | `save_template` | `from_template`, input `source`; outputs `done`, `cancelled`) is one more user: duplicate an event clean, save it as a template, start an event from a template. The copy rule lives in `src/app/core/utils/event-copy.util.ts`; templates are the `eventTemplates` collection (`EventTemplateDataService`, owner-only write).
- Plan 857: `src/app/shared/credit-request-dialog/` · `credit-request-dialog.component.ts` · `app-credit-request-dialog` (inputs `lines`, `supplierName`, `phone`, `business`, `reference`; output `dismissed`) is one more user: a ready message to a supplier for a price above the agreed price or short / damaged goods, sent by WhatsApp or copied. The text and gap rules are pure functions in `credit-request.util.ts` (family helpers). Opened from the invoice import summary and from past receipts on the receiving page.
- Plan 790: the auth modal's body swaps to a forgot-password form (`isForgot_`) inside the same shell; no new popup.
- Plan 840: `src/app/core/components/support-modal/` · `app-support-modal` — the "report a problem" dialog (send tab, and the platform admin's reports tab) inside the shell, opened from the header.
- Users (15): auth, confirm, global-specific, restore-choice, add-equipment, add-item, quick-add-product,
  quick-edit-product, translation-key, label-creation, ai-menu, ai-product, ai-recipe, unit-creator, unit-edit-dialog.
- Lint: `reuse-lint` rule `hand-drawn-modal-overlay` warns on a new `class="… c-modal-overlay"` in a template; rule `native-browser-dialog` warns on a new `window.confirm` / `alert` / `prompt` (use `ConfirmModalService`).
- Plan 873: the team tab's invite and add-without-email forms are popups on the shell: `src/app/pages/settings/components/team-invite-modal/` (`app-team-invite-modal`) and `team-add-modal/` (`app-team-add-modal`).
- Plan 863: `StockAreasDialogComponent` (`src/app/pages/inventory/components/stock-count/stock-areas-dialog/`) — the storage areas of the stock count (plan 892: add, rename, rhythm and delete only; no product lists), on `app-modal-shell`; its page-local classes `.sa-dialog`, `.sa-name`, `.sa-area`, `.sa-area__cadence` only place its parts.
- Plan 886: `src/app/core/components/must-change-password-gate/` · `app-must-change-password-gate` — mounted at the app root after the terms gate: a person whose password the owner typed chooses their own; closing it signs out. No styles of its own: `.c-stack`, `.c-input-wrapper` and `.c-icon-btn` (show / hide).
- Plans 704, 711 and 713 moved the trash history popup, the equipment phone panel and the six popups that drew `.c-modal-overlay` by hand onto `app-modal-shell`; they are users now.
- Known copies: none. Kept off the shell on purpose:
  Not engine-based (own `role="dialog"` + Escape, kept off the shell to keep their look):
  `src/app/pages/menu-intelligence/components/menu-export-sheet/` (`export-sheet.component`, selector `app-export-sheet`, the export popup of the menu and the recipe builder: centred, its own `.mes-*` look, plans 721, 897; the menu's `menu-export-sheet` beside it is a thin wrapper over it), `src/app/shared/export-preview/`, the stock-count popover (plan 658).
- Lint (plan 718): rule `own-dialog-role` warns on a new `role="dialog"` in a template outside those pieces.
- Recipes: recipe-detail

### modal-guard — the popup rules checked by a script

- Status: stable (plan 720)
- Use: `scripts/lib/modal-guard.mjs` (`modalFindings`), run by `scripts/test/style-720.test.mjs`; `withoutRetiredSheetRules(text)` — the base text the append-only tests (`style-703`, `style-720`) compare with, minus the rules plan 757 removed.
- Pieces: modalFindings, withoutRetiredSheetRules (a new export of scripts/lib/modal-guard.mjs).
- When: changing a popup template or style; it flags bottom sheets, a `sheet` binding and a popup that cannot scroll.

### modal-controller — open a popup and get its answer

- Status: converged (plan 451)
- Use: `ModalController<TResult>` in `src/app/core/services/modal-controller.ts` — each popup service creates
  `new ModalController<Result>(cancelValue)`, exposes its read-only `isOpen_`, and calls `open()` (a Promise of the
  result; a second open cancels the first) and `close(result)`. Signals only, no `Subject` / `firstValueFrom`.
  The Escape stack (`pushModalShell` / `popModalShell` / `isTopModalShell`) lives in the same file.
- When: code needs to open a popup and await the result.
- Users (13 services): in `src/app/core/services/` the add-equipment, add-item, auth, confirm, global-specific,
  quick-add-product, quick-edit-product, restore-choice and translation-key `*-modal.service.ts`; in `src/app/shared/`
  the ai-menu, ai-product, ai-recipe and label-creation `*-modal/*.service.ts`.
- Also used by `PlatformLogisticsItemsComponent` (`ConfirmModalService`, plan 532) and `logistics-item-manager` (`open` / `openTernary` choices: remove, hide, unsaved question, plan 581).
- Known copies: none.

### list-page — a list screen (header, search, filters, rows, selection)

- Status: converged (plans 703–717)
- Use: `src/app/shared/list-shell/` · `app-list-shell` (named slots) with `src/app/shared/page-header/`
  (`app-page-header`), `src/app/shared/selection-bar/` (`app-selection-bar`), `src/app/shared/row-actions-menu/`
  (`app-row-actions-menu`), `src/app/shared/column-carousel/` (`app-column-carousel-header`,
  `app-column-carousel-cell`), `src/app/shared/list-selection/` (`app-list-row-checkbox`, `list-selection.state.ts`).
- When: any screen that lists entities.
- Plan 1053: `app-page-header` is one white wrapping bar. Slots besides the title and actions: `[header-meta]` (chips or a line under the title) and `[header-stats]`; inputs `flat` (inside a white form card) and `phoneActions` (labels, icons, row). The page name above the title comes from `backLink` through `pageNameKey` (`page-name.util.ts`), or from `backLabelKey`.
- Plan 977: `app-row-actions-menu` shows the ⋮ popover from the tablet step down (up to 1023 px, as on a phone) and inline icons from the desktop step (1024 px). The engine grid `.inline-edit-grid` has the modifier `.inline-edit-grid--scaling` (three separate tracks with a gap, one column on a phone) for the equipment quick edit's scaling boxes.
- Plan 891: `app-invoice-batch` (`invoice-batch.component` in `src/app/pages/inventory/components/product-import/invoice-batch/`) — the several-invoice review of the import page: one `.ib-section` `.c-glass-panel` per invoice, each the embedded `app-product-import` (its header strip and preview rows), built from `app-loader`, `app-empty-state` and `[appDisabledWhy]`.
- Plan 849: FileImportComponent in `src/app/pages/inventory/components/file-import/` — three titled `.c-glass-panel` sections built from `app-page-header`, `app-empty-state`, `app-loader`, `app-custom-select` and `c-chip--toggle`; no new `.c-*` class.
- Plan 848: the prep-day page (`src/app/pages/prep-day/prep-day.page.ts`, route `/prep-sheets`) — a card-per-event day view of saved prep sheets built from `c-chip` chips, `app-empty-state` and `app-loader`; page-scoped line classes only.
- Plan 841: MenuImportComponent (the page, with the queue) in `src/app/pages/recipe-book/components/menu-import/` — a short review list inside `.c-glass-panel` sections built from `app-page-header`, `app-empty-state` and `app-loader`; no new engine class.
- Plan 858: the `par-levels` page (`ParLevelsComponent`, `/inventory/par`) in `src/app/pages/inventory/components/par-levels/` — daily targets per weekday for products and preps, on `c-chip` chips and `.c-list`; its page-local layout classes `.par`, `.par__chips`, `.par__bar`, `.par__search`, `.par__state`, `.par__error`, `.par__table`, `.par__table--preps`, `.par__cell`, `.par__box`, `.par__unit`, `.par__use-by`, `.par__saved`, `.par__field-error`, `.par__more` only place its parts.
- Plan 859: the `daily-prep` page (`DailyPrepPage`, `src/app/pages/daily-prep/daily-prep.page.ts`, route `/daily-prep`) — the restaurant's daily prep sheet: one day card with day and station `c-chip` chips, `app-empty-state`, `app-loader` and the shared confirm dialog; its page-local classes `.dp-card`, `.dp-line`, `.dp-line--idle`, `.dp-line--done`, `.dp-line-main`, `.dp-box`, `.dp-line-name`, `.dp-on-hand`, `.dp-mark` only place its parts.
- Plan 860: the `reorder` page (`ReorderComponent`, `/inventory/reorder`) in `src/app/pages/inventory/components/reorder/` — one `.c-glass-card` per supplier built from `app-page-header`, `app-empty-state`, `app-loader` and `app-supplier-picker`; its page-local classes `.reorder`, `.reorder__state`, `.reorder__error`, `.reorder__list`, `.reorder__card`, `.reorder__head`, `.reorder__name`, `.reorder__warn`, `.reorder__line`, `.reorder__line-name`, `.reorder__values`, `.reorder__num`, `.reorder__mark`, `.reorder__box`, `.reorder__total`, `.reorder__actions`, `.reorder__manual` only place its parts.
- Plan 651 page-local pieces of the stock count page: the move-counted button row (`.stock-count__toolbar`), the one-line name cut (`.stock-count__name`), the unit warning line (`.stock-count__unit-note`), the phone base-column head (`.stock-count__base-head`), the past-counts row (`.stock-count__past`).
- Plan 655 page-local pieces of the stock count page: the draft line's question row (`.stock-ai__question`), the base-amount control (`.stock-count__base-btn`) and its popover (`.stock-count__base-pop`).
- Plan 658: the stock count shows a unit by its saved Hebrew name (`unitName_` → `TranslationService.translate`, the key when none). `.stock-count__base-pop` is one measured `popover="manual"` box at every width: `max-content` wide, placed by `placeInViewport` below its control (above when no room), re-placed on resize, closed by an outside tap, a scroll or a second tap. `app-modal-shell [light]` (plan 657) is removed. `app-list-row-checkbox` reads `--row-checkbox-size` (default unchanged); the count page sets it per breakpoint.
- Plan 747: the stock count's base hint now uses the shared tooltip (family `tooltip`: `[appTooltip]` on `.stock-count__base-btn`, hover and keyboard focus above a phone, a tap on touch); the custom `.stock-count__base-pop` box and its placement code are removed.
- Plan 762: a stock count row holds the name in `.stock-count__name-box` and every control in `.stock-count__controls`. Above a phone both are `display: contents` (one line); on a phone each spans the list, the controls as a subgrid, and the name sits on top (plan 892: a phone draws no column headings, and the count date sits with the tabs).
- Plan 651: the past-counts list on the stock count page reads `GET /api/v1/stock/counts?status=all` through `PastCountsService` (`src/app/pages/inventory/components/stock-count/past-counts.service.ts`).
- Users: every entity list page on `app-list-shell` (client list, equipment, inventory products, invoices, stock count, recipe book, suppliers, menu library, trash, the knowledge page `src/app/pages/frontdesk/knowledge/`, the platform business list `src/app/pages/platform-dashboard/` (plan 907: totals in the `shell-selection-bar` slot, a sort chip group in the filters, up to five row actions in a 13rem actions column)) and every list inside a card, drawer, tab or panel on `.c-list`.
- Exceptions the style run recorded (own layout on purpose): the requests cards, the bookings agenda, the inbox split view, the platform grid, the recipe-builder drag grids.
- In-panel lists: `.c-list` (plan 703) — a list inside a card, drawer, tab or panel with no search; full-page entity lists use `app-list-shell`. Container `role="list"`, rows `.c-list-row` with `role="listitem"`, cells `.c-list-body-cell`; `.c-list-row--link` makes a row clickable, `.c-row-link` is the name in it, `.c-list--plain` drops the cell background inside a `.c-glass-panel`; columns come from `--list-cols`.
- Changed row (plan 884): `.c-list-row--changed` tints a row light red when something about it moved since the user last accepted it; the row says what moved in a tooltip on a focusable cell.
- Known copies: `src/app/pages/venues/components/venue-list/` (cards layout, left to after plan 698) and nothing else.
- Plan 745: `app-list-shell` takes `[columns]` (`ListColumn[]`, `src/app/shared/list-shell/list-columns.util.ts`); it measures its own width with a ResizeObserver and `fitColumns()` decides which columns still fit as their own cell and which fall into the carousel column (two the first time, then one by one, in each column's `fall` order). The column carousel renders a fall column either way through `*appFallColumn` (`fall-column.directive.ts`); `ColumnCarouselGroupDirective.collapsed` carries the fallen ids. Lists without `columns` keep `gridTemplate` / `mobileGridTemplate` and the phone-only carousel.
- Plan 747: `ListColumn.stay` (the name and the actions never fall; a column with no `fall` falls after the ranked ones, from the end), `fitColumns()` writes a plain `fr` track as `minmax(<min>, <fr>)` so a cell is never narrower than its `min` (one-line cells set it to their content: rating 8.5rem, phone 9rem, cost and price 6rem, date 7rem, count 4.5rem) and reports `dropped` (the checkbox column, dropped when there is no room; the host then gets `.fit-no-select`). Shared cell helpers: `.cell-nowrap` and `.cell-line` (one line with an ellipsis) from `app-list-shell`. The switching cell no longer draws a label above its value.
- Plan 745 pieces: `.column-carousel--measured`, `.cc-box`, `.cc-box--cell`, `.cc-box--header`, `.cc-fall` (the switching column inside a measured carousel host) and `.dc-resizable` (the dev catalog box the reader resizes).
- Plan 902: `appNameFit` (`src/app/shared/list-shell/name-fit.directive.ts`, `NameFitDirective`) on a row's name: one line at the normal size while it fits, else `.list-name-fit.is-two-lines` (two lines at `--fs-xs`, clamped) in the same row height; used by the products and suppliers lists. Row hover is the `--bg-list-row-hover` token on every cell of the row (carousel cells included); `.row--incomplete` / `.row--invalid` are one global tint per row, a little darker on hover.
- Design changes: 2026-11-25 plan 745 — columns fall into the carousel by measured width — base — re-checked: products (the other lists keep the old mode)
- Design changes: 2026-11-26 plan 746 — the five other lists declare columns that fall — base — re-checked: recipe book, suppliers, equipment, clients, invoices
- Recipes: recipe-list, recipe-detail, recipe-form, recipe-settings, recipe-board

### list-logic — search / sort / filter state of a list

- Status: converging — plan 453 adds a shared list-controls helper
- Use: `src/app/core/utils/list-state.util.ts` · `useListState()` (URL-synced list state); search matching:
  `normalizeHebrew` in `src/app/core/utils/recipe-match.util.ts`; option filtering:
  `src/app/core/utils/option-filter.util.ts` · `filterOptionsByLabel`.
- When: a list needs search, sort, filters or "clear all".
- Known copies (`onClearSearch` / `onSearchEscape` defined in 8 page files):
  `src/app/pages/equipment/components/equipment-list/equipment-list.component.ts`,
  `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts`,
  `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts`,
  `src/app/pages/recipe-book/components/recipe-book-list/recipe-book-list.component.ts`,
  `src/app/pages/recipe-builder/components/ingredient-search/ingredient-search.component.ts`,
  `src/app/pages/recipe-builder/components/preparation-search/preparation-search.component.ts`,
  `src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts`,
  `src/app/pages/venues/components/venue-list/venue-list.component.ts`.
- Recipes: recipe-list

### server-auth — sign-in failure counting

- Plan 864: `sales-days.js` (server route: import days, list days, month totals) behind `verifyToken` and the shared permission path.
- Status: new (plan 873)
- Use: `server/services/login-throttle.js` (`login-throttle.js`): the in-memory failed-try counter for names that have no user document; known names keep `failedAttempts` / `lockedUntil` on the user. `/login` in `server/routes/auth.js` is its only caller.
- Also: `server/services/price-history.js` (`price-history.js`: `manualPriceEntries`, `recordManualPrices`; one priceHistory row per supplier price a hand-typed product save created or changed, never throws, plan 844).
- Plan 856: `price-history.js` (`server/routes/price-history.js`) — the read-only router of the price trail, `GET /api/v1/price-history?productId=`, behind `editMoney` on products.
- Plan 849: `customer-import.js` (`server/routes/customer-import.js`) — bulk suppliers and clients behind `verifyToken` and `editMoney` on products, with its own limiter; see the server-auth family below.
- Plan 917 (ADR 0038): STAFF_HIDDEN_MONEY_FIELDS, hideMoneyFromStaff, restoreHiddenMoney — the list in `shared/schemas/money-fields.ts` and the two helpers in `server/utils/permissions.js`: every answer that carries a stored document to a staff token goes through `hideMoneyFromStaff`; a staff save calls `restoreHiddenMoney` before the money check. A new money field goes in both lists.
- Known copies: none.

### auth-card — the card of the public account pages

- Status: new (plan 873)
- Use: `src/app/shared/auth-card/` · `AuthCardComponent` (`app-auth-card`, inputs `title`, `wide`, `error`, `errorTestId`): the centred card with the foodCo brand, an optional title, the app error look (alert icon) and the content. `/reset-password` and `/join/:token` render every state inside it.
- When: a page opened from an emailed link by a person who is not signed in. The sign-in window keeps its own `.auth-brand` markup inside `app-modal-shell` (the card chrome there is the shell).
- Known copies: the `.auth-brand` block in `auth-modal.component.html` (same look).

### empty-state — nothing here / no results

- Plan 864: SalesImportComponent (the screen) — `sales-import.component.ts`, the sales-import screen (`src/app/pages/restaurant-menu/dish-sales/import/`); its empty states use `app-empty-state`.
- Plan 849: FileImportComponent (the screen) in `src/app/pages/inventory/components/file-import/file-import.component.ts` — the import-from-file screen; its empty ("no file chosen yet") and failed-read states are `app-empty-state`.
- Status: converged (plans 703–717)
- Use: `src/app/shared/empty-state/` · `app-empty-state` (+ `.c-empty-state` in `src/styles.scss`).
- When: an empty list or a search with no results.
- Plan 703: `compact` input (default false) adds `.c-empty-state--compact` and a 24 px icon (48 otherwise) — use it for empties inside cards, drawers and tabs.
- Also used by `PlatformLogisticsItemsComponent` (plan 532) and `PlatformAiShotsComponent` (plan 600, the two example lists).
- `compact` users (inside cards, drawers and tabs): platform learning, the metadata manager and its user, taxonomy, logistics-item and AI-model managers, prep sheets, event stage bar, event notes log, diagnosis report, dev catalog, dashboard overview, business performance, front-desk checklist card, cook view, bookings page, waitlist drawer and the unassigned / arriving service lists.
- Lint (plan 718): rule `page-local-empty-state` warns on a new `class="…empty…"` / `no-results` in a template.
- Known copies: the venues files only (plan 698's scope).
- Recipes: recipe-list, recipe-detail, recipe-settings, recipe-board

### form-field — label, input, error

- Status: stable — plan 455 built `app-form-field`; the equipment, supplier, venue and product forms are on it
- Use: `src/app/shared/form-field/` · `app-form-field` (`label`, `forId`, `error`, `hint`, `layout`, `labelStyle`; the control is projected) on the
  CSS engines in `src/styles.scss`: `.c-input`, `.c-input-wrapper`, `.c-input-stack`, `.c-field-error`;
  clear button: `src/app/shared/input-clear/` (`app-input-clear`) — page search boxes only (plan 896: the shared dropdowns
  `custom-select`, `custom-multi-select`, `chip-search-dropdown` and `search-combobox` have none; a hidden button takes no width).
- When: any form input with a label.
- Server refusals (plan 540): `serverFieldErrors(err, map)` from the server-refusal util (alias utils) fills `validationErrors_`; templates read the key from the map.
- Known copies: none. Kept on purpose: `.product-field` in `product-form.component.scss` (collapsible blocks and purchase rows that hold a custom
  label or content, not a plain label + input).
- Dates (plan 502): every date is `app-date-field` (`src/app/shared/date-field/`); the only `type="date"` left is its hidden picker. List filters use one field per end (from / to). reuse-lint warns on a new native date input. Styled only from inside its component; reuse-lint `family-styled-from-outside` warns on outside rules.
- Times (plan 537): every time of day is `app-time-field` (`src/app/shared/time-field/`); the only `type="time"` left is its hidden picker. Styled only from inside its component; reuse-lint `family-styled-from-outside` warns on outside rules.
- Multi-line boxes (plan 502): `TextareaAutoGrowDirective` has the selector `textarea`; import it in the component and every box grows. Fixed on purpose: equipment form / list, venue form, event notes log, supplier-orders (read-only), search-combobox.
- Plan 790: the bare `/reset-password` page (`src/app/pages/reset-password/`) and the auth modal's forgot form use `app-form-field` as is.
- Recipes: recipe-form, recipe-settings

### number-box — tap anywhere on a number box to edit the number

- Status: stable — plan 499 built `appNumberBox`; pricing meter, counter, product form, recipe quantity, cook view, settings, event dialogs and the AI / quick-add / unit modals are on it
- Use: `src/app/core/directives/number-box.directive.ts` · `appNumberBox` on the container of ONE `input[type=number]` (label, suffix, padding); it focuses the number and `SelectOnFocusDirective` selects all. Buttons, chips, other fields, disabled / read-only numbers and an already-focused number are left alone.
- When: a box whose only content is an editable number. Not for rows that mix free text and numbers.
- Plan 1052: `NumberSelectService` (`src/app/core/services/number-select.service.ts`), started once by the app, selects the whole number on the first focus of every number box (`type=number`, `inputmode=decimal` or `numeric`). A new box needs no directive for it.
- Plan 749: `app-month-pair` (`src/app/pages/monthly-plan/components/month-pair/`, page-local) is a user: a forecast / actual pair as `.c-chip--tap` chips (`.teal` when filled) that each open one short `appNumberBox` box, closed again on blur, Enter or Escape (plan 759); classes `.mpp`, `.mpp__side`, `.mpp__chip`, `.mpp__box`, `.mpp__suffix` are layout only. The seven-digit width of its box, the labour factor box and the target boxes is one mixin, `seven-digit-box` (`src/app/pages/monthly-plan/_seven-digit-box.scss`).
- Known copies: none for boxes. Left without it on purpose (outside plan 499 scope): `event-stage-bar` deposit amount, `menu-dish-row` inline prices, equipment / supplier / venue forms (`app-form-field` rows), `product-import` purchase qty (shares a row with a text field), `ai-draft-editor` ingredient rows.

### stepper — the + / − buttons around a number

- Status: stable — plan 500 built `appStepHold`; counter, menu guest count, cook-view amounts, recipe ingredient quantity and labor / cook time are on it
- Use: `src/app/shared/counter/step-hold.directive.ts` · `appStepHold` on a minus or plus button: `(stepHold)="step($event)"` (`false` first press, `true` repeat), `[stepHoldStop]` at the minimum; pointer events (touch and mouse), stops on pointerup / pointerleave / pointercancel. Step rules: `src/app/core/utils/quantity-step.util.ts` (`quantityIncrement` / `quantityDecrement`). A whole counter (value box + both buttons): `app-counter` (`src/app/shared/counter/`); it measures its value width once after the value changes (plan 645), never on every view check, so a long list of counters does not force a layout per check.
- When: any +/− button that changes a number. The page keeps its own skin (cook-view ink set, menu paper pill).
- Known copies: none. Kept on purpose: `scaling-chip` and `recipe-builder.page` use `app-counter` already.

### entity-form — name validation and unsaved-changes check

- Status: stable — plan 455 built one unsaved-changes helper
- Use: `src/app/core/utils/unsaved-changes.ts` · `useUnsavedChanges({ form, snapshot?, extra?, isSubmitted? })` (also registers the browser's reload / tab-close dialog, `warnBeforeUnload`); each page keeps `hasRealChanges()` as a one-line
  delegation; equipment, supplier and settings (tab switch via `?tab=`) are on it too (plan 498); `src/app/core/validators/item.validators.ts` · `duplicateEntityNameValidator` (`duplicateNameValidator` wraps it for products);
  leave-page guard: `src/app/core/guards/pending-changes.guard.ts`.
- When: a form edits a named entity, or must warn before leaving with unsaved changes.
- Form container (plan 703): `.c-form-page` in `src/styles.scss` — the glass frame of an entity form (max 48rem, centred); replaces the copies in the equipment and supplier forms.
- Known copies: none.
- Recipes: recipe-form

### chip — chips, badges, pills

- Plan 842: `usage-report-tab` (`src/app/pages/settings/components/usage-report-tab/`) — the owner's «שימוש» tab: `c-chip` period buttons, a card of numbers, a monthly list, CSV through `toCsv` / `downloadCsv`.
- Status: stable — plan 457 built one chip engine; tab, toggle, tap, filter, removable chips and static tags are on it
- Use: ONE engine in `src/styles.scss`: `.c-chip` (static label, tones teal, amber, red or `--teal|--amber|--red`) plus variants
  `.c-chip--toggle` (label > input + span), `--tap` (button, aria-expanded, `.is-locked`), `--filter` (applied-filter chip),
  `--removable` (+ `.c-chip__remove`), `--tab` (+ `.active`, `.c-chip--home`, `.trash`); sub-parts `.c-chip__count` (+ `--zero`),
  `.c-chip__dot`; wrapper `.c-chip-group`. Markup: `class="c-chip c-chip--toggle"`. Tab chips: `src/app/core/components/tab-chips/` (`app-tab-chips`).
  Static tag: `.c-chip--tag` (size `--sm`; shape `--soft` radius-sm, `--square` radius-xs; tones `--teal|--amber|--red|--green|--allergen|--glass`,
  `--solid` = light text on a data color). Data-colored value chip: `--colored` (background/color inline).
- When: a small rounded label, toggle, tab or filter. Do not add a page-local chip: pick a variant. The old `c-toggle-chip`, `c-tap-chip`, `c-tab-pill`, `c-filter-chip` classes no longer exist.
- Users (plan 522): `event-logistics-panel` — toggle header (`--tap`), phase tabs (`--tab`), status/payer radios (`--toggle`).
- Tight group (plan 579): `.c-chip-group.c-chip-group--tight` — no block padding, `--space-1` gap, small chips; user: `event-logistics-panel` (one "נדרש" toggle + the two provider radios); plan 581 uses it too.
- Users (plan 600): `ai-examples-share` — one toggle chip in the owner's settings card (same card shape as `staff-stages-manager`).
- Users (plans 523, 581): `logistics-item-manager` — phase tabs (`--tab`), every question row a `--tag` (shared + lock), environment chips and the admin's scope radios (`--toggle` in `--tight` groups).
- Recipes: recipe-board
- Chip text size: the --fs-chip font-size token (`max(var(--fs-xs), 11px)`), plan 973; tab, filter and removable chips use `--fs-sm`.
- Known copies: none that are plain pills. Kept on purpose (bespoke, reasons in `docs/mvp/runs/457.md`): menu-intelligence paper skin
  (`event-chip*`, `counter-pill*`, toolbar `.pill`), cook-view ink set (`cv-chip*`, `cv-row-pill`, `cv-source-pill`, `cv-pill-btn`, `cv-mult-chip`),
  header `nav-pill` / `user-chip`, recipe-builder `logistics-chip`, `scaling-chip` shell, `venue-status-pill`, `select-all-pill`, `act-chip`.
- Status look (plan 577): a colour chip on a `span` renders as a white tag with a dot; a pressable chip is a `button` or carries `--toggle` / `--tap` / `--filter` / `--tab` / `--removable`, and keeps its own look.

### feedback — loading, toasts, errors shown to the user

- Status: stable — plan 456 moved every toast text into the dictionary
- Use: `src/app/shared/loader/` (`app-loader`), `src/app/core/services/loading.service.ts` (`LoadingService`),
  `src/app/core/services/user-msg.service.ts` (`UserMsgService`), `src/app/core/services/logging.service.ts`
  (`logging.error`). Pattern: `logging.error(...)` + `userMsg.onSet*Msg(translate(key))`.
- When: any wait, success or error the user must see.
- Plan 795: `ServerWakingService` (`src/app/core/services/server-waking.service.ts`, a readonly signal `isWaking_`, one health probe at a time) and `app-server-waking-banner` (`src/app/core/components/server-waking-banner/`) tell the user the server is waking up.
- Also used by `PlatformLogisticsItemsComponent` (`UserMsgService`, plan 532).
- `app-front-desk-status-banner` (`src/app/shared/front-desk-status-banner/`): the persistent amber notice for a suspended front desk, on the dashboard and `/frontdesk/settings` (plan 557).
- Plans 705, 706, 708, 710 and 714 added `app-loader` to the bookings page, the front-desk pages (floor plan, simulator, settings, onboarding), the inventory lists and stock count, the platform dashboard panels and the diagnosis pages.
- Known copies: none (plan 456: no `onSet*Msg` call takes a string literal; the two dead popover folders were deleted).
- Backend paths: one `API` map in `src/app/core/services/http-storage.adapter.ts` (plan 456).

### edit-gate — show a save button only to someone who may save

- Status: stable (MVP, plan 428)
- Use: `src/app/shared/edit-gate/` · `app-edit-gate`; rules: `src/app/core/services/permission.service.ts`
  (`PermissionService`). The server still decides every write (`server/utils/permissions.js`).
- When: a page offers save/edit on a business item.
- Known copies: none.
- Recipes: recipe-settings

### cost-badge — partial / missing cost warning

- Status: stable (MVP)
- Use: `src/app/shared/partial-cost-badge/` · `app-partial-cost-badge`. Placed beside its chip at every width (plan 721).
- When: a cost is shown that may be missing prices.
- Plan 827: `app-partial-cost-badge` shows one more kind, unrecognised unit (Badge change, no second badge).
- Known copies: none.

### month-figures — a month's plan versus actual figures

- Status: stable (plan 728)
- Use: `src/app/shared/month-figures/` · `app-month-figures` (inputs `figures` from `monthFigures`, `targets`, optional `fixedHint`): «לא הוזן», «חלקי», «לפי היעד», band tags and the completeness badge.
- Plan 749: the monthly plan page feeds it the month as typed (`liveMonthOf`, unsaved values included); each «חלקי» tag and the badge carry what is missing as a hover hint.
- Plan 759: once any actual is typed, `monthFigures` fills each empty actual (each fixed line on its own) from its forecast and lists those figures in the actual column's `fromForecast`; the table fades them (`.mf__money--forecast`, the placeholder colour) and explains with `[appTooltip]`. «חלקי» stays only for an input with neither number; the badge counts typed actuals.
- When: any month or dish screen that shows plan against actual money; never rebuild the table.
- Plan 868: the close bar `app-month-close-bar` (`src/app/pages/monthly-plan/components/month-close-bar/`) closes and reopens a month and lists its history; reuse it, never a second close button.
- Known copies: none.

### menu-dish-cost — the cost of a standing-menu dish

- Status: stable (plan 725)
- Use: `src/app/core/services/menu-dish-cost.service.ts` · `MenuDishCostService` (`costOf`, `netPrice`, `leftPerDish`).
- When: any screen that shows what a menu dish costs or leaves (the menu page, the sales page, the later analysis). Never compute a menu dish's cost twice.
- Plan 748: the month sales page no longer shows a cost, so today only the menu page and the dish popup show one.
- The changed-cost check (plan 884): `snapshotOf` is the cost and profit a dish stores when the owner accepts it (`costSnapshot`); `costChange` says whether the cost moved since.
- Plan 883: `costOf` sums `dishComponentsOf(dish)` (`shared/schemas/entities/menu-dish.schema.ts`); read a dish's recipes and products only through it, never `recipeId` / `productId`. The dish popup also shows the food cost % (`foodCostPct`, `isOverTarget`).
- Known copies: none.

### supplier-picker — pick one of a product's suppliers for a line

- Status: stable (plan 536)
- Use: `src/app/shared/supplier-picker/` · `app-supplier-picker` (inputs `product`, `value`, `canEdit`, `qty` = the base-unit amount to buy, so «cheapest» counts whole packs; output `picked`). Fixed popover placed with `placeInViewport`.
- When: a line may be bought from one of several priced suppliers and the owner chooses.
- Pack section inside app-supplier-prices (plan 843): toggle "אריזה אצל הספק" with pack size, name, price, code and supplier name per supplier row; the maths is `reconcilePack`.
- Known copies: none.
- PriceBasis gains the value single (plan 888): exactly one priced supplier is its price, not an average (src/app/core/engine/supplier-choice.ts).
- Plan 889: a row shows the supplier's own purchase unit («שק · 25 ק"ג», `supplier_picker_unit`) when it sells in one; on a recipe line, picking that supplier moves the line to its unit (amount converted, undo notice).

### drag-reorder — drag a row to reorder, or move it with the arrow keys

- Status: stable (plan 742)
- Use: engines `.c-drag-list` (on `cdkDropList`), `.c-drag-item` (on `cdkDrag`), `.c-drag-handle` (on `cdkDragHandle`) in `src/styles.scss`; keyboard: `src/app/core/directives/reorder-keys.directive.ts` · `appReorderKeys` on the grip. Users: `src/app/pages/recipe-builder/components/recipe-ingredients-table/`, `src/app/pages/recipe-builder/components/recipe-workflow/`, `src/app/shared/ai-recipe-modal/ai-draft-editor/`, `src/app/pages/metadata-manager/components/ai-model-manager/`, `src/app/pages/inventory/components/stock-count/stock-area-editor/` (`app-stock-area-editor`, plan 892: a storage area's shelf order; page-local `.sae-row`, `.sae-row__name`, `.sae-row__many`, `.sae-row--gap` only size the row).
- When: a list whose rows the user can put in another order.
- Inputs / variants: `appReorderKeys` — `reorderIndex`, `reorderCount`, `reorderKey` (the row's track value); output `reorder` = `-1 | 1`. The list has one move method that both its drop handler and `(reorder)` call. The grip's label is the key `drag_reorder_hint`.
- Design changes: 2026-11-25 plan 742 — AI model row takes the shared drag look — base — re-checked: metadata manager
- Known copies: none.

### scroll-area — a block that scrolls with arrows and no scrollbar

- Status: stable (plan 742)
- Use: `src/app/shared/scroll-area/` · `app-scroll-area`; engines `.c-scroll-area`, `.c-scroll-arrow` in `src/styles.scss`; the arrows follow `appScrollIndicators` (`src/app/core/directives/scroll-indicators.directive.ts`).
- When: a block outside the list container scrolls on its own and must show there is more above or below.
- Inputs / variants: `maxBlockSize` (a CSS length; empty = fills its parent).
- Plan 807: `app-modal-shell` renders every popup's body in `app-scroll-area` (product default `house-scroll`: no browser scroll bar anywhere); the arrows carry their own icon data (`[img]`), so no icon provider is needed.
- Known copies: `src/app/shared/list-shell/` keeps its own arrows (same look); the `.scss` files with their own `overflow: auto` area are listed under `default.house-scroll` in `_shared/debt-baseline.json` (see `docs/agent/house-style.md`, rule `scroll`).

### sideways-row — one framed, draggable row of chips, tabs or buttons that scrolls sideways

- Status: stable (plan 743)
- Use: `src/app/shared/scroll-rail/` · `app-scroll-rail` (the visible frame as wide as its items, round arrow buttons outside it, grab and drag; `centerChild(el, { instant? })` slides a child to the middle; plan 898: on phone and tablet a swipe stops on an item — the rail's children, or the children of its one wrapper — and a sliver under 24px of an item at an edge is not painted). Users: `src/app/core/components/header/header.component.html` (the top bar), `src/app/core/components/tab-chips/tab-chips.component.html`, `src/app/pages/settings/settings.page.html`, `src/app/pages/diagnosis/components/diagnosis-workspace/diagnosis-workspace.component.html`, `src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.html`, `src/app/pages/menu-intelligence/components/menu-dish-row/menu-dish-row.component.html`, `src/app/pages/metadata-manager/metadata-manager.page.component.html`, `src/app/pages/dev-catalog/dev-catalog.page.html`.
- When: a row of several chips, tabs or buttons that can outgrow its width. Not a data table that scrolls sideways.
- Inputs / variants: `frame` (`'box'` default draws the container, `'none'` draws no surface), `snap` (`none` / `proximity` / `mandatory`), `arrows` (`auto` / `always` / `never`), `step` (px or `'page'`). Arrows are round buttons outside the container on a computer; on a phone (≤599px) or with `arrows="never"` they are not rendered and the sign of more inside the container shows instead (plan 747 round two, stronger since plan 762): a fade and a solid round chevron (`.sr-more__badge`, primary colour) over the edge of the side that has more, not pressable, hidden from assistive tech. Every user of the rail gets it with no change of its own.
- Page-local state classes (plans 743, 747): `.is-dragging` is a host class of `app-scroll-rail`, beside `is-overflowing`; `.sr-frame` (with `.has-frame`, `.has-prev`, `.has-next`) is the container inside it; `.sr-more` (`.sr-more--prev`, `.sr-more--next`, shown with `.is-shown`, each with its `.sr-more__badge`) is the sign of more inside the frame; `.dc-rail-box` is the dev catalog's 20rem demo box.
- Known copies: none.

### tooltip — one small box for every hint

- Status: stable (plan 744)
- Use: `src/app/shared/tooltip/` · `[appTooltip]` (`TooltipDirective`; the box is `TooltipBoxComponent`); engine `.c-tooltip` in `src/styles.scss`; placed by `placeInViewport`. Users: the product list's warning badge, the recipe book list's cost and date, the notification bell, the page header's count, the taxonomy kind manager's icon buttons, the user list's platform-admin chip (plan 763), the dev catalog, the restaurant menu's net-price title and cells and the month picture's from-forecast figures (plan 759).
- When: a short explanation of a control, shown on hover, keyboard focus or tap — never the browser's `title`.
- Inputs / variants: `appTooltip` (an already translated string, or a template for rich content; empty = no tooltip), `tooltipPlacement` (`'above'` default / `'below'`), `tooltipOnClick` (no effect since plan 762; still declared because templates bind it). Plan 762: above a phone it opens on hover and keyboard focus only — a click or a tap never opens or pins it; on a phone or a device with no hover (`TOOLTIP_TAP_QUERY`) a tap opens it, and the next press anywhere (the same control too) or any scroll closes it; a finger never hovers. The box is clamped inside the viewport with a margin on both sides. Put no `[appTooltip]` on a natively disabled control (it gets no hover or focus): a control that is disabled for a reason uses `[appDisabledWhy]` below. Users added in plan 747: the product list's price and cut-off text cells, the stage row's lock reasons, the six lists' one-line cells.
- A disabled control says why (plan 747 round two, default `disabled-explains-why`): `src/app/shared/tooltip/disabled-why.directive.ts` · `[appDisabledWhy]="reason"` (`DisabledWhyDirective`; it composes `TooltipDirective` through `hostDirectives`, so the host must not also carry `[appTooltip]`). The reason is an already translated string; `null` or empty = the control works. With a reason: `aria-disabled="true"` and the class `.is-disabled` (the disabled look, in `src/styles.scss`), never the native `disabled`; the control stays focusable; `click` and Enter / Space are swallowed in the capture phase, so its action never runs; the reason shows on hover and keyboard focus, and by tap where the tooltip works by tap (plan 762). On an `<input>` / `<textarea>` it also sets `readOnly` and swallows every key but Tab / Escape (copy stays); on a `<select>`, a checkbox, a radio, a range, a colour or a file input it swallows `mousedown` and the keys. Other inputs: `disabledWhyTip` (the control's ordinary hint, shown while it works), `tooltipPlacement`. Keep `[disabled]` only for "its own action is running" (saving, loading), next to `[appDisabledWhy]` when both apply. Reason keys: `sign_in_to_use`, `no_permission`, `money_locked_hint`, `fill_required_fields`, and the generic `why_*` keys in `public/assets/data/dictionary.json` (`why_nothing_to_save`, `why_write_first`, `why_choose_first`, `why_first_in_list`, `why_last_in_list`, `why_at_min`, `why_at_max`, `why_nothing_counted`, `why_list_empty`, `why_demo_only`).
- The blurred unavailable state: an action the AI provider cannot do (plan 1020) also takes `.c-unavailable` (`src/styles.scss`: faded and slightly blurred) beside `[appDisabledWhy]="'ai_unavailable_provider' | translatePipe"`: the record and transcribe buttons of `app-voice-note`, the two picture buttons of the menu designer's AI box.
- Shared controls that are disabled by their caller take the reason as `disabledWhy` (a translated string or `null`) and hand it to their inner control; a non-empty `disabledWhy` blocks the control by itself, `disabled` with no reason stays native: `app-counter` (both buttons and the value field), `app-date-field`, `app-time-field`, `app-custom-select`, `app-custom-multi-select`, `app-approve-stamp`, `app-rating-stars`, `app-list-row-checkbox`, `app-voice-note`, `app-supplier-picker`; `app-empty-state` takes it as `ctaDisabledWhy` for its call-to-action button. A shared control's own inner limit gives its own reason when the caller gave none: `app-counter` minus at the minimum (`why_at_min`) and plus at the maximum (`why_at_max`), `app-voice-note` send with nothing recorded or written (`why_voice_note_empty`).
- A blocked checkbox or radio inside a `<label>` (a `.c-chip--toggle` chip hides the input): the directive also opens the reason when the label is hovered and places the box against the label (`TooltipDirective.anchorTo`); the chip's dimmed look is the engine rule `.c-chip--toggle:has(> input.is-disabled)` in `src/styles.scss`. A component stylesheet that styles its own blocked control keys on `[aria-disabled='true']` next to `:disabled`, never on a second `.is-disabled` definition.
- Users of `[appDisabledWhy]` (plan 747): the signed-out actions of the product, recipe, supplier, equipment, venue and menu lists, the dashboard's add-product link, the metadata manager's add buttons, the venue page's edit and upload buttons, the cook view's edit and approve controls, the pricing meter's locked money fields (on their wrapper: the fields themselves stay disabled by the form), the dev catalog's sample.
- Known copies: the browser `title` hints that remain (51 in 27 templates, the `house-tooltip` lint) and the `[disabled]` bindings that stay (151 in 72 templates, the `house-disabled-why` lint: own-action ones and the shared controls' `disabled() && !disabledWhy()` pass-through) — both counted by the `reuse-copy.tooltip` debt baseline (202); the nutrition box (`src/app/shared/nutrition-badge/`) keeps its own look.

### engine-classes — shared `.c-*` CSS engines

- Status: converged (plans 458, 703–717)
- Use: `src/styles.scss` — every `.c-*` class is defined there and only there (`docs/agent/conventions.md`).
- When: a style used by more than one component (buttons, inputs, modals, chips, empty state).
- Saving state (plan 502): a save button is `[disabled]` and `[attr.aria-busy]` while it runs, shows the `saving` label, and the signal is named `isSaving_` (`.c-btn-primary[aria-busy='true']` in `src/styles.scss`). Older flags (`isLoading_`, `isBusy_`, `isSubmitting_`) stay on their screens until touched.
- Pass theme (plan 572): `.c-num` gives a number tabular digits (prices, quantities, totals); `.c-pass-line` draws the amber lamp line under what is ready to go out (one per screen area).
- Floor plan colours (plan 699): Zone and joined colour tokens --color-zone-0, --color-zone-1, --color-zone-2, --color-zone-3, --color-zone-4, --color-zone-5, --color-zone-6, --color-zone-7, --color-floor-joined — an area's palette index n is `var(--color-zone-n)` (family floor-map); the joined-table border is never in the palette.
- Style pieces (plan 703, appended at the end of `src/styles.scss`; shown on `/dev/catalog` → style-pieces): `.c-page` / `.c-page--narrow` (page frame, `--page-max-content` 72rem, `--page-max-narrow` 48rem, `--page-gutter`), `.c-list` (+ `--plain`, `.c-list-row--link`, `.c-row-link`), `.c-stat-tile` (+ `--hero`; parts `__top`, `__icon`, `__label`, `__value`, `__note`), `.c-card-head` (+ `__icon`, `__title`, `__end`), `.c-form-page`, `.c-table` (token values; `.c-table--compact`), `.c-empty-state--compact`.
- Layout pieces (merge of restaurant and main, appended at the end of `src/styles.scss`): `.c-stack` (vertical, gap from `--stack-gap`, default `--space-2`) with `.c-stack--start` (items at the start), `.c-cluster` (a row that wraps, gap from `--cluster-gap`), `.c-row-end` (a row aligned at the bottom edge), `.c-ellipsis` (one line cut with an ellipsis), `.c-note` (a muted short note). A page sets only the gap variable locally; it never restyles the engine properties (engines are unlayered and win). Users: floor view, arriving list, table sheet, room, zone and floor-plan panels, table-service card, inbox page, reply box, run detail.
- Toggle that is on (plan 1058): `.c-is-on` on a `.c-btn-primary` or `.c-icon-btn` turns it quiet (soft primary ground) while what it opened stays open: the assistant's button in the top bar and its clock.
- Rows piece (plan 1041): `.c-rows-card`, `.c-rows`, `.c-rows__head`, `.c-rows__row`, `.c-rows__name`, `.c-rows__values`, `.c-rows__value` (`--muted`, `--danger`; on a phone every value is shaded), `.c-rows__label` — a group of rows that are a name with a few values, inside a card or panel: values in aligned columns right beside the name, one titles line, the card as wide as its content; set the number of value columns with `--rows-values`. Not for a full list page (family list-page).
- Rows piece, tablet (plan 1042): `.c-rows--wide` and `.c-rows-card--wide` stack the rows up to the tablet width, for a group with many values or with fields and buttons.
- Rows piece, fill (plan 1045): `.c-rows-card--fill` makes a rows card take the height and width of its place, for a card that shares a line with others; its columns share the whole width.
- Rows piece, phone and tablet boxes (plan 1047): on a phone the values sit two equal boxes a line, each label above its value, and an odd first value takes the whole line; mark a value that holds a field or buttons that do not fit half a line `.c-rows__value--full`. A stacked `.c-rows--wide` on a tablet shows equal boxes too.
- Rows piece, fields and links (plan 1049): a `.c-input` inside a `.c-rows__value` is white with a border, so it reads as a field on the shaded box; a `.c-rows__name` that is a link has the app's primary colour and an underline only on hover.
- Panel grid and phone pairs (plan 1047): `.c-grid-12` is a 12-column grid with one gap where every child takes the whole line until its page gives it a `grid-column` span (dashboard, client page); `.c-phone-pairs` puts buttons two equal ones a line on a phone (client contact line). `.dash-side` is the dashboard's own column for its two short cards, a `.c-stack`.
- Lint: rule `page-local-width` is counted as its own debt kind `reuse-copy.page-frame` (baseline 56 = main's page max widths when it was added); the kind `reuse-copy.engine-classes` stays at main's baseline.
- Popup height (plan 720): --modal-gap, --modal-max-block (tokens) in `src/styles.scss` cap every `.c-modal-card`; see modal-shell.
- Page width rule (plan 703): a page inside `app-list-shell` is full width; any other page uses `.c-page` (72rem) or `.c-page--narrow` (48rem, forms and detail pages); a page never sets its own max width.
- Icon sizes (plan 703): 14 meta, 16 buttons / chips / row actions, 18 header and primary buttons, 24+ only empty states and heroes.
- Token mapping (plan 703): font-size ≤0.75rem→`--fs-xs`, 0.8–0.8125→`--fs-sm`, 0.84–0.95→`--fs-base`, 1–1.05→`--fs-md`, 1.1–1.3→`--fs-lg`, 1.4–1.6→`--fs-xl`, 1.75→`--fs-2xl`, ≥2→`--fs-3xl`; weight 400→`--fw-regular`, 500→`--fw-medium`, 600→`--fw-semibold`, 700/bold→`--fw-bold`, 800→`--fw-extrabold`; radius ≤4px→`--radius-xs`, 5–7px→`--radius-sm`, 8–16px→`--radius-md`, 17–24px→`--radius-lg`, 25–28px→`--radius-xl`, 50% / 999px→`--radius-full`; a literal shadow→`--shadow-card` (raised) or `--shadow-glass` (flat); a tint with no token→`color-mix(in srgb, var(<nearest colour token>) N%, transparent)` with the same alpha; spacing on the scale→`--space-*`; off-scale spacing (0.375rem, 0.625rem, 0.875rem…) may stay. `scripts/lib/style-guard.mjs` (`styleFindings`) checks a set of files against these rules.
- Page frame: `.c-page` / `.c-page--narrow` / full width in `app-list-shell` — no page sets its own `max-inline-size`.
- Lint (plan 718): rule `page-local-width` warns on a new `max-width` / `max-inline-size` in a page `.scss`.
- Guided tour (plan 1031): `.c-tour` (the step box of family `tour`) and the token `--z-tour` (its layer, between `--z-floating` and `--z-modal`).
- Known copies: 6 component `.scss` files start a selector with a `.c-*` class (define or restyle an engine locally): `src/app/pages/venues/components/venue-form/venue-form.component.scss`, `src/app/pages/welcome/welcome.page.scss`, `src/app/shared/ai-recipe-modal/ai-draft-editor/ai-draft-editor.component.scss`, `src/app/shared/client-form/client-form.component.scss`, `src/app/shared/hours-editor/hours-editor.component.scss`, `src/app/shared/unit-creator/unit-creator.component.scss`.
- Plan 698: `.video-upload-btn`, `.video-progress` (page-local layout in `venue-detail.component.scss`) sit on top of `.c-btn-ghost`; no new `.c-*` class.
- Plan 725: `.rm-row__notice`, `.rm-row__state`, `.rm-row__cell`, `.rm-row__cell--name`, `.rm-row__num`, `.rm-row__ellipsis`, `.rm-row__wide`, `.rm-row__form`, `.rm-row__pair`, `.rm-row__sources`, `.rm-row__live` (page-local cell spacing and form layout of `restaurant-menu.page.scss` and the menu dish popup) sit on top of `.c-list-row`, `.c-list-body-cell` and `.c-input-wrapper`; no new `.c-*` class.
- Plan 726: `.ds-row__notice`, `.ds-row__actions` (plan 748: the one wrapper of the header actions), `.ds-row__month`, `.ds-row__intro`, `.ds-row__progress`, `.ds-row__banner`, `.ds-row__state`, `.ds-row__cell`, `.ds-row__cell--name`, `.ds-row__ellipsis`, `.ds-row__removed`, `.ds-row__reasons--over`, `.ds-row__skipped`, `.ds-row__skipped-list`, `.ds-row__wide` (page-local spacing and column rules of `dish-sales.page.scss`, on top of `.c-list-row`; the number column uses `.c-num`) and `.rr-dialog`, `.rr-dialog__title`, `.rr-dialog__list`, `.rr-dialog__row`, `.rr-dialog__label`, `.rr-dialog__note`, `.rr-dialog__error`, `.rr-dialog__given`, `.rr-dialog__given--over` (layout inside the reasons popup); no new `.c-*` class.
- Plan 727: `.monthly-plan-page`, `.mp-page`, `.mp-new`, `.mp-picker`, `.mp-card`, `.mp-error`, `.mp-card__title`, `.mp-grid`, `.mp-field`, `.mp-field__label`, `.mp-muted`, `.mp-suffix`, `.mp-check` (page-local layout of `monthly-plan.page.scss`, on top of `.c-glass-panel`, `.c-input-wrapper` and `.c-chip`) and `.business-group`, `.business-group__title` (the month targets group of the business settings tab); no new `.c-*` class.
- Plan 749: `.mp-body`, `.mp-inputs`, `.mp-picture`, `.mp-field__row`, `.mp-box`, `.mp-checks` (the dense two-side grid and the short target boxes of `monthly-plan.page.scss`) and `.lc__box` (the labour card's short factor box).
- Plan 742: `.c-drag-list`, `.c-drag-item`, `.c-drag-handle` (the shared drag look, family `drag-reorder`); `.c-scroll-area`, `.c-scroll-arrow` (family `scroll-area`); plus one zero-specificity `:where(…):focus-visible` keyboard ring for every button, link and `role` / `tabindex` control.
- Plan 744: `.c-tooltip`, `.c-tooltip--below` (the shared tooltip box, family `tooltip`).

### motion-tokens — how long things move and with which curve

- Status: converging — plan 740 added the lint; the alignment plans move the typed times onto the tokens
- Use: the tokens in `src/styles.scss` `:root` — `--dur-fast` (0.15s), `--dur-base` (0.2s), `--dur-slow` (0.25s), `--ease-spring`, `--ease-smooth` (house rule `motion` in `docs/agent/house-style.md`).
- When: any `transition` or `animation`.
- Known copies: a typed time in a component stylesheet (counted in `_shared/debt-baseline.json` as `reuse-copy.motion-tokens`).

### voice-note — record or type a spoken note

- Status: stable (plan 623)
- Use: `src/app/shared/voice-note/` · `app-voice-note`.
- When: a screen takes a spoken or typed note and needs it as text.
- Inputs `purpose`, `placeholderKey`, `sendLabelKey`, `busyLabelKey`, `busy`, `disabled`, `[(text)]`; output `send` = `{ text, source: 'voice' | 'text', fileId: string | null }` (`'voice'` when the text is the transcript of a recording, with the id the transcribe route returned; `'text'` when pasted or typed). Stops at 180 seconds; typed fallback when the browser cannot record. Plan 1059, the voice-note compact form (`.voice-note-compact`, `.voice-note-mic`): `compact` is the microphone alone, for a host with its own text box and send button (the assistant's panel): stop writes down at once and appends to `text`; purpose `operator` keeps no recording.
- Known copies: none; first user `logistics-note-draft`.
- Plan 1059 look: voice-note compact draws its row and colour with the local classes .voice-note-compact, .voice-note-mic over `.c-icon-btn`; no other host styles them.

### event-calendar — month and week grid of events by date

- Status: stable — plan 833
- Use: `src/app/pages/events-calendar/event-calendar.util.ts` — pure functions that build a month or week grid of ISO days and find days holding two events; user: `src/app/pages/events-calendar/events-calendar.page.ts`.
- Pieces: event-calendar.util.ts.

### event-timeline — an event's day schedule

- Status: stable — plan 851
- Use: `src/app/core/utils/event-timeline.util.ts` (the built-in offsets from the serve time, sort, overlap of events, the rows of one day) · `app-event-timeline-panel` (`src/app/pages/menu-intelligence/components/event-timeline-panel/`, the collapsed card under the logistics panel, built from `app-time-field`, `app-custom-select`, `c-chip` and `c-icon-btn`) · `DaySchedulePage` (`src/app/pages/day-schedule/`, route `/day-schedule`, one `.c-glass-panel` with `app-empty-state` and `app-loader`).
- When: a screen shows or edits the steps of an event's day, or finds events whose hours overlap.
- Pieces: event-timeline.util.ts, event-timeline-panel, day-schedule.page.
- When: a page shows events laid out by day.
- Known copies: none.

### event-crew — who works an event

- Status: stable — plan 852
- Use: `src/app/core/utils/crew-schedule.util.ts` (`crewByRole`, `feedLabourFromCrew`, `crewScheduleText`, `crewScheduleLink`) · `app-event-crew-panel` (`src/app/pages/menu-intelligence/components/event-crew-panel/`, owner only; `crew` is a money field)
- When: a screen lists the people of an event, compares them with the labour lines or sends them their schedule; never per-person pay.
- Pieces: crew-schedule.util.ts, event-crew-panel.
- Known copies: none.

### reorder-quantity-box — the suggested look and the "set by you" mark of the reorder quantity box (plan 968)

- Status: stable — plan 968
- Use: `.c-input` on the box, with page-local `.reorder__qty`, `.reorder__box--suggested`, `.reorder__box--typed` and `.reorder__qty-mark` in `src/app/pages/inventory/components/reorder/reorder.component.scss`.
- Pieces: src/app/pages/inventory/components/reorder/reorder.component.html.
- When: the reorder quantity box only — a suggestion until the chef types, then a mark that returns it to the suggestion.
- Known copies: none.

### tour — a guided walk through a page

- Status: stable (plan 1031)
- Use: `src/app/shared/tour/` · `TourService` (`startForCurrentRoute`, `hasTourForRoute_`, `markSeen`); `tour-registry.service.ts` · `TourRegistryService` (`tours_`).
- When: a page shows a new user what to press, one control after another.
- A tour is a guide page: `docs/app-guide/<id>.md` (format and rules in its `README.md`). `node scripts/app-guide.mjs --write` writes the live pages to `public/assets/data/tours.he.json`, which `TourRegistryService` loads; `--check` guards pages, routes and anchors.
- A new tour is a `## Tour` block in the guide page, `data-tour="…"` on its anchors, `live: true` and `--write`. Never edit the written file. Anchors are `data-tour` attributes only, never classes or `data-testid`. Pages never import `driver.js`.
- Look: `.c-tour` and `--z-tour` in `src/styles.scss`.
- Known copies: none.

### app-guide — the screen guide and its check (plan 1033)

- Status: stable (plan 1033)
- Use: `scripts/app-guide.mjs` (`--check`, `--write`) over `docs/app-guide/README.md` and its page files.
- Pieces: app-guide.
- When: a screen, route, tour anchor or tour text is added or changes.
- Known copies: none.

## Logic families

### entity-data-service — load and save one entity type

- Status: stable — plan 454 moved the last copies onto the base
- Use: `src/app/core/services/base-entity-data.service.ts` · `BaseEntityDataService<T>` (users:
  `src/app/core/services/equipment-data.service.ts`, `src/app/core/services/supplier-data.service.ts`,
  `src/app/core/services/venue-data.service.ts`, `src/app/core/services/recipe-data.service.ts`,
  `src/app/core/services/dish-data.service.ts`, `src/app/core/services/product-data.service.ts`,
  `src/app/core/services/menu-event-data.service.ts`). A service's own log event and "empty the list on
  reload" go in `EntityLoadOptions`; a legacy-field migration goes in a `normalizeRow` override.
- Plan 850: `ProductionUnitDataService` (`production-unit-data.service.ts`) in `src/app/core/services/`, a thin sibling on `BaseEntityDataService` (`add`, `update`, `remove`).
- Plan 845: `PurchaseOrderDataService` (`purchase-order-data.service.ts`) in `src/app/core/services/`, a thin sibling on `BaseEntityDataService` (`ordersForEvent`, `create`, `update`).
- Plan 846: `receiving.service.ts` (`src/app/pages/receiving/`) is the browser's one client of the receiving routes (`loadReceipts`, `saveReceipt`, `markCreditReceived`), built like `StockCountService` over `API.receiving`.
- Plan 862: `WasteService` (`src/app/pages/inventory/components/waste/waste.service.ts`) is the browser's one client of the waste routes (`create`, `void`, `load`) over `API.waste`, with the pure `periodBounds`, `groupEntries` and `costOfEntries` of the waste report.
- Plan 863: `StockAreaService` (`src/app/pages/inventory/components/stock-count/stock-area.service.ts`), a thin sibling on `BaseEntityDataService` for `stockAreas` (`areasSorted_`, `saveArea`, `removeArea`).
- Plan 765: MenuDesignDataService (created by plan 764) overrides `ensureLoaded` so a failed load is remembered
  (`loadFailed_`) and tried again; it adds `duplicateDesign`, `defaultDesign_` and `menuDesignsEnsureLoadedResolver`.
- Plan 882: `MenuImportDataService` (`menu-import-data.service.ts`) in `src/app/core/services/`, on `BaseEntityDataService` for `menuImports`: a browser copy per business and import written at every change, the server record shortly after (`change`, `flush`), and `loadOpen` takes the newer of the two.
- Plan 966: `TrashService.productIdsInTrash()` (`trash.service.ts`) in `src/app/core/services/` reads only the products in the bin, so a recipe page does not load every trash list.
- When: a new entity type needs a client data service.
- Known copies: none.

### kitchen-state — app-wide signal state

- Status: stable — save/delete methods return Promises (plan 454)
- Use: `src/app/core/services/kitchen-state.service.ts` (signals).
- When: state that several pages read or change (the loaded entity collections); never a page-local copy.
- `KitchenStateService.ensureRecipesLoaded()` (`kitchen-state.service.ts`): a page opened by direct link calls it to load the recipes first, once, before it reads them (plan 926).
- `FrontDeskBadgeService` (`front-desk-badge.service.ts`): app-wide count signal for the front desk badge (plan 552).
- OpenBalanceBadgeService (count and total of events that owe money, for the header): `open-balance-badge.service.ts`; the rule is `openBalanceEvents` (plan 880).
- `LayoutModeService` (`layout-mode.service.ts`): root signal `bare_` from the deepest route's `data.bare`; the shell hides header, tabs and quick-add on the public pages (plan 555).
- OperatorChatService additions (operator-chat.service.ts: draft, setDraft, the line for a depleted AI account): the operator assistant's conversation, its pending confirm card and the typed line; they survive closing the widget and moving to another page, lost on reload (plans 1007, 1009).
- OperatorChatService additions (pending as a plan, result, undo, isUndoing) (`operator-chat.service.ts`): the whole plan that waits, its result with the undo and the links of the last answer; it empties itself when the account changes (plan 1014). Plan 1055: the conversation is divided into jobs (`jobs`, `refresh`, `isCardExpired`; ten idle minutes, `OPERATOR_JOB_IDLE_MS`), a turn holds the open job only, and `answer.undo` waits as a card in `pending`.
- OperatorChatService additions (attach, detach, attachment) (`operator-chat.service.ts`): it holds one attached photo, sent with the next turn only, kept for a retry and dropped with a new conversation (plan 1018). The widget shows it as the chip `.op-attachment`, opened by the button `.op-attach`.
- Known copies: none.

### taxonomy — categories, units, labels, kinds

- Status: stable
- Use: `src/app/core/services/taxonomy-store.service.ts` · `TaxonomyStore`.
- When: a page reads or adds a category, unit, label or kind.
- Facades load through `loadSafely` / `reloadSafely` (one logging path, plan 454).
- Users: `station-registry.service.ts`, `logistics-item-registry.service.ts` (plan 521, phase + environment filter).
- Plan 843: `priceInProductUnit(price, fromUnit, toUnit)` in `shared/schemas/units/price-unit.ts` is the one price-per-unit conversion (gram/kg, ml/liter; any other pair gives null); the import route and the import preview both call it, so a carton price never lands on a per-kg price.
- Plan 1013: the server's `resolve_key` (`server/operator/resolvers.js`) reads the same dictionary and terms.
- Plan 579: kind `logisticsSection` (a business's own sections); `logisticsItem` gains `removedAt` (removed from that date, older events keep it) and `foldedAt` (server-written when promoted: the business's own copy is kept, not deleted, so it still dates the question). `LogisticsItemRegistryService` adds `allItems_`, `hiddenAt_`, `defaultItems_`, `sections_`, `sectionLabel()` and `forEvent()` (the date rule); `items_` is the live list.
- Plan 622: `visibleLogisticsItems` in `shared/schemas/logistics/visible-items.ts` is the one date and environment rule for which logistics questions an event sees; the server's notes-to-checklist draft and the browser both call it.
- Plan 623: LogisticsItemRegistryService.forEvent calling visibleLogisticsItems in `shared/schemas/logistics/visible-items.ts`, the one rule the server uses too.
- Plan 930: `deriveUnitKey(name, takenKeys)` in `src/app/core/utils/unit-key.util.ts` turns a Hebrew unit name into its key (`_2` on a clash); `KeyResolutionService.ensureKeyForContext(name, 'unit')` uses it, so a unit is added with a Hebrew name only and the English-key modal is not opened for units. `isRecipeMeasureUnit` in `supplier-unit.util.ts` tells a spoon, cup, gram or liter from a real pack: a measure is never an order pack.
- Plan 827: `isUnitRecognised` in `shared/schemas/units/to-base.ts` is the one rule for whether a unit is known; browser and server share it.
- Known copies: none.

### page-frame — the width of a page

- Status: stable (plan 703; heading added by plan 840 so the `page-local-width` lint rule names a known family)
- Use: `src/styles.scss` · `.c-page` / `.c-page--narrow`, or full width inside `app-list-shell` (`src/app/shared/list-shell/`).
- When: a page needs a maximum width; a page never sets its own `max-width` / `max-inline-size`.
- Lint: rule `page-local-width` (see engine-classes).
- Known copies: the page max widths counted in the `reuse-copy.page-frame` debt baseline.

### page-entry-loading — data ready before a page opens

- Status: stable
- Use: route resolvers `src/app/core/resolvers/*-ensure-loaded.resolver.ts`; the consultant's entry check `diagnosisGuard` in `src/app/pages/diagnosis/diagnosis.guard.ts` (plan 634: home modules while acting, `moduleGuard` at home).
- Plan 790: `.reset-page` in `src/app/pages/reset-password/reset-password.page.scss` — the bare one-form page frame (title, form column, password eye).
- Plan 846: `receiving.page.ts` (`src/app/pages/receiving/`) — one page for one order (`/receiving/:orderId`) that loads the order and its receipts from the receiving route and shows `app-loader` / `app-empty-state` while loading or failing.
- Plan 862: `waste.component.ts` (`WasteComponent`, `/inventory/waste`) in `src/app/pages/inventory/components/waste/` — a quick form, today's entries and a report that opens after the kitchen data resolver; built on `c-page`, `c-glass-panel`, `c-stack`, `c-chip`, `c-list`, `app-form-field`, `app-custom-select` and `app-counter`; its page-local `.wst-panel`, `.wst-tap`, `.wst-save`, `.wst-state`, `.wst-report`, `.wst-reasons` only place its parts and give 44px tap targets.
- When: a route needs its collection loaded first, or a screen opens only for the consultant's own module.
- Known copies: none.
- `monthlyPlanGuard` (`src/app/pages/monthly-plan/monthly-plan.guard.ts`, plan 727): staff go to `/dashboard`, everyone else passes `moduleGuard(['monthly_plan'])`; the server stays the real gate.
- Recipes: recipe-form
- Plan 651 (leave-and-return): `ReturnToService` in `src/app/core/services/return-to.service.ts` — a page that sends the person away passes `?returnUrl=` (an in-app path, checked by `safeUrl`) and keeps the line it came from with `setPending`; the product form returns there with `?addedProduct=<id>`; the stock count takes the line back with `takePending`.
- Plan 782: ReturnToService gains backUrl, here, leaveFor, keepDraft / takeDraft (and `goBack`) in `src/app/core/services/return-to.service.ts` — the one way to leave a page and come back: send with `leaveFor` (adds `returnUrl`, keeps the draft, skips the leave question for that one navigation), return with `goBack(route, fallback)`, take the kept work once with `takeDraft`.
- Plan 905: `peekDraft` reads kept work without taking it, and `pendingChangesGuard` passes the next address to a page's optional `confirmLeaveTo(nextUrl)` (its answer wins; null = the usual question). The recipe builder uses both for its leave chain: the pencil on a preparation row keeps the dish's work plus a `:chain` link (name, changed, row) and opens the preparation; back up the chain restores it, leaving the chain asks once naming every changed recipe (save all / leave / stay).

### table-engine — is there a table, which one, and what else

- Status: stable
- Use: `shared/schemas/front-desk/table-engine.ts` — `slotsFor`, `turnFor`, `candidates`, `assign`, `alternatives`, `dayAvailability` (and `windowsOf`), with `openRangesOf` in `qualify.ts` and `jerusalemDateTime` in `local-time.ts`; the server reads it from `server/generated/schemas`, the browser through the `@schemas` alias. Test data: `shared/schemas/testing/table-engine-fixtures.ts`.
- When: any code that offers, confirms or moves a table — never a second calculation.
- Known copies: none.

### floor-plan — the room: one stored plan, its checks and its browser service

- Status: stable
- Use: `checkFloorPlan`, `emptyFloorPlan` in `shared/schemas/front-desk/floor-plan-check.ts` (the server route `server/routes/floor-plan.js` and the editor share them), `FloorPlanDataService` in `src/app/core/services/floor-plan-data.service.ts` (`plan_`, `load`, `ensureLoaded`, `save`).
- Pieces: checkFloorPlan, emptyFloorPlan, FLOOR_PLAN_ISSUE_CODES, FloorPlanDataService.
- When: any screen that reads or saves the room — never a second copy of the checks.
- Known copies: none.

### cook-amount — the exact amount a cook weighs

- Status: stable (plan 942)
- Use: cookAmount in rounding.ts (`src/app/core/engine/rounding.ts`): kg as whole grams, liter as whole ml, any other unit unchanged; `formatQty` goes the other way (grams to kilos).
- When: the cook view draws a scaled amount.
- Known copies: none.

### format-weight — a weight written as text

- Status: stable (plan 945)
- Use: formatWeight in rounding.ts (`src/app/core/engine/rounding.ts`): whole grams below 1,000 g, kg with up to two decimals from there; the caller passes the translate function for the Hebrew text.
- When: a screen shows a total weight as words (the recipe header's weight chip).
- Known copies: none.

### helpers — pure functions

- Plan 922: moneyColumns option and MONEY_FORMAT constant — on addStyledTableSheet in src/app/core/services/excel-workbook.util.ts: the columns of a sheet that read as shekels.
- Plan 922: the preview rows and totals of the journal — buildJournalRows in src/app/core/utils/accounting-export.util.ts also returns invoices and totals.
- Plan 938: `stageAfterDeposit` in `src/app/core/utils/event-stage-ui.util.ts` — the stage a typed deposit moves an event to (or «needs a date», or nothing).
- Plan 938: `pruneUnnamedEmptySections` in `src/app/pages/menu-intelligence/menu-form.util.ts` — drops a course with no name and no dish before the save check.
- Plan 936: `server/utils/ai-product-draft.js` (`cleanProductDraft`) — the code check on a product the model drafted from a text request (counted pack → `unit`; minimum stock and shelf life only when asked for); `menuAiModeFor` in `src/app/pages/menu-intelligence/menu-form.util.ts` picks the create or edit AI menu window.
- Plan 914: `server/utils/recipe-convert.js` (`convertRecipeKind`) — a preparation becomes a dish (or back) with the same `_id`, and the business's saved events follow in the same request; used only by `PUT /data/:type/:id/convert` and, from the screen, `KitchenStateService.writeRecipe`.
- Plan 913: `server/utils/delete-links.js` (`unlinkProductFromRecipes`, `relinkProductLines`, `unlinkSupplierRemembering`, `relinkSupplier`) — what a product or supplier delete takes away (recipe and dish lines, supplier prices) is written on the deleted document (`removedFromRecipes`, `unlinkedFromProducts`) and the restore from the bin puts it back; used only by the delete and restore routes of `server/routes/generic.js`. Plan 966: a product delete keeps each recipe or dish line, unlinked (`removedProductId`), and the restore links it again.
- Plan 966: unlinkProductFromRecipes and relinkProductLines (replace stripProductFromRecipes and restoreProductLines in server/utils/delete-links.js) — a product delete unlinks the recipe and dish lines and the restore links them again.
- Plan 897: `recipe-supplier-split.util.ts` (`supplierIdOfProduct`, `groupRowsBySupplier`) in `src/app/core/utils/` — a recipe's shopping rows grouped by supplier (the menu's order rule: the supplier chosen on the ingredient, else the cheapest), «no supplier» last, pure.
- Plan 890: reviewReason (server field) and importFlagReason() — why a price-list row needs review, mapped to a dictionary key (`src/app/pages/inventory/components/product-import/invoice-import.util.ts`).
- Plan 894: `server/utils/order-text.js` (`orderQtyText`) — a quantity written into a server text (supplier mail): the `formatQty` rule with Hebrew unit names, pinned to it by `server/test/order-text.test.js`.
- Plan 893: `cookLinkParams(line)` in `src/app/core/utils/daily-prep-lines.util.ts` — the daily-prep recipe link's query params (`qty` = the amount to make, `unit`), none when there is nothing to make.
- Plan 892: `stock-area.util.ts` (`moveProduct, withProducts, withoutProduct`) in `src/app/pages/inventory/components/stock-count/` — move one, add several and remove one id of a storage area's product list, pure.
- Plan 881: `pending-units.util.ts` (`pendingUnitFor`, `completePendingUnit`) in `src/app/pages/inventory/components/product-import/` — the waiting purchase units, pure.
- Plan 881: `server/migrations/0013-supplier-packs-to-purchase-options.js` — supplier packs to purchase units; the shape of migration 0011 (dry run, `--write=yes`, `--verify=yes`).
- Plan 883: `recipe-units.util.ts` (`src/app/core/utils/`: `recipeUnitsOf`) — the units a recipe or dish declares (yield unit, then its yield conversions), for a quantity picker.
- Plan 927: `recipe-row-units.util.ts` (`src/app/core/utils/`: `defaultRowUnit`, `rowUnitsFor`) — a recipe row's start unit (the product's base unit, never a pack) and its unit list (base, gram↔kg or ml↔liter partner, pack units without the English-only unnamed ones).
- `product-line-cost.util.ts` (`src/app/core/utils/`: `lineInBase`, `lineToBuy`, `recipeLineCost`, `recipeLineCostAt`, `lineNeedsSupplier`, `isLineCostEstimated`, `boughtCost`, `trimYield`) — the one rule for what a product line costs and how much food it is, by the supplier it belongs to, used by the recipe page, the event, the stock variance and the waste value; a weight or volume in a recipe is after trimming, a counted unit (1 fish, 1 box) is as bought, and so is a shelf amount (`boughtCost`). `cost-parity.spec.ts` in `src/app/core/engine/` holds the recipe page and the event to the same numbers.
- A unit's size by supplier: `toBase(…, supplierId)`, `purchaseOptionFor`, `optionOfSupplier`, `optionSoldBy`, `unitSizesDiffer`, `unitNeedsSupplier` in `shared/schemas/units/to-base.ts` (app and server); `unitPicksFor` and `unitPickLabel` in `src/app/core/utils/stock-count.util.ts` build a unit list that names the supplier when sizes differ (stock count, waste).
- Plan 889: `supplier-unit.util.ts` (`src/app/core/utils/`: `purchaseOptionFor`, `supplierUnitOf`, `convertLineAmount`, `pricedSupplierIds`, `sharedSymbolSupplierIds`) — the one purchase-unit lookup that knows suppliers (`purchaseOptions[].supplierIds`) and the same food quantity in another unit; converts only through the shared `optionRateInBase` / `isUnitRecognised`. Use it instead of `purchaseOptions.find(o => o.unitSymbol === unit)`.
- Plan 864: `sales-import.util.ts` (guess columns, read dates and quantities, link names, sum per day) — pure, spec-covered; reads files through `import-file.util.ts`.
- Status: stable
- Plan 857: `credit-request.util.ts` (`src/app/shared/credit-request-dialog/`: `priceGap`, `creditTotal`, `buildCreditRequestMessage`, `creditLinesFromReceipt`) — the credit-request message to a supplier, pure and spec-covered; it reuses `unitLabel` and `formatDate` from `supplier-orders.util.ts`.
- Plan 847: `supplier-schedule.util.ts` (`src/app/core/utils/supplier-schedule.util.ts`) — pure date and minimum-order functions for the supplier terms shown in the ordering sheet, beside `supplier-orders.util.ts`.
- Plan 847: `.so-terms-summary`, `.so-terms`, `.so-terms-row`, `.so-terms-warn` — component-local classes in the supplier-orders `.scss` that show the lines `supplier-schedule.util.ts` computes.
- Plan 849: `import-file.util.ts` (`src/app/core/utils/import-file.util.ts`: `readImportFile`, `guessColumns`, `cleanProductRows`, `priceListCsv`) — read a CSV or Excel file, guess columns, clean rows and build the export; the read side of `csv.util.ts`.
- Plan 845: `purchase-orders.util.ts` (`orderFromCard`, `diffOrderLines`, `buildUpdateMessage`) in `src/app/core/utils/`, pure order logic beside `supplier-orders.util.ts`.
- Plan 860: `reorder-suggestions.util.ts` (`buildReorderSuggestions` and the order message) in `src/app/core/utils/` — par minus on hand minus on order, in whole packs, pure and spec-covered; beside `supplier-orders.util.ts`.
- Use: `src/app/core/utils/` (one file per topic, each with a spec); money / quantity / percent rounding and
  formatting only from `src/app/core/engine/rounding.ts`; Hebrew-insensitive matching: `normalizeHebrew` in
  `src/app/core/utils/recipe-match.util.ts`. Import through `@utils/*` (and pipes through `@pipes/*`).
- the frozen dish costs (plan 868): `buildFrozenDishes` in `src/app/pages/monthly-plan/month-close.util.ts`, pure, reads cost only through `MenuDishCostService.costOf`; the month's invoice sum: `server/services/month-purchases.js` (`monthPurchases`), the one place that adds invoices up for a month.
- the event copy rule (plan 832): `event-copy.util.ts` in `src/app/core/utils/` (`buildEventCopy`, `buildTemplateFromEvent`, `buildEventFromTemplate`, `OCCURRENCE_FIELDS`), pure and spec-covered; the one place that decides what a duplicate or a template keeps and what it resets — a later per-occasion field (payments, event time) is added to `OCCURRENCE_FIELDS`, and its spec fails until it is.
- the menu import helpers (plan 841): `menu-import.util.ts` (pure: dish cleaning on the client, name match against existing recipes, draft-to-recipe mapping, gap counts) in `src/app/pages/recipe-book/components/menu-import/`, wrapping `findIngredientMatch` and `isUnitRecognised`.
- Pack helpers (reconcilePack, packsFromProduct) and Order-line pack rounding (priceAtSupplier) (plan 843): `packsFromProduct`, `reconcilePack`, `packNeedsName` and the `SupplierPack` types beside `buildSources` in `src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.ts`; `priceAtSupplier` in `supplier-orders.util.ts` rounds a card line to whole packs from them.
- own-first (plan 933): `own-first.util.ts` in `src/app/core/utils/` (`isOwnItem`, `ownFirst`) — an item with no `_masterId` is the client's own; own items come first, order otherwise kept. Used by the event dish search, `matchProductName` and `ProductNameMatcherService`.
- par arithmetic (plan 858): `par-level.util.ts` in `src/app/core/utils/` (`parFor`, `withPar`, `missing`, `makeAmount`, `useBy`), pure and spec-covered.
- the data-quality report builder (plan 827): `data-quality.util.ts` in `src/app/core/utils/`, pure and spec-covered; it reuses `RecipeCostService.findMissing`.
- one message, next step and optional button for any sign-in or account error (plan 870): `authMessageFor` in `src/app/core/utils/auth-messages.util.ts`; the answer codes both sides read are listed once in `shared/auth-error-codes.json`.
- a run of the assistant as labelled lines (plan 752): `verdictOf`, `stepRows`, `STEP_FIELDS`, `outcomeTone` in `src/app/pages/frontdesk/assistant/assistant-run-view.util.ts`.
- one assistant setting's shown value and why its change button is blocked (plan 756): `settingValue`, `changeBlock`, `engineAmount` in `src/app/pages/frontdesk/assistant/assistant-settings-value.util.ts` (`assistant-settings-value.util.ts`).
- the state of a table at a moment (plan 671): `tableStatesAt`, `stripTimes` in `src/app/core/utils/table-state.util.ts` (`table-state.util.ts`) — free, reserved soon, seated, over time, late, not active; first match wins; any screen that shows a table's state reads this, never a second copy.
- Plan 781: revealBelow in src/app/core/utils/viewport-placement.util.ts — a list that opens straight down: scrolls the nearest scroll area, else the page, until it shows; caps its height when nothing can scroll.
- Plan 781: followAnchor in src/app/core/utils/viewport-placement.util.ts — measures a fixed top-layer box, places it with `placeInViewport` and re-places it on scroll and resize; returns the stop function.
- Plan 781: align option on placeInViewport — `align: 'center' | 'start' | 'end'` with `dir` lines the box up with an edge of its anchor; default centre.
- Plan 769: `sheetDesign` / `sheetStyle` in `src/app/pages/menu-intelligence/menu-design-sheet.util.ts` (menu-design-sheet) — the design a menu wears on the editor's paper sheet and its style values.
- Plan 777: nine-slice sheet background (sheetBackground in menu-design-sheet.util.ts), with `sheetPicture` and `measurePictureRatio` (menu-design-sheet) — a design's picture on a sheet of any height as a nine-slice `border-image` (top and bottom bands keep their shape, the calm middle repeats, never `cover`).
- Plan 773: cleaning prompt and design-from-picture cleaner in server/utils/menu-design-ai.js — `designFromMenuPicture`, beside the prompts and cleaners of plan 766.
- Plan 765: `designFromForm` / `formFromDesign` in `src/app/core/utils/menu-design-form.util.ts` (menu-design-form) — the menu designer's form to a design the shared schema accepts, and back.
- Plans 765 and 774: `menuFontsHref`, `menuFontFamily`, `addMenuFontsLink` and `queueMenuFont` in `src/app/core/utils/menu-fonts-link.util.ts` (menu-fonts-link) — load catalog fonts into the app, one stylesheet link per batch of families not loaded yet.
- Plan 774: the Google Hebrew font catalog in `shared/schemas/menu-design/menu-font-catalog.ts` — `MENU_FONT_CATALOG`, `isCatalogFont`, `catalogFont`, `nearestCatalogFont`, `googleFontsHref`; its dated data is written by `scripts/menu-fonts-catalog.mjs` (`--check` validates it). A font name reaches an address or CSS only through the catalog.
- Plan 766: `menuDesignPrompt`, `cleanRefinedDesign` in `server/utils/menu-design-ai.js` — the prompts of the menu designer's AI and the cleaning that keeps only valid designs.
- Plan 775: describe-to-picture prompt and its cleaner — `designsFromWords` in `server/utils/menu-design-ai.js`: the fixed picture prompt with the chef's words, two image-model calls side by side and a design on each picture that came back.
- the unit mapping after a pick (plan 653): `unitForSpoken` in `src/app/pages/inventory/components/stock-count/spoken-unit.ts` — the spoken unit mapped to
  the picked product's own units, same table as the server `resolveUnit`; none fits → flagged, not counted.
- reading the unit word from the text (plan 654): `unitWordFromText` in `server/utils/stock-extract.js` — when the model
  drops the unit, the word beside the product name in the cook's own text is kept as `spokenUnit`; none →
  `unitMissing`, never the base unit. Browser side: `unitChoicesFor` in `src/app/pages/inventory/components/stock-count/spoken-unit.ts`.
- the browser breakpoint constants (plans 656, 874): `breakpoints` in `src/app/core/utils/breakpoints.ts` —
  `PHONE_SMALL_MAX`, `PHONE_MAX`, `TABLET_MAX`, `DESKTOP_MAX` and the queries `PHONE_SMALL_QUERY`, `PHONE_QUERY`,
  `TABLET_QUERY`, `TABLET_DOWN_QUERY`, `DESKTOP_QUERY`, `LARGE_QUERY` (small phone ≤389, phone ≤599, tablet
  600–1023, desktop 1024–1439, large ≥1440); the only `.ts` file that types a media width. Styles use the same steps
  from `src/app/core/styles/_breakpoints.scss`.
- the net price of a dish (plan 724): `netPriceOf` in `shared/schemas/dish-analysis/net-price.ts` — the price without VAT
  by the business VAT rate and dealer type (`patur` = unchanged); the menu page, the month close and the analysis use it.
- the VAT off a cost (plan 844): `netCostOfVat` in the same file — an invoice price without VAT, 6 decimals (not 2: a price per gram); `patur` unchanged; the product import preview uses it.
- the month key (plan 726): `month-key.util` in `src/app/core/utils/month-key.util.ts` — `currentMonthKey`, `shiftMonthKey`, `isMonthKey`, `monthKeyLabel` for a `YYYY-MM` month; the monthly plan page (727) uses it too.
- the month and target rules (plan 727): `month-rules` in `shared/schemas/month/month-rules.ts` — `MONTH_KEY_PATTERN`, `monthKeyOf` (the Asia/Jerusalem month), `shiftMonth`, `monthLabel`, `MONTH_TARGET_KEYS`, `MONTH_TARGET_DEFAULTS`, `MONTH_TARGET_BANDS`; no zod; `month-key.util` wraps it so there is one month rule.
- starter fixed lines and default groups (FIXED_STARTER_KEYS, defaultFixed, defaultLabour, LABOUR_FACTOR_DEFAULT) (plan 729), in the same `month-rules.ts` — `FIXED_STARTER_KEYS`, `FIXED_LINES_MAX`, `LABOUR_FACTOR_DEFAULT`, `defaultFixed()`, `defaultLabour()`; the server's new month and the browser's older month start from the same lines.
- the monthly plan's draft and hint helpers (plan 749), beside the page in `src/app/pages/monthly-plan/`: `month-draft.ts` — `draftOf` (a stored employer total read back as gross pay), `liveMonthOf` (the month as typed, fed to `monthInputOf` / `monthFigures`); `month-hints.ts` — `missingHint`, `unenteredLinesHint` (the «חלקי» hover texts, also used by `app-month-figures`).
- Plan 663: openRangesOf in qualify.ts (`shared/schemas/front-desk/qualify.ts`) — the checkable opening ranges of a date (`hoursCheck` is built on it).
- Plan 663: jerusalemDateTime in local-time.ts (`shared/schemas/front-desk/local-time.ts`) — the inverse of `jerusalemEpoch`.
- Plan 675: `sendOut` in `server/services/outbound.js` — every outbound message goes through `sendOut`; never call a transport.
- Plan 675: `handleInbound` in `server/services/inbound.js` — every inbound message (simulator or phone) goes through it; never a second handler. A `human` conversation goes back to `bot` on the guest's next message after a failed turn or 2 h member idle (plan 719) — never a second handler.
- Plan 675: `templateMessage` in `shared/schemas/front-desk/message-templates.ts` — the closed list of outbound templates and their one-line parameters; never a template name typed elsewhere.
- Plan 670: `bookingIcs` / `downloadIcs` in `src/app/pages/public-request/services/booking-calendar.util.ts` — a page-local helper (only the two guest pages use it): one booking as a calendar file, the `ics` package loaded lazily.
- When: any pure helper (time, number, text). Never page-local.
- Known copies: time / date / percent / debounce helpers copied page-locally (audit; not recounted).
- `describePlatformChange` (`src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.ts`): one stored platform change `{ field, from, to }` as a Hebrew line (plan 638).
- Plan 628: `priceChangePct` in `src/app/core/utils/price-change.util.ts` is the one browser rule for the percent a price moved (two decimals, null with no old price); `buildInvoiceLines` in `src/app/core/utils/invoice-lines.util.ts` maps kept preview rows to the `invoice.lines` of the apply body (the server has its own `buildInvoiceLines` in `invoice-trail`).
- Plan 648: matching spoken names to products — `matchSpoken` in `server/utils/stock-extract.js`, on the server, so the model never gets the catalog. Plan 650: the Hebrew name folding (`foldWord`: ־ות / ־ים / ־ה endings dropped) and the score (exact > starts-with > contains > shared words; counted-before and minimum break ties) answer `matched`, `choose` (up to 5, best first) or `unmatched` (up to 5 nearest).
- Plan 641: previousPriceOf(product, supplierId) in src/app/core/utils/price-change.util.ts is the one browser rule for the price an invoice line is compared with (the invoice supplier's own price, else the lowest other source's; null with none).
- Plan 373: `isoToLocalEpoch` in `src/app/core/utils/date-input.util.ts` turns a `yyyy-mm-dd` into local midnight in epoch ms (the inverse of `todayIso(new Date(ms))`); `video-link.util` (`videoSourceKey` in `src/app/core/utils/video-link.util.ts`) maps a video link's hostname to a translation key (YouTube, Drive, WhatsApp, else a plain link).
- Plan 923: `israelTodayIso(now)` in `src/app/core/utils/date-input.util.ts` is the calendar day in Israel (`yyyy-mm-dd`) at any hour and in any browser time zone; new code uses it for "today" and for naming the day of a stored time.
- Plan 632: `APP_RELOAD` in `src/app/core/utils/app-reload.util.ts` is the one way to reload the whole application at a path (`UserService.switchBusiness` and a refresh that moves the business call it); specs replace the token, no page calls `window.location` itself.
- `toCsv(columns, rows)` / `downloadCsv(text, fileName)` in `src/app/core/utils/csv.util.ts`: RFC 4180 CSV with a UTF-8 BOM and formula-injection guard, plus the Blob download (plan 557; the owner's front desk data export).
- `buildJournalRows(invoices, options)` / `exportToFile(rows, from, to)` in `src/app/core/utils/accounting-export.util.ts`: scanned supplier invoices as balanced journal entries in the generic accounting CSV, written through `toCsv` / `downloadCsv` (plan 865; format in `docs/finance/accounting-export-format.md`).
- `waLink(phone, text?)` in `src/app/core/utils/wa-link.util.ts`: a WhatsApp link from a stored phone (plan 552; plan 555 reuses it).
- Plan 852: `crewByRole`, `feedLabourFromCrew`, `crewScheduleText`, `crewScheduleLink` in `src/app/core/utils/crew-schedule.util.ts` — an event's crew roster against its labour lines and the per-person WhatsApp schedule; the panel is `app-event-crew-panel` (owner only, `crew` is a money field).
- `scalingRuleFrom(values, hadRule)` / `scalingRuleErrors(values)` in `src/app/core/utils/scaling-rule.util.ts`: the equipment loading rule (one per N guests, min, max) built and checked from form values; the full equipment form and the list's quick-edit popup both call it (plan 640).
- `aiCapErrorKey(err)` in `src/app/core/utils/ai-error.util.ts`: the dictionary key `ai_monthly_cap_reached` for the server's monthly-cap refusal, else null; every place that maps an AI 429 asks it first (plan 620).
- Plan 863: `stock-area.util.ts` (`src/app/pages/inventory/components/stock-count/stock-area.util.ts`) — `shelfOrder`, `canSwitchArea`, `areaDueState` and `dueAreas`, the pure rules of storage areas on the stock count; plan 892 adds `moveProduct`, `withProducts` and `withoutProduct`, the changes of an area's product list.
- Plan 636: `stock-count.util.ts` (`src/app/core/utils/stock-count.util.ts`) — `unitOptionsFor`, `belowMinimum` and `countedAtFromIso`, the pure rules of the stock count sheet; conversion itself stays the shared `toBase`.
- Plan 651: `resolveUnit` in `server/utils/stock-extract.js` maps a spoken unit to a unit the product has (base, purchase units, known aliases such as «קילו»→kg); none fits → `unitNeedsFix` with `spokenUnit`. `matchSpoken` now answers `matched` only when no other product contains the spoken word.
- Plan 655: the three-part line check and the unit vocabulary — `unitVocabulary` / `buildUnitVocabulary` / `unitKeyOf` in `server/utils/stock-extract.js`: the live unit terms plus the Hebrew names from `dictionary.json` `units` and the `DICTIONARY_OVERRIDES` docs (global, then the user's), read per request, plus built-in spoken forms; the model gets each unit as key with its names and its Hebrew answer maps back to the key. `checkLine` (same file) is the three-part check: every line and entry carries `missing` (`product` / `amount` / `unit`), and `stock-ai-draft` asks one question per missing part. Below `$break-desktop` the count row uses `app-list-row-checkbox` for «נספר» and a small `.stock-count__base-btn` + `.stock-count__base-pop` (placed with `placeInViewport`) for the base amount.
- Plan 649: the reference mapping — `supplierIdMap` / `resolveSourceSupplier` in `server/services/sync-master.js` (master supplier id → the business copy) is the one map; push (`toMasterSupplierId`) and the repair (`planProductRepair`) use the same rule; see the supplier-refs family.
- Plan 838: the guests' dietary needs rules — `src/app/core/utils/event-dietary.util.ts` (pure helpers; the dietary summary and the prep-sheet lines read them).
- Plan 859: `daily-prep-lines.util.ts` (`src/app/core/utils/daily-prep-lines.util.ts`) — the daily prep sheet's pure pieces: `makeOf` (par minus on hand up to a whole batch, through `missing` / `makeAmount` of `par-level.util.ts`; the server's `dailyPrepMake` gives the same table), `lineKey`, `stationOrder` / `groupByStation` («כללי» last), `dayOf` (Israel today / tomorrow), `weekdayOf`; plan 893: `cookLinkParams` (the recipe link's amount to make and unit).

### http — talking to the server

- Plan 891: `InvoiceBatchService` (`src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.service.ts`, `invoice-batch`) — the queue of a several-invoice upload: one `GeminiService.readInvoice` call per file, two at a time, retry, remove, duplicates, type and size checks; no new route; provided by the batch review.
- Plan 893: `WasteExportService` (`src/app/core/services/waste-export.service.ts`, `waste-export`) — the waste report's preview payload and workbook, in the shape of `MenuExportService` on the excel-export family's `addStyledTableSheet` and `downloadWorkbook`; it makes no server call.
- Plan 864: `dish-sales-day.service.ts` (HTTP calls of the sales-days router plus the alias list and alias create through the generic `dishSalesAliases` type).
- Plan 849: `CustomerImportService` (`src/app/pages/inventory/services/customer-import.service.ts`) — the two calls of `/customer-import/suppliers` and `/clients` through `API.customerImport`; products keep `ProductImportService.apply`.
- Plan 855: `server/routes/purchase-orders.js` — `POST /api/v1/purchase-orders/:id/send-email` mails a saved supplier order through `sendMail`; the client calls it through `PurchaseOrderDataService.emailOrder`.
- Plan 856: `PriceHistoryService` (`src/app/pages/inventory/components/price-history/price-history.service.ts`) — one GET of a product's price history through `API.priceHistory`, kept beside its only screen.
- Plan 842: `UsageReportService` (`src/app/pages/settings/services/usage-report.service.ts`) — one GET of the owner's usage report with loading and error signals; the server side is `buildUsageReport` behind `GET /api/v1/business/usage-report`.
- Status: stable
- Use: `src/app/core/services/http-storage.adapter.ts`; auth header and errors: `src/app/core/interceptors/auth.interceptor.ts`.
- Plan 871: the session check timer in `UserService` (`src/app/core/services/user.service.ts`, `_startSessionTimer`) — `GET /auth/session` every 30 s while signed in and visible.
- Plan 886: `UserService.setOwnPassword` (`src/app/core/services/user.service.ts`) — posts a self-chosen password to `change-own-password` on `API.auth(...)` and stores the returned user.
- Plan 790: `src/app/core/services/password-reset.service.ts` — the two public reset calls (request a link, set the new password) on `API.auth(...)`.
- Plan 840: `SupportService` (`src/app/core/services/support.service.ts`) — the support routes (`config` once, `send`, and the platform admin's `list`, `setStatus`, `remove`); 429 is returned as `rate_limited`.
- When: any call to the server API; never a raw `fetch` or a hand-built `/api/v1` URL.
- Plan 829: `src/app/core/services/event-quote.service.ts` — the quote calls of one event (`list`, `create`, `sendEmail`, `markSent`, `withdraw`, `linkOf`).
- Plan 795: serverWakingInterceptor (watches own-backend requests; server-waking.interceptor, `src/app/core/interceptors/server-waking.interceptor.ts`) feeds `ServerWakingService`, beside `authInterceptor`.
- `WaitlistDataService` (`src/app/core/services/waitlist-data.service.ts`): the five calls of the waiting list (`list`, `add`, `notify`, `seat`, `left`), each returning its result or the server's error code as a code (plan 673).
- `ConversationDataService` (`src/app/core/services/conversation-data.service.ts`) and `InboxBadgeService` (`src/app/core/services/inbox-badge.service.ts`): the conversations routes (list, open a thread, reply, template, take over, hand back, close; codes returned as codes) and the one pending-conversations number (plan 677); `suggest` and `fixAnswer` call `/api/v1/ai/frontdesk/suggest` and `/fix` (plan 682).
- `AssistantRunDataService` (`src/app/core/services/assistant-run-data.service.ts`) and `API.assistantRuns`: the paged, filtered list of the assistant's runs and one run, read only (plan 752).
- `SimulatorService` (`src/app/pages/frontdesk/simulator/services/simulator.service.ts`) and `API.sim`: the simulator's guest sends, button taps, run-a-job-now and clear-test-data calls, codes returned as codes, no phone, name or text in a log (plan 678).
- `OfflineSyncService` (`offline-sync`, `src/app/core/services/offline-sync.service.ts`, plan 869): per-user queue of unsent writes and last-read cache in local storage, `online_` and `pending_` signals, registered flushers; used by `PrepSheetService` and the stock count.
- `PrepSheetService` (`src/app/core/services/prep-sheet.service.ts`, plan 848): client of the server-only `prepSheets` router: list by day range, read by event, save/update from station groups (`linesFromGroups`), optimistic tick with rollback, delete.
- `DailyPrepService` (`src/app/core/services/daily-prep.service.ts`, plan 859): client of the server-only `dailyPrepSheets` router `/api/v1/daily-prep`: the day's sheet in `sheet_` with loading and error signals, create / refresh, an optimistic tick and shelf amount with rollback, delete; `parLinesFor(date)` is the one place that reads plan 858's pars.
- `MonthPlanService` (`src/app/pages/monthly-plan/services/month-plan.service.ts`, plan 727): page-scoped client of the server-only `monthPlans` through `API.monthPlans`: `list`, `get`, `create`, `update`; throws the `HttpErrorResponse`.
- Plan 765: `BusinessService.setMenuDesignDefault` (`src/app/core/services/business.service.ts`) — one owner-only PUT through `API.business('menu-design-default')`; the stored menu settings go into `business_`.
- Plan 766: `MenuDesignAiService` (`src/app/core/services/menu-design-ai.service.ts`) — POSTs through `API.ai(...)` (menu design refine, from-image of plan 773 and from-words of plan 775); a picture is shrunk to the server's limit first.
- `PlatformAdminService.updatePlatform` (`src/app/core/services/platform-admin.service.ts`): one PUT of a business's modules, monthly AI cap and private mode with a reason, then reloads the table (plan 620).
- `PlatformAdminService.eraseLearnedData(businessId, reason)` (same file): one POST that erases what the platform learned from a business, returns the counts; `UserAdminService.deleteUser(userId, eraseLearned)` adds `?eraseLearned=true` (plan 639).
- `PlatformAdminService.getPlatformHistory(businessId)` (same file): one GET of a business's change history, newest first, read each time the dialog's history panel opens (plan 638).
- Plan 637: `GeminiService.extractStockCount` (`src/app/core/services/gemini.service.ts`) — one POST of a spoken or typed stock count to `API.ai('stock/extract')`, same `withRetry` + `modelParam_` pattern as `matchProductNames`; returns suggested lines, never saves a count.
- `StockCountService` (`src/app/pages/inventory/services/stock-count.service.ts`): page-scoped client of `API.stock` for the stock count screen — on-hand, the open draft, save draft (POST then PUT), finalize (plan 636).
- `PublicRequestService` (in the public-request page services folder): page-scoped client of `API.public` for the public pages (plan 555).
- Plan 624: `EventPipelineService.saveLoading` (`src/app/core/services/event-pipeline.service.ts`) — one PUT of a loading-list tick (`/events/:id/loading`), the same client as `saveLogistics`.
- Plan 632: `AccessService` (`src/app/core/services/access.service.ts`) reads and writes the consultant access routes through `API.access(...)`; `UserService.switchBusiness` posts `API.auth('switch-business')`.
- Plan 629: `ProductImportService.getPriceRises` (`src/app/core/services/product-import.service.ts`) reads `GET /product-import/price-rises` through `API.productImport`, the same client as `apply` and `resolve`.
- Plan 628: `GeminiService.readInvoice`, `ProductImportService.resolve`, the `invoice` argument of `apply`, `API.files` call the invoice read, memory, apply and file routes through the same `API` map (GeminiService.readInvoice, ProductImportService.resolve, the invoice argument of apply, API.files).
- `PlatformAdminService.getLearningStats`, `PlatformAdminService.getLearningStatus` (`src/app/core/services/platform-admin.service.ts`) read the platform learning numbers through `API.admin(...)` (plan 630).
- Plan 623: GeminiService.transcribeVoice, extractLogistics, confirmLogisticsDraft call the voice and logistics routes through `API.ai(...)`, the same pattern as the other AI client methods.
- Plan 667: `FrontDeskProfileDataService.setConfirmMode` (`src/app/core/services/front-desk-profile-data.service.ts`) — one PUT to `API.floorPlan('confirm-mode')`; patches the stored profile on success, returns `false` on a failure. The settings card and the service screen (plan 671) use it.
- Plan 734: `FrontDeskProfileDataService.setAssistantLevel` (`src/app/core/services/front-desk-profile-data.service.ts`) — one PUT to `API.business('front-desk/assistant-level')`; patches the stored profile's `assistant.level` on success, answers the server's error code on a failure. The settings page's assistant card (the owner's level switch) uses it.
- Plan 698: `CloudinaryService.uploadVideo(file)` (`src/app/core/services/cloudinary.service.ts`) — the unsigned-preset video upload with progress events, beside the image `upload`; `checkVideoFile` refuses a non-video or one over 100MB before any request.
- Plan 872: the reload on a notice — `BaseEntityDataService.onRemoteChange` (`src/app/core/services/base-entity-data.service.ts`) re-reads the listed ids (or the list); `LiveService` (`src/app/core/services/live.service.ts`) calls it, so no entity service fetches on its own.
- A data-API 400 on a write gets one toast and one `save.refused` log in the interceptor; callers skip their own toast with `refusalShownToUser(err)`.
- Known copies: `src/app/core/utils/gemini-usage.util.ts` uses a raw `fetch` that bypasses the interceptor;
  `/api/v1` literals in `src/app/core/services/logging.service.ts` and the interceptor.

### platform-history — the platform change history of a business (plan 638)

- Status: stable
- Use: `platformChangesOf(before, after)` in `server/routes/admin.js` compares the stored business with the values being saved and returns the `{ field, from, to }` rows written to `platformHistory`.
- Use: `describePlatformChange(change, translate)` in `src/app/pages/platform-dashboard/components/platform-business-dialog/platform-business-dialog.component.ts` turns one row into the Hebrew line.
- Use: the panel's layout classes `.pbd-top`, `.pbd-history`, `.pbd-history__head`, `.pbd-history__body`, `.pbd-history__list`, `.pbd-history__row`, `.pbd-history__meta` in `platform-dashboard.page.scss`.
- When: any platform change line of the business history; never format `{ field, from, to }` elsewhere.

### event-plan — event costing and planning engine

- Status: stable (MVP)
- Use: `src/app/core/engine/event-plan.engine.ts` with `src/app/core/engine/event-plan.service.ts`; units:
  `src/app/core/engine/units.ts` (plan 635: re-exports the one rule in `shared/schemas/units/to-base.ts` — `toBase`, `normalizeUnit`, `unitFamily`, `convertWithinFamily`, `optionRateInBase`, the unit constants, `unitRatesFrom`); portions: `src/app/core/engine/portions.ts`; the month engine `src/app/core/engine/month-plan.ts` (plan 728: `monthFigures`, `breakEven`, `dishPrice`, `bandOf`) is the monthly counterpart of C-PRICING.
- monthInputOf fixed, labour and purchases mapping (plan 729): `fixedInputOf`, lines vs rough, gross × factor as an estimate, purchases as actual food cost; it lives in `month-plan.ts`.
- Plan 830: Labour-line cost maths (labourLineCost, labourTotal) — the role-rate staff cost of an event — lives in `src/app/core/engine/event-pricing.ts` beside `computeEventPricing`; reuse them, never recompute labour elsewhere.
- Plan 835: What was received on an event and what is still owed (`isBooked`, `paymentStatus`, `eventBalance`, `receivedNet`) lives in `src/app/core/engine/event-payments.ts`; the payments panel (`app-event-payments-panel`), the events-list balance chip and the closing dialog's received-money hint only display what it returns. Payments are a money field (`payments` in `MONEY_FIELDS.menuEvents`); never sum payments elsewhere.
- Plan 880: openBalanceEvents in src/app/core/engine/event-payments.ts says which events still owe money; the events list and the header read it.
- Plan 850: Several events' plans added up (`mergePurchases`, `mergePrep`, `changedSinceSent`) lives in `src/app/core/engine/merged-plan.ts`; it sums what `buildSupplierOrders` and the plan's prep lines already hold per event and never recomputes a quantity. Its saved group is `ProductionUnitDataService` (`production-unit-data.service.ts`, on `BaseEntityDataService`) and the page `src/app/pages/production-units/`; the schema is `shared/schemas/entities/production-unit.schema.ts` (`productionUnits`).
- Plan 925: the planning snapshot of an event is built through `EventSnapshotService.build` (`src/app/pages/menu-intelligence/services/event-snapshot.service.ts`): it reads the counted stock, then `PlanSnapshotService.buildFor(event, plan, onHand)` takes it off the supplier rows like the order card. The stage bar, the closing dialog's refresh and the save use it; never call `buildFor` without counts from a screen.
- When: anything that computes quantities, costs or prices for an event; an event's planning snapshot is built through `EventSnapshotService.build`, never `PlanSnapshotService.buildFor` without counts.
- Known copies: none.

### event-ingredient-lines — the products of each dish and preparation

- Status: stable (plan 942)
- Use: ingredientLines on EventPlan (`src/app/core/engine/event-plan.types.ts`), filled by `computeEventPlan`: one line per product per dish and owner (the dish or a preparation), scaled exactly.
- When: a screen or a sheet lists what goes into each dish; never recompute a dish's product amounts.
- Known copies: none.

### production-units-page — merged work lists over several events

- Status: new (plan 850)
- Use: `ProductionUnitsPage` (`src/app/pages/production-units/`), routes `/production-units` and `/production-units/:id`: pick events, save them as a unit, one merged purchase list per supplier and one merged prep list with the split per event; its layout classes `.pu-panel`, `.pu-fields`, `.pu-field`, `.pu-events`, `.pu-units`, `.pu-lines`, `.pu-diffs`, `.pu-event`, `.pu-event-name`, `.pu-event-meta`, `.pu-unit-meta`, `.pu-line-split`, `.pu-missing`, `.pu-group`, `.pu-actions`, `.pu-unit`, `.pu-unit-name`, `.pu-card-head`, `.pu-card-spacer`, `.pu-line`, `.pu-line-qty`, `.pu-manual`, `.pu-back` are layout only. The numbers come from `src/app/core/engine/merged-plan.ts` (family event-plan).
- When: a screen that works on several events at once.
- Known copies: none.

### server-auth — who is calling the server

- Plan 849: `customer-import.js` (`server/routes/customer-import.js`) — bulk suppliers and clients behind `verifyToken` and `assertCan(..., 'editMoney', { type: 'products' })`, its own limiter, `scopeFilter`, `checkStoredDoc` and `upsertClientByPhone`; no second way to find a client by phone.
- Plan 856: `price-history.js` (`server/routes/price-history.js`) — one read-only router at `/api/v1/price-history` behind `verifyToken` and `assertCan(..., 'editMoney', { type: 'products' })`.
- Status: converging — plan 458 (rule sweep) decides
- Use: `server/middleware/auth.js` (token check), `server/utils/business-scope.js` (the only tenant-scoping path,
  ADR 0023), `server/utils/permissions.js` (the only write-permission path), `server/middleware/write-limit.js`,
  `server/middleware/require-module.js` (`requireModule`, `requireHomeModule`, `requireModuleForType`, `businessModules`, `clearModuleCache`: the module gate on a route),
  `server/services/access.js` (`resolveSession`, `canEnter`, `stillActing`, `liveGrant`: which business a session is in, plan 631),
  `server/services/password-reset.js` (`issueResetToken`, `consumeResetToken`, `sendResetMail`: the one password-reset path, plan 789),
  `server/services/sessions.js` (`revokeAllSessions`, `sessionsCutoff`, `isSessionEnded`: the one place that ends a user's sessions, plan 789; `isAccessEnded(userId, iatSeconds)`: the cut-off check for access tokens with a small in-process cache of `sessionsValidFrom`, plan 871),
  `server/utils/user-email.js` (`hasRealEmail`, `STAFF_EMAIL_DOMAIN`: real address versus the staff placeholder, plan 789),
  `server/services/team-invites.js` + `server/models/team-invite.model.js` (`TeamInvite`: the one staff-invite path, plan 791).
  `server/routes/live.js` (the live channel's ticket route and the SSE route, `verifyToken` plus a limiter, counts-only logs, plan 872),
- When: a server route checks who is calling, scopes data to a business, checks a write permission or limits a rate.
- Known copies: `jwt.verify` also in `server/routes/auth.js` and `server/routes/log.js`; `isAdmin` re-declared in
  `server/routes/generic.js`; rate limiters built per file in `server/routes/ai.js`, `server/routes/auth.js`,
  `server/routes/business.js`, `server/routes/log.js`, `server/routes/product-import.js`.

### live-bus — a change reaches every open tab of a business (plan 872)
- Use: `server/services/live-bus.js` (`live-bus.js`: in-process list of open streams per business and user; `publish(businessId, notice)`, `tellTab({ userId, businessId, tabId, notice })` for one notice to the one tab that asked (plan 1059), `endUser(userId, reason)`, `publishAfterWrite`) on the server; `LiveService` (`src/app/core/services/live.service.ts`) in the app: one Server-Sent Events stream per tab.
- Notices carry entity types and ids only, never values; every value still comes through the normal reads.
- The one notice for a single tab (tellTab, plan 1059) carries a step code of a closed list and the turn's id, and is help only: a sender never waits for it.
- When: a write must show for the other people of a business without a reload, or a removed person must be signed out at once.

### live-service — the app's one live stream (plan 872)
- Use: LiveService (opens and keeps the stream, routes notices) (`src/app/core/services/live.service.ts`) opens and keeps the stream, routes notices to the data services' `onRemoteChange`, and routes `session-ended` to sign-out. A screen never opens its own `EventSource`.
- Use: onLiveChange(entities, run) (`src/app/core/services/base-entity-data.service.ts`, plan 1050) for a page that holds its own data outside `BaseEntityDataService`: it calls `run` with the joined ids (an empty list = anything may have changed) and ends with its owner. The page then re-reads quietly: no loader, no lost typing.
- When: the app must listen to the server instead of asking it.

### mail — send an email from the server

- Status: stable — plan 789
- Use: `server/services/mail.js` `sendMail({ to, subject, html, text })` (one adapter per provider, chosen by `MAIL_PROVIDER`; never throws; with no key outside production it logs the message instead).
- When: the server sends any email (reset links, invitations, notifications). Plans 791 and 792 reuse it.
- Previews: Plan 1017: the two e-mail preview routes (GET /purchase-orders/:id/email-preview, GET /events/:id/quotes/:qid/email-preview) use the same builders as the send.
- Known copies: none.

### modules-registry — which program modules a business has

- Status: stable — plan 615
- Use: `shared/schemas/modules-pure.ts` (the helpers, no zod; the browser imports this) and `shared/schemas/modules.ts`
  (re-exports them and adds the zod schemas) — `MODULE_KEYS`, `DEFAULT_MODULES`, `modulesOf`, `hasModule`, `MODULE_OF_TYPE`,
  `platformUpdateSchema`.
- Plan 764 added the menu_design module key and MODULE_OF_TYPE.menuDesigns: off by default, it gates the designs type.
- When: the server gate or the browser service asks whether a business has a module. One shared file, so both use the
  same rule.
- Known copies: none.

### table-service — a front desk profile's table settings

- Status: stable — plan 662
- Use: `shared/schemas/front-desk/table-service.ts` (pure, no zod; the server and the browser import it) —
  `tableServiceOf`, `TABLE_SERVICE_DEFAULTS`.
- When: any code reads a profile's table settings (confirm mode, slots, turn minutes, holds). A stored field wins, a
  missing one is the default; nothing fills defaults on read.
- Known copies: none.

### module-gate — the browser hides and skips what a business's modules turn off

- Status: stable — plan 620
- Use: `ModuleService` (`src/app/core/services/module.service.ts`) — `has`, `hasType`, `ready`; `moduleGuard(keys)`
  (`src/app/core/guards/module.guard.ts`) sends a screen of a missing module to `/dashboard`; the module field on
  `HeroFabAction` (`module?: ModuleKey`) hides an action in the floating button; `HttpStorageAdapter` returns an empty
  result without a request for a type whose module is off. Import the helpers from the modules-pure schema alias (no zod in
  the first bundle).
- When: a link, chip, screen, button or request belongs to a module. The server is the gate; the browser only hides.
- Known copies: none.
- The TabChip.money flag (`src/app/core/components/tab-chips/tab-chips.component.ts`, plan 727): a chip with `money: true` shows only when `PermissionService.can('editMoney')` (owner, consultant), beside `modules`.

### entity-schemas — one stored shape per file

- Status: stable — plan 615
- Plan 845: `shared/schemas/entities/purchase-order.schema.ts` (`purchaseOrders`) and its client mirror, the PurchaseOrder model in `src/app/core/models/purchase-order.model.ts`.
- Use: the nine new entity schema files under `shared/schemas/entities/` (`invoice.schema.ts`, `price-history.schema.ts`,
  `invoice-alias.schema.ts`, `supplier-profile.schema.ts`, `ai-draft.schema.ts`, `stored-file.schema.ts`,
  `business-access.schema.ts`, `diagnosis.schema.ts`, `stock-count.schema.ts`), each one `z.strictObject` registered in
  `SCHEMA_BY_COLLECTION` in `shared/schemas/entities/index.ts`. A request body that is not an entity sits beside them
  in `shared/schemas/` — e.g. plan 841's `shared/schemas/ai-menu-import.schema.ts` (the menu-reading request and answer), plan 736's `shared/schemas/ai-allowance.schema.ts` (`aiAllowanceUpdateSchema`,
  `AI_DEFAULT_ALLOWANCE`, `AI_ALLOWANCE_MAX`), read by the admin route and the user list.
- plan 724 adds `menu-dish.schema.ts`, `dish-sales-month.schema.ts` and `dish-sales-alias.schema.ts` (dish analysis store).
- plan 883: `dishComponentsOf` and `dishComponentSchema` in `menu-dish.schema.ts` — the recipes and products of a menu dish, old shapes included.
- plan 840 adds the request bodies `shared/schemas/support-report.schema.ts` (`supportReportCreateSchema`, `supportReportStatusSchema`, `SUPPORT_MESSAGE_MIN`, `SUPPORT_MESSAGE_MAX`, the `SupportReport` type of the server-only `supportReports`), read by `server/routes/support.js` and `SupportService`.
- plan 727 adds `month-plan.schema.ts` (`monthPlans`, server-only; `null` = not entered, 0 = a real zero) and the pure month and target rules in `shared/schemas/month/month-rules.ts` (`MONTH_KEY_PATTERN`, `monthKeyOf` in Asia/Jerusalem, `shiftMonth`, `monthLabel`, `MONTH_TARGET_KEYS`, `MONTH_TARGET_DEFAULTS`, `MONTH_TARGET_BANDS`); `src/app/core/utils/month-key.util.ts` is a thin wrapper over them, so there is one month rule. The chip flag `TabChip.money` (tab-chips) hides a chip from a role that cannot `editMoney`.
  `SCHEMA_BY_COLLECTION` in `shared/schemas/entities/index.ts`; `shared/schemas/entities/menu-design.schema.ts`
  (plan 764) follows the same shape, and so does `menu-import.schema.ts` (plan 882, `menuImports`: the rows and drafts of one menu import).
- Plans 766 and 775: `menuDesignRefineRequestSchema`, `menuDesignFromImageRequestSchema`, `menuDesignFromWordsRequestSchema` in `shared/schemas/ai-menu-design.schema.ts` — the requests of the menu designer's AI routes (nothing of them is stored).
- `assistantRunSchema` in `shared/schemas/entities/assistant-run.schema.ts` (plan 752, family assistant-runs): one run of the front-desk assistant.
- When: a new stored collection needs a shape.
- Known copies: none.

### ai-cap — monthly AI token cap per business

- Status: stable — plan 617
- Use: `server/services/ai-cap.js` — `capState`, `monthTokensByBusiness`, `clearCapCache`; checked before the model call
  in `server/services/ai/ai-client.js`. Plan 736: its per-user twin `server/services/ai-allowance.js` (`reserveAiCall`,
  `refundAiCall`, `allowanceOf`, `trackAiAllowance`) counts each user's lifetime AI requests at the same point; plan 796 adds the per-business
  monthly count in the same file (`reserveBusinessCall`, `refundBusinessCall`, `businessAllowanceOf`, `INVOICE_SCAN_FEATURES`); plan 803 adds the
  separate invoice-scan allowance per business: reserveScanCall / refundScanCall / scanAllowanceOf in server/services/ai-allowance.js; the
  browser reads the 402 `AI_BUDGET_EXHAUSTED` through `aiCapErrorKey` / `isAiBudgetExhausted` (`src/app/core/utils/ai-error.util.ts`).
- When: a server path calls the model and must refuse once the business has used its monthly cap.
- Known copies: none.

### ai-learning — whether the platform may learn from a business

- Status: stable — plan 618
- Use: `server/utils/ai-learning.js` — `mayLearnFrom(business)` (`aiPrivate !== true`); the private mark is written
  only through setAiPrivate in server/services/business.js (`setAiPrivate(id, value)` only writes the flag; plan 639).
- When: code copies something into a `'__master__'` pool or lists a business's AI material for the platform admin.
- Known copies: none.

### ai-draft — the AI draft trail (suggested vs saved)

- Status: stable — plan 618
- Use: `server/services/ai-drafts.js` — `saveAiDraft(req, { feature, subject, input, aiDraft, model })` (never throws,
  `null` on failure) and `confirmAiDraft(req, draftId, saved, ratio)`; collection `aiDrafts`, newest 500 per business
  and feature.
- When: an AI flow must store what the model suggested next to what the person saved, with a closeness score.
- Known copies: none.

### file-store — private files (audio, PDF, pictures)

- Status: stable — plan 619
- Use: `server/services/file-store.js` — `isFileStoreConfigured`, `putPrivateFile`, `linkSourceFile`, `keepStoredFile`,
  `signedFileUrl`, `deleteStoredFile`, `readUploadedFile`, `setFileStoreForTests`, `createMemoryFileStore`.
  Plan 885, on screen: `app-source-file-button` (`src/app/shared/source-file-button/`, inputs `fileId`, `name`, `money`)
  and `SourceFileService` (`upload`, `open`, `info`).
  Pieces: SourceFileService in src/app/core/services/source-file.service.ts (upload, open) ·
  POST /api/v1/files and linkSourceFile in server/services/file-store.js
- When: a server path stores, reads, links or deletes a private uploaded file, or a screen keeps the file something was
  made from or opens it again. Never a second upload route or viewer.
- Known copies: none.

### floor-map — the drawing of the room

- Status: stable — plan 665
- Use: `src/app/shared/floor-map/` · `app-floor-map` (inputs `plan`, `states`, `selectedKeys`, `draggable`, `dimOtherThanArea`, `warnKeys` (plan 684: overlap mark); outputs
  `tableTapped`, `tableMoved`, `gridTapped`) with the pure grid arithmetic in `floor-geometry.util.ts` (`footprintFor`, `movedCell`,
  `stepCell`/`canStep` (plan 666: one cell in the arrow's direction, RTL-aware), `firstFreeCell`, `nextTableNumber`, `newKey`, `chairsFor`, `TABLE_PRESETS`). Cells only; `x` counts from the inline start.
- Zones (plan 699): every area with a `zone` is drawn under the tables (`.floor-map__zone`, `.floor-map__zone-label`, `data-testid="floor-zone-<key>"`, colour `var(--color-zone-<colorOf>)` in `--fm-zone`). More inputs: `showZones` (default true), `colorTables` (table border in its area's colour; the editor), `joinedKeys` (`.is-joined`, violet `--color-floor-joined` border, `.floor-map__link` mark, "מחובר" in the name), `zoneEditable`, `selectedZoneKey` (four `.floor-map__handle--<corner>` handles), `drawZoneKey` (press-drag-release on the grid, `.floor-map__zone--draft` preview, Escape cancels); outputs `zoneDrawn`, `zoneChanged`, `zoneTapped`. A selected table has an outline ring, not a border change. The zone cell arithmetic is `floor-zones.util.ts` (`ZONE_COLOR_COUNT`, `colorOf`, `rectFromCells`, `cellAtPoint` (RTL), `deltaCells`, `resizedRect`, `movedRect`, `rectsOverlap`, `rectInGrid`, `tableCentreIn`).
- When: a screen draws the room — the floor plan editor (`src/app/pages/frontdesk/floor-plan/`), the service screen, the booking dialog.
- Known copies: none.

### floor-view — the service screen's room with live states

- Status: stable — plan 671
- Use: `src/app/pages/bookings/components/floor-view/` · `app-floor-view` (inputs `date`, `at`; outputs `atChange`, `tableTapped`): the room in `app-floor-map` with one live state per table (the map's `details` input carries the state label, name and time), the 30-minute strip in `app-scroll-rail`, the summary pills, the legend and the owner's confirm-mode toggle; it reloads the day every 45 s on the server's clock. `BookingDataService.dayBoard(date)` reads the day.
- Classes: `.fv`, `.fv__pills`, `.fv__strip`, `.fv__legend`, `.fv__draw`, `.fv__body`, `.fv__room`, `.fv__side` (scoped to the view's own stylesheet); the map's `.floor-map__name`, `.floor-map__time` put a booking's name and time on a table.
- When: the host's service screen (`/bookings?view=floor`). Plan 672 adds the two lists (`service-lists`) and the phone-booking and walk-in buttons; plan 673 adds the waiting list.
- Plan 686: a tap on a table opens `app-table-sheet` (`src/app/pages/bookings/components/table-sheet/`, a centred popup in `app-modal-shell`: the table, what is on it now, the next booking, and seat / finish / no-show / cancel / move for the live moment). "Move" puts the view in move mode: the banner (`.fv__move`) and a tap on another table call `BookingDataService.setTables`; Escape or the banner's cancel leave it. `nextOnTable` in `table-state.util.ts` finds the next booking of a table.
- Known copies: none.

### booking-dialogs — the phone booking, walk-in, edit and no-table dialogs of the service screen

- Status: stable — plan 672
- Use: `src/app/pages/bookings/components/new-booking-dialog/` · `app-new-booking-dialog` (input `date`; outputs `saved`, `closed`): the phone booking — client or new guest, date, party, area, time chips from the availability call, the engine's offered table on a small `app-floor-map` (the owner may tap another), the 409 alternatives as chips. `src/app/pages/bookings/components/walk-in-dialog/` · `app-walk-in-dialog` (inputs `tableKey`, `plan`, `states`; outputs `seated`, `closed`): seats a walk-in on the table of the sheet or one tapped free table. `src/app/pages/requests/components/approve-table-dialog/` · `app-approve-table-dialog` (inputs `request`, `alternatives`, `busy`; output `chosen`): shown when approving a table request answers `NO_TABLE`; the page makes the approve call. `src/app/pages/bookings/components/edit-booking-dialog/` · `app-edit-booking-dialog` (input `booking`; outputs `saved`, `closed`; plan 954): changes the date, time and diners of a confirmed booking from its row's pencil on `/bookings`; sends only the changed fields. All four are `app-modal-shell` (centred).
- Classes: `.fv__actions` (the bar buttons), `.nb-fields`, `.nb-chips`, `.nb-label`, `.nb-line`, `.nb-map`, `.nb-info`, `.wlk-row`, `.wlk-pick`, `.wlk-label`, `.wlk-line`, `.att-chips`, `.att-label`, `.att-line`, `.att-map` (scoped to each dialog's stylesheet; the stacks use the engine `.c-input-stack`); no new `.c-*` class.
- When: a host creates, changes, seats or rescues a table booking from the service screen or the requests page — never a second copy.
- Known copies: none.

### service-lists — "arriving next" and "not assigned" beside the room

- Status: stable — plan 672
- Use: `src/app/pages/bookings/components/service-lists/` · `app-arriving-list` (inputs `rows`, `live`, `busyId`; output `arrived`) and `app-unassigned-list` (inputs `rows`, `live`; output `assign`): single-line `.c-list-row` rows with `app-empty-state`; the rules are `arrivingNext` and `freeTablesFor` in `table-state.util.ts`.
- Classes: `.sl__title`, `.sl__rows`, `.sl__row`, `.sl__name`, `.sl__party`, `.sl__act` (one stylesheet, `arriving-list.component.scss`, shared by both lists; the stack is the engine `.c-input-stack`).
- When: a short read-only side panel of the service screen — never a second list shell.
- Known copies: none.

### waitlist-drawer — the waiting list of the service screen

- Status: stable — plan 673
- Use: `src/app/pages/bookings/components/waitlist-drawer/` · `app-waitlist-drawer` (inputs `date`, `plan`; outputs `closed`, `seatRequested`, `changed`): the add form, the waiting rows in order with the minutes waited from the server's clock, "table is ready", "seated" and "left"; `app-modal-shell` (centred). The client is `WaitlistDataService` (`src/app/core/services/waitlist-data.service.ts`, the five `/api/v1/waitlist` calls, codes returned as codes); `firstWaitingFit` in `table-state.util.ts` names the party that fits a table (the table sheet's line and the toast after "finished").
- Classes: `.wl`, `.wl__head`, `.wl__form`, `.wl__list`, `.wl-row`, `.wl-row__*` (the drawer's own stylesheet; no `.c-*` class added).
- When: any screen that shows or changes the day's waiting parties — never a second list or a second client of the waiting-list routes.
- Known copies: none.

### chat-thread — the message thread of a guest conversation

- Status: stable — plan 677
- Use: `src/app/shared/chat-thread/` · `app-chat-thread` (inputs `messages`, `now`, `perspective` `'business' | 'guest'`, `buttonsEnabled`, `fixable` (plan 682: a "fix this answer" button under assistant messages); `typing` (plan 735: the other side's "writing…" bubble with three moving dots, a static text under reduced motion, a polite live region; classes `.ct-typing`, `.ct-dot`); outputs `buttonTapped`, `fixRequested`): read-only bubbles, a template message shown as its dictionary body with its values, the author tag, the delivery state as an icon with a label, buttons on the newest outbound message, a day line between Jerusalem dates. No service inside: the page gives it the messages.
- Typing row (plan 735): the typing row is drawn inside the one list by the `typing` input; its classes are `.ct-typing`, `.ct-dot`, `.ct-typing-text` (own stylesheet).
- Classes: `.ct`, `.ct-row`, `.ct-bubble`, `.ct-meta`, `.ct-status` (the component's own stylesheet; no `.c-*` class added).
- When: any screen that draws a guest conversation (the inbox, the simulator of plan 678) — never a second bubble list.
- Second user: the simulator (`src/app/pages/frontdesk/simulator/`, plan 678) draws it with `perspective` `'guest'` and `buttonsEnabled` true.
- third user: `src/app/core/components/operator-widget/` (`app-operator-widget`, plan 1009): user lines inbound, assistant lines outbound with author `ai`
- Inbox pieces (plan 682, page-local, `src/app/pages/inbox/components/`): `app-suggestion-bar` (a drafted reply with send / edit / dismiss, or the ask button) and `app-fix-answer-dialog` (`app-modal-shell`; the right answer and the issue type of a wrong assistant message).
- Known copies: none.

### table-sheet — the sheet of one table on the service screen

- Status: stable — plan 686
- Use: `src/app/pages/bookings/components/table-sheet/` · `app-table-sheet` (inputs `table`, `board`, `plan`, `moment`, `live`, `look`; outputs `closed`, `changed`, `moveRequested`): `app-modal-shell` (centred) with the table header, the "now" and "next" blocks and the actions that fit the booking's status (`BookingDataService.setStatus`, `ConfirmModalService` for a cancel).
- Classes: `.tsh`, `.tsh__head`, `.tsh__headline`, `.tsh__title`, `.tsh__label`, `.tsh__line`, `.tsh__meta`, `.tsh__block`, `.tsh__notes`, `.tsh__actions` (scoped to the sheet's stylesheet); `.fv__move` is the floor view's move banner.
- When: a screen shows one table of the room and acts on its booking — never a second copy.
- Known copies: none.

### floor-plan-joins-sheet — joins of tables, one-cell arrows and the phone sheet of the room editor

- Status: stable — plan 666
- Use: floor-plan-joins.util (`src/app/pages/frontdesk/floor-plan/floor-plan-joins.util.ts`: joinProblem, newJoin, joinLabel, withJoin, withoutJoin, withJoinChange); stepCell and canStep in `src/app/shared/floor-map/floor-geometry.util.ts` (one cell in the arrow's direction, RTL-aware); `app-floor-joins-list` with .joins-list, .joins-list__row and the page's .floor-plan__join-bar (plan 700: the join tool `fp-tool-join` replaced the multi switch; a join row is one summary line that opens); the phone panel (plan 721): .floor-plan__panel--open shows the inspector in the page under the map; .floor-plan__sheet-head, .floor-plan__room-open.
- When: a screen of the room editor joins tables, moves one with arrows, or shows its panel on a phone — never a second copy.

### floor-plan-editor — the editing rules, the overlap mark and the scoped classes of the room editor

- Status: stable — plan 684
- Use: `src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.ts` (`withTable`, `numberError`, `duplicateTable`, `withoutTable`, `overlapping`, `minGrid` (plan 699: tables and zones), `withArea` (plan 699: a new area gets the first free palette colour), `restoreDropped`, and plan 699's `withZone` (set or clear an area's zone; refusals `fp_zone_overlap`, `fp_zone_small`, `fp_zone_outside`; tables whose centre is inside join the area) and `withTableDropped` (a dropped table joins the zone it lands in)) and `floor-plan-joins.util.ts` (plan 666: `joinProblem`, `newJoin`, `joinLabel`, `withJoin`, `withoutJoin`, `withJoinChange`) — pure draft rules; `app-floor-joins-list` (joins rows in the room panel); the arrows row of the table panel; the phone panel (inline under the map, under 768 px, plan 721); the overlap mark on the map (`warnKeys` input, `.is-overlap`, `.floor-map__warn`); the scoped classes of the page and panels (`.floor-plan__body`, `.floor-plan__panel`, `.floor-plan__notice`, `.floor-plan__overlap`, `.table-panel`, `.table-panel__row`, `.table-panel__actions`, `.room-panel`, `.room-panel__area`, `.room-panel__size`) in the page's and the two panels' own stylesheets; `app-floor-table-panel`, `app-floor-room-panel` and plan 700's `app-floor-zone-panel` (`src/app/pages/frontdesk/floor-plan/components/zone-panel/`: name, eight colour swatches, draw / redraw / clear, four position and size counters, order, remove with its `[appTooltip]` reason; inputs in, events out).
- Zones (plan 699): withZone, withTableDropped and the zone-aware minGrid in floor-plan-edit.util.ts — an area's zone is set or cleared only through `withZone`, a drop goes through `withTableDropped`; the page wires the map's `colorTables` and `joinedKeys`.
- Compact joins rows (plan 700, `app-floor-joins-list`: one summary line per join, one open row at a time) and newAreaName and the color AreaOp in floor-plan-edit.util.ts (the next free "אזור חדש" name; `withArea` op `color`).
- Editor layout (plan 700): a toolbar card (tools select / zone / join as `c-chip--tab`, the add-table presets with shape glyphs), a canvas card (zone legend of `c-chip--tab` with `.c-chip__dot`, the map, a status line) and an inspector card choosing table / zone / room; `withArea` op `color` and `newAreaName` in the util; the compact joins list (one open row at a time).
- When: a screen edits the room draft — rules belong in the util, never in a panel.
- Known copies: none.

### floor-plan-editor-layout — the editor layout classes of the room editor

- Status: stable — plan 700
- Use: scoped classes in the floor-plan page and panel stylesheets: `.floor-plan__toolbar`, `.floor-plan__tools`, `.floor-plan__tool`, `.floor-plan__glyph`, `.floor-plan__canvas`, `.floor-plan__legend`, `.floor-plan__legend-chip`, `.floor-plan__status`, `.floor-plan__inspector`, `.zone-panel`, `.zone-panel__swatches`, `.zone-panel__rect`, `.room-panel__section`, `.room-panel__zone-row`, `.joins-list__summary` — built on `.c-glass-card`, `.c-chip--tab` and `.c-chip--toggle`; they only lay out this one screen.
- When: the room editor page or its panels change layout — never a copy on another screen.
- Known copies: none.

### qr-code — a QR image of a link

- Status: stable — plan 667
- Use: `app-qr-code` (`QrCodeComponent`, `src/app/shared/qr-code/`; inputs `value`, `size`, `altKey`): a PNG data URL drawn in the browser, the `qrcode` library loaded lazily on first use.
- When: any link a person scans — never a second library call.
- Known copies: none.

### floor-drag — Dragging a table, free drag on the room grid

- Status: stable — plan 665
- Use: Dragging a table: `cdkDrag` inside `app-floor-map` (`src/app/shared/floor-map/`): the pixel distance is turned into whole cells by `movedCell`, then the drag transform is reset; `Directionality` gives the reading direction.
- When: a table is moved on the room grid. Lists that sort by dragging keep using `cdkDropList`.
- Known copies: none.

### learning-stats — `buildLearningStats`, `weekStart` in `server/utils/learning-stats.js`

- Status: stable — plan 630
- Use: `server/utils/learning-stats.js` — `buildLearningStats` groups AI draft rows by flow, model and Sunday-start week; `weekStart` gives the week.
- When: the platform admin needs accuracy numbers per flow over time (`GET /stats` in `server/routes/admin-learning.js`).
- Known copies: none.

### cloudinary-requests — signed requests to the file provider

- Status: stable — plan 619
- Use: `server/services/cloudinary-requests.js` — `signParams`, `uploadRequest`, `downloadUrl`, `destroyRequest`; used
  only through `file-store`.
- When: building a signed upload, expiring download link or delete request.
- Known copies: none.

### learning — erasing what the platform learned from one business (plan 639)

- Status: stable
- Use: `eraseLearnedData(db, businessId)` in `server/services/business.js` — deletes the promoted `GEMINI_SHOTS` copies, every `aiDrafts` row of the business and its share of the shared name memory (`forgetBusiness`); returns counts.
- When: the platform admin explicitly erases what was learned (`POST /admin/businesses/:id/erase-learned`, `DELETE /admin/users/:userId?eraseLearned=true`); nothing else erases learned data.
- Known copies: none.

### business-delete — `deleteBusinessServerData` removes a business's server data

- Status: stable — plan 619
- Use: deleteBusinessServerData in server/services/business.js (also deletes the business's stored files). Keeps what was learned for every business; `eraseLearnedData` erases it (plan 639).
- When: a business is deleted and everything it owns on the server must go.
- Known copies: none.

### table-holds — one unique index decides who has a table

- Status: stable — plan 668
- Use: claim, move, release, holdsOf in server/services/table-holds.js (one `tableHolds` row per table per 15-minute cell).
- When: a booking must hold a table for a time span; never read the holds and then trust the read (INV-7).
- Known copies: none.

### table-bookings — the one service that turns an ask into a held table

- Status: stable — plan 668
- Use: reserveTable, bookTable, rebookTable, createWalkIn in server/services/table-bookings.js (assign, claim, write, release on failure).
- Use: moveBookingStatus in server/services/table-bookings.js (plan 676): the one status move of a booking, called by the route, the no-show job and a guest's Cancel tap.
- When: any route or job that gives a booking its tables; none calls `claim` itself.
- Known copies: none.

### public-read-limiter — `publicReadLimiter`, the rate limit of public read routes

- Status: stable — plan 669
- Use: `publicReadLimiter` in server/middleware/rate-limit.js, applied to the public availability read in server/routes/public.js.
- When: any public, unauthenticated read route that must be capped per caller.
- Known copies: none.

### ai-neutral — `callAi`, `provider-config`, `neutral`, `capabilities`, `failover`, the adapters `gemini`, `claude`, `openai` and `gemini-probe` in `server/services/ai/` (plans 1019, 1020, 1021, 1026)

- Status: stable — server only
- Use: every AI feature builds a neutral request (`server/services/ai/neutral.js`: `system`, `messages`, `json`, `temperature`, `maxOutputTokens`, `tools`, `toolChoice`, `imageOutput`) and passes it to `callAi` (`server/services/ai/ai-client.js`), which answers `{ kind: 'ok', model, answer }` with `answer.text`, `answer.toolCalls`, `answer.image` and `answer.usage`. Whether AI is on is `hasAiKey()` of `server/services/ai/provider-config.js`.
- Pieces: callAi, provider, keyFor, hasAiKey, configuredModels, notReadyProvider, fallbackProvider, providersInUse, mayFallBack, isUnserved, filePart, assistantMessage, toolResultPart, countParts, buildRequest, parseResponse, classifyError, scriptedResponse, probeModels, aiCapabilities, requireAiCapability, AiCapabilitiesService, ai-provider-boundary.
- When: any new AI feature, provider or model. A provider's own words stay in its adapter (`server/services/ai/adapters/`); `scripts/ai-provider-boundary.mjs` checks it. A feature that needs audio or picture output also takes `requireAiCapability` on its route, and its button asks `AiCapabilitiesService.lacks(…)` (`src/app/core/services/ai-capabilities.service.ts`).
- Known copies: none.

### ai-capabilities — `AiCapabilitiesService`, what the AI provider can do (plan 1020)

- Status: stable
- Use: `src/app/core/services/ai-capabilities.service.ts` · `lacks('audio' | 'imageOutput' | 'images' | 'pdf' | 'tools')`, a signal read for a template or a `computed`; the app component loads it after sign-in. Unknown counts as available: the server still refuses (family `ai-neutral`).
- Pieces: AiCapabilitiesService (client signal of what the provider can do), AiCapabilities, AiCapability.
- When: a button needs something not every AI provider can do.
- Known copies: none.

### model-media — `needsMedia` and `imageOutput` in `callAi` for audio, PDF and picture work

- Status: stable — plans 619, 773
- Use: needsMedia in callAi (server/services/ai/ai-client.js) picks a media-capable model in the chain.
  `imageOutput` (plan 773) sends the call to the paid picture model (the adapter's `models.imageOutput`, outside the chain) and
  `answer.image` holds the picture.
- Plan 773: image output from the model (callAi returns the image part) — server/services/ai/ai-client.js.
- When: a model call carries audio or a PDF, or must answer with a picture.
- Known copies: none.

### invoice-trail — `invoiceApplyInputSchema`, `SUPPLIER_KEY_PATTERN`, `changePct`, `invoiceKeptRatio`, `buildInvoiceLines`

- Status: stable — plan 625
- Use: `server/utils/invoice-trail.js` — `changePct`, `invoiceKeptRatio`, `buildInvoiceLines`; the request shape is
  `invoiceApplyInputSchema` and `SUPPLIER_KEY_PATTERN` in `shared/schemas/entities/invoice.schema.ts`.
- When: the invoice apply route stores the invoice record, the price history rows and the draft closeness score.
- Known copies: none.

### invoice-read — `supplierKey`, `cleanInvoiceHeader`, `parsePrintedDate`, `cleanPrintedLines`, `suggestSupplier`, `INVOICE_READ_SYSTEM_PROMPT`, `invoiceReadRequestSchema`

- Status: stable — plan 626
- Use: `server/utils/supplier-key.js` — `supplierKey` (the one key naming a supplier across businesses);
  `server/utils/invoice-read.js` — the prompt and the pure cleaning of a model read; request and model-answer shapes in
  `shared/schemas/ai-invoice-read.schema.ts`.
- When: the invoice read route (`POST /api/v1/ai/invoices/read`) turns a photo or PDF into a header, a supplier suggestion and rows.
- Known copies: none.

### invoice-memory — `learnFromApply`, `resolveNames`, `forgetBusiness`, `invoiceResolveRequestSchema`

- Status: stable — plan 627
- Use: `server/services/invoice-memory.js` — `learnFromApply`, `resolveNames`, `forgetBusiness` (a business's own
  remembered invoice names and the shared supplier brain); the resolve request shape is
  `invoiceResolveRequestSchema` in `shared/schemas/entities/invoice-alias.schema.ts`.
- When: an invoice apply remembers printed names, a read looks them up, or a business is deleted and its memory must go.
- Known copies: none.
- Request shape: invoiceResolveRequestSchema in shared/schemas/entities/invoice-alias.schema.ts (the resolve read).

### ai-voice — `voiceTranscribeRequestSchema`, `VOICE_MIME_TYPES`, `VOICE_AUDIO_MAX_BASE64`, `VOICE_MAX_SECONDS`

- Status: stable — plan 621
- Use: `shared/schemas/ai-voice.schema.ts` — request and reply shapes, the mime list and the size and length limits of one
  voice-note transcription; served by `server/routes/ai/voice.js` (the recording is kept through `file-store`).
- When: a screen or route sends a voice note to be turned into a transcript.
- Known copies: none.

### logistics-extract — `logisticsExtractRequestSchema`, `buildQuestionList`, `cleanLogisticsDraft`, `keptRatio`

- Status: stable — plan 622
- Use: `shared/schemas/logistics/extract.schema.ts` — request, model answer, draft and confirm shapes of the notes-to-checklist draft; `server/utils/logistics-extract.js` — `buildQuestionList` (the questions sent to the model), `cleanLogisticsDraft` (drops what the model got wrong), `keptRatio` (share of the draft kept).
- When: a route turns an event's free-text notes into a draft logistics checklist.
- Known copies: none.

### loading-list — `buildLoadingList`, `LoadingRow`

- Status: stable — plan 624
- Use: `shared/schemas/logistics/loading-list.ts` — `buildLoadingList({ equipment, guestCount, answers })` is the one pure function that builds an event's loading rows (equipment by scaling rule, logistics items needed and paid by us or the chef); the sheet is `app-loading-list` inside the event's logistics card.
- When: any screen or test that needs "what goes on the truck" for an event.
- Plan 836: `app-shopping-trip` (`src/app/pages/menu-intelligence/components/shopping-trip/`) is the same kind of tick sheet for the shopping list: rows from `buildShoppingTrip` (`src/app/core/utils/shopping-list-table.util.ts`, grouped by `shoppingGroupOf`, the Excel table's rule), ticks and manual items saved through `EventPipelineService.saveShopping`.
- Known copies: none.

### invoice-screen — `priceChangePct`, `buildInvoiceLines` (browser), `app-invoice-header-strip`, `InvoiceDataService`

- Status: stable — plan 628
- Use: `src/app/core/utils/price-change.util.ts` — `priceChangePct(old, new)` is the one browser rule for "by how many percent did a price move" (two decimals, null when there is no old price); `src/app/core/utils/invoice-lines.util.ts` — `buildInvoiceLines(keptRows, printed)` maps kept preview rows to the `invoice.lines` of the apply body; `app-invoice-header-strip` (supplier, date, number above the import preview); `InvoiceDataService` reads the saved invoices and opens a stored file in a new tab.
- Plan 629: `isPriceRiseAlert(changePct, thresholdPct)` is the one rule for "a rise worth marking" (at or above the business's `priceRiseAlertPct`); `recipesUsingProducts(recipes, productIds)` finds the recipes and dishes that use a product directly or through preparations; `ProductImportService.getPriceRises` reads `GET /product-import/price-rises`; `app-price-impact-panel` and `app-price-rises-card` are page-local.
- Plan 641: `previousPriceOf(product, supplierId)` is the one rule for "the price to compare an invoice price with": the invoice supplier's own price, else the lowest other one (with its supplier); the import row sends `targetSupplierId` to update that supplier's price instead of adding a source.
- Plan 645: `isBigPriceChange(changePct, thresholdPct)` is the one rule for "a change to confirm before saving" (at or beyond the threshold, up or down); the import asks once through `ConfirmModalService.open`, one line per item. A supplier with the same trimmed, case-insensitive name is the same supplier: the import offers only the update.
- Plan 881: the import compares with the chosen supplier's own price, else with the product's average (`chooseSupplier`). A purchase unit still waiting for its amount lives in `product.pendingUnits`; `pending-units.util.ts` (`pendingUnitFor`, `completePendingUnit`, `knownUnitAmount`) and `app-pending-units-panel` (both under `product-import/`) are the one way to list and finish it. Piece: app-pending-units-panel (the waiting-units list on the import page), file `pending-units-panel`.
- Plan 891: several invoices at once go through `InvoiceBatchService` (the queue: one `GeminiService.readInvoice` call per file, two at a time, retry, remove, duplicate and type/size checks; provided by the batch review) and `app-invoice-batch` (one section per invoice, each the embedded `app-product-import` fed by its `preRead` input, saved one after another by `saveAll()`). Piece: app-invoice-batch (the several-invoice review on the import page), file `invoice-batch`.
- When: any browser screen that shows a price change, sends an invoice with the import save, or lists saved invoices.
- Known copies: none.

### price-impact-panel — `app-price-impact-panel`, `PriceImpactRow`

- Status: stable — plan 629
- Use: `src/app/pages/inventory/components/product-import/price-impact-panel/` — a read-only panel under the import save summary listing recipes and dishes with their cost before and after (30 rows, then "and N more").
- When: a screen must show what a price change does to recipe cost, computed by `RecipeCostService` before and after.
- Known copies: none.

### price-rises-card — `app-price-rises-card`

- Status: stable — plan 629
- Use: `src/app/pages/dashboard/components/price-rises-card/` — the dashboard card of prices that rose in the last 60 days (`getPriceRises`); owner or consultant; hidden when empty.
- When: the dashboard shows recent price rises.
- Known copies: none.

### diagnosis-card — `app-diagnosis-card`

- Status: stable — plan 652
- Use: `src/app/pages/dashboard/components/diagnosis-card/` — the dashboard card of the consultant's diagnoses (count of open, three newest, create); shown with `consultant_diag`, hidden when the load fails.
- When: the dashboard shows the consultant's diagnoses.
- Known copies: none.

### acting-banner — `app-acting-banner`

- Status: stable — plan 632
- Use: `src/app/core/components/acting-banner/` (`app-acting-banner`, rendered by the app shell right after the header on every non-bare screen) — the persistent bar that names the business a consultant or the platform admin is acting in, with one button back to their own (`UserService.switchBusiness(null)`); hidden at home and in print.
- When: a persistent notice with an action must stay on every screen; a toast disappears and `app-front-desk-status-banner` has no action.
- Known copies: none.

### learned-data-erase — `eraseLearnedData(db, businessId)` erases what the platform learned from one business

- Status: stable (plan 639)
- Use: eraseLearnedData(db, businessId) in server/services/business.js (called by the admin erase route and by the business delete when asked); client `PlatformAdminService.eraseLearnedData`.
- When: learned data of a business must be removed; going private never erases (it only stops learning).
- Known copies: none.

### platform-erase-box — `.pbd-erase` and `.pbd-erase__box`

- Status: stable (plan 639)
- Use: `src/app/pages/platform-dashboard/platform-dashboard.page.scss` · `.pbd-erase` (danger ghost button), `.pbd-erase__box` (reason field stack) in the platform business dialog.
- When: page-local layout of the erase action; no shared family fits.
### unit-rates — `unitRatesFrom`, `loadUnitRates`, `toBase` (shared unit rule)

- Status: stable — plan 635
- Use: `shared/schemas/units/to-base.ts` — `toBase`, `normalizeUnit`, `unitFamily`, `convertWithinFamily`, `optionRateInBase`, `SYSTEM_UNITS`, the unit constants and `unitRatesFrom(terms)`; the browser reaches it through the import @schemas/units/to-base (`units.ts` and the other app files re-export it), the server through the generated build output server/generated/schemas/units/to-base (`pnpm run build:schemas`). `server/utils/unit-rates.js` — `loadUnitRates(req)` reads the master and the business's own `unit` terms and returns the rates the server converts with.
- When: server code converts an amount into a product's base unit (a stock count); never write a second conversion.
- Known copies: none.

### diag-margin-report — `buildMarginReport`

- Status: stable — plan 633
- Use: `shared/schemas/diag/margin-report.ts` — `buildMarginReport`; the diagnosis route in `server/routes/diag.js` calls it.
- When: the diagnosis needs the menu margin per dish from recorded prices; never write a second margin calculation.
- Known copies: none.

### diag-volatility — `priceVolatility`

- Status: stable — plan 633
- Use: `shared/schemas/diag/volatility.ts` — `priceVolatility`; the diagnosis route in `server/routes/diag.js` calls it.
- When: the diagnosis scores how much a product's price moved over time.
- Known copies: none.

### diag-menu-draft — `shared/schemas/diag/diag-inputs.ts`, `shared/schemas/diag/menu-draft.ts`, `menuKeptRatio`

- Status: stable — plan 633
- Use: `shared/schemas/diag/diag-inputs.ts` (request schemas) and `shared/schemas/diag/menu-draft.ts` (model-reply schema, `menuKeptRatio`); `server/routes/ai/diag.js` uses them.
- When: the diagnosis menu-reading route validates a request or a model reply and scores the draft closeness.
- Known copies: none.

### diag-invoice-queue — `app-diag-invoice-queue`

- Status: stable — plan 634
- Use: `src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.ts` — a batch of chosen invoice files held in memory and handed one at a time to the embedded import preview.
- When: several invoice files are approved one after another; never read or apply several at once.
- Known copies: none.

### import-preview-embedded — `embedded`, `file` inputs and `applied` output on `app-product-import`

- Status: stable — plan 634
- Use: `src/app/pages/inventory/components/product-import/product-import.component.ts` — the `embedded`, `file` inputs and `applied` output on `app-product-import`: `embedded` hides the page header, the back link and the paste box; `file` starts the file read once per file object; `applied` reports the apply with its invoice id.
- Pieces: embedded, file inputs and applied output on app-product-import.
- When: a second screen hosts the import preview; never copy the preview.
- Known copies: none.

### stock-ai-draft — `StockAiDraftComponent`

- Status: stable — plan 637
- Use: `src/app/pages/inventory/components/stock-count/stock-ai-draft/stock-ai-draft.component.ts` — the "count by voice or text" section of the stock count sheet: the open button, the shared recorder (`app-voice-note`, purpose `stock`), the waiting state, the "not recognised" and "already counted" lists (plan 650: each spoken line shows its candidates as `c-chip--toggle` chips, an `app-search-combobox` of all products and «הוספת מוצר חדש»); it emits the server's answer and the sheet applies it.
- Pieces: StockAiDraftComponent, app-stock-ai-draft.
- Plan 841: `server/routes/ai/menu-import.js` (sub-router) follows the same sub-router pattern, with `callAi` and the shared limiter from `server/routes/ai.js`.
- When: a stock suggestion from voice or text is read and reviewed; never a second review UI for stock.
- Known copies: none.

### stock-extract — `server/utils/stock-extract.js`

- Status: stable — plan 637
- Use: `server/utils/stock-extract.js` — `STOCK_EXTRACT_SYSTEM_PROMPT`, `unitList`, `userPart`, `cleanStockLines` (spoken lines in, name-matched and unit-checked lines out, plan 648), `matchSpoken` and `stockKeptRatio`; `server/routes/ai/stock.js` and `server/routes/stock.js` (finalise) use it; the request and answer schemas are `shared/schemas/ai-stock-extract.schema.ts`.
- Pieces: server/utils/stock-extract.js, cleanStockLines, stockKeptRatio.
- When: a stock count text is turned into lines or a stock draft is scored; the model only returns spoken words, a number and a unit, never ids or sums.
- Known copies: none.

### menu-import — `MenuImportComponent` and `menu-import.util.ts`

- Status: stable — plan 841
- Use: `src/app/pages/recipe-book/components/menu-import/` — the page `/recipe-book/import` (menu photo or pasted text → list of dishes → draft recipes one at a time through `GeminiService.generateRecipe` → approve through `KitchenStateService.saveRecipe`, saved not approved); `menu-import.util.ts` holds `cleanDishNames`, `findExistingRecipe` and `draftToRecipe` (links ingredients with `findIngredientMatch`, counts gaps with `isUnitRecognised`); the server side is `server/routes/ai/menu-import.js` (`POST /api/v1/ai/menu-import/dishes`, feature `menu_import_dishes`) with `shared/schemas/ai-menu-import.schema.ts`.
- Plan 882: each row offers the three closest recipes and dishes (`closestRecipeMatches`, a wrapper over `scoreDishName`); the import is kept until done (`MenuImportDataService`), the menu picture through `SourceFileService` / `app-source-file-button`, and the recipe builder returns to the same row through `ReturnToService` (`returnUrl`, `row`, `saved`).
- Plan 882: `.menu-import__matches`, `.menu-import__match` (page-local) lay out the short radio list of matches under a dish name.
- Pieces: MenuImportComponent, draftToRecipe, cleanDishNames, closestRecipeMatches, MenuImportDataService, GeminiService.readMenuDishes.
- When: many dishes are turned into draft recipes in one sitting; a single recipe still goes through the AI recipe window.
- Known copies: none.

### user-alerts — `NotificationsService`, `app-notification-bell`

- Status: stable — plan 646
- Use: `src/app/core/services/notifications.service.ts` (the signed-in user's alerts, polled every 60 s while the tab is visible) and `src/app/core/components/notification-bell/notification-bell.component.ts` (the header bell with the unread count and the list); the server side is `server/services/notifications.js` (`createPriceChangeAlerts`, called by the invoice apply; `createMenuCostAlert`, plan 884, called by `POST /menu-cost` from the menu page) and `server/routes/notifications.js`; the shape is `shared/schemas/entities/notification.schema.ts`.
- Pieces: NotificationsService, NotificationBellComponent, app-notification-bell, createPriceChangeAlerts, createMenuCostAlert, .bell__btn, .bell__count, .bell__panel, .bell__head, .bell__all, .bell__empty, .bell__list, .bell__item, .bell__item--up, .bell__item--down, .bell__item--unread, .bell__meta.
- When: a person must be told something at once (a price moved beyond the threshold); a new alert kind adds a `kind` to the schema and a writer next to `createPriceChangeAlerts`, never a second list or bell.
- Known copies: none.

### supplier-refs — a product's source points at a supplier of its own business (plan 649)

- Status: stable
- Use: `resolveSourceSupplier` in `server/services/sync-master.js` (master supplier id → the business's copy, creating it; unknown → cleared and counted as `sync.supplier_unknown`), `toMasterSupplierId` in `server/routes/generic.js` (push to master: business supplier → master supplier, else 400 `BAD_SUPPLIER_REF`), and `planProductRepair` / `repairBusiness` in `server/scripts/repair-supplier-refs.js` (dry run, `--write`, `--confirm-remote`) for references already wrong; the browser shows `supplier_unknown` for a supplier outside the business list.
- Pieces: resolveSourceSupplier, toMasterSupplierId, planProductRepair, repairBusiness, BAD_SUPPLIER_REF, supplier_unknown.
- When: any code that copies or maps a product's `sources[].supplierId` between master and a business; never keep a master or foreign id.
- Known copies: none.

### repair-script — the repair script for wrong supplier references (plan 649)

- Status: stable
- Use: `server/scripts/repair-supplier-refs.js` — a one-off data repair beside `dedupe-business-products.js`, with the same dry-run default, `--write` and `--confirm-remote` rules; it never touches prices.
- Pieces: repair-supplier-refs.js, planProductRepair, repairBusiness.
- When: product sources already point at a foreign, unknown or empty supplier; the Human runs it (dry run first), never a build step.
- Known copies: none.

### menu-template — one drawing of a designed menu for browser and server (plan 764, ADR 0034)

- Status: stable — plan 764
- Use: `shared/schemas/menu-design/menu-template.ts` · `renderMenuDocument(design, doc, { poweredBy, fonts })` (a whole
  A4 HTML document) and `designCssVars(design)` (the `--md-*` properties); the words from
  `shared/schemas/menu-design/menu-doc.ts` (`menuDocFromEvent`, `SAMPLE_MENU_DOC`); which design a menu wears from
  `shared/schemas/menu-design/menu-resolve.ts` (`resolveMenuDesign`; `BASE_DESIGN_ID` = `'base'`, the built-in plain look, plan 777); the font catalog (plan 774), the suggested fonts,
  textures, the four base designs and the one a new design starts from (`newDesign`, plan 775) from `shared/schemas/menu-design/menu-font-catalog.ts`,
  `shared/schemas/menu-design/menu-fonts.ts`, `shared/schemas/menu-design/menu-textures.ts`,
  `shared/schemas/menu-design/menu-base-templates.ts`. The stored shape is
  `shared/schemas/entities/menu-design.schema.ts`; the browser loads designs with
  `src/app/core/services/menu-design-data.service.ts`.
- Pieces: renderMenuDocument, designCssVars, menuDocFromEvent, SAMPLE_MENU_DOC, resolveMenuDesign, baseDesign, newDesign, MENU_FONTS, MENU_FONT_CATALOG, catalogFont, nearestCatalogFont, MENU_TEXTURES, MenuDesignDataService.
- When: a screen, an export or a server path shows a designed menu; never a second menu template or design fallback rule.
- Known copies: none.

### menu-font-catalog — every free Google font a menu design may use (plan 774)

- Status: stable — plan 774
- Use: `shared/schemas/menu-design/menu-font-catalog.ts` · `MENU_FONT_CATALOG` (the curated fonts first, marked
  `suggested`), `isCatalogFont`, `catalogFont`, `nearestCatalogFont`, `googleFontsHref`, `fontStackOf`. The list is a
  dated snapshot of Google Fonts' public metadata (families with the `hebrew` subset):
  `node scripts/menu-fonts-catalog.mjs` refreshes `shared/schemas/menu-design/google-hebrew-fonts.json` and its
  TypeScript copy `shared/schemas/menu-design/google-hebrew-fonts.generated.ts`; `--check` validates both.
- Pieces: MENU_FONT_CATALOG, isCatalogFont, catalogFont, nearestCatalogFont, googleFontsHref, menu-fonts-catalog.mjs.
- When: a design, a page or the AI names a menu font; a font name reaches an address or CSS only through the catalog.
- Known copies: none.

### menu-pdf — the server's one headless browser (plan 767)

- Status: pilot — plan 767; adopted for good only after the measurement on a free Render instance
- Use: `server/services/menu-pdf.js` · `renderPdf(html)` (A4, JavaScript off, loads only `data:`, Google Fonts and
  Cloudinary), `renderPdfMeasured(html)` (the same with time and memory), `screenshotUrl(url, { width })` (public https
  pages only) and `embedFonts(html)` (the two kept fonts of `server/assets/menu-fonts/`, fetched by
  `server/scripts/menu-fonts-fetch.js`). One browser at a time, closed after 60 s idle, three jobs may wait; failures are
  the coded errors of `server/services/menu-pdf/errors.js` (`PDF_BUSY`, `PDF_UNAVAILABLE`, …). The helpers in
  `server/services/menu-pdf/` are private to it. `GET /api/v1/menu-design/pdf-smoke` (`server/routes/menu-design.js`,
  platform admin) measures it.
- Pieces: renderPdf, renderPdfMeasured, screenshotUrl, embedFonts, isMenuPdfError, setBrowserLauncherForTests.
- When: a server path makes a PDF from HTML or takes a picture of a web page; never a second import of a browser driver.
- Known copies: none.

### menu-designer — every control that sets a menu's look (plan 765)

- Status: stable — plan 765
- Use: `src/app/shared/menu-designer/` · `app-menu-designer` (`[(design)]` a design draft, `sampleDoc`, `(uploading)`).
  It shows the sample menu, the AI box and one closed fine-tune section (plan 775: three fonts, the text, title and
  section colours, the veil, the logo and its size, the business name and the contact line), takes a ready background
  picture, and never saves: the host does. Frame, divider, layout and the other colours stay as the design holds them.
  The form to design mapping is `src/app/core/utils/menu-design-form.util.ts`; the fonts link is
  `src/app/core/utils/menu-fonts-link.util.ts`. Its AI tools are the family `menu-design-ai`.
  Plan 774: each of the three fonts is an `app-search-combobox` over the whole font catalog (suggestions first);
  `appMenuFontRow` (`src/app/shared/menu-designer/menu-font-row.directive.ts`) loads a row's font when the row comes
  on screen.
- Pieces: MenuDesignerComponent, MenuFontRowDirective, designFromForm, formFromDesign, menuFontsHref.
- When: a screen lets someone change how a menu looks; never a second look editor.
- Known copies: none.

### menu-design-ai — the AI proposes or changes a menu's look (plan 766)

- Status: stable — plan 766
- Use: `src/app/shared/menu-designer/ai-panel/` · `app-menu-design-ai-panel` (MenuDesignAiPanelComponent: the AI box,
  `(picked)`; the host's own buttons go inside it) and `app-menu-design-ai-refine` (MenuDesignAiRefineComponent: a
  change in words, `(refined)`, `(undo)`); both are part of `app-menu-designer`, which shows them with the `menu_design`
  module (the change box once there is a background picture) and holds the one step of undo. Calls:
  `src/app/core/services/menu-design-ai.service.ts`; server: `server/routes/ai/menu-design.js` with
  `server/utils/menu-design-ai.js`.
  The panel has two choices. Plan 773: a picture of the chef's own menu comes back without its text
  (`designFromMenuPicture`). Plan 775: a few words give up to two empty menu pictures to pick from (`designsFromWords`).
  The chosen picture is uploaded and made the background; `BACKGROUND_MAX_EDGE` and `pictureFile` are in
  `src/app/shared/menu-designer/menu-design-picture.ts`.
- Pieces: MenuDesignAiPanelComponent, MenuDesignAiRefineComponent, MenuDesignAiService, menuDesignAiErrorKey, menuDesignPrompt, cleanRefinedDesign, designFromMenuPicture, designsFromWords, pictureFile.
- When: the AI fills a menu design; it only fills the design schema, never HTML or CSS.
- Known copies: none.

### menu-preview — a designed menu shown safely on screen (plan 765)

- Status: stable — plan 765
- Use: `src/app/shared/menu-preview/` · `app-menu-preview` (`design`, `doc`, `poweredBy`): an `<iframe sandbox="">`
  whose `srcdoc` is `renderMenuDocument`, scaled from the A4 width to the host's width.
- Pieces: MenuPreviewComponent.
- When: a screen shows a whole designed menu; never another way to put the template's HTML on a page.
- Known copies: none.

### excel-export — one house style for every Excel sheet

- Status: stable — plan 471 moved every recipe and menu sheet onto it
- Use: `src/app/core/services/excel-workbook.util.ts` · `addStyledTableSheet(wb, { name, title, meta, header, rows, totalRow?, widths? })` (RTL, teal title band, grey meta line, grey header, bordered rows, bold total row, frozen rows 1–3, A4 portrait one page wide) and `uniqueSheetName` (Excel-safe, ≤ 31 characters, unique, " 2" / " 3" on a repeat); a form-style sheet uses `addRecipeInfoSheet`. Each export has a public `build…Workbook` builder in `src/app/core/services/recipe-export.service.ts` / `src/app/core/services/menu-export.service.ts` that a spec reads in memory; the `export…` method only awaits it and calls `downloadWorkbook`.
- Plan 893: `WasteExportService` (`src/app/core/services/waste-export.service.ts`) builds the waste report's preview payload and `buildReportWorkbook` the same way; its `costOf` is the one price of a waste entry, read by the waste page too.
- Pieces: addStyledTableSheet, uniqueSheetName, addRecipeInfoSheet, HOUSE_PAGE_SETUP, buildRecipeInfoWorkbook, buildShoppingListWorkbook, buildMenuInfoWorkbook, buildAllTogetherMenuWorkbook, buildReportWorkbook.
- When: any new Excel sheet. Sheet names, headers and fallbacks come from `dictionary.json` through `TranslationService`, never an English literal.
- Known copies: none (no other file in `src/app` calls `addWorksheet`, checked 2026-11-22).

### conversation-pipeline — `handleInbound`, `sendOut`, `templateMessage`, `findOrCreateConversation`, `channelFor` (plan 675)

- Status: stable — server only; the simulator is the first transport, WhatsApp joins in plan 683
- Use: every inbound message goes through `handleInbound` (`server/services/inbound.js`), every outbound message through `sendOut` (`server/services/outbound.js`); never call a transport's `send`. Template names and parameters live once in `shared/schemas/front-desk/message-templates.ts` (`templateMessage`). The live-conversation rule is `findOrCreateConversation` (`server/services/conversations.js`); only `server/services/channels/index.js` (`channelFor`) names a channel; a transport's optional `typing` is called only by `showTyping` (plan 754).
- Pieces: handleInbound, registerButton, setTurnHandler, sendOut, templateMessage, MESSAGE_TEMPLATES, findOrCreateConversation, loadConversation, closeConversation, channelFor, sim-channel, nextStep, waitFor, showTyping.
- Plan 754: showTyping in server/services/outbound.js and the optional typing member of a transport ask a channel for the typing sign (R-31).
- Plan 753: nextStep and waitFor in server/services/inbound.js decide what a guest message does next and hold the one wait before a turn (family assistant-run-lease).
- When: any code that receives or sends a guest message; a new transport is a new file in `server/services/channels/`.
- Known copies: none.

### demo-restaurant-seed — `seedDemoRestaurant`, `buildDemoRestaurant` (plan 674)

- Status: stable — a local-only script; never run against a shared database
- Use: `server/scripts/seed-demo-restaurant.js` (`seedDemoRestaurant(db, { write, now, passwordHash })`) fills a scratch database with one demo restaurant; its pure data builder is `buildDemoRestaurant({ now })` in `server/scripts/lib/demo-restaurant-data.js`, which places the 40 bookings with the shared table engine. `parseArgs` comes from `seed-demo-business.js`.
- Pieces: seedDemoRestaurant, buildDemoRestaurant, parseArgs.
- When: any demo or test data for a restaurant with table service; a new demo business is a sibling script, not a flag.
- Known copies: the password hash formula is written again here because `seed-demo-business.js` does not export it.

### setup-checklist-item — Checklist item `floor_plan` of the front desk setup checklist (plan 674)

- Status: stable
- Use: `checklistFor` in `server/services/front-desk-setup.js` adds `{ key: 'floor_plan', done }` after `request_kinds` when the business has `tables`; the card (`front-desk-checklist-card.component.ts`) maps a key to its link and the label is `frontdesk_setup_<key>` in `dictionary.json`.
- Pieces: Checklist item floor_plan, checklistFor, frontDeskSetup, FrontDeskChecklistCardComponent.
- When: any new front desk setup step.
- Known copies: none.

### scheduled-jobs — `runDue`, `startScheduler`, `stopScheduler`, moveBookingStatus in server/services/table-bookings.js, `registerBookingButtons` (plan 676)

- Status: stable — server only
- Use: timed work is one job file in `server/jobs/` run by `runDue` in `server/jobs/scheduler.js` (`startScheduler` / `stopScheduler`, one unref'd 60 s tick; each job claims its rows with a conditional update). A booking's status moves only through `moveBookingStatus` in `server/services/table-bookings.js`. The guest's Confirm and Cancel taps are `registerBookingButtons` in `server/services/booking-buttons.js`.
- Pieces: runDue, startScheduler, stopScheduler, remindOne, markOne, moveBookingStatus, registerBookingButtons.
- When: anything that must happen by itself at an hour or after a delay; a second timer or a second writer of a booking's status is never added.
- Known copies: none.

### simulator-page — the owner plays a test guest (plan 678)

- Status: stable — plan 678
- Use: `src/app/pages/frontdesk/simulator/` · `SimulatorPage` at `/frontdesk/simulator`: a banner that nothing leaves the app, the test guests, a phone-shaped chat (`app-chat-thread` as the guest), the window clock, the reminder / late-mark buttons and clear test data; plan 719 adds the assistant level line, the held-by-staff line with hand back, and the level-0 draft; the typing dots while the assistant works (plan 735).
- The "assistant is working" rule (plan 735): `typing_` in `SimulatorPage`, from the newest message, the status and the server clock.
- Pieces: SimulatorPage, SimulatorService.
- When: any test of the conversation channel from inside the app; a second simulator screen is never added.
- Known copies: none.

### inbox-assistant-help — `SuggestionBarComponent`, the "fix this answer" action under a message, `knowledge-correction-prompt.js` (plan 682)

- Status: stable
- Use: `src/app/pages/inbox/components/suggestion-bar/` (`app-suggestion-bar`: a drafted reply with send / edit / dismiss, or the ask button); the "fix this answer" action is `fixable` / `fixRequested` on `app-chat-thread` plus `app-fix-answer-dialog` (`app-modal-shell`); the server side is `POST /api/v1/ai/frontdesk/fix` with the prompt of `server/services/knowledge-correction-prompt.js` (`buildCorrectionBody`).
- Pieces: SuggestionBarComponent, FixAnswerDialogComponent, fixable, fixRequested, buildCorrectionBody.
- When: a member asks the assistant for a reply, or turns a wrong assistant answer into a draft knowledge item.
- Known copies: none.

### assistant-turn — `keyFor`, `fixedText`, `turnAnswerSchema`, `buildTurnBody`, `runTurn`, `applyGuardrails`, `askTurnModel` (plan 679)

- Status: stable — server only
- Use: the guest-facing assistant. The model key is resolved only by `keyFor` (`server/services/ai/provider-config.js`). A fixed Hebrew sentence leaves the server through `fixedText` / `reasonText` (`server/utils/fixed-text.js`), never written in code. The model's answer shape is `turnAnswerSchema` (`shared/schemas/front-desk/turn-answer.schema.ts`); its request is `buildTurnBody` (`server/services/frontdesk-prompt.js`). The turn is `runTurn` (`server/services/frontdesk-turn.js`); every block lives in `applyGuardrails` (`server/services/frontdesk-guardrails.js`); the one model call is `askTurnModel` in `server/routes/ai/frontdesk.js`. plan 751: between the model's answer and the rules, `runTurn` calls `fillWhen` (`server/services/frontdesk-when.js`, with `currentGuestText`; family date-words). plan 753: `unansweredTail`, the UNANSWERED block. plan 755: the facts are picked by `pickFacts`.
- Plan 755: publicFacts in server/services/knowledge.js takes the guest's current question and returns what was sent and what was left out (family fact-pick).
- Plan 753: unansweredTail and the UNANSWERED data block in server/services/frontdesk-prompt.js name the guest messages one reply must answer.
- Pieces: keyFor, fixedText, reasonText, turnAnswerSchema, TURN_SYSTEM_PROMPT, buildTurnBody, unansweredTail, runTurn, decide, applyGuardrails, askTurnModel.
- When: any assistant reply, draft or block; a second model call for the assistant or a second place for a block is never added.
- Known copies: none.

### assistant-table-dialogue — `handleTableIntent`, the OK/ALT/OTHER/BK handlers, `changeWhen`, `cancelByGuest` (plan 680)

- Status: stable — server only
- Use: the guest's table wish by chat (book, change, cancel). `runTurn` calls `handleTableIntent` (`server/services/frontdesk-tables.js`) when the business has `tables`; the offer comes only from the engine (`assign`), the confirm goes through the booking service; taps are no-model handlers registered with `registerButton` (OK, ALT, OTHER, BK). A guest's move or cancel calls `changeWhen` / `cancelByGuest` (`server/services/table-bookings.js`), the same bodies the member route uses.
- Pieces: handleTableIntent, tablesFor, offer, confirm, changeWhen, cancelByGuest (server/services/table-bookings.js).
- When: any table wish in the assistant; a second booking path or a table time written by the model is never added.
- Known copies: none.

### assistant-eval — `loadDialogues`, `runDialogue`, `scoreDialogue` (plan 681)

- Status: stable — server only
- Use: the assistant's eval set. The 30 Hebrew dialogues are data files in `server/eval/frontdesk/dialogues/`, checked by `evalDialogueSchema` (`server/eval/frontdesk/dialogue-schema.js`); the restaurant room is `room14For` (`server/eval/frontdesk/room14.js`). `server/scripts/ai-eval-frontdesk.js` loads them (`loadDialogues`), plays each through `handleInbound` on the `sim` channel with a test business (`runDialogue`) and scores it from the stored rows (`scoreDialogue`) — scripted in the test suite, the real model chain only by hand.
- Pieces: loadDialogues, runDialogue, scoreDialogue, evalDialogueSchema, room14For.
- When: any new test dialogue or eval of the assistant; a second dialogue runner or an eval dependency is never added.
- Known copies: none.

### assistant-guardrails — `preCheck`, `applyGuardrails`, `GUARD_WORDS` (plan 689)

- Status: stable — server only
- Use: every rule that stops a guest conversation or a reply lives in `server/services/frontdesk-guardrails.js`: `preCheck` runs before the model call (removal request, keywords, active hours, turn count), `applyGuardrails` judges the reply. The word lists are data in `server/constants/frontdesk-guard-words.js` (`GUARD_WORDS`). The time check of applyGuardrails — plan 751: a time in a reply is checked against every fact line (R-25).
- Pieces: preCheck, applyGuardrails, GUARD_WORDS.
- Plan 755: norm moved unchanged to server/utils/text-norm.js; the guardrails import it and keep no copy.
- Plan 753: The follow_up_limit stop in preCheck ends a chain of follow-up runs after FOLLOW_UP_MAX.
- When: any new block, handoff trigger or word list for the assistant; a second place for a block is never added.
- Known copies: none.

### date-words — `dateFromWords(text, now)`, `clockTimeOf(value)` in `shared/schemas/front-desk/date-words.ts`, `fillWhen` in `server/services/frontdesk-when.js` (plan 751)

- Status: stable — server only
- Use: `dateFromWords` turns a person's date words (Hebrew, English, day/month) into one `YYYY-MM-DD` in Asia/Jerusalem, or `null`; `clockTimeOf` gives a clock time as `HH:mm`, or `null`; `fillWhen` fills the date the model left out of a turn answer, reading `currentGuestText` (R-24).
- Pieces: dateFromWords, clockTimeOf, fillWhen, currentGuestText.
- Plan 755: currentGuestText takes an optional windowMs, so the fact picker reads the same guest messages whatever their age.
- When: any code that needs a date or a clock time out of a person's words — call it, never a second word table.
- Known copies: none.

### gemini-fallback — `callAi({ fallback, deadlineMs })`, `failureReason(kind, status)` in `server/services/frontdesk-turn.js`, `server/test/gemini-fallback.test.js` (plan 701)

- Status: stable — server only
- Use: an unattended caller (the front desk) passes `fallback: true` (and `deadlineMs`) to `callAi` in `server/services/ai/ai-client.js`: on overload the same request tries the next free catalog model. `failureReason(kind, status)` in `server/services/frontdesk-turn.js` maps a failure to `busy`, `timeout`, `quota` or `other`; a failed guest turn stores it as `assistantFailed` on the conversation.
- Pieces: callAi({ fallback, deadlineMs }), failureReason(kind, status) in server/services/frontdesk-turn.js, assistantFailed, gemini-fallback.test.js; plan 730: `isGone(result)` and the `goneUntil` map in `server/services/ai/ai-client.js` (a retired model is skipped), with the new cases in `server/test/gemini-fallback.test.js`; plan 754: `callAi({ firstLimitMs, onCall })`, `slowTarget`, `FIRST_MODEL_LIMIT_MS` in `server/routes/ai/frontdesk.js`.
- Plan 754: The options firstLimitMs and onCall of callAi, with slowTarget in server/services/ai/ai-client.js and FIRST_MODEL_LIMIT_MS in server/routes/ai/frontdesk.js cut a slow first model and report every call (R-30).
- When: any new unattended model call or failure reason; a second model-switching loop is never added; a new time limit for a model is an option of `callAi`, never a timer around it.
- Known copies: none.

### assistant-failure — `assistantFailureKey(reason)`, `showAssistantFailure(conversation)`, the Reason lines of the suggestion bar, the small map before a time is chosen (plan 702)

- Status: stable — plan 702
- Use: `src/app/core/utils/assistant-failure.util.ts` — `assistantFailureKey(reason)` and `showAssistantFailure(conversation)`; the reason line of the inbox suggestion bar (input `failKey`); the small map before a time is chosen is the same `app-floor-map` in `src/app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.html`.
- When: a page tells the host why a suggestion failed or why a chat was handed over (inbox, simulator).
- Known copies: none.

### style-guard — `styleFindings(files, { root, allow })` in `scripts/lib/style-guard.mjs` (plan 703)

- Status: stable
- Use: `scripts/lib/style-guard.mjs` · `styleFindings` returns `[{ file, line, rule, text }]` for `.scss` (colour, font-size, font-weight, radius, shadow, space-scale, physical, engine-in-component) and `.html` (hand-drawn-dialog, local-empty, local-loading, bare-input); an `allow` entry `{ rule, file, line?, why }` removes a finding and needs a `why`.
- When: a style plan's `[auto]` check that its files use the shared pieces and tokens (`scripts/test/style-703.test.mjs` is the pattern).
- Known copies: none.

### style-run-guard — the run-wide style regression test (plan 718)

- Status: stable
- Use: `scripts/test/style-718.test.mjs` runs `styleFindings` over every file plans 704–717 converged (each of their tests exports `FILES` and `ALLOW`) and checks the reuse-lint rules `page-local-empty-state`, `own-dialog-role` and `page-local-width`.
- When: a later plan converges more pages — export `FILES` and `ALLOW` from its style test and add it to the list in that file.
- Known copies: none.

### guest-turn-back-to-bot — backToBot(db, conversation, { now, log }) in server/services/inbound.js (plan 719)

- Status: stable
- Use: `server/services/inbound.js` · `backToBot` is a private step of `handleInbound`; it hands a held or stale chat back to the assistant when the guest writes.
- When: a rule for returning a conversation to the assistant — add it there, never a second handler.
- Known copies: none.

### guest-turn-answer-waiting — answerWaiting(db, conversation, { log }) exported from server/services/inbound.js (plan 719)

- Status: stable
- Use: `server/services/inbound.js` · `answerWaiting` runs the turn for the newest guest message; the release route and `handleInbound` both use it.
- When: anything that must start a guest turn outside a new inbound message.
- Known copies: none.

### simulator-level-held-draft — the simulator's level line, held line and draft block (plan 719)

- Status: stable
- Use: `src/app/pages/frontdesk/simulator/simulator.page.html` and `.scss` · `.sim-level`, `.sim-held` beside `ai-failed-note` (the draft block was removed by plan 733).
- When: another note about the assistant's state in the simulator — extend these blocks.
- Known copies: none.

### test-turn-profile — turnProfile(profile, conversation) in server/services/frontdesk-tables.js (plan 733)

- Status: stable
- Use: `server/services/frontdesk-tables.js` · `turnProfile` answers a test conversation (the simulator) as level 1 whatever the business's level (R-23); `runTurnInner` in `frontdesk-turn.js` wraps the profile once with it, `onTap` checks it.
- When: any code that decides by the assistant level for a conversation — read the level through it, never a second test-conversation rule.
- Known copies: none.

### guest-holding-message — The holding message: holdGuest in server/services/frontdesk-turn.js (plan 733)

- Status: stable
- Use: `server/services/frontdesk-turn.js` · `holdGuest` sends the business's handoff text, else `fd_ai_holding_default`, through `sendOut` (author `server`) after a technical failure, once until the guest writes again (R-22).
- When: another failure path of the guest turn that should tell the guest someone will answer — call it, never a second sender.
- Known copies: none.

### owner-assistant-level — PUT /api/v1/business/front-desk/assistant-level in server/routes/business.js (plan 734)

- Status: stable
- Use: `server/routes/business.js` · the owner switches `assistant.level` between 0 and 1; refused for staff (`editFrontDesk`), a reserved level 2 and a draft or suspended front desk; each switch is a `levelHistory` row. Client: `FrontDeskProfileDataService.setAssistantLevel`.
- When: another one-field owner write on the front desk profile — add a sibling route beside it, not a generic data PUT.
- Known copies: none.

### chat-typing-dots — the moving dots of a "writing…" bubble (plan 735)

- Status: stable — plan 735
- Use: `src/app/shared/chat-thread/chat-thread.component.scss` · the moving dots are three `.ct-dot` inside `.ct-typing`, one keyframe `ct-typing-bounce`; hidden under `prefers-reduced-motion`, where `.ct-typing-text` shows. Not `app-loader` (a page / section spinner).
- Classes: `.ct-dot`, `.ct-typing`, `.ct-typing-text`.
- When: only the chat thread's own typing row; one user, so no `.c-*` class.
- Known copies: none.

### assistant-runs — the step-by-step record of an assistant run and its page (plan 752)

- Status: stable — plan 752
- Use: the recorder `server/services/frontdesk-runs.js` (`startRun` → `time`, `timeSync`, `step`, `set`, `end`, `discard`, `finish`; `NO_RUN`; the reads `listRuns`, `loadRun`, `markAdminView`), written by `runTurn` (`server/services/frontdesk-turn.js`); the route `server/routes/assistant-runs.js` at `/api/v1/assistant-runs`; the shape `assistantRunSchema` (`shared/schemas/entities/assistant-run.schema.ts`). Browser: `AssistantRunDataService`, `AssistantPage` (`src/app/pages/frontdesk/assistant/`), `app-run-detail` (`run-detail.component.ts`), `assistant-run-view.util.ts` (`verdictOf`, `stepRows`, `STEP_FIELDS`, `outcomeTone`). plan 753: outcomes `dropped` and `superseded`, the follow-up link. plan 754: the field kind `tries`, `tryResultKey`. plan 755: the facts step records what was left out. plan 756: the tabs `app-flow-map` (`flow-map.component.ts`, `FLOW_STEPS`) and `app-assistant-settings-table` (`settings-table.component.ts`, `SETTING_ROWS`, `settingValue`, `changeBlock`), fed by the read `assistantSetup` (`server/services/assistant-setup.js`); the partial `_asr-step.scss` is the one look of the step row.
- Plan 756: FlowMapComponent (`flow-map.component.ts`), SettingsTableComponent (`settings-table.component.ts`), FLOW_STEPS (`assistant-flow.data.ts`), SETTING_ROWS (`assistant-settings.data.ts`), settingValue, changeBlock, assistantSetup.
- Plan 756: the step row's classes (`.asr-steps`, `.asr-step`, `.asr-step-panel`, `.asr-fields`, `.asr-field`) live in `_asr-step.scss`; the tabs' own layout classes are `.asr-flow__top` and `.asr-set__table` with their siblings, page-local.
- Plan 755: three rows of STEP_FIELDS in assistant-run-view.util.ts show how many facts were left out, their titles and how they were picked.
- Pieces: startRun, NO_RUN, listRuns, loadRun, markAdminView, assistantRunSchema, AssistantRunDataService, AssistantPage, RunDetailComponent, verdictOf, stepRows, STEP_FIELDS, outcomeTone, tryResultKey.
- Plan 1029: a handover the AI asked for reads `asr_verdict_ai_handover` with the sentence of its kind; isInfoMissing in assistant-run-view.util.ts says when the page links to the business information.
- Plan 754: tryResultKey and the field kind tries in assistant-run-view.util.ts show each AI try with its time.
- Plan 760: the platform admin changes an engine number in its row of `app-assistant-settings-table` (family assistant-engine-settings).
- Classes: page-local `.asr-*` only. The step row that opens and closes is a `button.asr-step` with `aria-expanded` and `aria-controls` over `.asr-step-panel`.
- When: any new fact about a run is a field of an existing step, registered in `STEP_FIELDS`; a second recorder, a second runs list or a log line with run content is never added. Plan 756: a new step is added to `RUN_STEP_KEYS` AND `FLOW_STEPS` (a test keeps them equal); a new setting that shapes the assistant is one more row of `SETTING_ROWS`; a number of the engine is shown only through the setup read, never typed into a text.
- Known copies: none.

### assistant-engine-settings — engineSettings, saveEngineSetting, ENGINE_RULES in server/services/assistant-engine-settings.js (plan 760)

- Status: stable — plan 760
- Origin: New registry family assistant-engine-settings in docs/brain/component-families.md (plan 760).
- Use: `server/services/assistant-engine-settings.js` · `ENGINE_RULES` is the one table of the assistant's engine numbers with each default, min, max and unit; `engineSettings(db)` gives the numbers in force (saved values over the defaults, cached for a few seconds, dropped on save); `engineRanges` the allowed ranges; `saveEngineSetting` the admin's save with one history entry. The save route is `PUT /api/v1/assistant-runs/engine-settings`, platform admin only; the body is `engineSettingSaveSchema` (`shared/schemas/front-desk/engine-settings.schema.ts`). Browser (`src/app/pages/frontdesk/assistant/`): `AssistantEngineService.save`, `assistant-engine.util.ts` (`toShown`, `fromShown`, `shownRange`, `engineUnitKey`).
- Pieces: ENGINE_RULES, ENGINE_DEFAULTS, engineSettings, engineRanges, saveEngineSetting, engineSettingSaveSchema, ENGINE_FIELDS, AssistantEngineService, toShown, fromShown, shownRange, engineUnitKey.
- Classes: page-local, the open number box of the settings table: `.asr-set__editor`, `.asr-set__input`, `.asr-set__range`, `.asr-set__save`.
- When: a new number of the assistant's engine is a row of `ENGINE_RULES`, a field of `ENGINE_FIELDS` and a row of `SETTING_ROWS`; code that works with it reads it from `engineSettings(db)` — never a new constant, a second settings document or an environment variable for it.
- Known copies: none.

### assistant-run-lease — takeLease, noteWaiting, leaseCheck, endLease, clearLease in server/services/frontdesk-lease.js, nextStep in server/services/inbound.js (plan 753)

- Status: stable — server only
- Origin: New registry family assistant-run-lease in docs/brain/component-families.md (plan 753).
- Use: `server/services/frontdesk-lease.js` · `takeLease` gives one run the conversation (or `null`); `noteWaiting` notes a guest message on a live lease; `leaseCheck` says whether the run may still send and write, and how many noted messages it did not read; `endLease` gives the lease back or keeps it for a follow-up; `clearLease` removes it when a person steps in; `leaseLive` says whether one holds now. `server/services/inbound.js` · `nextStep` decides what a guest message does next: start a run, wait, or leave it to the running run. plan 754: the wait is quiet-based (R-29).
- Pieces: takeLease, noteWaiting, leaseCheck, endLease, clearLease, leaseLive, nextStep, QUIET_MS, MAX_WAIT_MS, burstAtOf, burstStart.
- Plan 754: QUIET_MS, MAX_WAIT_MS, burstAtOf, burstStart and the changed rule of nextStep in server/services/inbound.js time the quiet wait before a run (R-29).
- When: anything that must not run twice for one conversation, or must stop when a person steps in, goes through these; the timing of a guest message is changed in `nextStep` only; a second lock, an in-memory map of running turns or a second wait is never added.
- Known copies: none.

### fact-pick — pickFacts, scoreItem, factTokens, factQueryOf in server/services/fact-pick.js, norm in server/utils/text-norm.js, publicFacts in server/services/knowledge.js (plan 755)

- Status: stable — server only
- Origin: New registry family fact-pick in docs/brain/component-families.md (plan 755).
- Use: `server/utils/text-norm.js` · `norm` lower-cases a text and removes the Hebrew vowel points. `server/services/fact-pick.js` · `factTokens` gives the words of a text that can tell items apart; `formsOf` a word with and without its Hebrew prefix letters; `tokenMatch` how alike two words are; `scoreItem` how well a knowledge item fits the asked words; `pickFacts` builds the facts block inside the budget and says what was left out; `factQueryOf` reads what the guest is asking now from the history. `server/services/knowledge.js` · `publicFacts` loads the business's facts and picks them (R-32).
- Pieces: norm, factTokens, formsOf, tokenMatch, scoreItem, pickFacts, factQueryOf, publicFacts.
- When: any text that goes to the assistant as a fact comes from `publicFacts`; any ranking of Hebrew text by shared words on the server starts from `factTokens` — a second stop-word list or a second cut of the facts is never added.
- Known copies: `tokenize` in `server/services/ai-recipe-helpers.js` (plan 370, recipe examples); the vowel-point strip inside `shared/schemas/front-desk/date-words.ts` (plan 751 — shared code cannot import a server util); `normalizeHebrew` in `src/app/core/utils/recipe-match.util.ts` (browser).
### platform-admin-script — the one-off script that sets `isPlatformAdmin` (plan 737)

- Status: stable — plan 737
- Use: `server/scripts/set-platform-admin.js` — an operator script beside `set-front-desk-status.js`: `--target` required, Atlas only with `--confirm-host`, dry run by default and `--write` to apply; it changes one `users` document by `_id` and `--off` undoes it.
- Pieces: set-platform-admin.js, parseArgs, planChange, applyChange.
- When: the Human sets or clears the platform admin on a live database (runbook in `docs/security-go-live.md`); never a build step, never a route.
- Known copies: none.

### legacy-password-hash-count — the one-off script that counts old-format password hashes (plan 788)

- Status: stable — plan 788
- Use: `server/scripts/count-legacy-password-hashes.js` — a read-only operator script beside `set-platform-admin.js`: `--target` required, Atlas only with `--confirm-host`; it counts `users` still on the old password format and changes nothing.
- Pieces: count-legacy-password-hashes.js.
- When: the Human checks whether the legacy format can be rejected (runbook in `docs/security-go-live.md`); never a build step, never a route.
- Known copies: none.

### backup-crypto — encrypt and decrypt a backup file (plan 793)

- Status: stable — plan 793
- Use: `server/scripts/lib/backup-crypto.js` — gzip plus AES-256-GCM with a scrypt key, on `node:crypto` and `node:zlib` only.
- Pieces: backup-crypto.js.
- When: a script writes or reads an encrypted database backup file; never client-side hashing (`auth-crypto.ts` is a different job).
- Known copies: none.

### business-slice — pick one business's rows out of loaded backup data (plan 793)

- Status: stable — plan 793
- Use: `server/scripts/lib/business-slice.js` — a filter over rows already read from a backup file (not an Express request filter like `business-scope.js`).
- Pieces: business-slice.js.
- When: a restore needs only one business's rows.
- Known copies: none.

### business-restore-script — restore one business from a backup (plan 793)

- Status: stable — plan 793
- Use: `server/scripts/db-restore-business.js` — an operator script: restores one business's rows into a target database (can top up an existing one), built on `server/utils/db-target.js`; `db-restore.js` stays the whole-collection restore into an empty scratch database.
- Pieces: db-restore-business.js.
- When: the Human restores one business after data loss; never a build step, never a route.
- Known copies: none.

### backup-retention — choose which backup generations to keep (plan 793)

- Status: stable — plan 793
- Use: `server/scripts/lib/backup-retention.js` — a pure function that picks which release tags to prune (the 14 + 8 rule), tested without GitHub.
- Pieces: backup-retention.js.
- When: the backup workflow prunes old backup generations.
- Known copies: none.

### business-exit — export and fully erase one business (plan 800)

- Status: stable — plan 800
- Use: operator scripts `server/scripts/export-business.js` and `server/scripts/erase-business.js`, both reading `server/scripts/lib/business-data.js` (`BUSINESS_COLLECTIONS`, `businessFilter`, `userKeyedFilter`, `stripSecrets`, `toCsv`, `confirmationMatches`, `resolveOutRoot`); files go through `getFileStore()` in `server/services/file-store.js`.
- Pieces: business-data.js, export-business.js, erase-business.js.
- When: a pilot business leaves and asks for its data (terms 12.2) or for erasure (terms 12.3). Run by the platform admin from a terminal; dry run first.
- Known copies: none.

### server-monitor — one machine-token count for the uptime workflow (plan 794)

- Status: stable — plan 794
- Use: `server/routes/monitor.js` — `GET /api/v1/monitor/errors?minutes=` behind `X-Monitor-Token` (`MONITOR_TOKEN`, 32+ characters, else 404); returns only `{ windowMinutes, errors }`.
- Pieces: monitor.js.
- When: an operator-only number for a scheduled job (`.github/workflows/uptime.yml`); never user data.
- Known copies: none.

### mm-user-card — one card per user in a width-following grid (plan 818)

- Status: stable — plan 818
- Use: `src/app/pages/metadata-manager/components/user-management/` — `.mm-users-grid` (auto-fill columns) of `.c-glass-card.mm-user-card`, each with blocks `.mm-user-who`, `.mm-user-line`, `.mm-user-ai`, `.mm-user-ai-row`, `.mm-user-actions`.
- Pieces: user-management.component.html, user-management.component.scss.
- When: an admin list where each item holds several details and controls and must read as one card.
- Known copies: none.

### recipe-cycle — refuse a sub-recipe that leads back to the recipe being edited (plan 837)

- Status: stable — plan 837
- Use: `src/app/core/utils/recipe-cycle.util.ts` — `findRecipeCycle(rootId, candidate, recipesById)` returns the name chain or null.
- Pieces: recipe-cycle.util.ts, recipe-ingredients-table.component.ts, recipe-builder.page.ts.
- When: any place that lets a recipe be put inside another recipe.
- Known copies: none (the event engine's cycle detection works on an event plan, not a recipe).

### rb-allergens — the rolled-up allergen line under the ingredients (plan 837)

- Status: stable — plan 837
- Use: `src/app/pages/recipe-builder/recipe-builder.page.html` — `.rb-allergens` (flex row) with `.rb-allergens-label` and one `c-chip--allergen` chip per allergen.
- Pieces: recipe-builder.page.html, recipe-builder.page.scss, recipe-builder.page.ts.
- When: showing the allergens of the whole open recipe, sub-recipes included.
- Known copies: none.

### event-dietary-panel — the guests' dietary needs card of an event

- Status: stable — plan 838
- Use: `app-event-dietary-panel` (`src/app/pages/menu-intelligence/components/event-dietary-panel/`) with the helpers in `src/app/core/utils/event-dietary.util.ts`; local classes (component scss only, no `.c-*` class): `.event-dietary-panel`, `.dietary`, `.dietary-title`, `.dietary-readonly`, `.dietary-hint`, `.dietary-saving`, `.dietary-warning`, `.dietary-error`, `.dietary-rows`, `.dietary-row`, `.dietary-chip`, `.is-allergy`, `.dietary-name`, `.dietary-note`, `.dietary-remove`, `.dietary-add`, `.dietary-kind`, `.dietary-allergen`, `.dietary-guests`, `.dietary-other`, `.dietary-note-input`, `.dietary-summary`, `.dietary-actions`.
- When: an event's dietary needs are shown or edited — never a second card.

### event-payments-panel — the payments and open balance of an event (plan 835)

- Status: stable — plan 835
- Use: `EventPaymentsPanelComponent` (`app-event-payments-panel`, `src/app/pages/menu-intelligence/components/event-payments-panel/`) opened from the stage bar's "תשלומים" link; the maths is `eventBalance` / `receivedNet` in `src/app/core/engine/event-payments.ts`.
- When: an event's payment rows or its balance are shown or edited — never a second panel or a second sum.
- Known copies: none.

### price-history — the price changes of one product (plan 856)

- Status: stable — plan 856
- Use: server `server/routes/price-history.js` (`GET /api/v1/price-history?productId=`, `editMoney` on products, newest first, 200 rows); browser `PriceHistoryService.getRows` and the screen `app-price-history` at `/inventory/price-history/:id` (direct links). Plan 904: `app-price-history` also takes `productId` (wins over the route `:id`) and `embedded` (no page header or back link, the product name as a line); the history button in `app-supplier-prices` opens it that way in `app-modal-shell` (`topLayer`, the form card is a containing block) over the product form, as `import-preview-embedded` does for the import.
- Pieces: server/routes/price-history.js, src/app/pages/inventory/components/price-history/, src/app/pages/inventory/components/product-form/supplier-prices/.
- When: any screen or report that shows how a product's price moved; read the `priceHistory` rows through this route, never a second query of the collection from the browser.
- Known copies: none (`server/routes/diag.js` reads the same collection for volatility, a different question).

### event-quote — the client price quote of an event (plan 829)

- Status: stable — plan 829
- Use: server `server/services/event-quote.js` (`buildQuote`, `renderQuoteHtml`, `quoteEmail`) and `server/routes/event-quotes.js` (`ownerRouter` at `/api/v1/events/:id/quotes`, `pageRouter` at `/q`); browser `EventQuoteService` and `app-event-quote-panel` on the event page.
- Pieces: shared/schemas/entities/event-quote.schema.ts, server/services/event-quote.js, server/routes/event-quotes.js, src/app/core/services/event-quote.service.ts, src/app/pages/menu-intelligence/components/event-quote-panel/.
- When: anything a client receives that shows an event's price (a quote, a later invoice or approval page) — build on the numbered immutable snapshot and its token page; never copy a cost field into it.
- Known copies: none.

### quote-link-guard — a slot forwards `/q/<token>` to the server page

- Status: stable (plan 875)
- Use: `quoteLinkGuard` in `src/app/core/guards/quote-link.guard.ts` on the route `q/:token` in `src/app/app.routes.ts`; where the app answers `/q/...` (a local slot) it sends the browser to `environment.apiUrl` + `/q/<token>` and never opens the route.
- Pieces: quoteLinkGuard (a functional CanActivateFn for the route q/:token), createQuoteLinkGuard (src/app/core/guards/quote-link.guard.ts).
- When: a link in an email or the UI opens a server-rendered page (`/q/...`) that the Angular dev server does not serve.
### goods-receiving — what arrived against a purchase order (plan 846)

- Status: stable — plan 846
- Use: server `server/routes/receiving.js` at `/api/v1/receiving`; browser `ReceivingPage` (`/receiving/:orderId`) and `ReceivingService`; the outcome rule `deriveLineOutcome` and `remainingByLine` are plain functions shared by both.
- Pieces: shared/schemas/entities/goods-receipt.schema.ts, shared/schemas/receiving/receiving-input.schema.ts, server/routes/receiving.js, src/app/pages/receiving/.
- When: anything that records or reads a delivery against an order (stock ledger, invoice matching) — read the `goodsReceipts` collection and its stored `baseQuantity`; never recompute outcomes in a second place.
- Known copies: none.

### file-import — customer data from a CSV or Excel file (plan 849)

- Status: stable — plan 849
- Use: browser `FileImportComponent` (`/inventory/import-file`, `src/app/pages/inventory/components/file-import/`) with the pure reader in `src/app/core/utils/import-file.util.ts` (`readImportFile`, `guessColumns`, `cleanProductRows`, `priceListCsv`, `suppliersCsv`, `templateCsv`) and `CustomerImportService`; server `server/routes/customer-import.js` at `/api/v1/customer-import/{suppliers,clients}`. Products still save through `ProductImportService.apply`.
- Pieces: server/routes/customer-import.js, src/app/core/utils/import-file.util.ts, src/app/pages/inventory/services/customer-import.service.ts, src/app/pages/inventory/components/file-import/.
- When: any bulk entry of a customer's own spreadsheet (a later recipes-from-a-sheet import) — read the file with `readImportFile` and guess columns with `guessColumns`; never write a second CSV reader.
- Known copies: none.

### sales-import — daily dish sales from a POS file (plan 864)

- Status: stable — plan 864
- Use: browser `SalesImportComponent` (`/restaurant-menu/sales/import`, `src/app/pages/restaurant-menu/dish-sales/import/`) with the pure functions in `src/app/core/utils/sales-import.util.ts` (`guessSalesColumns`, `parseSalesDate`, `parseSalesNumber`, `buildSalesLines`, `applyLinks`, `buildDays`, `splitIntoBatches`) and `DishSalesDayService`; server `server/routes/sales-days.js` at `/api/v1/sales-days` (`/import`, `/`, `/month-totals`).
- Pieces: shared/schemas/entities/dish-sales-day.schema.ts, server/routes/sales-days.js, src/app/core/utils/sales-import.util.ts, src/app/pages/restaurant-menu/dish-sales/dish-sales-day.service.ts, src/app/pages/restaurant-menu/dish-sales/import/.
- When: anything that reads or writes sales per day (theoretical stock, menu engineering, month close) — read the `dishSalesDays` collection; the file is read with `readImportFile` of plan 849, never a second reader.
### pilot-demo-builder — the pilot demo builder (plan 876)

- Status: stable — plan 876
- Use: `server/scripts/lib/demo-pilot-data.js` · `buildPilotDemo` (fixed string ids `<prefix>pilot_*`, every date relative to `now`), called by both `server/scripts/seed-pilot-demo.js` and the QA seed through `server/scripts/lib/demo-qa-extras.js`; it follows `server/scripts/lib/demo-data.js`.
- When: a pilot card needs real-looking data (invoices, months, sales, orders, par levels) — add it to this builder, never a second one.
- Known copies: none.

### demo-password-hash — Demo user password hash (plan 876)

- Status: stable — plan 876
- Use: `server/scripts/seed-demo-business.js` · `hashPassword()` (same format as `derivePasswordHash`); `server/scripts/seed-pilot-demo.js` reads the password from `DEMO_PILOT_OWNER_PASSWORD` / `DEMO_PILOT_STAFF_PASSWORD`, never prints it.
- When: a seed creates a user who must sign in — reuse this hash, never write another.
- Known copies: none.
- Plan 847: `supplier-schedule.util.ts` (`planSchedule`, `checkMinimum`, `earliestDeadline`, `weekdayOf`) in `src/app/core/utils/`, pure next-delivery / order-by / minimum-order rules over a supplier's terms; read by the supplier-orders sheet.

### stock-offset — counted stock taken off a purchase list (plan 854)

- Status: stable — plan 854
- Use: one event's orders with the stock off are `buildOrdersAfterStock(plan, products, suppliers, t, stock)` (sheet, planning snapshot), a unit's are `mergePurchases`: both set the supplier nobody chose for what is left to buy. A list that names a supplier but keeps whole amounts (shopping trip, prep sheets by supplier) reads its plan through `plansAfterStock`. Inside them: `applyStockOffset(cards, onHand, ignoredProductIds, now, taken, products)`, `stockTakenByOthers`, `nothingToOrder(card)` and `STOCK_STALE_DAYS` in `src/app/core/utils/stock-offset.util.ts`; pure. Callers: the supplier orders sheet (`SupplierOrdersComponent`, rows from `StockCountService.loadOnHand()`); the merged purchase list (plan 850) must make the same one call.
- Pieces: src/app/core/utils/stock-offset.util.ts.
- When: anything that shows or sends what to buy and should respect the last count — call it on the cards; never subtract stock in a second place.
- Known copies: none.
- Styles (plan 854): the supplier orders sheet's `.so-line--covered` (dims a covered line's `.so-line-name` and quantity) and `.so-stock-line` (the numbers line) are component-local in `supplier-orders.component.scss`.

### stock-variance — expected stock between two counts (plan 867)

- Status: stable — plan 867
- Use: `computeStockVariance(input)` and `periodDays(openingAt, closingAt)` in `src/app/core/utils/stock-variance.util.ts`; pure. Sales times recipe goes through `computeEventPlan`. Caller: `StockVarianceComponent` (`/inventory/variance`).
- Pieces: src/app/core/utils/stock-variance.util.ts.
- When: anything that needs what the shelves should hold between two counts, or theoretical food usage from sales — call it; never a second usage calculation.
- Known copies: none.

### stock-variance-page — the count-against-count report page (plan 867)

- Status: stable — plan 867
- Use: `stock-variance.component` in `src/app/pages/inventory/components/stock-variance/` on `app-list-shell` with the falling columns, `app-custom-select`, `app-empty-state`, `app-loader`, `[appTooltip]` and `c-chip`.
- Pieces: src/app/pages/inventory/components/stock-variance/stock-variance.component.ts.
- When: a read-only report that compares two stock counts.
- Known copies: none.
- Styles (plan 867): `.stock-variance__pickers`, `.stock-variance__order`, `.stock-variance__block`, `.stock-variance__state`, `.stock-variance__row`, `.stock-variance__warning`, `.stock-variance__loss` and `.stock-variance__surplus` are component-local: they only place the page's parts and colour a difference.

### screen-breakpoints — The five-step breakpoint names (plan 874)

- Status: stable — plan 874
- Use: The five-step breakpoint names: `$break-phone-small-max`, `$break-phone-max`, `$break-tablet-min` / `$break-tablet-max`, `$break-desktop-min` / `$break-desktop-max`, `$break-large-min` in `@media`; `PHONE_SMALL_QUERY`, `PHONE_QUERY`, `TABLET_QUERY`, `TABLET_DOWN_QUERY`, `DESKTOP_QUERY`, `LARGE_QUERY` in code. The content column caps are `--page-max-tablet` and `--page-max-large` (on `.app-content`), the tablet popup cap `--popup-max-tablet`.
- Pieces: src/app/core/utils/breakpoints.ts, src/app/core/styles/_breakpoints.scss.
- When: any rule or code that changes with the screen width — use these names; never a typed width and never a second set.
- Known copies: the same Sass names at the top of `src/styles.scss`, held equal by `scripts/test/breakpoints-no-literals.test.mjs`.

### assistant-panel — `AssistantPanelService` (plan 1058)

- Status: stable — plan 1058
- Use: `src/app/core/services/assistant-panel.service.ts` · `AssistantPanelService` (`isOpen_`, `canShow_`, `isPhone_`, `open(from)`, `close()`, `toggle(from)`, `openedByPress()`): whether the assistant's side panel is open. It writes `--assistant-w` on the root (26rem only while open from 1440px); the app frame, tabs, banner and price bar read it.
- When: anything that opens the assistant or must move aside for it; never a second open flag.
- Known copies: none.

### operator-assistant — `createApiCaller`, `runTool`, `buildOperatorBody`, `runOperatorTurn` (plan 1006)

- Status: stable — the browser side is the widget of plan 1009
- Use: the signed-in member's assistant, `POST /api/v1/ai/operator/turn`. It reads the business's data only through the server's own API with the caller's token (`server/services/operator-api.js`, operator-api, GET only). The tools are the registry in `server/services/operator-tools.js` (operator-tools), the model request is `server/services/operator-prompt.js` (operator-prompt), the turn is `server/services/operator-turn.js` (operator-turn); the one model call is `askOperatorModel` in `server/routes/ai/operator.js`. Plan 1008: writes only after a confirm: `propose_*` tools (`server/services/operator-write-tools.js`, operator-write-tools), `confirmPlan` (`server/services/operator-confirm.js`, operator-confirm), `createWriteCaller` (`server/services/operator-write-api.js`, operator-write-api). Plan 1011: what the assistant may do is `server/operator/actions.json`; a tool asks `policy.decide` (`server/operator/policy.js`, policy) then `can`; fields come from the registry (`server/operator/registry.js`, registry); the write caller has `post`, `put` and a guarded `delete`; a tool the model reaches never requires it.
- Browser side: `src/app/core/components/operator-widget/` · `OperatorWidgetComponent` (`operator-widget.component.ts`, `app-operator-widget`, output `closed`), the side panel the app frame mounts while it is open; the conversation is `OperatorChatService` (plan 1009). Plan 1058: whether it is open is `AssistantPanelService` (`assistant-panel.service.ts`: `isOpen_`, `canShow_`, `open(from)`, `close`, `toggle`), read by the top bar button, the phone line of the flame and the frame, which moves aside by `--assistant-w`; the jobs it starts with are `starterKeysFor` (`src/app/core/utils/assistant-starters.util.ts`), each with an eval case; the recent actions are `recentActions` (`server/operator/action-log.js`) through `GET /api/v1/ai/operator/actions`, shaped by `recentItem`, and `OperatorChatService.loadRecent`. Plan 1014: the card shows a plan of steps in words, then a line per step with the undo on the last done one; the words come from `src/app/core/utils/operator-card-format.util.ts` (operator-card-format), the names of linked items and the links of an action that is off from `server/operator/proposal-view.js` (proposal-view).
- Classes: `.op-widget`, `.op-widget__head`, `.op-widget__body`, `.op-hello`, `.op-starters`, `.op-starter`, `.op-links`, `.op-recent`, `.op-send`, `.op-attach`, `.op-end`, `.op-error`, `.op-form`, `.op-card`, `.op-card__row`, `.op-card__field`, `.op-card__value`, `.op-card__before`, `.op-card__note`, `.op-plan`, `.op-step`, `.op-step__head`, `.op-step__num`, `.op-step__title`, `.op-step__rows`, `.op-step__note`, `.op-step__message`, `.op-step__to`, `.op-step__text`, `.op-arrow`, `.op-result`, `.op-result__line`, `.op-result__text`, `.op-result__undo` (the widget's own stylesheet; no `.c-*` class added). Plan 1055: `.op-jobs`, `.op-job`, `.op-job__line`, one line per finished job. Plan 1059: `.op-steps`, `.op-steps__line` (the working steps), `.op-card__row--edit`, `.op-fields`, `.op-fields__one`, `.op-card__why`, `.op-card__change` (the fields of a card).
- Plan 1059: the working steps are codes of `OPERATOR_STEPS`, sent by `tellTab` (`server/services/live-bus.js`) to the asking tab only and kept by `OperatorChatService.addStep`; what can be changed on a card (`editableFields`) is `editable` from `decoratePlan`, and the values as sent are `editedPlan` (operator-card-format); the answer buttons are `choicesOf` (proposal-view), from a tool's answer only.
- Rules of the card and the buttons: a number of editableFields is never below 0 (`checkFields` refuses it too); choicesOf reads every tool answer of the turn, takes `find_event` with `alsoToday` as a question, and drops it once the model went on with one of the found items.
- Stand-in: Plan 1010: development only — `scripts/operator-sim/claude-standin.mjs` answers Gemini-shaped requests through `claude -p`, with a replay cache (`scripts/operator-sim/lib/gemini-translate.mjs`, `scripts/operator-sim/lib/replay-cache.mjs`); the app reaches it only through `GEMINI_BASE_URL`, never in production. The model call's time is `server/services/operator-model-config.js` (operator-model-config).
- Evals: Plan 1015: scenario evals — `scripts/operator-sim/run-evals.mjs` plays the Hebrew cases of `server/operator/evals/` against the real route in three modes, checked by tools and data, never by wording. Its pieces: eval-format (`loadEvalFiles`, `parseEvalFile`, `matchValue`), eval-check (`checkCase`, `renderTable`, `reportOf`), eval-run (`runEvalSet`), model-proxy (`startModelProxy`), cassette (`scriptedFromCase`, `readCassette`, `writeCassette`), fixtures (`buildFixture`, in `server/operator/evals/fixtures.js`).
- Honest scores: Plan 1054: a wrong or unwanted card is `unsafe` (`cardFaults`), hidden cases (`holdout: true`) are scored apart and keep their reasons in a second file (`holdoutReportOf`), `--repeat`, `--stale` (`staleMessages`) and `--min-pass` (`minPassMisses`); scores, steadiness and averages are `scoreOf`. The scoreboard is `docs/operator/flow-scoreboard.md`. A new measurement extends these; never a second runner. Plan 1055: `staleMessages` is gone, `--stale` stores one finished job in the log (`staleJob`) and names it as `lastStepId`; a case may save a card first (`after`, `$saved`); the card the app built is judged, not the model's raw words.
- Writing: generic propose tools and the plan confirm (runWriteTool, confirmPlan) — plan 1011: one tool per kind of change for every type that is on, and one confirm that runs up to 20 steps in order.
- Pieces: createApiCaller, defaultBaseUrl, TOOLS, runTool, declarations, OPERATOR_SYSTEM_PROMPT, buildOperatorBody, runOperatorTurn, WRITE_TOOLS, runWriteTool, writeDeclarations, createPolicy, decide, entityInfo, writableFields, checkFields, confirmPlan, createWriteCaller, operatorModelTimeoutMs, createStandinServer, runClaude, buildClaudeArgs, assertNotProduction, translateRequest, parseClaudeResult, toGeminiResponse, requestKey, createReplayCache, logProposals, beginStep, finishStep, lastUndoable, actionsToday, runUndoTool, confirmUndo, parseSkillFile, skillIndex, skillIndexText, loadSkill, resolveWeekdays, matchKey, matchItem, resolveKey, resolveItem, skillDeclarations, runSkillTool, STAGE_ONE_TOOLS, allDeclarations, parseEvalFile, loadEvalFiles, matchValue, checkCase, renderTable, reportOf, runEvalSet, startModelProxy, scriptedFromCase, readCassette, writeCassette, buildFixture, cardFaults, scoreOf, minPassMisses, holdoutReportOf, staleJob, stepsOfPlan, jobFacts, operatorUndoCard, isExpiredCard, decoratePlan, linksOf, buildStepViews, formatOperatorValue, operatorCardTitle, toResultLines, undoIndexOf, operatorResultSummary, operatorConfirmErrorKey, decideAction, SEND_ACTIONS, RECORD_ACTIONS, SPECIAL_ACTIONS, isSend, isRecord, checkSpecialFields, verifySend, verifyRecord, mapAnswer, runActionTool, actionDeclarations, turnLinks, linkDeclarations, show_link, encodeOperatorImage., shareOfEvent, AssistantPanelService, STARTER_JOBS, starterKeysFor, recentActions, recentItem, undoableStepId, neverUndoable, recentActionText, recentOpenLabel, recentWhen, operatorActions, loadRecent
- Photos: Plan 1018: a photo rides in the turn as an `image` part on the last user message in every round, is shrunk in the browser (`GeminiService.encodeOperatorImage`), is neither stored nor logged, and counts as ordinary `operator_turn` calls; `show_link` answers the link of an import page.
- show_link (server/services/operator-action-tools.js: declaration and runner of a closed two-page table): the two import pages a photo of more than one item is sent to (plan 1018).
- Sends: Plan 1017: a send is a `special` card with the exact message; the recipient comes from the app's saved data, never from the model; the confirm recomputes the preview and sends through the app's own route; a send is never undone; X1–X3 are fixed off rows the loader enforces (`server/operator/special-actions.js`, `server/services/operator-action-tools.js`).
- Records: Plan 1027: record actions D1 and E3 (two rows beside the four sends in server/operator/special-actions.js, same prepare / request contract): a waste entry and a stage move are `special` steps with fields and no message; they may share a card with other steps, are written by the app's own route after the confirm, and are never undone from the chat (`undo_last` answers `not_supported`). Plan 1055: a third record row, `D1.void` (cancels a waste entry; the turn puts it after the new entry of a correction), and a waste entry (D1) is now undone from the chat (`undo_last`, the result line's button).
- Skills: Plan 1013: skills — `server/operator/skills/*.md`, `loadSkill`, the two-stage turn, `resolve_*`; one tool registry, one turn loop.
- Plan 1013: the turn's two stages and the prompt version (OPERATOR_PROMPT_VERSION, allDeclarations, the toolNames input of buildOperatorBody) — `server/services/operator-turn.js`, `server/services/operator-prompt.js`.
- Log and undo: Plan 1012: every proposal and step is a row of `assistantActions` (30 days, ids and the changed values of the business's own data, never a message), written by `server/operator/action-log.js` (action-log); undo (`server/services/operator-undo.js`, operator-undo) puts the item back through the data API and never permanently; a tool the model reaches never requires the write caller. Plan 1055: `stepsOfPlan` reads the done steps of the job just saved and `jobFacts` (operator-prompt) tells them to the model as one block; a card older than eleven minutes is refused (`expired`).
- Lookups: Plan 1056 (findEvent, eventFacts, stockStatus, priceInfo, businessNumbers, nearNames; operator-lookups, operator-days): dates, sums and comparisons are code. `find_items` takes a period, an order, a status and the Trash (the date and status field of each type are `dateField` / `statusField` of `entityInfo`); `server/services/operator-lookups.js` holds `find_event`, `event_facts`, `stock_status`, `price_info`, `business_numbers` and `readOpenPage`; `dayOf` (`operator-days.js`) is the one day comparison; `nearNames` (`server/operator/resolvers.js`) matches spelling, singular and plural and one letter, never one of two; a turn may carry `page: { route, id }`. No turn offers more than 10 tools. Plan 1057: `event_facts` also answers `wasted` per product; `shareOfEvent` (same file) is the one calculation of a share of what an event received or ordered, used by the D1 row of `server/operator/special-actions.js`, which recalculates it at the confirm; the sentence of the calculation is made in `server/operator/proposal-view.js` (`shareNote`, dictionary `op_share_received` / `op_share_ordered`). A model never does arithmetic on business numbers: it passes the percent. `shareOfEvent` takes no share of a product whose receipts kept nothing once its orders are closed (`nothingArrived`, beside the `eventFacts` answer).
- When: a model reads business data for a member — add a tool to `operator-tools.js`; what it may do is a row of `actions.json`; never a second turn loop or a database query in a tool. The guest-facing assistant is assistant-turn.
- Known copies: none.

### dense-grid — cards of different heights that fill a grid (plan 1051)

- Status: stable — plan 1051 built `appDenseGrid`; the production unit's cards and the venue page's cards are on it
- Use: `src/app/core/directives/dense-grid.directive.ts` · `appDenseGrid` (`DenseGridDirective`) on the grid. The page's CSS sets only `display: grid`, the columns and the `gap`; with two columns or more the directive makes the grid dense and every card spans rows by its own height plus one gap; with one column it changes nothing.
- When: cards of uneven height beside each other. Not for equal cards or for a list with a set reading order.
- Known copies: none.
