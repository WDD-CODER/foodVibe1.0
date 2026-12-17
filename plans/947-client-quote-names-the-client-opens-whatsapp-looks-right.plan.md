# Plan 947 — The quote the client gets names the client, opens WhatsApp on the client's number, and reads as a finished document

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-39 (findings F-121, F-122)

## Problem Statement

A private chef or a caterer sends a price quote from the event page ("הצעת מחיר ללקוח"). Findings: [F-121](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-121.md) (Minor) and [F-122](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-122.md) (Polish). No figure on the quote is wrong; the document around the figures is unfinished.

- F-121: none of the 16 stored quotes carries a client name, so the page reads "הצעת מחיר · <event name>" although the template has a slot for "הצעת מחיר למשפחת מזרחי · ...". The button "שליחה בוואטסאפ" opens `https://wa.me/?text=...` with no number although the event holds a phone (052-4445566).
- F-122: amounts read `₪2,966.1`, `₪533.9`, `₪4,067.8`, `₪732.2` and `₪7,350` (the screen says `₪2,966.10` and `₪7,350.00`); a course with no name draws an empty heading with its rule above the dishes; the footer has the validity date only, so the default quote has no phone and no address; the PDF is always `quote-<version>.pdf`, so every business sends "quote-1.pdf".

Cause found in the code:
- The quote panel's `event` input is the page's live form copy (`buildEventFromForm`), which carries no `clientName`, `clientId` or `clientPhone` (those are saved by the stage bar from the client picker). `buildInput` therefore sends no client name and `whatsapp()` reads an empty phone and strips it to digits without turning a leading 0 into 972 (the shared `waLink` does).
- `money` in `server/services/event-quote.js` uses `minimumFractionDigits: 0`; the section loop writes `<h2>${esc(sec.title)}</h2>` even when the title is empty; the footer prints `contactLine` only when the owner typed one; `server/routes/event-quotes.js` sets `Content-Disposition: attachment; filename="quote-${quote.version}.pdf"`.

## Goals & Success Criteria

Goal: the quote the client gets says who it is for, can be sent to the client's own WhatsApp number, shows every amount with two decimals, has no empty heading, shows how to reach the business and has a file name the client can tell apart. Findings: [F-121](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-121.md), [F-122](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-122.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/event-quotes.test.js`) → all tests pass on the in-memory database: for an event whose stored client is "משפחת מזרחי", a quote created with no client name in the request has `snapshot.clientName` "משפחת מזרחי" and its page reads "הצעת מחיר למשפחת מזרחי · ארוחת אירוסין - משפחת מזרחי"; a quote of 14 guests at ₪250 with VAT 18% reads `₪2,966.10`, `₪533.90` and `₪3,500.00` (never `₪2,966.1`), the Ofek quote `₪4,067.80` and `₪732.20`, a whole sum `₪7,350.00`; a section with an empty title has no `<h2></h2>` and its dishes still show; with no contact line typed, the footer shows the business's front-desk phone and address ("03-5551234 · הרצל 5, תל אביב" in the test profile) and a contact line the owner typed wins; with neither, the footer shows the validity date only; the PDF answer carries `filename="quote-2.pdf"` for old clients and `filename*=UTF-8''` with the event name and the version ("יום הולדת 40 - משפחת כהן - הצעה 2.pdf" percent-encoded), with no `\`, `/`, `:` or quote in it.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts` → passes with new cases: for a stored event with client phone `052-4445566`, "שליחה בוואטסאפ" opens a link that starts `https://wa.me/972524445566?text=`; a stored phone already written `972524445566` stays as is; with no stored phone or fewer than 9 digits the link is `https://wa.me/?text=` as today (the owner picks the contact); the request body of a new quote carries the stored client's name.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Event page of "ארוחת אירוסין - משפחת מזרחי" · "הצעת מחיר ללקוח" · create a version, press "שליחה בוואטסאפ" · the chat opens on the client's number and the page of the quote reads "הצעת מחיר למשפחת מזרחי".
- [human] The quote page (the link the app sends) of that version, then its PDF link · amounts read ₪2,966.10 style with two decimals, there is no empty heading, the footer shows a phone, and the downloaded file is named after the event and the version, not "quote-1.pdf".

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers this. New check row F-121: event "ארוחת אירוסין - משפחת מזרחי" (client phone 052-4445566), "שליחה בוואטסאפ" on a new version → expected the opened link starts `https://wa.me/972524445566?text=` and the quote page reads "הצעת מחיר למשפחת מזרחי · ארוחת אירוסין - משפחת מזרחי". New check row F-122: open the quote link of "יום הולדת 40 - משפחת כהן" version 2 and its PDF → expected `₪2,966.10`, `₪533.90`, `₪3,500.00`, no empty heading, a phone in the footer, and the file name "יום הולדת 40 - משפחת כהן - הצעה 2.pdf".

