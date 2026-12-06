# Plan 857 — Price above the agreed price: an alert and a ready credit-request message to the supplier

Status: draft
Depends-on: 844, 846
Snapshot: 055badcd

## Problem Statement
A supplier prints a higher price on an invoice than the price the owner has on file for that supplier, or delivers fewer units or damaged ones. Today the app does the first half of the job and stops. The invoice import already compares each line with the saved price and shows a rise alert (plans 641, 645, 629), and the receiving screen (plan 846) works out the credit due for short and damaged goods and the gap between the price on the order and the price on the invoice. But the owner is left to write the complaint himself: which lines, what was agreed, what was charged, how much is owed. Most owners simply let it go, so a wrong price costs money silently (audit C-03, C-05; program item A10).

This plan adds the light version of the market's "credit request": one popup that turns the gaps into a ready message to the supplier, with the lines, the agreed and charged prices and the total, to send by WhatsApp or copy. There is no credit-note record and no ledger (a follow-up if the pilot asks for it). The popup opens from two places: the strip shown right after an invoice is saved when some line was priced above the agreed price, and the owner's past receipts on the receiving page when a receipt has short or damaged units or a higher invoice price.

"Agreed price" in this plan means the price the owner already had saved for that supplier on the product before the invoice (the price he last accepted). When the old price belonged to a different supplier, there is no agreement with this one and the line is not a gap.

Facts found in the code (`origin/orch/pilot-1b`, with plans 843, 844, 845 and 846 read from their drafts):
- The import component (`src/app/pages/inventory/components/product-import/product-import.component.ts`) builds `view_()` rows with `status`, `match`, `oldPrice`, `changePct`, `otherSupplierName` and `choice`, and keeps what it needs for the post-save panels in signals set inside `saveAll` (`impact_`, `summary_`) before `clearInvoice_()` runs. The same place can capture the gap lines. Plans 843 and 844 add to `view_` a converted, VAT-netted price to save and a `unitHeld` flag; this plan uses the price that is actually sent to the server and skips held rows.
- `shared/schemas/entities/price-history.schema.ts` and the apply route already keep every price change with `prevPrice`, but the saved invoice line has no old price, so a gap cannot be rebuilt from a saved invoice later. This plan therefore works from what is on screen at save time and does not change the invoice schema.
- The supplier order message already exists as a pattern: `buildOrderMessage`, `unitLabel`, `formatDate`, `toWhatsAppPhone` in `src/app/core/utils/supplier-orders.util.ts`, and `waLink` in `src/app/core/utils/wa-link.util.ts`; the dialog `app-supplier-orders` copies the text with `navigator.clipboard` and shows a selectable textarea when the browser refuses.
- Plan 846's receipt keeps per line `name`, `unit`, `orderedQty`, `receivedQty`, `rejectedQty`, `outcome`, `expectedPrice` and `paidPrice` (price per receiving unit), and per receipt `closedOrder`, `receivedAt`, `creditDue` and `creditStatus`. The money fields are removed for staff on read, so only the owner and consultant ever have what the message needs.
- Plan 855 gives a supplier an email address and sends an order by email on the server. A credit request by email is not built here (follow-up); WhatsApp and copy cover the pilot.
- Plan 806 (order from the few suppliers a kitchen uses per kind of goods) is untouched: this plan never chooses a supplier.

