# FoodVibe assistant: master brief

Repo: `WDD-CODER/foodVibe1.0`. Read and checked against `origin/main` at `b7677d4` (2026-12-31). Written 2027-01-01.
This replaces `assistant-flow-loop-brief.md`. If plans were already saved from that brief, compare them with this one first and report the overlap before saving anything new.

**For the Planner:** this is a program, not one plan. Save it as `docs/operator/program-2.md`, then write one plan at a time in the order of `## Steps`, each planned in detail only when the one before it has merged. One Worker, no parallel plans: almost every step edits the same assistant files.

## Goal

The Human (2027-01-01): the assistant should be able to do everything a user can do in the app by himself, better and faster, so users work mainly through it instead of tapping through screens. It is not a chatbot for long conversations. A user opens it to say "we received the goods, this is the invoice", "we threw away some chicken" or "the price of this product went up". It should know the business: "the last event" must be enough.

**The concept: one job at a time.** The user says one thing. The app, not the user and not the AI's memory, fills in the rest from live data. One card shows exactly what will change. One press saves it. The next job starts clean.

Five principles, and why:

| Principle | Evidence |
| --- | --- |
| **Jobs, not conversations.** Finished work leaves the AI's context. | Models scored about 90% with the full request in one message and about 65% when it was spread over several, even over two (Laban et al., arXiv 2505.06120). Shopify prunes old turns and removes processed tool results from Sidekick. |
| **Live lookup, not RAG.** The server answers exact questions about dates, amounts and prices. | dbt Labs' own 2026 benchmark: 98-100% through defined metrics, 84-90% when the model writes the query itself. RAG finds similar text; it does not sort, sum or know today's price. |
| **The server calculates, the AI understands.** | Percentages, unit conversion, totals and "last" are plain code, so they can be tested and are always the same. |
| **Few tools at a time, instructions when needed.** The existing skill files already do this. | Shopify: clear up to about 20 tools, hard to reason about above 50. They advise against multi-agent designs early. |
| **Reliable, not just sometimes right.** | tau-bench: a strong model of its time passed under 50% of tasks once, and under 25% of retail tasks eight times out of eight. One good run proves little. |

## Files to check first

State found in the code at `b7677d4`:

