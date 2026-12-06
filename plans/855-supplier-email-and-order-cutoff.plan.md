# Plan 855 — Supplier email address, order cutoff time, and sending an order by email

Status: draft
Depends-on: 845
Snapshot: 3fb9ade1

## Problem Statement
A supplier in FoodVibe has a name, a contact person, a phone, delivery days, a minimum order and a lead time. It has no email address and no "order by" hour (audit C-06, program-plan A2). Plan 845 saves a supplier order and sends it by WhatsApp, the share sheet or a copy. Many wholesalers take orders by email, not WhatsApp, and many close the day's orders at a fixed hour (for example 14:00); today the chef has nowhere to record either, and cannot send an order by email from the app.

This plan adds both fields to the supplier and a third way to send: a button «שליחה במייל» on a supplier's order card. The server sends the order text to the supplier's saved address through the email service plan 789 built (`server/services/mail.js`, `sendMail`). When the email goes out, the order is marked sent exactly like a WhatsApp send in plan 845 (status «נשלחה», the time, a copy of the lines as sent), so the «השתנתה מאז השליחה» warning and «שליחת עדכון» work on it too.

The cutoff hour is only stored here. Plan 847 already reads a supplier field `orderCutoffTime` (`HH:MM`) to show «להזמין עד … בשעה …» and to push "today" out when the hour has passed; this plan creates that field under exactly that name, so 847's cutoff lines start working once this plan is built.

Facts verified in the code (`origin/orch/pilot-1b`, 2026-12-04):
- `shared/schemas/entities/supplier.schema.ts` is a strict object with no `email` and no cutoff field; `src/app/core/models/supplier.model.ts` mirrors it. Both new fields are optional, so every saved supplier stays valid and nothing is migrated.
- The supplier form (`src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts` / `.html`) writes `payload = { nameHebrew, contactPerson, phone, deliveryDays, minOrderMov, leadTimeDays }` and saves with `{ ...supplier, ...payload }`, so a field the person empties is saved as removed. The dictionary already has `email` («אימייל»).
- `server/services/mail.js` `sendMail({ to, subject, html, text })` posts to Brevo or Resend, never throws, and returns `{ ok: true }`, `{ ok: true, skipped: true }` (no key, not production: only logs) or `{ ok: false, error }` (`MAIL_NOT_CONFIGURED` in production without a key). It has no reply-to field; a reply goes to `MAIL_FROM`, a no-reply address. This plan adds an optional `replyTo` so the supplier's answer reaches the chef.
- `server/utils/user-email.js` `hasRealEmail(user)` tells a real address from the staff placeholder (`@staff.foodvibe.invalid`). The user model stores `email`.
- Plan 845 (draft, `Depends-on: 843`) adds the `purchaseOrders` record with `sentVia` limited to `whatsapp` | `share`, the schema file `shared/schemas/entities/purchase-order.schema.ts`, the client model `src/app/core/models/purchase-order.model.ts`, and `PurchaseOrderDataService` (`src/app/core/services/purchase-order-data.service.ts`). This plan builds on them and widens `sentVia` by one value, `email`. Where 845's draft names a method this plan calls (saving or finding the card's order before a send), the builder reads the saved 845 code; the behaviour needed is only "the card has a saved order with an id".
- Server routes are mounted in `server/app.js` (`app.use('/api/v1/events', eventsRouter)` style); the client keeps every backend path in the `API` object of `src/app/core/services/http-storage.adapter.ts`. `server/routes/events.js` is the pattern for a route that loads a document with `scopeFilter` + `LIVE`, checks it with `assertCan` and `checkStoredDoc`, and writes with `actorOf`.