## Goals & Success Criteria
**Primary:** after saving an invoice with a line priced above the agreed price, the owner sees one strip "N פריטים חויבו מעל המחיר המוסכם" with a button "בקשת זיכוי"; the popup shows a ready Hebrew message with the lines and the total that he can send to the supplier by WhatsApp or copy. The same popup opens from a receipt with a shortage, damaged goods or a higher invoice price.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/shared/credit-request-dialog/credit-request.util.spec.ts` (a price gap is the charged price minus the agreed price only when both are above 0 and the charged one is higher; a price line with a quantity has an amount, one without has none and marks the total as partial; the total is the sum of the known amounts; the message starts with the supplier greeting, names every checked line with its agreed and charged price, ends with the total and the business name, and leaves an unchecked line out; the invoice number and date appear in the intro when known and the delivery date when it is a receipt; lines from a receipt: a damaged line gives `rejectedQty` units at the expected price, a short line counts only when the receipt closed the order, a line with `paidPrice` above `expectedPrice` gives a price line with the received quantity, a line with no expected price gives a units line with no amount), in `src/app/shared/credit-request-dialog/credit-request-dialog.component.spec.ts` (the message shows in a read-only text box; unchecking a line removes it from the message and the total at once; typing a quantity on a price line gives it an amount; the WhatsApp button is disabled with a reason when the supplier has no valid number and opens `https://wa.me/972…?text=` when it has; the copy button writes the message to the clipboard and a refused clipboard leaves the text selected with the usual message; Escape closes it), in `src/app/pages/inventory/components/product-import/product-import.component.spec.ts` (after a save with one row above its own supplier's old price the strip shows with the text "1 פריטים חויבו מעל המחיר המוסכם" and the button opens the popup; a row whose old price belonged to another supplier and was added as a new source gives no strip; a lower price, an unchanged price, a new product and a held row give no strip; the strip is not drawn for a user without money permission) and in `src/app/pages/receiving/receiving.page.spec.ts` (the owner sees "בקשת זיכוי" on a past receipt that has a damaged line, a closed shortage or a higher paid price; no button on a receipt without any, after "הזיכוי התקבל", or for staff).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — a price above the agreed price: on the demo data, import an invoice (or a pasted price list under a chosen supplier) where one product that already has that supplier's price is priced higher, and save. Under the summary a strip says "1 פריטים חויבו מעל המחיר המוסכם"; press "בקשת זיכוי": the popup shows a message that starts "שלום {supplier name}," and names the product with the agreed price and the charged price.
- [human] Card — the message goes out: in the popup type a quantity on a price line; the line and the total at the bottom of the message show the amount. Press "שליחה בוואטסאפ" for a supplier with a mobile number: WhatsApp opens with the same text. For a supplier with no number the button is grey and its tooltip says why. Press "העתקה": the message "ההודעה הועתקה" shows and pasting elsewhere gives the same text.
- [human] Card — a price from another supplier is not a gap: import a line for a product whose only saved price is from another supplier, choose "הוסף את הספק" (add this supplier): after saving, no strip shows.
- [human] Card — a shortage becomes a message: as the owner, receive a sent order with one line short and another with "פגום / הוחזר" 1, tick "סגור את ההזמנה עם מה שהגיע" and save. On the receiving page open the past receipt: "בקשת זיכוי" shows; the popup lists both lines ("חסרו …", "… הגיעו פגומים") and a total equal to the receipt's "זיכוי לקבל" plus any price gap. As a staff member the same page shows no such button.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the strip's "המחיר המוסכם" explanation and the disabled WhatsApp button: the explanations show only as tooltips)
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (check "שליחה בוואטסאפ" for a supplier with no valid number)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (check the grey "שליחה בוואטסאפ")
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the strip's explanation)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (check the credit-request popup from the import summary and from a receipt)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (check the total in the popup while typing a quantity)

