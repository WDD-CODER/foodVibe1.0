# Operator assistant program — from a chat that reads to an assistant that runs the app

Since 2027-01-01 the work goes on in [program-2.md](program-2.md).

Owner decision (Dandan, 2026-12-25): the assistant is "the big thing about this app". It must be able to do almost
every task a member does, precisely, with a playbook ("skill") per task, an action log with undo, deletes only to the
Trash, nothing irreversible and nothing sent outside the app, and the whole flow testable with Claude standing in for
Gemini before Gemini tokens are spent.

## Where we start (branch orch/run-1006)
- 1006: server read tools (`find_items`, `get_item`, `count_items`) for 8 types, `POST /api/v1/ai/operator/turn`.
- 1007/1009: the chat widget from the hero button, `OperatorChatService`, confirm card.
- 1008: `propose_create_item` / `propose_update_item` for suppliers and clients (5 text fields each), `POST /api/v1/ai/operator/confirm`.
- Known gaps (research, `research/field-gaps-1008.md`): proposals carry text only (no lists/numbers, so delivery days cannot be written),
  the confirm defaults overwrite member values (`operator-confirm.js:43`), no action log, no delete/restore, no skills,
  one change per turn, the model call is fixed to Gemini (`GEMINI_BASE_URL` constant in `gemini-client.js:26`).

## Architecture (from `research/online.md`, adapted)
1. **Action policy** — `server/operator/actions.json`: one row per action of `actions.md` (id, entity, kind
   read|create|update|trash|restore|special, mode auto|confirm|off, roles, money). Every tool checks it; the prompt
   lists only the actions that are on.
2. **Entity registry** — built from the shared Zod entity schemas: per type the writable fields, their kinds (text,
   number, enum, list, weekday list, key from taxonomy, link to another item), required slots, money paths, soft-delete
   support. Generic tools read it, so new fields reach the assistant without new code.
3. **Generic tools** — read: `find_items`, `get_item`, `count_items` for every readable type; write proposals:
   `propose_create`, `propose_update`, `propose_trash`, `propose_restore`, `propose_action` (for the few special routes
   that are on). Proposal values are JSON (numbers, lists, nested rows), validated against the registry.
4. **Confirm and plans** — one card can hold up to 20 steps; the confirm route runs them in order through the app's
   own API with the member's token, stops at the first failure, and each proposal id is single-use (idempotent).
5. **Action log and undo** — collection `assistantActions`: one row per proposal and per executed step (member,
   business, action id, tool, args, before/after snapshot, HTTP status, model, skill id and version, request id, plan id).
   Undo replays the before snapshot through the same API (refused with a diff when the item changed since).
6. **Skills** — `server/operator/skills/<id>.md`: frontmatter (id, use-when in Hebrew and English, action ids, tools,
   required slots, resolvers) and a short body with 1–2 worked examples. The turn is two-stage: the model sees the skill
   index, picks one (`load_skill`), then gets that skill's text and its 3–8 tools.
7. **Resolvers** — tools that turn Hebrew words into the app's keys: units, categories, allergens, labels, weekdays
   ("ראשון ורביעי" → [0,3]), event types, product/supplier/client ids by name. Never guessed; a miss is a question.
8. **Model adapter + Claude stand-in** — `GEMINI_BASE_URL` overridable outside production; a local stand-in server
   answers Gemini-shaped requests by asking Claude through `claude -p` (the developer's subscription), plus a
   record/replay cache so repeat runs cost nothing.
9. **Scenario evals** — `server/operator/evals/<skill>.yaml`: Hebrew phrasings, a seeded fixture, expected tool calls,
   expected final data, forbidden tools; a runner that drives the real route with the stand-in, the replay cache or
   Gemini, and prints a pass table.
10. **Process catalog** — `docs/operator/processes/Pxx-*.md` from the research catalog (74 processes), kept beside the
    skills; the later RAG corpus. A check fails when an action in `actions.json` has no skill or no process page.

## Plans (wave order; all on run branch orch/run-1006)
| Plan | What | Depends on |
|---|---|---|
| 1010 | Claude stand-in for the model + replay cache + base-URL switch (dev only) | 1009 |
| 1011 | Action policy file, entity registry, JSON proposals, generic read/propose tools incl. trash/restore, fix of the defaults order | 1009 |
| 1012 | Action log (`assistantActions`) and undo | 1011 |
| 1013 | Skills: two-stage turn, skill files, resolvers; first skills: suppliers (with days), clients, products, waste, events intake, reads | 1011, 1012 |
| 1014 | Widget: multi-step card, lists/days/numbers shown in words, trash/restore/undo cards, "what did you do today" | 1011, 1012 |
| 1015 | Scenario eval runner + first eval files, run on the Claude stand-in | 1010, 1013 |
| 1016 | Process catalog pages + coverage check (action ↔ skill ↔ process page) | 1013 |
| 1017 | Sends: an order, a quote, a request answer, a WhatsApp reply (C5, E6.quote, F5, F7) | 1013 |
| 1027 | Records: a waste entry (D1) and an event stage up to "מקדמה שולמה" or "לא נסגר" (E3) | 1017 |
| later | Moved to [program-2.md](program-2.md): more skills per area, the module key and price, RAG search | — |

## Decisions taken while the owner was away (each switchable in actions.json or reversible in a plan)
- Money actions: on with confirm for owner/consultant; staff never.
- Batches: yes, up to 20 steps per card.
- Missing taxonomy term: the assistant may propose adding it (owner only).
- Sends that leave the app (an order e-mail, a quote, a request answer, a WhatsApp reply): `confirm` only, the card shows the exact message and the recipient (owner, 2026-12-25). Irreversible actions stay off; bulk delete, permanent delete and emptying the Trash are fixed `off` rows (X1–X3).
- Soft delete: on with confirm for the 12 Trash types; the 11 hard-delete types: off.
- Language: the assistant answers in the member's language; stored text as typed; keys canonical.
- The assistant option stays hidden in production builds until a module key plan.

## Scenario evals (plan 1023)
- Recorded answers: `EVALS: pass 73/73` (`node scripts/operator-sim/run-evals.mjs --model replay`).
- Each report row now keeps `reply` and `question`; a case may carry `then:` (the answer to the one question),
  `noSkill: true` (reads) and `anyOrder: true` on lookups. The test strength rule heads `scripts/operator-sim/README.md`.
- The last full Claude stand-in run (2026-12-26, before this plan) passed 33 of 73.

## A missing unit on the card, and more phrasings (plan 1025)
- Recorded answers: `EVALS: pass 135/135` (62 new phrasings: 12 suppliers, 13 clients, 16 products, 11 events, 10 waste).
- The new recorded answers are scripted from the expected calls: they prove the tools, the confirm and the data, not a
  model.
- A missing unit or category is a step (J1, owner only) before the product on the same card. A new unit must say how many
  grams one holds; the assistant asks and never makes the number up.
- A menu, invoice or price-list photo is answered with a link to its import page.
- With Claude standing in (2026-12-27), the three cases of the owner's conversation pass 9 of 9 phrasings. The full
  stand-in run is the owner's check in plan 1025.
