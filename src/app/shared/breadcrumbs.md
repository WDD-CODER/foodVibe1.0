# shared — Breadcrumbs

## Purpose

Reusable standalone components, modals, and list/table primitives used across pages. Modal behavior is coordinated by matching services in `core/services/` (or colocated `*.service.ts` in this folder).

## Navigation

| File/Directory | Purpose | Key Exports |
|---------------|---------|-------------|
| `credit-request-dialog/` | Plan 857: popup with a ready message to a supplier for prices above the agreed price, short or damaged goods; send by WhatsApp or copy; the util file beside it has `priceGap`, `creditTotal`, `buildCreditRequestMessage`, `creditLinesFromReceipt` | CreditRequestDialogComponent |
| `hours-editor/` | Day-chip + time-range rows editor (venue hours) | HoursEditorComponent |
| `add-item-modal/` | Generic add-item flow | AddItemModalComponent |
| `add-equipment-modal/` | Add equipment dialog | AddEquipmentModalComponent |
| `ai-menu-modal/` | AI-drafted menu modal + service | AiMenuModalComponent, AiMenuModalService |
| `ai-product-modal/` | AI-drafted product modal + service | AiProductModalComponent, AiProductModalService |
| `ai-recipe-modal/` | AI-drafted recipe modal + service (plan 736: the recipe, menu and product AI windows show the user's AI calls left under the daily bar) | AiRecipeModalComponent, AiRecipeModalService |
| `approve-stamp/` | Approval stamp UI | ApproveStampComponent |
| `column-carousel/` | Mobile column carousel for list tables (header + cells, shared index) | ColumnCarouselGroupDirective, ColumnCarouselHeaderComponent, ColumnCarouselCellComponent, ColumnSlideDirective, FallColumnDirective (columns that fall into the carousel by measured width, plan 745) |
| `chip-search-dropdown/` | Searchable chip-select dropdown | ChipSearchDropdownComponent |
| `confirm-modal/` | Confirm/cancel | ConfirmModalComponent |
| `voice-note/` | Record (up to 3 min) or type a note; transcribes into a text box; `send` gives text, source and file id (plan 623) | VoiceNoteComponent, VoiceNoteSend |
| `counter/` | Numeric counter control + the shared press-and-hold for any +/- button (plan 500) | CounterComponent, StepHoldDirective |
| `month-figures/` | Plan-versus-actual table of a month's figures with «לא הוזן», «חלקי», band tags and the completeness badge (plan 728); optional `fixedHint` input, and every «חלקי» tag and the badge say on hover what is missing (plan 749); a figure resting on a forecast that stands in for an empty actual is faded, with a shared-tooltip hint (plan 759); `app-month-figures` | MonthFiguresComponent |
| `custom-multi-select/` | Multi-select CVA | CustomMultiSelectComponent |
| `custom-select/` | Select CVA | CustomSelectComponent |
| `edit-gate/` | Shows its content only when the user may save the opened document, else a view-only note | EditGateComponent |
| `form-field/` | Label + projected control + error/hint slot for entity forms (`layout`, `labelStyle`) | FormFieldComponent |
| `date-field/` | Day/month/year text field; on touch the native date input covers it (no button); `value` is an ISO date, `invalid` flags an impossible one (plan 467) | DateFieldComponent |
| `time-field/` | HH:mm text field; a click or tap opens the native time picker; `value` is "HH:mm", `invalid` flags an impossible time (plan 537) | TimeFieldComponent |
| `auth-card/` | Centred card for the public account pages: foodCo brand, title, error look, content; `wide` for the welcome page (plan 873) | AuthCardComponent |
| `source-file-button/` | Plan 885: «קובץ המקור», opens the file a thing was made from; renders nothing for a viewer who may not open it | SourceFileButtonComponent |
| `empty-state/` | Empty list placeholder; `compact` input for empties inside cards and drawers (plan 703) | EmptyStateComponent |
| `qr-code/` | A QR image of a link, drawn in the browser; the `qrcode` library loads lazily (plan 667) | QrCodeComponent |
| `floor-map/` | The drawing of the room: tables at grid cells, optional drag (plan 665; plan 671: the `details` input puts a state label, a name and a time on a table; plan 699: area zones under the tables, area-coloured and joined tables, zone draw / move / resize); grid arithmetic in the folder's geometry util, zone arithmetic in its zones util | FloorMapComponent, footprintFor, movedCell, firstFreeCell, nextTableNumber, newKey, chairsFor, TABLE_PRESETS, colorOf, rectFromCells, cellAtPoint, resizedRect, movedRect, rectsOverlap, tableCentreIn |
| `chat-thread/` | The read-only message thread the inbox and the simulator both draw: bubbles by side (`perspective`), template bodies from the dictionary, author tag, delivery state as icon + label, buttons on the last outbound message, day lines (plan 677), a typing bubble (`typing`, plan 735) | ChatThreadComponent |
| `export-preview/` | Export preview panel | ExportPreviewComponent |
| `input-clear/` | Clear (×) button for a page search box (not used in the shared dropdowns; hidden = no width) | InputClearComponent |
| `global-specific-modal/` | Global vs specific choice | GlobalSpecificModalComponent |
| `label-creation-modal/` | Label editor + `LabelCreationModalService` | LabelCreationModalComponent |
| `list-selection/` | Row selection + `ListSelectionState` | ListRowCheckboxComponent, ListSelectionState |
| `list-shell/` | Reusable list shell: `layout="table"` (default, pinned header grid) or `layout="cards"` (projects `[shell-cards]`, `cardMin`); list search/sort/clear handlers live in `core/utils/list-controls.util.ts`; `[columns]` + `fitColumns` measure the width and decide which columns fall into the carousel; `list-shell/name-fit.directive.ts` (`appNameFit`) puts a long row name on two smaller lines (plan 902) | ListShellComponent, NameFitDirective |
| `loader/` | Loading indicator | LoaderComponent |
| `front-desk-status-banner/` | One-line amber notice when the front desk is suspended (plan 557) | FrontDeskStatusBannerComponent |
| `modal-shell/` | The one popup shell: engines + dialog role, Escape (top-most only), focus trap; centred at every width, body scrolls (plan 720) | ModalShellComponent |
| `nutrition-badge/` | Per-100g nutrition badge/tooltip | NutritionBadgeComponent |
| `partial-cost-badge/` | "חלקי" badge + missing-prices popover, beside its chip on every screen (owner can price in place) | PartialCostBadgeComponent |
| `page-header/` | Standard page title bar: title, subtitle, result-count pill, back link | PageHeaderComponent |
| `supplier-picker/` | Truck button + popover: pick which priced supplier a line is bought from (owner only) | SupplierPickerComponent |
| `search-combobox/` | Search box with a results list, keyboard (rule K) and one add option (family search-combobox) | SearchComboboxComponent, SearchPick, SearchAddPick |
| `client-picker/` | Find, show or add one client (family client-picker), on the search box | ClientPickerComponent |
| `client-form/` | The add-client fields (name, phone, more details) used by the picker; edit mode with a `client` input | ClientFormComponent |
| `event-copy-dialog/` | One popup: duplicate an event clean, save it as a template, or start an event from a template (plan 832; rule in `core/utils/event-copy.util.ts`) | EventCopyDialogComponent |
| `new-inquiry-dialog/` | "פנייה חדשה" dialog (moved from the menu library, plan 546); uses the client picker | NewInquiryDialogComponent |
| `add-option-row/` | Icon + label of a dropdown's single add option | AddOptionRowComponent |
| `quick-add-product-modal/` | Quick add product | QuickAddProductModalComponent |
| `quick-edit-product-modal/` | Quick edit product modal | QuickEditProductModalComponent |
| `quick-edit-product-panel/` | Quick edit product inline panel | QuickEditProductPanelComponent |
| `rating-stars/` | Star rating control | RatingStarsComponent, StarState |
| `restore-choice-modal/` | Restore from trash | RestoreChoiceModalComponent |
| `row-actions-menu/` | Per-row actions menu (placed by `followAnchor`; Escape returns the focus to its ⋮ or anchor) | RowActionsMenuComponent |
| `scaling-chip/` | Recipe scaling chip | ScalingChipComponent |
| `scrollable-dropdown/` | Scrollable dropdown; opens straight down and scrolls into view (`revealBelow`) | ScrollableDropdownComponent |
| `scroll-rail/` | Horizontal scroll strip with edge fades and arrow buttons; `centerChild(el)` glides a tapped chip to the middle | ScrollRailComponent |
| `tooltip/` | The one hint box: `[appTooltip]` (hover and focus; a tap on a phone or a no-hover device; placed by `placeInViewport`), box looks from the global c-tooltip class | TooltipDirective, TooltipBoxComponent |
| `scroll-area/` | A block that scrolls with no scrollbar and shows an arrow while there is more above or below (`maxBlockSize`) | ScrollAreaComponent |
| `inline-rename-field/` | Inline rename input with Save and Cancel buttons (Enter saves, Escape cancels, blur does nothing) | InlineRenameFieldComponent |
| `selection-bar/` | Bulk selection bar | SelectionBarComponent |
| `tour/` | The guided page tour: `TourService` (auto-start once per user, replay from the header); the tours are loaded from `tours.he.json`, written from the guide pages in `docs/app-guide` (plans 1031, 1033) | TourService, TourRegistryService, TourDef |
| `translation-key-modal/` | Hebrew → English key | TranslationKeyModalComponent |
| `unit-creator/` | Unit registry editor | UnitCreatorModal |
| `venue-link-chip/` | Venue link chip | VenueLinkChipComponent |
| `menu-designer/` | The sample menu, the AI box and one closed fine-tune section (plan 775); changes the `design` model and never saves (plan 765) | MenuDesignerComponent |
| `menu-designer/ai-panel/` | The designer's AI tools, with the `menu_design` module only (plan 766): a design from a picture of the chef's own menu with its text removed (plan 773), two menu pictures from a few words to pick from (plan 775), and change-in-words with one step back | MenuDesignAiPanelComponent, MenuDesignAiRefineComponent |
| `menu-preview/` | One design drawn by the shared menu template in a script-free `srcdoc` frame, scaled to its box (plan 765) | MenuPreviewComponent |
| `version-history-panel/` | Version history UI | VersionHistoryPanelComponent |

Plan 890: `custom-select/` can show a name that is not an option inside the field (`freeText`) with a clickable tag.

## Architecture Context

Shared between pages (inventory, recipe-builder, metadata-manager, menu flows, etc.). Prefer extending these before adding one-off dialogs.

## Patterns & Conventions

- Standalone components; `inject()` for services.
- SCSS: project tokens and `@layer` per cssLayer skill.
- `_field-error-msg.scss`: shared partial for the field error message style; forms import it instead of copying the rule.

## Dependencies

- **Imports from**: `../core/services`, `../core/models`, `@angular/core`, `@angular/forms` (CVA components).
- **Used by**: Page components under `pages/*`.

## Development Notes

- New cross-page modal: implement here + service in `core/services/` (or colocated service file), register usage from pages.
- Translation-key flows: reuse `translation-key-modal/` per copilot-instructions §7.2.


---
*Last updated: 2026-09-27*
*Updated by: breadcrumbs*