## Execution Mode
- Parallel: no — builds after plans 844 and 846, whose renamed row price and receipt shape it reads, and both of them change the two screens this plan adds a button to.
- Concurrent plans: 861, 864 (same wave-3 run). 843 and 844 (share `product-import.component.ts`, `.html`, `.spec.ts`; this plan adds a strip and a call at the end of `saveAll`, it never rewrites their code); 846 (shares `receiving.page.ts`, `.html`, `.spec.ts`); 855 (supplier email; a later follow-up could add an email button to this popup); wave 2 siblings (append-only `dictionary.json`, breadcrumbs, `component-families.md`, `inventory.md`).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/credit-request-dialog/credit-request.util.ts
src/app/shared/credit-request-dialog/credit-request.util.spec.ts
src/app/shared/credit-request-dialog/credit-request-dialog.component.ts
src/app/shared/credit-request-dialog/credit-request-dialog.component.html
src/app/shared/credit-request-dialog/credit-request-dialog.component.spec.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/receiving/receiving.page.ts
src/app/pages/receiving/receiving.page.html
src/app/pages/receiving/receiving.page.spec.ts
public/assets/data/dictionary.json
src/app/shared/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — prices are money: the strip and the buttons are drawn only for a user who may edit money (`PermissionService.can('editMoney', { type: 'products' })` on the import, the owner/consultant check plan 846 uses on the receiving page); staff never get a gap line, a credit amount or the popup. Nothing is stored or sent to the server, so no route or permission file changes.
- INV-2: preserves — no new data and no new request; the gap lines are built from the business's own products, suppliers and receipts already loaded for the signed-in business.
- INV-3: preserves — no write at all: the popup only builds text; sending is the user's own WhatsApp or clipboard action.
- INV-4: preserves — no stored shape changes; the invoice, price-history and receipt schemas are read as they are.

## Reuse Check

- `credit-request.util.ts` (pure functions: price gap, line amounts, total, message text, lines from a receipt) — family: helpers — rung: 3 — why: no function builds a complaint to a supplier; it follows `buildOrderMessage` in `supplier-orders.util.ts` and reuses its `unitLabel`, `formatDate` and the engine's `formatMoney`, `formatPct1`, so only the new wording and the gap rules are new. It sits beside its only two callers' shared popup, not in `core/utils`, so no second breadcrumbs file is touched.
- `credit-request-dialog.component.ts` (`app-credit-request-dialog`, the popup) — family: modal-shell — rung: 3 — why: a popup with a read-only message, a checkbox per line and three buttons, built on `app-modal-shell` as the supplier-orders popup is; two screens open it (the import summary and the receiving page), so it is a shared piece; inputs are plain data, so it has no service.
Sending reuses `waLink` (`src/app/core/utils/wa-link.util.ts`) and `toWhatsAppPhone`; copying reuses the `navigator.clipboard` pattern of `app-supplier-orders` (no shared copy helper exists to call; the two lines are repeated, not abstracted, because a third caller does not exist yet).
No new `.c-*` class: the message box is `.c-input` on a `textarea`, buttons are `.c-btn-primary` and `.c-btn-ghost`, the strip is `.c-glass-panel`.

## Adopt Check
- none — why: no npm package is added; text building, clipboard and WhatsApp link use code the app already has.

## Defaults

- hints-in-tooltips — applies — how: the strip's "המחיר המוסכם" explanation and the reason the WhatsApp button is grey use `[appTooltip]` / `[appDisabledWhy]`, never text on the modal.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]` only, never a browser `title`.
- tooltip-tap-dismiss — applies — how: the shared tooltip directives already handle tap and dismiss.
- disabled-explains-why — applies — how: "שליחה בוואטסאפ" uses `[appDisabledWhy]` ("לספק אין מספר וואטסאפ תקין") and the copy button is disabled with a reason when every line is unchecked.
- modal-centered — applies — how: the popup is `app-modal-shell`, which opens centred.
- modal-scrollable — applies — how: the title, body and actions sit straight inside the shell, so the body scrolls on a small screen.
- house-keyboard-focus — applies — how: Escape, the Tab trap and the return of focus come from `app-modal-shell`; every field and button is a native control with the app's ring.
- live-summary — applies — how: the message and the total are `computed()` over the checkboxes and typed quantities, so they change as the user types.
- loader-centered — exception — why: nothing loads; the popup opens with data already on the screen.
- loading-and-error-states — exception — why: no request is made; a refused clipboard shows the usual error message and leaves the text selected.
- empty-state-on-list — exception — why: the popup opens only when there is at least one gap line, so it has no empty state.
- confirm-destructive-action — exception — why: nothing is deleted or discarded; closing the popup loses nothing that is not rebuilt on the next open.
- unsaved-changes-on-leave — exception — why: the typed quantities live only in the popup and are not work to protect.
- unit-dropdown-add — exception — why: no unit dropdown is added.
- app-list-container — exception — why: no list page is added; the popup shows a short list of lines.
- house-column-carousel — exception — why: no table with columns is added.
- house-sideways-row — exception — why: no row of chips wider than the screen is added.
- one-breakpoint-set — exception — why: no media query is added; the popup has no component stylesheet.
- anchored-popup — exception — why: no small box beside a control is added other than the shared tooltip.
- row-action-icons — exception — why: no row has edit or remove actions.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — exception — why: no scroll area is added; the shell's own body scrolls.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: in `product-import.component.ts`, `view_` (its `status`, `match`, `oldPrice`, `otherSupplierName`, `choice`, `targetSupplierId`), the price that `saveAll` sends per row after plan 844 (the net, converted price) and plan 843's `unitHeld`, `saveAll` setting `impact_` before `clearInvoice_()`; `supplierId_()`, `invoiceNumber_()` and `invoiceDate_()`; `unitLabel`, `formatDate`, `toWhatsAppPhone` in `src/app/core/utils/supplier-orders.util.ts`; `waLink` in `src/app/core/utils/wa-link.util.ts`; `ModalShellComponent` inputs (`size`, `cardClass`, `labelKey`, `dismissed`); plan 846's receipt line fields (`lineIndex`, `name`, `unit`, `orderedQty`, `receivedQty`, `rejectedQty`, `expectedPrice`, `paidPrice`), receipt fields (`closedOrder`, `receivedAt`, `creditStatus`), whether `expectedPrice` is per receiving unit as stored, how the page tells the owner or consultant from staff, and where it draws the past-receipts panel.