## Goals & Success Criteria
**Primary:** the owner types a supplier's email and order cutoff hour in the supplier form; on the supplier's order card «שליחה במייל» mails the order to that address, and the order shows «נשלחה».

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/purchase-order-email.test.js` with these cases passing by name: "a supplier saves with an email and a cutoff time", "a supplier with a bad email or a cutoff of 25:99 is 400", "a supplier without either field still saves", "the email send mails the order to the supplier's saved address and marks it sent", "the mail has no prices and no other supplier's lines", "an update send puts the change lines in the mail", "a supplier without an email is 422 and nothing is sent", "an order of another business is 404", "when the mail service fails the order stays unsent and the answer is 502", "in development without a mail key nothing is sent and the order stays unsent", "the sender's real email is the reply-to and a staff placeholder is not", "a staff member can send but the order keeps no price", "sending twice within a minute is refused", "the mail text escapes html in a product name" and, for `sendMail`, "reply-to is sent in the Brevo body" and "reply-to is sent in the Resend body".
- [auto] `pnpm run test:ci` exits 0, including `src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` (the email button shows only for a supplier with an email; pressing it saves the order, calls the email send, shows «ההזמנה נשלחה במייל» and the chip «נשלחה»; a server refusal shows «השליחה במייל נכשלה» and leaves the order unsent; the not-configured answer shows its own message; an unsaved event shows the disabled tooltip; an update send passes the change lines).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/855-supplier-email-and-order-cutoff.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/855-supplier-email-and-order-cutoff.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] As the owner, open a supplier (Suppliers, then a supplier's edit page): the form shows «אימייל» and «שעה אחרונה להזמנה». Type `orders@example.com` and `14:00`, save, reopen: both are still there. Type `not-an-email`: a red message «כתובת אימייל לא תקינה» shows and the supplier does not save.
- [human] Open a saved event's «הזמנות לספקים»: the card of that supplier has «שליחה במייל»; a supplier with no email shows no such button (WhatsApp and copy stay). Needs `MAIL_API_KEY`, `MAIL_FROM` set in the server environment by the Human (plan 789); the address used for the check must be one the Human can read. Press «שליחה במייל»: the message «ההזמנה נשלחה במייל אל orders@example.com» shows, the card shows «נשלחה», and the mail arrives with the lines and quantities, no prices, and replying to it goes to the owner's own address.
- [human] Without a mail key (a slot's default): press «שליחה במייל»: the yellow message «שירות הדואר עוד לא הוגדר — ההזמנה לא נשלחה» shows and the card does not become «נשלחה».
- [human] After a sent order, change the event's guest count, reopen the dialog: the card shows «השתנתה מאז השליחה»; press «שליחת עדכון» next to «שליחה במייל» (the email update): the mail's subject starts «עדכון להזמנה» and lists the changes.
- [human] With the server stopped after the dialog opened, press «שליחה במייל»: the red message «השליחה במייל נכשלה» shows and the card does not become «נשלחה».
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: «שליחה במייל» on a not-yet-saved event shows «שמרו את האירוע קודם».
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: the «שעה אחרונה להזמנה» field's hint on the supplier form.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: the supplier form's new fields and the order dialog's new button.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: «שליחה במייל» on an unsaved event.

## Execution Mode
- Parallel: no with plans 845 (same dialog, same `PurchaseOrder` schema and service files: build 845 first) and 847 (reads the cutoff field this plan adds; it works without it, so 845, then 855, then 847 is the best order, but 847 does not wait). `public/assets/data/dictionary.json`, `server/breadcrumbs.md` and `server/app.js` are append-only here.
- Concurrent plans: 851, 852, 853, 856 — any that do not touch the supplier form, the supplier-orders folder, the purchase-order files or `server/services/mail.js`.
- Isolated DB: no — optional fields only; no data is reshaped.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/supplier.schema.ts
shared/schemas/entities/purchase-order.schema.ts
src/app/core/models/supplier.model.ts
src/app/core/models/purchase-order.model.ts
src/app/core/services/http-storage.adapter.ts
src/app/core/services/purchase-order-data.service.ts
src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts
src/app/pages/suppliers/components/supplier-form/supplier-form.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
server/routes/purchase-orders.js
server/services/mail.js
server/app.js
server/breadcrumbs.md
server/test/purchase-order-email.test.js
public/assets/data/dictionary.json
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-1: preserves — the new route loads the order and the supplier only through `scopeFilter(req)` (the business in the token), checks `assertCan(req, res, 'edit', { type: 'purchaseOrders', doc })` before it sends or writes, and stamps nothing from the request; staff may send but the saved order carries no prices (plan 845's money fields), and the mail text never contains a price at all.
- INV-2: preserves — every read and write is scoped by the token's `businessId`; the test proves another business's order is 404; the route reads no master document and writes only the caller's order; `mail.js` (under `server/services/**`) changes only by an optional reply-to.
- INV-4: preserves — the two new supplier fields and the new `sentVia` value are defined once in `shared/schemas/`; the stored order is checked with `checkStoredDoc` before it is written; the body of the send route is checked by a Zod schema in the route's own file (the change lines list, at most 20 strings of 200 characters).
- INV-none beyond these: no other invariant's `Touches` globs are reached.

## Reuse Check
- `server/routes/purchase-orders.js` — family: http — rung: 3 — why: the one dedicated endpoint this feature needs (an email send must run on the server, with the mail key); it follows `server/routes/events.js` (`loadEvent`, `assertCan`, `checkStoredDoc`) and reuses `sendMail`, `hasRealEmail`, `scopeFilter` and `createRateLimiter`; the plain CRUD of orders stays on the generic API of plan 845.
- email send method on `PurchaseOrderDataService` — family: entity-data-service — rung: 1 — why: a method on the service plan 845 creates; no new service.
- the «שליחה במייל» button and the form fields — family: form-field — rung: 1 — why: the card's existing button style (`c-btn-ghost`) and the form's existing `app-form-field` + `c-input`; no new component and no new `.c-*` class.

## Adopt Check
- none — why: no npm package; the mail goes through the plan 789 service and the text is built with template strings and one small HTML-escape function.

## Defaults
- house-tooltip — applies — how: the disabled reason on «שליחה במייל» and the cutoff field's hint use `[appDisabledWhy]` and `[appTooltip]`, never a browser `title`.
- hints-in-tooltips — applies — how: the explanation of the cutoff hour is a tooltip beside its label, not printed text.
- loading-and-error-states — applies — how: a failed send shows «השליחה במייל נכשלה» (or the not-configured message) and the dialog stays usable; the button is disabled with `aria-busy` while the send runs.
- unsaved-changes-on-leave — applies — how: the supplier form already has the leave guard (`useUnsavedChanges` + `canDeactivate`); the new controls join the same form group, so they are covered.
- disabled-explains-why — applies — how: «שליחה במייל» on an unsaved event shows «שמרו את האירוע קודם» through `[appDisabledWhy]`.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive dismisses on tap.
- house-keyboard-focus — applies — how: the new inputs and button are native controls with the shared focus ring.
- modal-centered — applies — how: the order dialog is the existing `app-modal-shell`; nothing is added outside it.
- modal-scrollable — applies — how: the new button sits in the card's action row inside the shell's scrolling body.
- confirm-destructive-action — exception — why: nothing is deleted; a send is the chef's explicit press and an email cannot be recalled, so the button text says it sends.
- empty-state-on-list — exception — why: no list is added.
- unit-dropdown-add — exception — why: no unit dropdown is added.
- leave-and-return — exception — why: no link leaves the page.
- app-list-container — exception — why: no list or page header is added.
- one-breakpoint-set — exception — why: no `@media` and no scss file is touched.
- anchored-popup — exception — why: no popup is added; the tooltip is the shared one.
- house-column-carousel — exception — why: no table is added.
- house-sideways-row — exception — why: no row of chips is added.
- row-action-icons — exception — why: no row action icon is added; the new action is a text button on the card like the existing ones.
- live-summary — exception — why: nothing is typed that changes a total.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — exception — why: no scroll area is added.
- loader-centered — exception — why: no loader is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `sendMail` and `parseFrom` in `server/services/mail.js`; `hasRealEmail` in `server/utils/user-email.js`; `scopeFilter` in `server/utils/business-scope.js`; `checkStoredDoc` in `server/middleware/validate.js`; `API` in `src/app/core/services/http-storage.adapter.ts`; `supplierSchema` and `Supplier`; plan 845's files `shared/schemas/entities/purchase-order.schema.ts` (`sentVia`), `src/app/core/services/purchase-order-data.service.ts` and `src/app/core/models/purchase-order.model.ts`. If 845 named the sent-via field or the service differently, use its names.

## User Stories
- As a catering chef, I want to save a supplier's email address, so that I can order from suppliers who do not use WhatsApp.
- As a catering chef, I want to send the order by email from the order card, so that I do not copy and paste it into my mail.
- As a catering chef, I want the supplier's reply to come to my own mailbox, so that I see his answer.
- As a catering chef, I want to record the hour a supplier stops taking the day's orders, so that the app can warn me before I miss it.
- As an owner, I want staff to be able to send an order without ever seeing prices in it, so that money stays hidden as today.

## Functional Requirements

### Must Have (P0)
- [ ] **Supplier fields:** `email` (optional, trimmed, at most 200 characters, one address in the shape `x@y.z` with no spaces) and `orderCutoffTime` (optional string `HH:MM`, 24-hour, `00:00` to `23:59`; exactly this name, plan 847 reads it) on the supplier schema and the client model. A supplier saved without them stays valid. A value that does not match is 400.
- [ ] **Supplier form:** two inputs after the phone: «אימייל» (`type="email"`, a field error «כתובת אימייל לא תקינה» through the form-field error slot, validated when the person leaves the field and on save) and «שעה אחרונה להזמנה» (`type="time"`, with a tooltip hint «אחרי השעה הזאת ספק לא מקבל הזמנות ליום הבא»). Empty fields are saved as removed (the payload sends them as undefined, like the phone). Saving an invalid email stops the save and marks the field.
- [ ] **Email send route:** `POST /api/v1/purchase-orders/:id/send-email` (new route file, signed-in members, module-independent like plan 845's orders), body `{ update?: boolean, changes?: string[] }` (a Zod schema; `changes` at most 20 strings of 200 characters; anything else is 400). It loads the order scoped to the caller's business (not found, or not live: 404), checks `assertCan 'edit'`, loads the order's supplier from the same business and reads its saved email (the address is never taken from the request), and answers 422 `SUPPLIER_NO_EMAIL` when there is none or it is not a valid address. It builds the mail on the server from the saved order: greeting, the business name, the event name and date (read from the first event of the order when it still exists), one line per order line (name, quantity, unit, and the purchase pack text when the order has it), and for an update the change lines first. **No price, total or cost is ever written into the mail.** Subject: «הזמנה מ-{business} — {event} {date}», or for an update «עדכון להזמנה — {business} — {event} {date}». The HTML copy escapes every user text. Hebrew texts live in the route file's own constants.
- [ ] **Reply-to:** `sendMail` takes an optional `replyTo` (an address) and adds it to the Brevo body (`replyTo: { email }`) and the Resend body (`reply_to`); with none, the bodies are exactly as today. The route passes the signed-in user's own email when `hasRealEmail(user)`, and nothing for a staff member with the placeholder address.
- [ ] **After the mail:** `{ ok: true }` → the order becomes `sent`: `sentAt` now, `sentVia: 'email'`, `sentLines` = the order's lines without prices, `sendCount` + 1; the stored order is checked with `checkStoredDoc`; the answer is `{ order, sentTo }`. `{ ok: true, skipped: true }` (no mail key, not production) → 200 `{ sent: false, reason: 'MAIL_NOT_CONFIGURED' }`, the order untouched. `{ ok: false }` → 502 `{ error: 'MAIL_FAILED' }` (503 `MAIL_NOT_CONFIGURED` when that is the error), the order untouched. The log line names the order id and the result, never the address or the body.
- [ ] **Rate limit:** at most 10 sends per user per 15 minutes, and the same order at most once per 60 seconds (429 `TOO_SOON`), so a double press never mails the supplier twice.
- [ ] **Order schema:** `sentVia` accepts `email` too (`whatsapp` | `share` | `email`), in the shared schema and the client model.
- [ ] **Order card:** a card of a supplier with a valid email shows «שליחה במייל» next to the WhatsApp button. Pressing it saves the order first (plan 845's save-or-update path), and only when that save worked calls the send; success → the message «ההזמנה נשלחה במייל אל {email}», the order is refreshed in the dialog and the card shows «נשלחה»; a mail-not-configured answer → the warning «שירות הדואר עוד לא הוגדר — ההזמנה לא נשלחה»; any other failure → the error «השליחה במייל נכשלה» and nothing else changes. Disabled with «שמרו את האירוע קודם» while the event has no id, and while a send runs. On a card whose order changed since sent, the update button sends the email as an update (`update: true` and the change lines the dialog already shows) when the chef presses «שליחת עדכון במייל», shown next to the WhatsApp update button.
- [ ] **Staff:** staff see and use the button; their saved order has no prices (plan 845); the mail has none for anyone.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: none — two fields added to the existing supplier form and one button to the existing order dialog; no page or route is added.
- RTL; logical properties only; no new CSS class: the form uses `app-form-field` and `c-input`, the button `c-btn-ghost c-btn-ghost--sm`; no scss file is touched.
- Dictionary keys to append (section `general`; the existing `email` («אימייל») is reused for the label): `supplier_order_cutoff` («שעה אחרונה להזמנה»), `supplier_order_cutoff_hint` («אחרי השעה הזאת ספק לא מקבל הזמנות ליום הבא»), `supplier_email_invalid` («כתובת אימייל לא תקינה»), `purchase_order_send_email` («שליחה במייל»), `purchase_order_send_email_update` («שליחת עדכון במייל»), `purchase_order_email_sent` («ההזמנה נשלחה במייל אל {email}»), `purchase_order_email_failed` («השליחה במייל נכשלה»), `purchase_order_email_not_configured` («שירות הדואר עוד לא הוגדר — ההזמנה לא נשלחה»). The existing `supplier_move_save_first` («שמרו את האירוע קודם») is reused.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give a supplier an email and a last-order hour that the server checks — optional `email` and `orderCutoffTime` (`HH:MM`) with the limits above, mirrored on the client model — shared/schemas/entities/supplier.schema.ts, src/app/core/models/supplier.model.ts
- [x] A2: Let an order record that it went by email — add `email` to the allowed ways an order was sent, on the server schema and the client type — shared/schemas/entities/purchase-order.schema.ts, src/app/core/models/purchase-order.model.ts
- [x] A3: Add the two fields to the supplier form — the email with a clear error, the hour with a tooltip hint, both saved and removable, covered by the form's leave guard — src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts, src/app/pages/suppliers/components/supplier-form/supplier-form.component.html
- [x] A4: Let the mail service set a reply address — an optional `replyTo` in both provider bodies, unchanged output without it — server/services/mail.js
- [x] A5: Build the email-send endpoint — the route with its body check, order and supplier lookup in the caller's business, the no-price text and escaped HTML, the reply-to, the sent mark, the two limits and the failure answers above; mount it; add its row to the server folder map — server/routes/purchase-orders.js, server/app.js, server/breadcrumbs.md
- [x] A6: Test the endpoint and the reply-to against a real test database with the mail call stubbed — the fifteen cases named in Done-when, using `vi.spyOn(mail, 'sendMail')` the way the existing team-invite test stubs it, and the two `sendMail` body cases with a stubbed `fetch` — server/test/purchase-order-email.test.js
- [x] A7: Give the client the send call — the path in the shared `API` list and an `emailOrder(orderId, { update, changes })` method on the order service that returns the refreshed order or the failure kind — src/app/core/services/http-storage.adapter.ts, src/app/core/services/purchase-order-data.service.ts
- [x] A8: Add «שליחה במייל» to the order cards — shown only with a supplier email, save-then-send, the three outcomes with their messages, the unsaved-event tooltip, the busy state, the email update button on a changed card; spec for each flow in Done-when — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
- [x] A9: Add the new on-screen texts — the eight keys above — public/assets/data/dictionary.json

## Technical Considerations
- Dependencies: plan 845 (the saved order, its schema, model and service), plan 789 (`sendMail`, `hasRealEmail`, the `MAIL_*` env vars), `server/routes/events.js` as the route pattern, `createRateLimiter`, `checkStoredDoc`, `assertCan`.
- New files needed: `server/routes/purchase-orders.js`, `server/test/purchase-order-email.test.js`.
- Model changes: `Supplier` gains `email?` and `orderCutoffTime?`; `PurchaseOrder.sentVia` gains `email`. Nothing else changes.
- Backend / API: one new route, `POST /api/v1/purchase-orders/:id/send-email`; no change to the generic data API.
- Auth and validation: `verifyToken`; `assertCan 'edit'` on the loaded order; Zod body check; the recipient is read from the stored supplier of the caller's business, never from the request, so the endpoint cannot mail an arbitrary address; the mail text is built from the stored order (only the change lines come from the client, length-limited and HTML-escaped).
- Security surface: it sends mail to a third party, so the limits above (10 per user per 15 minutes, once per order per minute) apply; no secret is read or logged; the address and body never reach a log; the supplier's address is personal data stored on the supplier, visible to the same members who already see its phone.
- Data / migration: none; both supplier fields are optional.
- Project checks: `server/breadcrumbs.md` gets the new route's row (`core/services` and `core/models` get no new file); new user texts through `translatePipe` and the dictionary; signals only, `inject()`, no `any`; `.ts` single quotes, no semicolons (the server's `.js` follows the file it edits).
- Env: `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM` are plan 789's and are set by the Human; with no key outside production the send is skipped and the order stays unsent, so a slot and the tests need no key.
- Plan 806: the email goes to the supplier of the order the card already has; this plan does not choose suppliers, so 806 can later change who a line goes to without touching it.

## Out of Scope
- Showing «להזמין עד … בשעה …», the "too late" warning and the next delivery day from the cutoff hour: plan 847 (it reads `orderCutoffTime`; this plan only stores it).
- A reminder or alert when the cutoff hour is close, and any sending on a schedule: follow-up.
- Attaching a PDF or a spreadsheet to the mail, a mail template editor, the supplier's reply showing inside the app, a copy of the mail to the chef: follow-up.
- Sending one email for several events or several suppliers at once (K-01): follow-up.
- More than one email address per supplier, and a separate "orders" address from the contact address: follow-up (one address, `email`).
- Per-supplier sending preference (always email, always WhatsApp): follow-up; the chef picks the button each time.
- Supplier minimum order, delivery days and lead time (already stored; shown by 847).
- Choosing suppliers by kind of goods (plan 806, a design placeholder) and stopping a carton price from overwriting a per-kg price (A3).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-06 (with program-plan A2). Decisions: Human 2026-12-01 / 2026-12-03.
- Run order: 845, then 855, then 847 (847 works without this plan and reads `orderCutoffTime` once it exists). 845's draft lists «supplier email, cutoff and email sending» as a follow-up for exactly this plan.
- Size: 17 files in scope (the limit is about 15): two of them are append-only (`dictionary.json`, `server/breadcrumbs.md`), one is `server/app.js` (one mount line), one is a one-line addition to the shared `API` list, and the test file counts as one. No file is shared with plan 845's scope except the three it created (`purchase-order.schema.ts`, `purchase-order.model.ts`, `purchase-order-data.service.ts`) and `supplier-orders.component.*`, so 855 must run after 845 is built.
- behaviour: the email is built and sent on the server from the saved order, never from text the browser sends, so the endpoint cannot be used to mail arbitrary text or addresses.
- behaviour: no price, total or cost appears in the mail, for owner or staff alike (a supplier's own price list is his business; the chef's cost estimate is not for him).
- behaviour: with no mail key outside production the send is skipped and the order is NOT marked sent, so a slot never shows a sent order nobody received.
- behaviour: the reply goes to the signed-in user's own email through reply-to; a staff member with no real email sends with no reply-to (the supplier then answers to the no-reply sender).
- behaviour: the mail text is Hebrew only, like the WhatsApp text today.
- behaviour: the cutoff hour has no time zone; it is the supplier's local hour as typed, and 847 compares it with the device's clock.
- behaviour: one email address per supplier; a send to a supplier without one is not offered (no button), not an error dialog.
- Build evidence: `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); `vitest server/test/purchase-order-email.test.js` → 17 passed; supplier-orders spec → 35 of 35; `pnpm run test:ci` → 4611 of 4612, the one failure (`readImportFile says unreadable for a broken xlsx`, 5 s timeout under load) passes alone (19 of 19, rerun once).
- behaviour: the email button reuses the registered `send` icon (the `mail` icon is not in `app.config.ts`, which is outside the scope) — reverse: register `Mail` in `app.config.ts` and use it.
- behaviour: the cutoff field's hint is a tooltip on the time input (`[appTooltip]`), not text under it.
- scope extended: docs/brain/component-families.md — one line for the new route under ### http (approved by the advisor, 855-1).
- Resume (855-2, judgment tier, 2026-12-06): no code change needed. `pnpm run test:ci` → exit 0, TOTAL: 4625 SUCCESS; `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); every node check → exit 0 (SCOPE ok, KIT_CHECKS ok, ARCH ok, REUSE ok, log-query SKIP). `pnpm run test:server` failed for the environment twice: run 1 had worker spawn crashes (exit 0xC0000142, 184 errors); run 2 → 3632 passed, 4 files failed (2 mongodb-memory-server "Instance failed to start within 10000ms", plus ai-logistics-extract and menu-design-from-words), none of them in this plan's files. Each of the 4 files run alone → exit 0 (8/8, 7/7, 10/10, 16/16); purchase-order-email.test.js alone → 17/17.
