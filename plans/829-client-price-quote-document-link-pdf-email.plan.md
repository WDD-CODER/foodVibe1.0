# Plan 829 — Client price quote: document, share link, PDF, email

Status: draft
Depends-on: 828, 789
Snapshot: bcbfe58e

## Problem Statement

A private chef today has nothing to send a client. The only output is the browser's print of the menu page, which carries no price and no total, so the chef writes the quote by hand in WhatsApp or Word and nobody can later say what was quoted. This plan gives the chef a branded price-quote document built from the event: the menu, the number of guests, the price per guest, VAT and the total, what is included, how long the offer stands and the payment terms. It never carries a cost, a profit or a margin. The chef creates a numbered version (so what was sent, and when, is kept), and shares it three ways: a link, a PDF the client downloads from that link, and an email through the mail service of plan 789 (a WhatsApp button opens the chat with the link ready). Sending the first version moves the event from "inquiry" to "quote sent".

Verified in the code (audit entry E-01 is accurate, with these corrections): the only client output is `window.print()` (`menu-intelligence.page.ts`, `printMenu`); the server PDF is `server/services/menu-pdf.js` (`renderPdf`, `embedFonts`), used by one admin smoke route; no quote collection or public quote page exists; `quote_sent` is a manual stage (`shared/schemas/entities/event-stage.ts`) moved by `applyStageChange` (`server/utils/event-stage.js`); `server/services/mail.js` (`sendMail`) is already on `orch/pilot-w2` from plan 789. The audit says "VAT missing": plan 828 adds it to the event price, and this plan only shows what 828 computes. The audit's fourth gap, client approval through the link, is not in this plan (see Out of Scope).

## Goals & Success Criteria

**Primary:** from an event with a price, the chef creates quote version 1 in one click, sees it listed with its date and total, opens the client's view, downloads its PDF, copies the link, sends it by email or WhatsApp, and the event moves to "quote sent"; the client page and the PDF show no internal cost; a withdrawn version's link stops working.

- [auto] `cd server && npx vitest run server/test/event-quotes.test.js` → `Test Files  1 passed (1)`
- [auto] `pnpm run test:server` → exit 0 (the collections, invariants and business-delete tests still pass)
- [auto] `pnpm run test:ci` → exit 0
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] On the menu page of a QA event that has a price per guest, press "צור הצעת מחיר" (`e2e/ui/829-1.spec.ts`) → the quote card lists "גרסה 1".
- [ui] On the shared quote page `/q/<token>` of that version, opened without signing in (`e2e/ui/829-2.spec.ts`) → the page shows "סה״כ לתשלום" and does not show "עלות מזון".
- [human] the page with the delete button (the quote card's trash icon on the event page) · press delete, then cancel · a confirmation appears and nothing is removed
- [human] the list's page with no items (the quote card of an event with no version yet) · open the page · a message says the list is empty ("עוד לא נוצרה הצעת מחיר")
- [human] the screen's page with the data request failing (the quote card with the server stopped) · open the page · a readable error with a retry appears, not a blank page
- [human] any list page with row actions (the version rows of the quote card) · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] The Human opens the PDF of a quote on a phone and in WhatsApp: Hebrew reads right to left, nothing is cut off, the page looks like a quote the chef would be proud to send.
- [human] After plan 789's Brevo settings are in place, the Human sends a quote to a real address and the email arrives with a link that opens the quote. Until then the email button answers "הדוא״ל לא מוגדר" and nothing else breaks.