## User Stories
- As an owner, I want to be told when a supplier charged me more than the price we agreed, so that I notice it on the day of the invoice and not at the end of the month.
- As an owner, I want a ready message with the lines, the two prices and the total, so that I can ask the supplier for a credit in one tap instead of writing it myself.
- As an owner, I want the message to cover a short or damaged delivery as well as a higher price, so that one message asks for everything the supplier owes me for that delivery.
- As an owner, I want to leave out a line before sending, so that I do not claim a price rise I had already accepted.

## Functional Requirements

### Must Have (P0)
- [ ] **Gap rule** (`priceGap(agreed, charged)` in the util): returns `{ diff, pct }` only when both prices are above 0 and the charged price is higher than the agreed price by at least 0.01; otherwise `null`. `diff` is the charged price minus the agreed price and `pct` the rise as a percent of the agreed price.
- [ ] **Lines** (type `CreditLine`): `{ id, kind: 'price' | 'short' | 'damaged', name, unit, agreedPrice?, chargedPrice?, qty: number | null }`. A `price` line's amount is `diff × qty` when `qty` is above 0, else none; a `short` or `damaged` line's amount is `qty × agreedPrice` when the agreed price is known, else none. `creditTotal(lines)` sums the known amounts and says whether any line had none (`isPartial`).
- [ ] **Message** (`buildCreditRequestMessage(header, lines, t)`): the text lines, each starting with the right-to-left mark as `buildOrderMessage` does: the greeting with the supplier name; an intro naming the invoice (number and date when known, else "the latest invoice") or the delivery (date); one bullet per line (price lines with agreed price, charged price, difference and, with a quantity, `qty × unit = amount`; short and damaged lines with quantity, unit and, when known, the amount); the total ("סה״כ לזיכוי", with "לפחות" when partial, left out when no amount is known); a closing asking for a credit or a corrected invoice, with the business name. Prices are written with `formatMoney`, quantities with the unit label.
- [ ] **Popup** `app-credit-request-dialog`: inputs `lines`, `supplierName`, `phone`, `business`, `reference` (`{ kind: 'invoice', number?, date? }` or `{ kind: 'delivery', date? }`); output `dismissed`. It lists every line with a checkbox (all checked at the start), the line's name and its numbers; a price line also has a small number box "כמות שחויבה" (empty, or the known quantity) so the amount can be computed; the read-only message box shows the message of the checked lines and the live total; buttons "שליחה בוואטסאפ", "העתקה" and "סגירה". WhatsApp opens `waLink(phone, message)` in a new tab (`noopener`) and is disabled with a reason when `waLink` gives `null`; copy writes the message with `navigator.clipboard` and, when the browser refuses, selects the text in the box and shows the existing copy-failed message; with no line checked both buttons are disabled with a reason.
- [ ] **Import strip**: when `saveAll` succeeds, the lines of the rows that were saved as an update of the same supplier's price with a higher price become the gap lines (kept in a signal next to `impact_`, cleared with it when a new read starts or a new save runs). A row counts when its status is `update`, it has a matched product and an old price above 0, the old price belongs to the chosen supplier (the row has no `otherSupplierName`, or its choice is `update`), the price sent to the server is higher by `priceGap`, and it is not a held row. The line's name is the product's name, its unit the product's unit, `agreedPrice` the old price, `chargedPrice` the price sent, `qty` null. When there is at least one line and the user may edit money, a `.c-glass-panel` strip under the impact panel shows "{count} פריטים חויבו מעל המחיר המוסכם" with a tooltip explaining what the agreed price is, and a "בקשת זיכוי" button that opens the popup. The supplier is the chosen supplier (its name and its first number that `toWhatsAppPhone` accepts, else `phone`); with no chosen supplier the name printed on the invoice and no phone. The reference carries the invoice number and date typed or read.
- [ ] **Receiving button** (owner and consultant only): on each past receipt of the receiving page whose `creditStatus` is not `received`, lines are built from the receipt: a line with `rejectedQty` above 0 gives a `damaged` line (quantity `rejectedQty`, agreed price the stored `expectedPrice`); when the receipt `closedOrder` is true a line received below its ordered amount gives a `short` line for the missing units (`orderedQty − receivedQty − rejectedQty`, when above 0); a line with `paidPrice` above `expectedPrice` by `priceGap` gives a `price` line with `qty` the received quantity. When the list has at least one line, "בקשת זיכוי" shows on that receipt and opens the popup with the order's supplier (name from the order, phone from the supplier record), the delivery reference with the receipt's date and the business name.
- [ ] Nothing is saved, no request is sent and no schema, route or permission changes; closing the popup loses only the unchecked boxes and typed quantities.
- [ ] A user without the money permission never gets the strip, the receiving button or any line (the lines are not even built).