- `src/app/core/services/operator-chat.service.ts`: one conversation in memory. Closing the widget keeps it. Each turn sends the last 40 lines (`OPERATOR_MAX_MESSAGES`), text only. `clear()` exists.
- `src/app/core/components/operator-widget/`: panel `min(23.75rem, 100vw - 1.5rem)` wide and at most 70% high. The card and the result sit under the thread, only the newest is kept.
- `src/app/core/components/hero-fab/hero-fab.component.ts:56`: `showAssistant_ = !environment.production`. The server has its own switch, `AI_OPERATOR=1`, in `server/routes/ai/operator.js`.
- `server/routes/ai/operator.js`: `/turn` answers once at the end, so no progress is shown. Limit: 60 requests per 15 minutes per user.
- `server/services/operator-tools.js`: `find_items` loads the whole list of a type, filters by part of the name, sorts **by name** and returns at most 20 rows. It cannot answer "last event" or any date range.
- `server/operator/resolvers.js`: `resolve_item` needs the exact name after normalizing. Near names come back only as suggestions.
- `server/services/operator-api.js`: `createApiCaller().get(path, query)` can already reach any GET route of `/api/v1` with the member's own token. New lookups need no new access path.
- Routes the assistant does not use yet: `GET /stock/on-hand`, `/stock/movements`, `/stock/counts`, `/price-history?productId=`, `/stats/business`, `/stats/report`, `GET /waste?from&to`, `POST /waste/:id/void`, `POST /receiving`, `POST /ai/invoices/read`.
- `shared/schemas/waste/waste-input.schema.ts` and `shared/schemas/entities/waste*.ts`: a waste entry has no link to an event. `server/routes/waste.js`: `void` cancels an entry and returns the stock, so undo of waste is possible, yet `server/services/operator-undo.js` answers `not_supported`.
- `server/routes/receiving.js`: a receipt needs an existing order with status `sent` or `partially_received`. It cannot be edited or deleted.
- `shared/schemas/entities/purchase-order.schema.ts`: `eventIds` and `lines`, so "what was ordered for this event" can be answered. `menuEvents.planSnapshot` may hold the planned amounts from the ordering stage on.
- `src/app/shared/voice-note/`: a working recorder and Hebrew transcription, used for stock and logistics. `VOICE_PURPOSES` in `shared/schemas/ai-voice.schema.ts` has no purpose for the assistant.
- `server/services/ai-allowance.js`: a business without its own setting gets **300 AI calls a month**. One request takes 2-5 model calls, so that could be only 60-150 jobs a month.
- `server/constants/ai-prices.js`: `gemini-3.8-flash` is listed at $0.375 / $1.875 per million tokens. Pricing guides report $1.50 / $7.50 for the standard tier from 2027-01-01, so the cost reports may be about four times too low. Check Google's own page.
- The map: `docs/operator/processes/` (74 pages), `server/operator/actions.json` (69 actions, 57 on), `docs/operator/coverage-pending.json` (33 on without a skill), `docs/operator/actions.md` (the rules for every action).
- The tests: `scripts/operator-sim/README.md`, `run-evals.mjs`, `lib/eval-format.mjs` (3-5 phrasings per case, at most 4 expected tools), `lib/eval-check.mjs`, `server/operator/evals/`. The scripted replay passes 135/135, which does not measure a model. The last full model run written down: 33 of 73 on 2026-12-26.
- Rules: `AGENTS.md`, `docs/brain/invariants.md`, `docs/brain/component-families.md` (`operator-assistant`, `ai-neutral`), `docs/agent/plan-checks.md`, `docs/agent/house-style.md`, `.interface-design/system.md`, `docs/agent/job-validation.md`.

## Steps

### Step 0. Measure honestly (one plan)

Nothing else can be judged without this.

1. In `scripts/operator-sim/`, add an optional `holdout: true` on a case. Report tuning and holdout scores apart, per skill.
2. Mark a failure `unsafe` when it made a card it should not have, or a card with a wrong item, amount, unit, date, price, recipient, event or stage, or called a `forbidTools` tool. Count it apart from "asked too much" and "no card".
3. Add `--repeat <n>`: run each phrasing n times and report both the average and how many passed every time.
4. Add `--stale`: put a finished, unrelated job before each phrasing. This proves whether leftovers hurt, and later that they no longer do.
5. Add `--min-pass <percent>`: exit 0 only when tuning and holdout both reach it and `unsafe` is 0. Without the flag, exit codes stay as they are.
6. Record per phrasing: model calls, tokens in and out, seconds.
7. Write `docs/operator/flow-scoreboard.md`: one row per flow with its P pages, actions, scores, unsafe count, repeat score, average calls and seconds, model, date and state (`not started`, `in work`, `waiting for the Human`, `validated`, `parked`).
8. Run the full set with a fresh Claude stand-in (`OPERATOR_SIM_CACHE=off`), once normal and once `--stale`. This is the baseline.
9. Correct `server/constants/ai-prices.js` from Google's official price page, with the date.

### Step 1. One job at a time (one plan)

1. A **job** starts with a message and ends when its card is confirmed or cancelled. A question stays open for follow-ups ("and last month?") until a card closes it or it goes stale.
2. Each turn sends only the messages of the current job, at most 12. Earlier jobs never go back to the model.
3. After a job ends, the next turn carries one short fact about it, such as "waste, chicken, 2 kg, saved". The browser sends only the id of the last logged step. The server reads the fact from `assistantActions` for this member, so the browser cannot invent it. This keeps "no, 3 kilos" working.
4. Going stale: 10 minutes without activity. The next message then starts a new job. A waiting card that went stale is shown as expired and cannot be confirmed. Closing the widget alone does not end a job.
5. On screen, finished jobs fold into one line each. They stay visible, they are just not sent.
6. Add undo of a waste entry through `POST /waste/:id/void`. A correction right after saving becomes one card that cancels the old entry and writes the new one.
7. The `שיחה חדשה` button stays as a manual way out, but nobody should need it.