## Execution Mode
- Parallel: no.
- Concurrent plans: none share these files (921 edits the event pricing and the quote figures' source, not this renderer).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/services/event-quote.js
server/routes/event-quotes.js
server/test/event-quotes.test.js
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.ts
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.html
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the quote routes stay owner-only; the client name and the front-desk contact are read on the server from the event and the profile of the same business (`businessId` of the stored event), never from a business named by the request.
- INV-2: preserves — the profile read is scoped to the stored event's `businessId`; no business's data reaches another business's quote.
- INV-none: preserves — no schema change: `clientName` and `contactLine` are fields the quote snapshot schema already has; no cost, profit or supplier word is added to a quote (the snapshot schema stays strict).

## Reuse Check

- none — the panel reuses the existing `waLink` util (`src/app/core/utils/wa-link.util.ts`: leading 0 to 972, fewer than 9 digits gives no link) and reads the stored event through the existing `MenuEventDataService`; the server changes are inside `event-quote.js` and its route. No new component, util, pipe, service or class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: the contact-line note is a placeholder in the field, not a hover hint
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is involved
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want the quote to say who it is for so that the client knows it is theirs.
- As a chef, I want the WhatsApp button to open the client's chat so that I do not hunt for the contact.
- As a client, I want a quote with clean amounts, a phone to call and a file name I can find later.

## Functional Requirements

### Must Have (P0)
- [ ] The quote carries the stored event's client name when the browser sends none.
- [ ] "שליחה בוואטסאפ" opens the chat of the stored client phone, with a leading 0 turned into 972; without a usable phone it opens as today.
- [ ] Every amount on the quote page and PDF has two decimals.
- [ ] A course with no name draws no heading.
- [ ] The footer shows a contact line: the one the owner typed, else the business's front-desk phone and address when it has them.
- [ ] The PDF file name carries the event name and the version.

### Should Have (P1)
- [ ] The old name `quote-<version>.pdf` stays as the plain `filename` for clients that ignore the extended form.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; the owner's panel keeps its fields, the client page its layout.
- New dictionary key (append): `event_quote_contact_default_hint`: "אם נשאר ריק, יוצגו הטלפון והכתובת של העסק".
- The hint is the placeholder of the existing contact-line box.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Name the client on the quote and show how to reach the business — the server takes the client name from the stored event when the request has none, builds a default contact line from the business's front-desk phone and address when the owner typed none, and never invents one when neither exists — server/services/event-quote.js, server/routes/event-quotes.js
- [x] A2: Draw the quote page cleanly — amounts always with two decimals, no heading for a course with no name — server/services/event-quote.js
- [x] A3: Name the PDF after the event — a file name from the event name and the version with forbidden characters removed and a length cap, sent as both the plain and the UTF-8 form of the header — server/routes/event-quotes.js, server/services/event-quote.js
- [x] A4: Prove the page, the footer and the file name with the numbers of F-121 and F-122 — server/test/event-quotes.test.js
- [x] A5: Open WhatsApp on the client's number — the panel reads the stored event's client phone and name, builds the link with the shared `waLink` (fallback: the link with no number), and sends the stored name with the quote — src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.ts
- [x] A6: Say what an empty contact line does and prove the WhatsApp link — placeholder text in the box and the cases of the second Done-when item — src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.html, src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts

## Technical Considerations
- Server: the quote is built from the stored event, so the client name is read there (`event.clientName`); the browser value, when present, still passes the existing schema check. The profile read is `frontDeskProfiles` by `businessId`, projection `phone` and `address` only, with the live-record filter other routes use.
- Page and PDF render from the same HTML, so one `money` change fixes both.
- File name: `<event name> - הצעה <version>.pdf`; remove `\ / : * ? " < > |` and control characters, collapse spaces, cut the name part at 80 characters; header `attachment; filename="quote-<version>.pdf"; filename*=UTF-8''<percent-encoded name>`.
- Client: the stored event comes from `MenuEventDataService.allMenuEvents_()` by `eventId()` (the same lookup the page's `storedEvent_` uses); the panel's money figures keep coming from the live form.

## Out of Scope
- A consultant being unable to create a quote (403, decided in plan 829).
- A new setting for the business's phone and address (the front-desk profile already holds them; a business without one has no default contact line).
- The English-language or logo look of the quote (a design matter).
- Stored quotes of the past: they keep what they were made with; only new versions get the client name and the contact line.

## Critical Questions
- Q: Where does the default contact line come from, since the business record has no phone? A: decided by Planner (recommended): from the front-desk profile (`phone`, `address`), which every front-desk business already fills; a business with no profile gets no default line, and the owner can type one.
- Q: Take the client name from the browser or the stored event? A: decided by Planner (recommended): the stored event on the server, so the quote is right whatever page state sent it; a name sent by the browser is still accepted and checked by the existing schema.
- Q: Rewrite the old stored quotes? A: decided by Planner (recommended): no; a quote is an immutable version (plan 829). New versions are right.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-39.
- behaviour: the default contact line is "<phone> · <address>" from the front-desk profile (either part alone when the other is empty); an owner-typed line replaces it whole.
- behaviour: the file name is "<event name> - הצעה <version>.pdf" with a plain ASCII fallback "quote-<version>.pdf".
- behaviour: a stored phone that cannot make a link (fewer than 9 digits) opens WhatsApp with the text only, as today.
- behaviour: amounts keep the shekel sign and thousands comma; only the decimals change to always two.
- size: 6 files (0 new, 6 changed) plus the dictionary hotspot; one cause, one plan.
- Overlap: no open plan shares these files.
- evidence: `vitest run test/event-quotes.test.js` → exit 0, 20 passed; `ng test --include=event-quote-panel spec` → 11 SUCCESS; `pnpm run build` → 0; `pnpm run lint` → 0 errors.
- scope: public/assets/data/dictionary.json is an append-only hotspot (new key event_quote_contact_default_hint).
- behaviour: the stored client name wins over the live form's name in the panel (the form has none).
- the two [human] items are left unticked.
