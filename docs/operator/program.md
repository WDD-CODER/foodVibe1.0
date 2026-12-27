# Operator assistant program — from a chat that reads to an assistant that runs the app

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
| later | More skills per area (recipes, purchase orders, menus, prep), module key and price, RAG search | — |

## Decisions taken while the owner was away (each switchable in actions.json or reversible in a plan)
- Money actions: on with confirm for owner/consultant; staff never.
- Batches: yes, up to 20 steps per card.
- Missing taxonomy term: the assistant may propose adding it (owner only).
- Sends that leave the app (an order e-mail, a quote, a request answer, a WhatsApp reply): `confirm` only, the card shows the exact message and the recipient (owner, 2026-12-25). Irreversible actions stay off; bulk delete, permanent delete and emptying the Trash are fixed `off` rows (X1–X3).
- Soft delete: on with confirm for the 12 Trash types; the 11 hard-delete types: off.
- Language: the assistant answers in the member's language; stored text as typed; keys canonical.
- The assistant option stays hidden in production builds until a module key plan.

## Scenario evals with Claude standing in (plan 1022)
- Before (2026-12-26): 33 of 73 phrasings passed with Claude; the recorded answers passed 73 of 73.
- After (2026-12-27): the recorded answers pass 137 of 137. With Claude, only chosen cases were run (7 of 7 in the first set); the full run is the Human's check in plan 1022.
- Rules added: only what the app itself refuses to save without is a must; one question for the rest; a missing unit or category is a step on the same card (owner); more than 3 moves to the Trash in one turn is bulk delete (X3).