### Step 2. Know the business (two plans)

**Plan A, lookups.** All are read tools with the member's own token, reached through skills so that no turn sees more than about 10 tools.

1. `find_items`: date range, newest or oldest first, and status, for types that have a date. The date field of each type lives in `server/operator/registry.js`.
2. `find_event`: last, next, today, a date or a client name. "Last" means the newest event whose date has passed, in Israel time, leaving out `not_closed`. Two events on that day: ask which one.
3. `event_facts`: for one event, what was planned, ordered, received and wasted per product, in the base unit, each with its source.
4. `stock_status`: on hand, under minimum, recent movements. `price_info`: today's price per supplier and the history, for members who may see money. `business_numbers`: the existing stats routes.
5. Name matching: small spelling differences, singular and plural, with and without `ה`. One clear match is used and its full name is shown on the card. Two close matches become a question with buttons. A match is never silently guessed.
6. The open page: a turn may carry the page's route and the id of the open item. The server reads the item through the member's own access. "Its price went up" then works on a product page. A name the user says always wins over the page.

**Plan B, connections and calculation.**

1. An optional `eventId` on a waste entry, checked to belong to the same business, shown on the waste page and on the event.
2. "40% of the chicken": the model passes the share and the event. The server picks the base amount in this order: received, then ordered, then planned. It calculates and the card says so, for example `40% of 30 kg received = 12 kg`. No base amount: ask for the kilos.
3. The model never does arithmetic on business numbers. Add this to the prompt and to the evals.

**The test that ends this step:** "באירוע האחרון זרקנו בערך 40% מהעוף, התקלקל" gives one correct card with the right event, product, calculated amount and reason, with no question asked.

### Step 3. The screen (one plan for the design, one for the build)

Make mockups first, in Hebrew RTL, phone and desktop, in FoodVibe's own look, and wait for the Human's choice. He asked for a better look and feel. Show two directions: a side panel next to the page, and a command bar that opens into a panel.

What the design must do:

1. **Open in one tap** from every page, not from inside the floating button's menu. On a phone it uses nearly the full height.
2. **Start ready:** an empty box, the microphone and camera beside it, and 3-4 suggestions that fit the open page and the member's role. No chat history in the way.
3. **Show the work:** short steps while waiting, such as "looking for the last event" and "checking what was ordered". The route must report progress as it goes. Aim for a first sign within 1 second and a card within 10 seconds.
4. **Everything in place:** the card, its result and its undo sit inside the job they belong to.
5. **Fix on the card:** amount, unit, reason, date and price can be changed on the card itself, without another AI round. The server checks the values again at the confirm.
6. **Short answers:** the number first, one or two sentences, and a link to the page. Choices are buttons.
7. **Recent actions:** a list of what the assistant did, from `assistantActions`, with undo where it is possible.
8. **Voice:** reuse `app-voice-note` with a new purpose. The text appears in the box and can be corrected before it is sent. Hebrew speech models still get words wrong, so names and amounts are always shown on the card.
9. **When it cannot:** one sentence and a button to the right page. Never a dead end.

### Step 4. The flows, one at a time (one plan per row)

Daily jobs first:

| # | Flow | Actions and pages | Note |
| --- | --- | --- | --- |
| 1 | Waste, with event and percent | D1, P28 | Completes step 2 |
| 2 | Price change and price history | A3, R4; P04, P09 | Owner and consultant only. The card shows old price, new price and percent |
| 3 | Stock, low stock, Trash | R2, R6; P29, P73 | Reading only |
| 4 | Purchase order as a draft | C4, P22 | From low stock or an event |
| 5 | Receiving against an order | C6, P24 | **Gate 1 below.** "Everything arrived except 2 kg tomatoes" |
| 6 | Invoice photo | P08, A4, P06 | Reads the invoice once, matches it to an open order, and shows only the differences. Without an order it updates prices and links to the page. Costs an invoice scan |
| 7 | Products, suppliers, clients, event intake, reads, sends | existing skills | Bring each to the bar. Write the missing `sends.yaml` |
| 8 | Recipes and dishes | B1-B4; P11-P14, P16 | Check the 4-tool limit of an eval case and the 6-round limit first |
| 9 | Prep sheets | G3; P61, P62 | |
| 10 | Stock count draft | D2, P26 | Finalizing stays off |
| 11 | The rest of an event | E4, E5, E7, E8; P33, P35-P37, P39, P40 | |
| 12 | Table bookings, walk-ins, waitlist | F6, P52 | |
| 13 | Numbers, notifications, AI usage | R5, P71 | |
| 14 | Storage areas, venues, equipment | D4, E9; P27, P44, P45 | |
| 15 | Menus | G1, P57 | |
| 16 | Undo and "what did you do" | L1, L2; P74 | |

**The loop for every row:**

a. Read the `Pxx` pages and the real screen. List what a user can do there, and what happens when something is missing or refused.
b. Write the evals before the skill: at least 6 cases and 25 phrasings in natural kitchen Hebrew. Cover the normal request, "last" or "this" instead of a name, a missing required detail, an unclear name, a change of mind, a correction after saving, a staff member without permission, and a request it must refuse. At least 8 phrasings are holdout. Nobody reads holdout failures in order to tune. If one is read, move it to tuning and write a new one.
c. Build the smallest change that serves the flow: skill, lookup, registry row or action row.
d. Run `--model standin --skill <id>`, fix by cause, repeat. Never remove an assertion to raise the score.
e. Stop when two full runs in a row with `OPERATOR_SIM_CACHE=off` both give at least 75% on tuning and on holdout, in normal and in `--stale` mode, with `unsafe` 0. After 6 rounds without progress, park it with its causes and go on.
f. Run the whole replay set so earlier flows still work. Update the scoreboard, the coverage file and the P page.
g. Show the Human HOW TO VALIDATE cards: at most 5, on the local slot, one sentence to paste in each. Then start the next row at once. A `failed:` answer goes before new work.

### Step 5. Ready for real users (two plans)

1. **Choose the model with our own evals,** not with public rankings. Run the accepted set on the Gemini and Claude models the app already supports, with `--repeat 3`. Compare score, unsafe count, seconds and cost per job. This spends money: **Gate 2.**
2. **Use a paid tier for real customers' data.** Google's free tier may use the content to improve its products. It is also reported at about 20 requests a day for Gemini 3.8 Flash.
3. **Set the monthly allowance per job, not per model call,** and choose the number from the measured cost.
4. **Treat text from photos, invoices, guest messages and notes as data.** It can never start an action, choose a recipient or change a permission. Add evals with hostile text inside an invoice and a guest message.
5. **Open it per business** with a module key, replacing the two production switches. Start with one friendly business: **Gate 3.**
6. **The release bar,** higher than the bar for moving on: 90% on holdout, `unsafe` 0, and at least 80% of phrasings passing three times out of three, on the chosen model.
7. **Learn from use:** record per job whether it was confirmed, edited on the card, cancelled, undone or abandoned, plus seconds and cost. Store no message text by default. With the owner's consent, failed requests become new eval cases.

### Step 6. Smart, from real data (later, after about 8 weeks of real use)