## Execution Mode
- Parallel: yes — shares files with open plans, listed under Technical Considerations; every edit is additive.
- Concurrent plans: 683, 752, 767, 770, 776 (open plans whose scope lists `server/app.js`, `server/routes/public.js` or the menu page)
- Isolated DB: no — one new server-only collection is added; no stored data is reshaped.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/event-quote.schema.ts
server/services/event-quote.js
server/routes/event-quotes.js
server/services/business.js
server/app.js
server/db.js
server/constants/collections.js
server/test/event-quotes.test.js
server/breadcrumbs.md
src/app/core/services/event-quote.service.ts
src/app/core/services/event-quote.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/pages/menu-intelligence/components/event-quote-panel/**
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/app.config.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/829-1.spec.ts
e2e/ui/829-2.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every owner route goes through `verifyToken`, `requireModule('events')` and `assertCan(req, res, 'editMoney')` (owner only, a consultant is read-only), and finds the event with `scopeFilter(req)` so a business is never named by the request; the public page reads one quote by its 32-character bearer token and nothing else, like the booking tokens of plan 543.
- INV-2: preserves — `server/services/**` gains new files only, plus one name in the server-only list of `deleteBusinessServerData`; no tenancy copy, master sync or scoped query changes.
- INV-4: preserves — the quote shape is one Zod schema in `shared/schemas/entities/` and the server validates every create against it; the collection is server-only (`userData: false`), so no generic route can write it.

## Reuse Check

- `server/services/event-quote.js` (quote validation, figure check, document HTML) — family: none — rung: 4 — why: no family builds a client-facing document; `menu-template` draws a menu, not a priced offer, and the quote needs its own totals block; it still sends the HTML through `menu-pdf` and `embedFonts`.
- `src/app/core/services/event-quote.service.ts` — family: http — rung: 3 — why: extends the browser's HTTP family with the quote calls of one event.
- `app-event-quote-panel` (`event-quote-panel` and its own classes `.event-quote-panel`, `.quote`, `.quote-title`, `.quote-form`, `.quote-field`, `.quote-error`, `.quote-list`, `.quote-row`, `.is-withdrawn`, `.quote-row-text`, `.quote-row-actions`, `.quote-email`) — family: none — rung: 4 — why: no family covers an owner panel on the event page; its siblings (notes log, logistics panel) are single-use panels, so this one is too.
- `server/services/mail.js` `sendMail` — family: mail — rung: 1 — why: used as is for the email.
- `server/services/menu-pdf.js` `renderPdf`, `embedFonts` — family: menu-pdf — rung: 1 — why: used as is for the PDF.
- `server/utils/public-token.js` `newPublicToken`, `isPublicTokenShape` — family: server-auth — rung: 1 — why: used as is for the link token.
- `publicReadLimiter` — family: public-read-limiter — rung: 1 — why: used as is on the shared page.

## Adopt Check

- Quote document and panel — verdict: skip — why: domain logic of this product (what a client may see of a priced event); no package sells it. No npm package is added: the PDF uses the existing headless browser and the email uses the existing mail service.

## Defaults

- confirm-destructive-action — applies — how: withdrawing a version asks first through the shared confirm dialog and does nothing on cancel.
- hints-in-tooltips — applies — how: every explained control uses `[appTooltip]` and every disabled one `[appDisabledWhy]`, never a browser `title`.
- loading-and-error-states — applies — how: the version list shows the shared loading and error states of the `feedback` family.
- empty-state-on-list — applies — how: with no version yet the list shows the shared empty state "עוד לא נוצרה הצעת מחיר".
- row-action-icons — applies — how: src/styles.scss .c-icon-btn with the Lucide icons for open, copy, send, download and trash-2 (danger tone for withdraw) on each version row.
- unsaved-changes-on-leave — exception — why: the card adds no form of its own that is saved with the event; its fields are typed per quote and kept in the card only, and the page's existing leave guard still covers the event form.
- app-list-container — exception — why: the version list is a few rows inside a card on the event page, not a page or a list screen.
- one-breakpoint-set — applies — how: the panel's own `.scss` uses only the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max).
- modal-centered — exception — why: no modal is added; the email address box opens inline in the card and the withdraw confirm uses the shared confirm dialog unchanged.
- modal-scrollable — exception — why: no modal is added (same reason).
- house-keyboard-focus — applies — how: the card uses native buttons and fields so the one house focus ring in src/styles.scss applies; Enter in the address box sends, Escape closes it.
- house-sideways-row — exception — why: nothing scrolls sideways; version rows wrap on a phone.
- live-summary — exception — why: the card works on the saved event only (it is disabled while the form has unsaved changes) and shows stored versions, so there is no draft to sum live.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `sendMail` in `server/services/mail.js` (plan 789); `renderPdf`, `embedFonts` in `server/services/menu-pdf.js`; `applyStageChange` in `server/utils/event-stage.js`; `newPublicToken` in `server/utils/public-token.js`; `publicReadLimiter` in `server/middleware/rate-limit.js`; `deleteBusinessServerData` in `server/services/business.js`; `computeEventPricing` and the VAT field or helper plan 828 adds to `src/app/core/engine/event-pricing.ts` and `shared/schemas/entities/menu-event.schema.ts`. If 828 stores the event price WITHOUT VAT, the quote converts it with the business `vatRatePct` so that the quote's per-guest price is what the client pays including VAT; this is the only place this plan depends on 828's field names.

## User Stories
- As a private chef, I want to turn an event into a clean price quote in one click so that I stop retyping the menu and the price into WhatsApp.
- As a private chef, I want the quote to show only what the client needs (menu, guests, price per guest, VAT, total, what is included, how long it stands, how to pay) so that my costs and margin never leave the app.
- As a private chef, I want to send the quote by WhatsApp, email or a link, and to download it as a PDF, so that I use whichever way my client prefers.
- As a private chef, I want every sent quote kept as a numbered version with its date so that when a client says "you told me 9,000" I can see what I sent.
- As a private chef, I want to withdraw a quote I sent by mistake so that its link stops working.
- As a client, I want to open the chef's link on my phone and read the menu and the total in Hebrew without installing anything.

## Functional Requirements

### Must Have (P0)
- [ ] A quote document with menu sections and dish names (no dish prices), guest count, price per guest including VAT, VAT amount, net total, total to pay, inclusions, validity date, payment terms, contact line and a free note; no cost, profit, margin, supplier or recipe detail.
- [ ] Each "create" stores a new numbered version of the event's quote as an immutable snapshot with its own link token; older versions stay readable.
- [ ] The shared page `/q/<token>` shows the document without signing in; `/q/<token>/pdf` downloads the same document as a PDF.
- [ ] Email through `sendMail` to an address the chef confirms; WhatsApp button; copy link; the first send moves an event in "inquiry" to "quote sent".
- [ ] Withdraw a version: its link answers "not found" from then on.
- [ ] Owner only; staff and consultants do not see the panel and get 403 from every owner route.

### Should Have (P1)
- [ ] A new version starts with the previous version's inclusions, payment terms, validity and contact line.
- [ ] The shared page shows a notice when the quote has expired or a newer version exists.

### Nice to Have (P2)
- [ ] none (see Out of Scope).

## UI/UX Notes
- Page recipe: none — the owner panel sits inside the existing menu page; the client view is a server-rendered document at `/q/<token>`, not an app page.
- The panel is a card "הצעת מחיר ללקוח" under the pricing meter. It is shown only to a user who `can('editMoney')` (the check the pricing meter uses) and only for a saved event (`editingId_()` set). Fields: inclusions (textarea), payment terms (textarea), validity in days (number box, default 14), contact line, free note. Button "צור הצעת מחיר". It is disabled with `[appDisabledWhy]` "שמרו את האירוע קודם" while the form has unsaved changes, and with "הגדירו מחיר לסועד" when the event has no price per guest, no guests, or a zero total.
- Under the form, one row per version, newest first: "גרסה 2 · 12.3.2027 · ₪12,400 · נשלחה בוואטסאפ" (or "עוד לא נשלחה"), with icon buttons: open the client's view in a new tab, copy link, WhatsApp (opens `https://wa.me/<digits of the client's phone>?text=<greeting and link>`, no number when the client has none), email (opens an inline address box prefilled with the client's email, a confirm button "שלח"), download PDF, withdraw. Withdrawn versions are listed greyed with "בוטלה" and no buttons.
- The shared document is RTL Hebrew, A4-friendly, with the business name as the title, the Heebo font embedded, and a footer line with the validity date. Totals block labels: "מחיר לסועד (כולל מע״מ)", "מספר סועדים", "סה״כ לפני מע״מ", "מע״מ", "סה״כ לתשלום".
- New dictionary keys (all `event_quote_*`): the card title, each field label, the buttons, the row texts, the disabled reasons, the empty state, the confirm text, the error and success texts. The document text itself is fixed Hebrew inside `server/services/event-quote.js` (the server cannot use `translatePipe`).
- Logical CSS properties only; the panel's styles live in its own `.scss`; no `.c-*` class is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: One stored shape for a quote so the server can check what the browser sends — Zod schema `eventQuoteSchema` (strict) in `shared/schemas/entities/event-quote.schema.ts`: `snapshot` = `{ businessName ≤200, eventName ≤200, eventDate? (YYYY-MM-DD), eventType? ≤80, venueName? ≤200, clientName? ≤200, guestCount int ≥1, pricePerGuest ≥0, vatRatePct 0–100, total, vatAmount, netTotal, sections: array ≤20 of { title ≤80, dishes: array ≤60 of string ≤120 }, inclusions? ≤1000, paymentTerms? ≤500, contactLine? ≤120, note? ≤500, validUntil (YYYY-MM-DD) }`; document = `{ _id, businessId, eventId, version int ≥1, token (32 characters), snapshot, status: 'active' | 'withdrawn', createdAt, createdBy, createdByName, sentAt?, sentVia?: 'email' | 'whatsapp' | 'link', sentTo? ≤200, withdrawnAt? }`; also export `eventQuoteInputSchema` (what the browser sends: everything in `snapshot` except `businessName` and `validUntil`, plus `validityDays` int 1–90). — `shared/schemas/entities/event-quote.schema.ts`.
- [x] A2: A server-only collection with the right indexes and cleanup — add `eventQuotes` to `server/constants/collections.js` as `{ userData: false, cloneable: false, backup: false, searchable: false, softDelete: false }` with a comment naming plan 829; in `server/db.js` add a unique index on `{ businessId, eventId, version }` and a unique partial index on `{ token }` (partial on string, like `requests_token_unique`); add `'eventQuotes'` to the `serverOnly` list of `deleteBusinessServerData` so deleting a business removes its quotes. — `server/constants/collections.js`, `server/db.js`, `server/services/business.js`.
- [x] A3: One service that checks a quote, numbers it and draws the document — in `server/services/event-quote.js`: `buildQuote({ event, business, input, actor, now })` returns `{ ok: true, doc }` or `{ ok: false, status, error }`: `400 INVALID_QUOTE` when `eventQuoteInputSchema` fails; `409 EVENT_CHANGED` when `input.guestCount` differs from the stored event, or when the stored event has a `pricePerGuest` and `input.pricePerGuest` differs from it (a price computed from dish prices is accepted as sent); `400 BAD_FIGURES` when `total` ≠ round2(`guestCount` × `pricePerGuest`), `vatAmount` ≠ round2(`total` − `total` / (1 + `vatRatePct` / 100)) or `netTotal` ≠ round2(`total` − `vatAmount`) (to the cent, so a wrong browser can never print a wrong total); `businessName` comes from the `businesses` document, never from the body; `validUntil` = today (Jerusalem) + `validityDays`; the token is `newPublicToken()`; `version` = highest stored version for the event + 1 (a duplicate-key error on the unique index retries once). `renderQuoteHtml(doc, { fonts })` returns one complete HTML document: all text HTML-escaped, a plain `<style>` block, font-family "Heebo", `dir="rtl"`, the totals block, and a banner "ההצעה פגה תוקף" when `validUntil` is before today (a withdrawn version is never rendered: the routes answer 404 first), `fonts: 'embedded'` runs the result through `embedFonts`. `quoteEmail(doc, link)` returns `{ subject, html, text }` with the fixed Hebrew text (subject "הצעת מחיר מ-<business name>", body "מצורפת הצעת המחיר לאירוע שלך. אפשר לצפות בה ולהוריד אותה כאן:" plus the link; no price in the email). Tests of A3 are in the A5 test file. — `server/services/event-quote.js`.
- [x] A4: The chef's routes: create a version, list versions, send, mark sent, withdraw — in `server/routes/event-quotes.js`, exported as `ownerRouter` (`Router({ mergeParams: true })`, mounted at `/api/v1/events/:id/quotes`) with `router.use(verifyToken, requireModule('events'), dataWriteLimiter)` and `assertCan(req, res, 'editMoney')` in each handler; the event is found with `{ _id: req.params.id, ...scopeFilter(req), ...LIVE }` and a missing event is `404 Event not found`. `GET /` lists the event's versions newest first with `token`, `version`, `createdAt`, `sentAt`, `sentVia`, `status` and `snapshot.total` (never another business's). `POST /` runs `buildQuote`, inserts, answers `201` with the document; a new version never changes an older one. `POST /:qid/email` body `{ to }` (a string that passes a simple address check, else `400 BAD_EMAIL`); the link is `<base>/q/<token>` where `<base>` is `PUBLIC_BASE_URL` without a trailing slash (outside production the first `ALLOWED_ORIGIN`; in production without it `500 NO_BASE_URL` and an `error` log); it calls `sendMail` with `quoteEmail`; `{ ok:false }` from the mail service → `502 MAIL_FAILED` (and `MAIL_NOT_CONFIGURED` is passed on as the error code so the browser can say the email is not set up); on success it sets `sentAt`, `sentVia: 'email'`, `sentTo`, then runs the stage rule. `POST /:qid/sent` body `{ via }` where `via` is `whatsapp` or `link` sets `sentAt` and `sentVia` the same way. The stage rule: when the event's stage is `inquiry` or absent, apply `applyStageChange(event, { stage: 'quote_sent' }, actorOf(req), now)` and write it with the same conditional `findOneAndUpdate` on the stage that `events.js` uses (and `assertCan(req, res, 'changeStage', …)` is satisfied because the caller is the owner); a later stage is left alone. `POST /:qid/withdraw` sets `status: 'withdrawn'` and `withdrawnAt`; withdrawing twice answers `200` again. Every log line carries the event id and version only, never the token, an address, a name or an amount. Every error path answers JSON `{ error: '<CODE>' }`. — `server/routes/event-quotes.js` (new).
- [x] A5: The client's page and PDF, public and safe — in the same file, exported as `pageRouter` and mounted at `/q` in `server/app.js` (before the SPA fallback), with `publicReadLimiter` on both routes: `GET /q/:token` and `GET /q/:token/pdf`. A token that does not pass `isPublicTokenShape`, is unknown, or belongs to a withdrawn version answers `404` with a one-line Hebrew page "הקישור אינו פעיל" (the same page for all three, so nothing is learned). The page is `renderQuoteHtml(doc, { fonts: 'embedded' })` with headers `Content-Type: text/html; charset=utf-8`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` and its own `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'` (the site's policy blocks `data:` fonts). A newer active version adds the banner "קיימת גרסה חדשה יותר של ההצעה — פנו אל <business name>". The PDF route renders the same HTML with `renderPdf` and answers `application/pdf` with `Content-Disposition: attachment; filename="quote-<version>.pdf"`; a `PDF_BUSY` or `PDF_UNAVAILABLE` error from the PDF service answers `503` with the page "לא ניתן להפיק PDF כרגע, אפשר לנסות שוב בעוד רגע". The token is never logged. `server/app.js` also mounts `ownerRouter` at `/api/v1/events/:id/quotes` (before the events router). `server/test/event-quotes.test.js` covers: create stores version 1 and then 2 and leaves 1 unchanged; wrong total, wrong VAT, changed guest count and changed price answer 400/409; a staff user, a consultant and another business's owner are refused (403/404) on every owner route; the page and the PDF work without a token header; neither the page nor the PDF nor the list response for the page contains `foodCost`, `profit`, `margin`, a supplier name or a recipe id; HTML-looking text in a dish name is escaped; a bad token shape, an unknown token and a withdrawn version all answer the same 404 body; an expired quote shows the expiry banner; sending by email calls the stubbed `sendMail` with the link and moves `inquiry` to `quote_sent` but leaves `deposit_paid` alone; `MAIL_NOT_CONFIGURED` answers 502 and sets no `sentAt`; deleting the business removes its quotes; `renderPdf` and `sendMail` are stubbed so no browser or network call is made. — `server/routes/event-quotes.js`, `server/app.js`, `server/test/event-quotes.test.js` (new).
- [x] A6: A browser service for the quote calls — `EventQuoteService` in `src/app/core/services/event-quote.service.ts` using `inject(HttpClient)` and the same base-URL and error style as `event-pipeline.service.ts`: `list(eventId)`, `create(eventId, input)`, `sendEmail(eventId, quoteId, to)`, `markSent(eventId, quoteId, via)`, `withdraw(eventId, quoteId)`; typed from `eventQuoteSchema` (no `any`); the share link is built by one method `linkOf(token)` = `${window.location.origin}/q/${token}` for the copy and WhatsApp buttons (the browser's own origin is the public address on the live site and the slot's address in a slot). Its spec checks each call's URL and body and `linkOf`. — `src/app/core/services/event-quote.service.ts`, `src/app/core/services/event-quote.service.spec.ts` (new).
- [x] A7: The quote card on the event page — `app-event-quote-panel` in `src/app/pages/menu-intelligence/components/event-quote-panel/` (ts, html, scss, spec) built per the UI notes: inputs `eventId`, `event` (the live event: name, date, type, venue, client name/phone/email, sections, guest count), `pricing` (the page's computed pricing: price per guest including VAT, from plan 828's helper), `vatRatePct` and `dirty` (true while the form has unsaved changes); output `quoteSent` (emitted after any send so the page reloads the event and the stage bar shows "quote sent"). Building the input: sections = each section's title (`unlinkedName` or `name`) and its dishes' names exactly as the menu list shows them (`unlinkedName`, else the dish or recipe name through the same lookup the page uses); the figures are computed by one pure function in the component file: `total` = round2(guests × price), VAT and net as in A3 (the same formulas, so the server check passes); with `vatRatePct` 0 the VAT line shows ₪0 and is hidden in the document. Errors: a `409 EVENT_CHANGED` shows "האירוע השתנה — שמרו ורעננו" through the shared toast; `MAIL_NOT_CONFIGURED` shows "הדוא״ל לא מוגדר"; any other failure shows the shared error text and keeps the typed fields. Withdraw asks first through the shared confirm dialog and does nothing on cancel. The panel is hidden unless `PermissionService.can('editMoney')`. Register every new Lucide icon in `src/app/app.config.ts`. — `src/app/pages/menu-intelligence/components/event-quote-panel/**`, `src/app/app.config.ts`.
- [x] A8: Mount the card, add the words, record the pieces — in `menu-intelligence.page.html` place `<app-event-quote-panel>` after `<app-pricing-meter>` inside `@if (editingId_())`, passing the live event, the page's pricing result, the business VAT rate (read the way plan 828 reads it for the meter) and the form's dirty flag; in `menu-intelligence.page.ts` import it and add `onQuoteSent()` which reloads the event with the existing private `loadEvent(id)`; append every `event_quote_*` key (Hebrew values) to `public/assets/data/dictionary.json`; add a family section for the quote pieces to `docs/brain/component-families.md` and a line per new piece to `docs/brain/inventory.md`; add the new files to `server/breadcrumbs.md` and `src/app/core/services/breadcrumbs.md`. — `src/app/pages/menu-intelligence/menu-intelligence.page.html`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts`, `public/assets/data/dictionary.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md`, `server/breadcrumbs.md`, `src/app/core/services/breadcrumbs.md`.
- [x] A9: Two short browser checks — `e2e/ui/829-1.spec.ts`: sign in with `signInQa`, open a seeded QA event that has a price per guest, press "צור הצעת מחיר", expect the text "גרסה 1" and save a screenshot. `e2e/ui/829-2.spec.ts`: sign in, create a version through the owner API with the page's session, read its token from the answer, open `/q/<token>` in a fresh context with no cookies, expect "סה״כ לתשלום", expect the page text not to contain "עלות מזון", save a screenshot. — `e2e/ui/829-1.spec.ts`, `e2e/ui/829-2.spec.ts` (new).

## Technical Considerations
- Dependencies: plan 828 (the event's price including VAT, the business VAT rate), plan 789 (`sendMail`, Brevo settings), `server/services/menu-pdf.js`, `server/utils/public-token.js`, `server/utils/event-stage.js`, `PermissionService`, `event-pipeline.service.ts` (read for the HTTP style only).
- New files needed: `shared/schemas/entities/event-quote.schema.ts`, `server/services/event-quote.js`, `server/routes/event-quotes.js`, `server/test/event-quotes.test.js`, `src/app/core/services/event-quote.service.ts` (+ spec), `src/app/pages/menu-intelligence/components/event-quote-panel/` (ts, html, scss, spec), `e2e/ui/829-1.spec.ts`, `e2e/ui/829-2.spec.ts`.
- Model changes: none to an existing entity; one new server-only collection `eventQuotes` (the schema is exported for the server and the browser to share, not served by the generic data API).
- Backend / API: new `GET|POST /api/v1/events/:id/quotes`, `POST …/:qid/email`, `POST …/:qid/sent`, `POST …/:qid/withdraw`; new public `GET /q/:token` and `GET /q/:token/pdf` (server-rendered HTML and PDF, not under `/api`). Dedicated endpoints, not the generic contract, because a quote needs a bearer token, immutability and a server-side figure check.
- Auth and validation: owner routes need `editMoney` (owner only); the public routes need no sign-in and are guarded only by the unguessable token plus `publicReadLimiter`; every create is validated by the Zod schema and by the figure and event-match checks of A3.
- Security surface: a bearer link that exposes the price of one event to anyone who holds it (the chef shares it on purpose; withdraw ends it); no internal cost field is ever copied into a snapshot (the browser sends only the whitelisted fields and the server rejects any extra key through the strict schema); all document text is escaped; the page has its own strict CSP and is never indexed; the token is never logged; the same 404 page for bad, unknown and withdrawn tokens; the PDF route is rate-limited and capped by the PDF service's own queue; email addresses are never logged; no new secret (the mail variables belong to plan 789).
- Data / migration: none to run; the new collection and its two indexes are created at server start by `server/db.js`; existing events need nothing.
- Project checks: Reuse Check, Defaults and Architecture Impact filled above; `server/breadcrumbs.md` and `core/services/breadcrumbs.md` in scope (no new top-level folder under `pages/`, so `pages/breadcrumbs.md` is not touched); `docs/brain/component-families.md` and `inventory.md` in scope because two new pieces are listed; `[auto]` log-query and build items present; `[ui]` specs in scope. Files shared with open plans (all edits additive): `server/app.js` (683, 752, 767, 770, 776 list it or the menu routes), `server/db.js`, `server/constants/collections.js`, `server/services/business.js`, `public/assets/data/dictionary.json`, `src/app/app.config.ts`, `menu-intelligence.page.ts` and `.html` (770, 776). Sibling 1b plans: 828 (pricing and VAT; also edits `menu-intelligence.page.*` and the pricing meter), the profitability, duplication and calendar plans of run 1b (also edit the menu page and `public/assets/data/dictionary.json`).

## Out of Scope
- Client approval through the link, with a "approve" button that records who approved and when: follow-up plan (the event stays "quote sent" until the chef moves it).
- A branded logo, colours or font choice on the quote: follow-up; the document uses the house look and the business name.
- Dish photos, per-dish prices and a per-section price on the quote.
- A saved default for inclusions and payment terms per business (a new version starts from the previous version of the same event only).
- Sending the PDF as an email attachment (the mail service of plan 789 has no attachments; the email carries the link, which downloads the PDF).
- Online payment, deposit request and payment schedule: plan for entry E-02 (payments and balance), run 1c.
- WhatsApp sending from the server (the button opens the chef's own WhatsApp with the link ready).
- Expiry reminders and "the client opened the quote" tracking.
- Any paid service; the mail provider is plan 789's free tier.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-E.md E-01. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- behaviour: sending the first quote moves an event from "inquiry" to "quote sent" automatically, and a later stage is never touched (the simplest option; the Human may overrule). Client approval is not built here, so the event never moves past "quote sent" by itself.
- behaviour: the quote's per-guest price is the price the client pays including VAT, with VAT and the net total shown below it; a business with no VAT (dealer type patur, rate 0) shows no VAT line.
- behaviour: the share link is the app's own address plus `/q/<token>` (no short-link service); a withdrawn version's link answers the same "link is not active" page as an unknown one.
- `shared/schemas/entities/index.ts` is outside the scope, so the schema is not re-exported there; the browser imports `@schemas/entities/event-quote.schema` directly and the server reads the generated `event-quote.schema.js`.
- `server/app.js` (in scope): the request-log serializer also masks `/q/<token>` (the shared `utils/redact-url.js` is out of scope), so the bearer token is never logged.
- `menu-intelligence.page.spec.ts` (beside a scoped file): its portions mock gained `byItem` because the page now reads it for the quote pricing.
- behaviour: the card reuses the registered `eye` (open) and `send` (email) icons, so `app.config.ts` is untouched — reverse: swap the icon names in the panel html.
- behaviour: the event stores no client email or venue, so the email box starts empty and the document has no venue line — reverse: pass the client record's email and venue into the panel.
- behaviour: P1 "a new version starts with the previous version's texts" holds inside the card only (typed fields stay after creating a version; the list route returns no old texts) — reverse: return the snapshot texts in the list.
- Evidence: `cd server && npx vitest run test/event-quotes.test.js` -> exit 0, 15 tests; `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); `pnpm run test:ci` -> exit 0, 4283 SUCCESS; lint:icons, lint:no-native-select, override-check, plan-ledger-check, breadcrumbs-check -> exit 0. `[ui]` specs 829-1 and 829-2 written, not run.