### Should Have (P1)
- [ ] The popup's lines show the rise as a percent chip in the amber colour the import uses for a rise (`changeText` style), so the owner sees at a glance which gap is big.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page; the import page gets one strip under its save summary, the receiving page one button on each past receipt, and the popup is `app-modal-shell`.
- The strip is one `.c-glass-panel` row: the count text start-aligned, the button at the end; text and button are the existing styles of the impact panel and `.c-btn-ghost`. No new `.c-*` class, so `src/styles.scss` is not touched, and the popup has no stylesheet of its own: the message box is a `textarea.c-input` with `rows="12"`, `dir="rtl"` and `readonly`; numbers are in `dir="ltr"` spans.
- The popup's title is "בקשת זיכוי מהספק"; the lines are a plain list, one row per line (checkbox, name, then the numbers); on a phone the rows stack. Buttons at the bottom as `.c-modal-actions`: the primary button is "שליחה בוואטסאפ".
- The message wording is the dictionary below, so the owner can read it in the box before sending; the box is read-only (a change means unchecking a line or typing a quantity; to rewrite it the owner copies it first). The text is Hebrew only, like the supplier order message.
- New dictionary keys (append only, Hebrew): `credit_request_title` "בקשת זיכוי מהספק"; `credit_request_open` "בקשת זיכוי"; `credit_request_strip` "{count} פריטים חויבו מעל המחיר המוסכם"; `credit_request_strip_hint` "המחיר המוסכם הוא המחיר שהיה שמור לספק הזה במוצר לפני החשבונית."; `credit_request_qty` "כמות שחויבה"; `credit_request_whatsapp` "שליחה בוואטסאפ"; `credit_request_whatsapp_no_phone` "לספק אין מספר וואטסאפ תקין"; `credit_request_copy` "העתקה"; `credit_request_copied` "ההודעה הועתקה"; `credit_request_copy_failed` "ההעתקה נחסמה בדפדפן. סמנו את ההודעה והעתיקו ידנית"; `credit_request_no_lines` "סמנו לפחות שורה אחת"; `credit_request_total` "סה״כ לזיכוי: {amount}"; `credit_request_total_partial` "סה״כ לזיכוי (לפחות): {amount}"; `credit_request_greeting` "שלום {supplier},"; `credit_request_intro_invoice` "בבדיקת חשבונית {number} מתאריך {date} מצאנו הבדלים מול המוסכם:"; `credit_request_intro_invoice_plain` "בבדיקת החשבונית האחרונה מצאנו הבדלים מול המוסכם:"; `credit_request_intro_delivery` "בבדיקת האספקה מתאריך {date} מצאנו הבדלים:"; `credit_request_intro_delivery_plain` "בבדיקת האספקה האחרונה מצאנו הבדלים:"; `credit_request_line_price` "• {name}: חויבנו {charged} ל{unit} במקום {agreed} שהוסכם (הפרש {diff}, {pct})"; `credit_request_line_price_qty` "• {name}: חויבנו {charged} ל{unit} במקום {agreed} שהוסכם (הפרש {diff}) × {qty} {unit} = {amount}"; `credit_request_line_short` "• {name}: חסרו {qty} {unit}"; `credit_request_line_damaged` "• {name}: {qty} {unit} הגיעו פגומים"; `credit_request_line_amount` " ({amount})"; `credit_request_closing` "נשמח לקבל זיכוי או חשבונית מתוקנת. תודה, {business}".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write the gap rule and the message text — `priceGap`, `CreditLine`, `lineAmount`, `creditTotal`, `buildCreditRequestMessage(header, lines, t)` and `creditLinesFromReceipt(receipt)` as pure functions (no `any`, single quotes, no semicolons), the message built like `buildOrderMessage` with the right-to-left mark and `unitLabel`, `formatDate`, `formatMoney`, `formatPct1`; the spec file covers every case named in Done-when — src/app/shared/credit-request-dialog/credit-request.util.ts, src/app/shared/credit-request-dialog/credit-request.util.spec.ts
- [x] A2: Build the popup — standalone `CreditRequestDialogComponent` (`OnPush`, signals only, `inject()`, `input()` / `output()`) on `app-modal-shell`: checked ids and typed quantities as signals, the message and the total as `computed()`, the WhatsApp and copy actions as described in Functional Requirements (copy with the clipboard, refusal selects the box text and shows `credit_request_copy_failed` through `UserMsgService`), `[appDisabledWhy]` on the two buttons; the spec covers the popup cases of Done-when — src/app/shared/credit-request-dialog/credit-request-dialog.component.ts, src/app/shared/credit-request-dialog/credit-request-dialog.component.html, src/app/shared/credit-request-dialog/credit-request-dialog.component.spec.ts
- [x] A3: Show the strip after an invoice is saved — in `saveAll`, from the rows as they were sent (skipping rows with another supplier's old price added as a new source, held rows, new products, equal or lower prices), set the gap lines, the supplier (name and number) and the reference in signals before the form is cleared; clear them wherever `impact_` is cleared; draw the strip under the impact panel only for a user who may edit money; open and close the popup with a signal; add spec cases for the strip and the exclusions — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] A4: Add the button to past receipts — for the owner or consultant, on each past receipt with `creditStatus` not `received` and at least one line from `creditLinesFromReceipt`, a "בקשת זיכוי" button that opens the popup with the order's supplier, the receipt's date and the business name; add spec cases (shown for a damaged line, a closed shortage and a higher paid price; not shown for a plain receipt, after the credit was received, or for staff) — src/app/pages/receiving/receiving.page.ts, src/app/pages/receiving/receiving.page.html, src/app/pages/receiving/receiving.page.spec.ts
- [x] A5: Add the texts and register the new pieces — the dictionary keys of UI/UX Notes (append only); one line each for the popup (family modal-shell) and the util (family helpers) in `docs/brain/component-families.md` and `docs/brain/inventory.md` (append), and a line for the new folder in `src/app/shared/breadcrumbs.md` — public/assets/data/dictionary.json, docs/brain/component-families.md, docs/brain/inventory.md, src/app/shared/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 844 (the price the import sends is net of VAT and in the product's unit; the strip must use that price) and 846 (the receipt shape and the receiving page), and through them 843 and 845; `ModalShellComponent`; `PermissionService`; `BusinessService`; `KitchenStateService` (suppliers); `UserMsgService`; `waLink`, `toWhatsAppPhone`, `unitLabel`, `formatDate`.
- New files needed: the util and its spec, the popup's three files (all under `src/app/shared/credit-request-dialog/`).
- Model changes: none. No stored shape changes.
- Backend / API: none. No route, no request, no server test.
- Auth and validation: money-gated on the client with the permission checks the two screens already use; the server already removes money fields from receipts for staff, so a staff client has no prices to build a line from.
- Security surface: the message contains the owner's prices and the business name and goes only where the owner sends it (his own WhatsApp or clipboard); nothing is logged except, on a copy failure, the fact that the clipboard was refused (no prices, no names); `window.open` is called with `noopener`; the phone is turned into a link only through `waLink`.
- Data / migration: none.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; logical CSS only (no stylesheet is added); Hebrew through `translatePipe` + `dictionary.json`; `pnpm run lint:icons` safe (the popup uses no new icon).

## Out of Scope
- A credit-note record, a ledger of credits owed, "credit received" tracking for price gaps, or a report of what suppliers owe (follow-up if the pilot asks; plan 846 already tracks the credit for short and damaged goods).
- Rebuilding a gap later from a saved invoice (the saved invoice line has no old price): follow-up, would add `prevPrice` to the invoice line and a button in the invoices list.
- Sending the request by email from the server (the supplier email is plan 855's; a credit request by email is a follow-up) and a rewritable message box.
- An agreed price set by hand or a price contract with an end date, per-supplier price lists with validity, and price-gap alerts when typing a price by hand.
- Quantities read from the invoice photo: the popup asks for the quantity on a price line instead (a follow-up could prefill it from the invoice line).
- Choosing which supplier a kitchen orders from (open plan 806 stays possible; this plan does not touch supplier choice in ordering).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: program-plan.md A10 (rides with audit-C.md C-03 and C-05). Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: "agreed price" is the supplier's price already saved on the product before the invoice; a price saved from another supplier is not an agreement, so adding this supplier as a new source gives no gap line.
- behaviour: every rise of 0.01 or more is a gap line, not only rises past the business's rise-alert percent; the owner unchecks a line he accepted. The existing rise alert and its confirm are unchanged.
- behaviour: the quantity on a price line is typed in the popup (empty at the start); without it the line shows the per-unit difference and the total is marked "לפחות".
- behaviour: on a receipt, missing units count as a shortage only when the receipt closed the order (the supplier will not send the rest), the same rule plan 846 uses for its credit due; a price gap on a receipt line uses the received quantity.
- behaviour: the message box is read-only and the message is rebuilt from the checkboxes and quantities; to word it differently the owner copies it first.
- behaviour: sending is WhatsApp or copy; there is no share sheet fallback, because the supplier-orders share fallback is for a chef who has no number to send to, and here the copy button covers it.

- Evidence: pnpm run lint -> exit 0 (0 errors); pnpm run build -> exit 0; focused ng test (util, dialog, import, receiving, supplier-picker specs) -> 133 SUCCESS. Full test:ci first run: 4695 pass, 2 fail (own no-permission spec case, fixed; SupplierPicker geometry case, passes alone — load flake).
- [ui] cards: all [human]; no e2e written (no [ui]-tagged item).
- scope extended: _shared/debt-baseline.json — advisor approved; reuse-copy.tooltip 202 to 203 (count already 203 on run branch)