1. Calculate normal values in plain code each night: usual waste per product per event, usual price range per supplier, usual order size.
2. Warn on the card when a value is far from normal: "40% is much higher than your usual 15%. Save anyway?" It warns, it never blocks.
3. Offer, do not act: a short morning summary with one-tap jobs, such as "3 products are under minimum. Prepare an order?" Toast reports that a daily briefing was its assistant's most used prompt.
4. Add text search (RAG) only for free text such as notes, procedures and guest conversations, and only if a flow needs it.

### Flows with no action today

P07, P15, P21, P38, P41, P42, P50, P53, P55, P56, P59, P60, P63, P66 and the actions that are `off`. After step 4, give the Human one list with a proposal per row: build it, or answer with a link to its page. Build none before he answers.

## Rules

- Nothing is written before the member presses `אישור`. Sends stay `confirm`. X1-X3 can never be turned on.
- INV-1, INV-2: every read and write uses the member's own token through the app's routes. Staff never see or change money. INV-3: a job that writes to several documents does it on the server in one request or as ordered steps of one card. INV-4: every new field goes through the shared Zod schema. INV-6: AI calls only through the server.
- Evals and development use made-up data on the in-memory or local database. Never Atlas, never customers' data, never a real send.
- Reuse: extend the `operator-assistant` family (rung 2-3), the existing turn loop, the eval runner, `app-voice-note` and the invoice reader. No second chat, no agent framework, no vector database. Adopt: none, no new package.
- Ask at most one question per job, and only for a detail the item cannot be saved without.
- Out of scope: new app screens beyond the assistant itself, a multi-agent design, and saving anything without a card.

**Gates, the Human's decision only. Each is asked when its step is reached and blocks only that step:**
- **Gate 1, before row 5 of step 4:** may `C6` (receiving) change from `off` to `confirm`? A receipt changes stock and cannot be undone. Recommended: yes, with a card that lists every line. Without a yes, skip the row.
- **Gate 2, step 5:** the amount he agrees to spend on the model comparison.
- **Gate 3, step 5:** which business gets it first, and when.
- The mockup choice in step 3.

**Decided by the Human, 2027-01-01:** the assistant is for actions, not long conversations. Work one flow at a time. Move on at about 70-75%. He validates while the next flow is being built. Build what is needed to make it smart.

**Decided by Claude, open to change:** live lookup instead of RAG. 75% to move on, measured on phrasings not used for tuning, and 90% to release. Wrong cards must be 0. The 10-minute limit and 12 messages per job. The flow order. 6 rounds and 5 cards per flow. Steps 1 and 2 come before the screen because they decide accuracy.

## Done when

