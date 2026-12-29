# Architecture invariants

The load-bearing runtime rules of FoodVibe, as a checklist. ADRs in `decisions/` keep the
reasoning; this file is what the gate checks. Format and enforcement:
[[0017-architecture-invariants-gate]].

Enforced from plan: 388

Every plan fills `## Architecture Impact` with one line per invariant its scope touches
(`node scripts/scope-check.mjs --arch --plan=<p>` blocks a plan that doesn't). Changing or
deviating from a rule needs the Human's explicit `approve arch change INV-n` in chat, an
`Arch-approved: Human YYYY-MM-DD` line, and for a change, a superseding ADR.

Each section below is parsed by `scripts/lib/invariants.mjs` — keep the exact shape:
`## INV-n — <title>`, then the five `- Field:` lines. `Touches` globs are backticked.

## INV-1 — Ownership
- Rule: every item belongs to exactly one business. Members read all of their business's items, except that staff read events only in the stages the owner allowed (`staffVisibleStages`, default all) plus events they created, a staff read never carries a money field (`STAFF_HIDDEN_MONEY_FIELDS`, ADR 0038), and nothing from another business; every write is authorized through `server/utils/permissions.js` (`can` / `assertCan`): the owner may do everything in the business, staff create anything but change only what they created and never money fields, business settings, the team or event/serving types (until plan 427 merges every member counts as owner). Only a platform admin writes shared `__master__` items. A non-member writes only through `server/routes/public.js` and `server/routes/webhooks-whatsapp.js`: the server resolves the business (never from the request), stamps `createdBy: 'public:<channel>'`, and lets the guest read back only what its own unguessable token names (ADR 0030). A user reads and writes a business only as its member, as a consultant with a live access grant, or as the platform admin acting in it, and the business is always the one in the token the server signed, never one named by the request; a consultant may do what the owner may except manage the team, change the business settings and read per-employee pay lines; per-employee pay lines are the owner's alone, and the consultant, the platform admin acting in the business and every other non-owner receive only the labour totals the server computes from them, never a per-person row (ADR 0035); a session acting outside the user's own business is re-checked on every request (ADR 0032).
- Source: ADR 0023 (plan 424), ADR 0026 (plan 477, staff event stages), ADR 0030 (plan 543), ADR 0032 (plan 631), `server/utils/business-scope.js`, `server/utils/permissions.js`, `server/services/access.js`, ADR 0035 (plan 722, salary lines), ADR 0038 (plan 917, staff never read money)
- Touches: `server/routes/generic.js`, `server/routes/public.js`, `server/utils/actor.js`, `server/utils/business-scope.js`, `server/utils/permissions.js`, `server/utils/event-visibility.js`, `server/routes/events.js`, `server/routes/requests.js`, `server/routes/bookings.js`, `server/routes/clients.js`, `server/routes/files.js`, `server/routes/access.js`, `server/services/access.js`, `server/routes/stock.js`, `server/routes/diag.js`, `server/routes/admin-learning.js`, `server/routes/stats.js`, `server/routes/floor-plan.js`, `server/routes/waitlist.js`, `server/routes/conversations.js`, `server/routes/sim.js`, `server/services/inbound.js`, `server/middleware/**`, `src/app/core/services/permission.service.ts`, `src/app/core/services/taxonomy-store.service.ts`, `src/app/core/services/*-data.service.ts`, `server/routes/month-*.js`
- Users lose if broken: a cook sees or changes another kitchen's recipes and prices, or a staff member changes prices, settings or the team that only the owner may change; the platform admin can't fix the shared default lists. A consultant keeps reading or changing a kitchen after the owner removed his access, or changes its team or settings. A consultant or anyone but the owner sees what each employee earns.
- Test: server/test/invariants.test.js "INV-1 …"

## INV-2 — Tenancy
- Rule: the business is the tenant. A new business gets its own full copy of the shared `__master__` catalog; master sync runs per business and never overwrites an item the business changed or deleted; taxonomy is read as master ∪ the business's own terms; owner and staff share that one copy. The global master (`businessId: '__master__'`) belongs to no business and only a platform admin changes it. Every scoped query goes through `server/utils/business-scope.js`.
- Source: ADR 0023 (plan 424; supersedes ADR 0008 D1)
- Touches: `server/routes/generic.js`, `server/utils/business-scope.js`, `server/services/**`, `server/migrations/**`, `server/jobs/**`, `src/app/core/services/taxonomy-store.service.ts`, `src/app/core/services/master-push.service.ts`
- Users lose if broken: one kitchen's products or prices show up in another kitchen's lists, the owner and staff end up on different copies, or a master update overwrites a kitchen's own edit.
- Test: server/test/invariants.test.js "INV-2 …"

## INV-3 — The server owns cross-document consistency
- Rule: renames that re-key references and cascading updates run on the server in one request. The client never loops one write per document.
- Source: plan 385
- Touches: `src/app/core/services/kitchen-state.service.ts`, `src/app/pages/metadata-manager/**`, `server/routes/generic.js`
- Users lose if broken: renaming a category half-finishes — some recipes keep the old name — and big renames hit the write limit and fail.
- Test: none

## INV-4 — One Zod schema package, the server validates every write
- Rule: entity shapes are defined once in `shared/schemas`, and the server validates every write against them.
- Source: ADR 0008 D2
- Touches: `shared/schemas/**`, `server/middleware/validate.js`, `server/utils/schema-check.js`
- Users lose if broken: broken or half-filled items get saved and later crash screens or show wrong costs.
- Test: server/test/invariants.test.js "INV-4 …"

## INV-5 — Taxonomy
- Rule: all terms (categories, units, labels, …) live in the `taxonomyTerms` collection; course, protein and labels are separate axes.
- Source: ADR 0008 D3
- Touches: `shared/schemas/entities/taxonomy-term.schema.ts`, `src/app/core/services/*registry*.service.ts`, `src/app/core/services/taxonomy-store.service.ts`
- Users lose if broken: filters and dropdowns show mixed-up or duplicate lists, and a term edited in one place doesn't change in another.
- Test: none

## INV-6 — AI calls only through the server
- Rule: every AI call, to any provider, goes through the server (`server/routes/ai.js` and `server/routes/ai/`); the browser never holds an AI key.
- Source: ADR 0039 (plan 1019), AGENTS.md hard rules
- Touches: `server/routes/ai.js`, `server/routes/ai/**`, `src/app/**/*ai*`
- Users lose if broken: the AI key leaks to anyone who opens the browser tools, and anyone can run up the bill.
- Test: none

## INV-7 — The table engine decides
- Rule: a table is offered, confirmed, moved or released only by code. `shared/schemas/front-desk/table-engine.ts` decides whether a party fits and on which table, in the same request that writes it; the unique index on `tableHolds` (`businessId`, `tableKey`, `cell`) is the only guard against two bookings on one table at one time, and no route reads first and trusts what it read. An owner may put a booking on a table of his choice (`override`); the claim must still succeed. The AI model never decides availability, never states a time or a table the engine did not return, and never writes.
- Source: ADR 0033 (plan 662), `docs/restaurant/restaurant-map.md` C-ENGINE and C-HOLD
- Touches: `shared/schemas/front-desk/table-engine.ts`, `server/services/table-holds.js`, `server/routes/bookings.js`, `server/routes/requests.js`, `server/routes/public.js`, `server/routes/waitlist.js`, `server/services/frontdesk-turn.js`
- Users lose if broken: two parties are confirmed for the same table at the same hour, or a guest is told "confirmed" for a table that is not free.
- Test: server/test/invariants.test.js "INV-7 …" (added by plan 668)
