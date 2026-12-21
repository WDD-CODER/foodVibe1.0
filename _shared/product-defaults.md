# Product defaults

Behaviours this project decided once, so no plan has to repeat them. The project owns this file: the kit seeds it, never
updates it and never writes `status: on` — only the Human turns a default on. A default that is `proposed` or `off` is
ignored by every check; an `on` default is added to every plan that triggers it, built through the piece it names, and
checked by the card or rule it names. Prefer a shared base to a call in every feature: the form base owns the leave
question, the single write path owns the log entry.

Each default is one `### <id>` section with these fields, one `- field: value` line each:

- `status` — `proposed`, `on` or `off`.
- `rule` — one sentence a user would recognise.
- `applies when` — one trigger: `editable-form`, `write-endpoint`, `list`, `destructive-action` or `screen`.
- `plan words` — a RegExp source the plan text is matched against for that trigger (optional: each trigger has a default).
- `how` — a registry family id or a file that already does it.
- `check` — `card` (a person looks at the page once) or the rule data a diff check reads (an `on` default only):
  `files: <globs>; trigger: <regex>; evidence: <regex>; in: <globs>` (`exclude: <globs>` optional) — a changed file that matches
  `files` and `trigger` must show `evidence` itself or in a file matching `in` (`{stem}` = the file's name up to its first dot),
  or `kit-checks` fails naming the default and the piece in `how`. Your stack pack fills the starter lines below; a stack
  without a pattern keeps the card or the note. Existing gaps go in the debt baseline when you turn a default on:
  `node scripts/debt-baseline.mjs --add-kind default.<id>`.
- `card` — page · the one action · the expected result (for `check: card`).
- `exceptions` — where it does not apply, and how a plan declares one: `- <id> — exception — why: <one line>` under
  `## Defaults`.

### unsaved-changes-on-leave

- status: on
- rule: A form with changes asks before the user leaves it, and stays open when the user answers stay.
- applies when: editable-form
- how: src/app/core/guards/pending-changes.guard.ts (canDeactivate in app.routes.ts; the entity-form family)
- check: card
- card: the form's page · change one field, then follow a link out of the page · a question asks whether to leave or stay
- check: files: **/*.component.ts; trigger: \b(?:FormGroup|FormBuilder|FormControl|NgForm|ngModel)\b; evidence: {stem}[\s\S]{0,300}canDeactivate\s*:; in: src/app/app.routes.ts; exclude: src/app/pages/recipe-builder/components/recipe-ingredients-table/**, src/app/pages/recipe-builder/components/recipe-workflow/**, src/app/pages/recipe-builder/components/recipe-header/**
- exceptions: a read-only form, a search box or a filter bar; declare `exception — why: <one line>`. A part of a page whose route already has the guard (the recipe builder's ingredients table and steps: the page asks, not its parts) is listed in the rule's `exclude` (Human, 2026-11-25, plan 742; the recipe header, Human, ask 885-1).
- turned on: the Human, 2026-11-22

### activity-log-on-write

- status: proposed
- rule: Every change a user makes is recorded in the activity log with who, what and when.
- applies when: write-endpoint
- how: the single write path that owns the log entry (never a log call in each feature)
- check: rule — a changed write endpoint reaches the log call (your stack pack fills the rule data below when it has a pattern)
- check: files: server/routes/**/*.js; trigger: \b(?:router|app)\.(?:post|put|patch|delete)\(; evidence: \b(?:recordActivity|logActivity|activityLog|writeActivity)\b
- exceptions: a system job or a health ping; declare `exception — why: <one line>`

### confirm-destructive-action

- status: on
- rule: An action that deletes or discards data asks the user to confirm first, and does nothing on cancel.
- applies when: destructive-action
- how: src/app/core/services/confirm-modal.service.ts (the shared confirm modal)
- check: card
- card: the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed
- exceptions: an undo that restores the item at once; declare `exception — why: <one line>`
- turned on: the Human, 2026-11-22

### empty-state-on-list

- status: on
- rule: A list with no items shows a short message that says what is missing, never a blank area.
- applies when: list
- how: the shared empty-state piece
- check: card
- card: the list's page with no items · open the page · a message says the list is empty
- exceptions: a list that is never empty; declare `exception — why: <one line>`
- turned on: the Human, 2026-11-22

### loading-and-error-states

- status: on
- rule: A screen that loads data shows that it is loading, and shows a readable error with a retry when loading fails.
- applies when: screen
- how: the shared loading and error pieces
- check: card
- card: the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- exceptions: a static screen with no data request; declare `exception — why: <one line>`
- turned on: the Human, 2026-11-22

### hints-in-tooltips

- status: on
- rule: An explanation of a control in a dialog shows as a hover tooltip on that control (a title plus an accessible description), not as text on the modal.
- applies when: custom
- plan words: \b(hint|tooltip|explanation|explain)s?\b|רמז|הסבר
- how: the shared tooltip [appTooltip] (src/app/shared/tooltip/, family tooltip) on the control, with an aria-label on the control when it has no visible name; never the browser title
- check: card
- card: a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-19; reworded: the Human, 2026-11-25 (plan 744)

### unit-dropdown-add

- status: on
- rule: Every unit-of-measure dropdown offers an 'add unit' option that opens the add-unit popup, so a missing unit is created on the spot.
- applies when: custom
- plan words: \b(unit|units|purchase ?unit|baseUnit|measure)\b|יחיד(ה|ות)|מידה
- how: app-custom-select with the add-option row (docs/agent/standards-domain.md Add-option rule) calling UnitRegistryService.openUnitCreator (src/app/core/services/unit-registry.service.ts), as the product form does
- check: card
- card: any screen with a unit dropdown · open the dropdown · an add-unit option is there and opens the add-unit popup; the new unit is selected after saving
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-20

### leave-and-return

- status: on
- rule: When a page sends the user to another page to act (e.g. add a product from the count), the current work is saved without asking, the other page opens prefilled with what the user already typed, and save or back returns the user to where they were with their work restored.
- applies when: custom
- plan words: \b(navigate|redirect|go to|open the .* page|add (a )?new product|returnUrl|come back)\b
- how: a return-to-origin helper (to be added in src/app/core/services/, family page-entry-loading: returnUrl in the query string plus the page's own draft saved before leaving); the auth guard's returnUrl (src/app/core/guards/auth.guard.ts) is the existing pattern
- check: card
- card: the stock count · from a no-match line press add new product · the product form opens with the name filled in, no confirm popup; save or back returns to the count with its numbers kept
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-20

### app-list-container

- status: on
- rule: Every list on a page uses the app's shared list container (app-list-shell with app-page-header), and each row is one c-list-row on a single line at every screen size.
- applies when: list
- how: app-list-shell (src/app/shared/list-shell/) with app-page-header (src/app/shared/page-header/), family list-page in docs/brain/component-families.md
- check: card
- card: any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-20

### one-breakpoint-set

- status: on
- rule: Every screen changes layout at the same five widths: small phone up to 389px, phone up to 599px, tablet up to 1023px, desktop up to 1439px, large screen from 1440px; no screen picks its own width.
- applies when: screen
- how: the shared breakpoint names at the top of src/styles.scss ($break-phone-small-max, $break-phone-max, $break-tablet-max, $break-large-min), used in every @media; plans 656 and 874 make them the only set
- check: files: src/**/*.scss; trigger: @media[^{]*\(\s*m(?:in|ax)-width:\s*\d+(?:\.\d+)?(?:px|em|rem); evidence: (?!x)x
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-22

### anchored-popup

- status: on
- rule: Every small floating box (popover, tooltip, peek) is as wide as its content and opens beside what was tapped, above or below, on the side with room, never cut off by the screen edge, the way the nutrition box does.
- applies when: custom
- plan words: \b(?:popover|tooltip|peek|popup|pop-up|floating box|floating panel)s?\b
- how: placeInViewport in src/app/core/utils/viewport-placement.util.ts, measured and re-placed on scroll and resize as in src/app/shared/nutrition-badge/nutrition-badge.component.ts; the box takes its content's width (max-content, capped by the screen)
- check: card
- card: any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-22

### modal-centered

- status: on
- rule: Every popup opens in the middle of the screen at every screen size; no popup slides up from the bottom or drops from the top.
- applies when: custom
- plan words: \b(?:modals?|popups?|pop-ups?|dialogs?|bottom[- ]sheets?)\b
- how: app-modal-shell (src/app/shared/modal-shell/, family modal-shell): it has no sheet input and the engine keeps .c-modal-overlay at align-items: center (the plan 720 block in src/styles.scss); the full proof is scripts/lib/modal-guard.mjs (bottom-sheet, top-sheet, sheet-binding) run by scripts/test/style-720.test.mjs
- check: files: src/**/*.html, src/**/*.scss; trigger: \[sheet\]|\bm-sheet(?:-card)?\b|\bas-modal\b|^[ \t]*[^\n/*{}]*(?:overlay|backdrop)[^\n{}]*\{[^{}]*align-items:\s*(?:flex-)?end; evidence: (?!x)x
- exceptions: a working panel that must leave the page visible is shown inside the page, not as a popup (the floor editor phone panel, plan 721); a small box beside a control follows anchored-popup; declare exception — why: one line
- turned on: the Human, 2026-11-26

### modal-scrollable

- status: on
- rule: Every popup is never taller than the screen and its content scrolls inside it, so the title and the buttons can always be reached on a phone, a tablet and a desktop.
- applies when: custom
- plan words: \b(?:modals?|popups?|pop-ups?|dialogs?|bottom[- ]sheets?)\b
- how: app-modal-shell (src/app/shared/modal-shell/, family modal-shell) with the engine height limit --modal-max-block on .c-modal-card (dvh, safe areas, keyboard; the plan 720 block in src/styles.scss): put the title, .c-modal-body and .c-modal-actions straight inside the shell and the body scrolls; a card sized through cardClass keeps max-block-size at or under var(--modal-max-block) and a part that scrolls; the full proof is scripts/lib/modal-guard.mjs (modal-no-scroll) and the engine values, both in scripts/test/style-720.test.mjs
- check: files: src/app/**/*.scss; trigger: ^[ \t]*[^\n/*{}]*\.c-modal-(?:card|body)\b[^\n{}]*\{[^{}]*(?:overflow(?:-y)?:\s*(?:hidden|visible)|max-(?:block-size|height):\s*none); evidence: (?!x)x
- exceptions: a popup card whose own inner part scrolls is listed with its reason in the allow list of scripts/test/style-720.test.mjs; declare exception — why: one line
- turned on: the Human, 2026-11-26

### disabled-explains-why

- status: on
- rule: A button or control that cannot be used shows, on hover and on tap, a tooltip that says why.
- applies when: custom
- plan words: \b(?:disabled|locked|read-only|cannot be (?:pressed|used|edited)|greyed out)\b
- how: the appDisabledWhy directive (src/app/shared/tooltip/, family tooltip), which keeps the control reachable, blocks its action and shows the reason in the shared tooltip; never a bare disabled attribute when a reason exists
- check: card
- card: any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used
- exceptions: a control disabled only while its own action is running (saving, loading); declare `exception — why: <one line>`
- turned on: the Human, 2026-11-26

### house-keyboard-focus

- status: on
- rule: Every control shows the same ring when reached with the keyboard; Escape always goes one step back, Enter confirms, and when a popup closes the focus returns to what opened it.
- applies when: custom
- plan words: \b(?:popups?|dialogs?|modals?|keyboard|escape|shortcuts?|focus trap|focus ring)\b
- how: the one `:where(…):focus-visible` ring in src/styles.scss (`outline: 2px solid var(--border-focus)`, fields `--shadow-focus`); family modal-shell (app-modal-shell owns Escape, the Tab trap and the return of focus); src/app/core/utils/list-controls.util.ts for search fields; app-row-actions-menu closes on Escape
- check: card
- card: any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-30

### house-column-carousel

- status: on
- rule: A list shows as many columns as fit its measured width; as space runs short they fall one by one (two the first time) into one carousel column the user switches, in the order the list sets (from the end by default); only the name and the actions always stay, so on a phone a list shows the name, one switching column and the actions; a one-line cell is never narrower than its content (its column falls first); a row never wraps and the list never scrolls sideways.
- applies when: custom
- plan words: \b(?:list columns?|table columns?|column carousel|list-shell|list container|list page)\b
- how: family list-page — the list declares its columns (ListColumn) and passes them as [columns] to app-list-shell; fitColumns() decides what fits; *appFallColumn inside app-column-carousel-header and app-column-carousel-cell (src/app/shared/column-carousel/)
- check: card
- card: any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways
- exceptions: a list that is not drawn as a table (cards layout); declare `exception — why: <one line>`
- turned on: the Human, 2026-11-30

### house-sideways-row

- status: on
- rule: A row of chips, tabs or buttons that is wider than the screen sits in one visible container, as wide as its items, that scrolls sideways; on a computer a round arrow button sits outside the container at each end while there is more (none on a phone, where a fade and swiping do the job).
- applies when: custom
- plan words: \b(?:filter chips?|tab chips?|chip row|row of chips|tab row|tabs row|stage bar|jump navigation|nav(?:igation)? pills?|scroll(?:s|ing)? sideways|horizontal scroll)\b
- how: family sideways-row — app-scroll-rail (src/app/shared/scroll-rail/): the visible frame (frame="box") sized to its items, round arrow buttons outside it (not rendered on a phone), grab and drag with the mouse, snap, arrows, step; the top bar, app-tab-chips, the settings tabs, the stage bar and the metadata jump navigation use it
- check: card
- card: any page with a row of chips or tabs, on a computer · look at the row and press its arrow · the row sits in a visible rounded container as wide as its chips, a round arrow shows outside it at the end that has more, and pressing it moves the row one step
- exceptions: a data table that is wider than the screen; declare `exception — why: <one line>`
- turned on: the Human, 2026-11-30

### house-tooltip

- status: on
- rule: Every short explanation that appears when a control is hovered, focused or tapped shows in the app's one tooltip box: the same surface, text size and arrow, opening beside the control on the side with room and never cut off by the screen on either side; with a mouse it opens on hover, on a touch screen a tap shows it and a tap elsewhere hides it.
- applies when: custom
- plan words: \b(hint|tooltip|explanation|explain|what is this)s?\b|רמז|הסבר
- how: the shared tooltip [appTooltip] (src/app/shared/tooltip/, family tooltip), placed by placeInViewport (src/app/core/utils/viewport-placement.util.ts) as src/app/shared/nutrition-badge/ does; a new hint uses it, never the browser title
- check: card
- card: any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- exceptions: the product nutrition box (src/app/shared/nutrition-badge/) keeps the look it already has; declare `exception — why: <one line>`
- turned on: the Human, 2026-11-30

### row-action-icons

- status: on
- rule: Every edit, remove and delete action in a list row or card uses the app's shared icon buttons (pencil to edit, trash to remove or delete), never a text button.
- applies when: list
- how: src/styles.scss .c-icon-btn with the Lucide icons pencil / trash-2 (danger tone for remove), inside src/app/shared/row-actions-menu/ (app-row-actions-menu) where the row already uses a row menu - as on the products list
- check: card
- card: any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-26

### live-summary

- status: on
- rule: A summary or totals box on a screen where the user types numbers recalculates live from what is typed, before saving; saving only keeps the data.
- applies when: custom
- plan words: \b(summary|totals?|figures|סיכום|תמונת)\b
- how: a computed() over the page's draft signals (not the saved record) fed to the summary component — the pattern plan 749 adds as liveMonthOf(open_, draft_) in src/app/pages/monthly-plan/month-draft.ts
- check: card
- card: a screen with a summary box · change one typed number without saving · the summary box shows the new result at once
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-26

### tooltip-tap-dismiss

- status: on
- rule: On a phone, tapping a control that cannot be used shows its tooltip, and any tap or scroll anywhere hides it; on bigger screens only hovering shows a tooltip and a click never pins it.
- applies when: custom
- plan words: \b(?:tooltip|hint|disabled|blocked|cannot be used)\b
- how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/, family tooltip; reaches main with orch/biz-house, plan 762)
- check: card
- card: a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-27

### dropdown-opens-down

- status: on
- rule: A dropdown list always opens straight down under its field, as wide as the field; when there is no room below, the page or the popup scrolls down a little so the whole list shows - it never opens above the field or to its side. A list shows at most 5 rows and scrolls inside with the app's arrows (no scroll bar); it floats over the content of its own container (a popup, a panel) and never leaves that container's box. The list is as wide as its field and a long option wraps onto a second line - never cut, never a wider list.
- applies when: custom
- plan words: \b(?:dropdowns?|drop-down|select|picker|combobox|multi-select|options? list)\b
- how: revealBelow in src/app/core/utils/viewport-placement.util.ts, called by app-scrollable-dropdown (src/app/shared/scrollable-dropdown/) when its list opens (plan 781); the list is capped at 5 rows by app-scrollable-dropdown (plan 811); inside app-modal-shell it floats over the body's content and the body (app-scroll-area) scrolls so it stays inside the popup (plan 811)
- check: card
- card: any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-11-30

### house-scroll

- status: on
- rule: Nothing in the app shows the browser scroll bar: every block that scrolls up or down uses the app's arrow scroll (an arrow and a tinted edge wherever there is more)
- applies when: custom
- plan words: \bscroll(?:s|ing|able)?\b|\boverflow\b|\bpopup\b|\bmodal\b
- how: family scroll-area — app-scroll-area (src/app/shared/scroll-area/), used by app-modal-shell
- check: files: src/app/**/*.scss; trigger: overflow(?:-y|-block)?\s*:\s*(?:auto|scroll)\b; evidence: (?!x)x
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-12-02

### loader-centered

- status: on
- rule: Whenever a section, list, panel, popup or card is loading, its loader sits in the middle of that loading area on both axes, never at its edge or in a box of its own.
- applies when: custom
- plan words: \bload(?:s|ing|er)?\b|\bspinner\b
- how: the shared app-loader (src/app/shared/loader/, family loader): its default variant has no own box and fills and centres in its container; a screen shows that loader, never its own spinner
- check: card
- card: any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-12-03

### ai-knows-now

- status: on
- rule: Every AI request that can involve time (today, tomorrow, next week, a date or a deadline) is told the current date, weekday and time in Israel, and its examples never carry a fixed year.
- applies when: custom
- plan words: \b(AI|Gemini|prompt|LLM)\b
- how: one shared server helper that builds the now line (made from todayBlock in server/services/frontdesk-prompt.js), used by every AI route in server/routes/ai.js and every service that calls Gemini
- check: card
- card: create menu from AI · ask for an event tomorrow · the event gets tomorrow's real date
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-12-06

### show-source-file

- status: on
- rule: Anything the app makes from an uploaded image or file keeps that file, and what it made shows a small preview or show-source button that opens the original.
- applies when: custom
- plan words: \b(upload(ed|s)?|photo|image|scan(ned)?|attachment)\b
- how: the storedFiles collection (shared/schemas/entities/stored-file.schema.ts) holds the file; app-source-file-button (src/app/shared/source-file-button/) opens it, SourceFileService (src/app/core/services/source-file.service.ts) keeps it
- check: card
- card: menu photo import or invoice import · press show source on what it made · the original image or file opens
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-12-06

### deleted-product-keeps-recipe-row

- status: on
- rule: A product moved to the trash never vanishes from the recipes and dishes that use it: its row keeps the name and amount, has no price, looks like an unlinked ingredient, and offers a restore button while the product is in the trash
- applies when: destructive-action
- how: server/utils/delete-links.js unlinks instead of strips, and the recipe ingredients table (src/app/pages/recipe-builder/components/recipe-ingredients-table/) draws the removed product's row as an unlinked row with a restore button
- check: card
- card: Recipe builder · delete a product a recipe uses, open the recipe · its row is still there with name and amount, no price, and a restore button
- exceptions: (say where it does not apply)
- turned on: the Human, 2026-12-19