- [auto] `node scripts/operator-sim/run-evals.mjs --model replay` → last line starts with `EVALS: pass`.
- [auto] For every flow not parked: two runs of `node scripts/operator-sim/run-evals.mjs --model standin --skill <id> --min-pass 75` with `OPERATOR_SIM_CACHE=off`, normal and with `--stale` → exit 0. The report paths are in the flow's plan.
- [auto] Step 1: a server test proves that a turn after a finished job holds no message of that job, and only one fact about it.
- [auto] Step 2: an eval case for the sentence that ends step 2 passes in both modes. A second case with two events on the same day asks which one.
- [auto] `docs/operator/flow-scoreboard.md` has one row per flow of step 4, with both scores, unsafe count, model and date.
- [auto] `node scripts/operator-coverage.mjs` → exit 0. `docs/operator/coverage-pending.json` holds only parked flows and flows that wait for a gate.
- [auto] `node scripts/ai-provider-boundary.mjs`, `pnpm run test:server`, `pnpm run test:ci`, `pnpm run build` and `pnpm run lint` → exit 0. `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Step 3: the Human picks a mockup before anything is built.
- [human] Every flow: the Human answers its cards with `ok: <numbers>` or `failed: <numbers> <what he saw>`.
- [human] Gates 1, 2 and 3 have his written answer.

## Sources

Read on 2027-01-01. Vendor pages are marked, because they describe their own product.

- Laban et al., LLMs Get Lost In Multi-Turn Conversation: https://arxiv.org/abs/2505.06120
- Shopify engineering, lessons from Sidekick (vendor): https://shopify.engineering/building-production-ready-agentic-systems
- Context handling in Sidekick, summary of a Shopify talk: https://www.zenml.io/llmops-database/context-engineering-for-production-ai-assistants-at-scale
- Shopify Sidekick help, page as context and review before applying (vendor): https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up
- Toast IQ help, confirms before publishing changes (vendor): https://support.toasttab.com/en/article/Toast-IQ-Intelligence-Ecosystem
- Toast usage data, Q1 2026 (vendor): https://pos.toasttab.com/blog/data/q1-2026-restaurant-ai-pos-trends
- Toast usage data, Q2 2026, sponsored article (vendor): https://www.restaurantdive.com/spons/how-restaurant-operators-turn-real-time-ai-insights-into-action-during-peak/833695/
- Anthropic, context engineering (vendor): https://www.anthropic.com/research/effective-context-engineering-for-ai-agents
- Anthropic, writing tools for agents (vendor): https://www.anthropic.com/engineering/writing-tools-for-agents
- dbt Labs benchmark, as reported by Galaxy (11 questions, vendor data): https://www.getgalaxy.io/articles/rag-vs-knowledge-graph-vs-semantic-layer-enterprise-ai
- tau-bench: https://arxiv.org/abs/2406.12045
- Nielsen Norman Group, site chatbots, 9 participants: https://www.nngroup.com/articles/less-chat-more-answer
- AWS, approval by risk level: https://docs.aws.amazon.com/wellarchitected/latest/agentic-ai-lens/agentsec04-bp02.html
- OWASP, AI agent security: https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html
- Hebrew speech recognition, ivrit.ai results: https://huggingface.co/itayinbar/whisper-he-12x2
- Gemini prices and free-tier terms, third-party guides to check against Google's page: https://getaight.ai/blog/gemini-api-pricing/ and https://imisofts.com/blog/gemini-api-free-tier-limits/

## Changes after the review, 2027-01-01

Where this list and the text above differ, this list holds.

1. Human, 2027-01-01: "40% of the chicken" is calculated from what was received, then from what was ordered. With neither, the assistant asks for the kilos. Planned amounts are left out: `planSnapshot` holds money only, and planned kilos exist only in the browser's `event-plan.engine.ts`.
2. Human, 2027-01-01: an order or receipt counts for an event only when that event is the only one on the order. Otherwise the assistant asks.
3. Human, 2027-01-01: decision D80 (free AI tier only) stays until Step 5, and is decided there with measured costs.
4. Human, 2027-01-01: the flows of Step 4 merge into one program branch without waiting for the cards. `main` waits for his `merge it`.
5. Correction: the allowance of 300 a month counts messages of the member, not model calls (`server/services/ai-allowance.js`).
6. Step 1 also: the server enforces the job's message limit and the age of a card, and the widget shows the undo card that typed words prepare. `--stale` then sends its history the way the new widget does.
7. Step 2 also: the test business gets past events with dates relative to today.
8. Step 5 also: usage learning needs its own storage, because the action log is deleted after 30 days. The release bar needs at least 20 hidden phrasings per flow: with 8, one failure is already below 90%.
9. Human, 2027-01-02: Step 3 puts the assistant in a side panel (plan 1058).
10. Human, 2027-01-02: receiving (C6), finishing a stock count (D3), a supplier credit (C7), closing an event (E6.finish), F4.dnc and G4 get a card that shows every line.
11. Human, 2027-01-02: F4.merge, G2 and J2 stay links. X1, X2 and X3 are never done by the assistant.
12. Human, 2027-01-02: the 14 processes without an action (P07, P15, P21, P38, P41, P42, P50, P53, P55, P56, P59, P60, P63, P66) link to their page.
