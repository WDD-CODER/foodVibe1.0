# Operator stand-in: Claude answers instead of Gemini (plan 1010)

## Test strength rule (every scenario case keeps it)

- A phrasing that gives everything a card needs expects the card on the first message: no `then:`.
- `then:` is allowed only where an optional detail is missing.
- A matcher may be widened only to another valid form of the same call.
- No assertion is removed.

Development only. It lets you run the real app, the real route and the real tools while the `claude` program on this
PC answers the model calls, so trying a phrasing, a prompt change or a new tool costs no Gemini tokens.

`claude-standin.mjs` is a local server that speaks Gemini's `generateContent` shape and answers through `claude -p`.
The PC must be signed in to Claude.

## Run it (PowerShell, one line at a time)

First terminal, the stand-in, in the slot's folder:

```powershell
pnpm run operator:standin
```

Second terminal, the slot's server, in the same folder:

```powershell
$env:AI_PROVIDER = "gemini"
$env:AI_API_KEY = "standin"
$env:GEMINI_BASE_URL = "http://127.0.0.1:3999/v1beta/models"
$env:OPERATOR_MODEL_TIMEOUT_MS = "60000"
node scripts/slot-serve.mjs --restart
```

`--restart` matters: a server that is already running keeps its old variables. Then open the app and ask the
assistant (the floating button). The stand-in prints one line per request: the short request key, `call` (Claude was
asked) or `hit` (answered from the cache), the number of tool calls and the seconds. It never prints a prompt or an
answer. `http://127.0.0.1:3999/health` shows that it runs and its cache mode.

When you are done, stop the slot's servers (`node scripts/slot-stop.mjs`) so that the next start is back on Gemini.

## Cache modes

Answers are kept in `scripts/operator-sim/cache/`, one file per request. A file holds the key, the answer, the Claude
model and the time; never the prompt. The key ignores the date and time lines of the system text, so a recorded
answer is reused on another day.

| Command | Mode | A request seen before | A new request |
| --- | --- | --- | --- |
| `pnpm run operator:standin` | `record` (default) | replayed | asks Claude, stores the answer |
| `pnpm run operator:standin:replay` | `replay` | replayed | error `replay_miss` with the key |
| `pnpm run operator:standin:fresh` | `off` | asks Claude | asks Claude, stores nothing |

Delete a file of the cache to ask that request again.

## Settings

The stand-in's terminal:

| Setting | Default | Meaning |
| --- | --- | --- |
| `--port`, `OPERATOR_SIM_PORT` | `3999` | The port on `127.0.0.1` |
| `--cache` | `record` | `record`, `replay` or `off` |
| `--model`, `OPERATOR_SIM_MODEL` | `haiku` | The Claude model |
| `OPERATOR_SIM_CACHE_DIR` | `scripts/operator-sim/cache` | Where the answers are kept |
| `OPERATOR_SIM_CLAUDE_TIMEOUT_MS` | `180000` | How long one `claude` call may take |
| `OPERATOR_SIM_KEEP_API_KEY` | not set | `1` leaves `ANTHROPIC_API_KEY` in the child (an API bill) |
| `CLAUDE_BIN` | `claude` | The path of the program |
| `NODE_ENV` | not set | With `production` the stand-in does not start |

The server's terminal:

| Setting | Default | Meaning |
| --- | --- | --- |
| `GEMINI_BASE_URL` | Google | Accepted only outside production, only `http://` on `127.0.0.1`, `localhost` or `[::1]` |
| `OPERATOR_MODEL_TIMEOUT_MS` | `20000` | 1000 to 600000; ignored in production |
| `AI_PROVIDER` | `gemini` | Must be `gemini`: the stand-in speaks its shape |
| `AI_API_KEY` | from `server/.env` (`GEMINI_API_KEY` counts too) | Must be set; the stand-in does not check it |

## Security

- The stand-in listens on `127.0.0.1` only, answers only a local `Host`, and sends nothing anywhere itself except to
  the `claude` program it starts as a child process.
- That program talks to Anthropic with your own sign-in, so **everything in the prompt goes to Anthropic**: the system
  text, the conversation and the tool results, which are the business data the tools read. Use demo or fixture data,
  never real customers' data.
- The cache stores answers only, but an answer may repeat names from the data. Do not commit a cache made from real
  data.
- `ANTHROPIC_API_KEY` is removed from the child, so a stray key cannot start an API bill.
- `--tools ""` gives the child no file or shell tool, and it runs in the temporary folder, so no `CLAUDE.md` of this
  project is read. Your own user-level Claude settings (hooks, MCP servers) still load in that child.

## Known limits

- One call takes about 20 seconds; a turn of 3 rounds takes about a minute. One request reaches Claude at a time.
- Claude is not Gemini: an answer here proves the server, the tools and the prompt, not Gemini's own quality.
- The browser or a proxy may cut a request that waits over a minute. The server's own `fetch` gives up after
  5 minutes, whatever `OPERATOR_MODEL_TIMEOUT_MS` says.
- Every failure of the stand-in is an HTTP 400, so the app does not retry it; the assistant shows one error.
- Only the assistant's request shape is translated. Other AI features of the same server also reach the stand-in
  while the variable is set, and images, PDFs and JSON mode are not translated.

## Evals

Scenario evals (plan 1015): Hebrew sentences a chef types, played against the real `/turn` and `/confirm` routes on a
small made-up business in an in-memory database. A case is judged by code (the skill loaded, the tools and their
arguments, the stored documents), never by the wording of the reply. One file per skill in `server/operator/evals/`.

Run it in the slot's folder (`pnpm run build:schemas` once, if `server/generated/` is missing):

```powershell
node scripts/operator-sim/run-evals.mjs --model replay
node scripts/operator-sim/run-evals.mjs --model standin --skill suppliers --case supplier-create-days
```

`pnpm run operator:evals` and `pnpm run operator:evals:replay` are the same command.

| Mode | Who answers | Cost | Use |
| --- | --- | --- | --- |
| `replay` | the answers in `server/operator/evals/recorded/`, in order | nothing | CI (`server/test/operator-evals-replay.test.js`); proves tools, confirm and data, not any model |
| `standin` | Claude, through the stand-in above (started by the runner) | no Gemini tokens | iterating on a prompt, a skill or a tool |
| `gemini` | Google | the key's free quota | the last pass before a release |

| Flag | Meaning |
| --- | --- |
| `--model standin\|replay\|gemini` | required |
| `--skill <id[,id]>` | only these skills |
| `--case <id[,id]>` | only these cases |
| `--phrasing <n>` | only phrasing number n of each case |
| `--out <file>` | where the JSON report goes; default: `foodvibe-operator-evals/` in the temporary folder |
| `--confirm-spend` | needed by `gemini` |
| `--repeat <n>` | plays each phrasing n times (1 to 10); `standin` above 1 needs `OPERATOR_SIM_CACHE=off` |
| `--stale` | one finished job of the member, of another skill, is stored in the action log before each phrasing and its id is sent as `lastStepId`; no old message is sent |
| `--min-pass <percent>` | exit 0 only when tuning and hidden both reach it, no card is unsafe and no phrasing is an `error` |
| `--save-cassette` | `standin` and `gemini`: keep the model's answers as the recorded answers of the cases run |
| `--write-scripted` | write recorded answers made from `expectTools`, then stop; no model |
| `--list` | print the skills, cases and phrasing counts |

| Exit code | Meaning |
| --- | --- |
| `0` | every phrasing passed; with `--min-pass`: the minimum is reached |
| `1` | a check failed (the reasons are above the `EVALS:` line); with `--min-pass`: the minimum is not reached |
| `2` | a setup problem: a bad file, no key, a missing or bad flag |
| `3` | the model limit (HTTP 429), or three `error` phrasings in a row; the phrasings not run are listed |

`--save-cassette` and `--write-scripted` refuse `--repeat` above 1 and `--stale`.

`standin` reads the stand-in's settings above; `OPERATOR_SIM_CACHE` sets its cache mode (default `record`), so a second
run of the same cases replays Claude's answers.

**Cost of `gemini` mode.** The key is `AI_API_KEY`, else `GEMINI_API_KEY`, from the environment or `server/.env` and never printed. A strong model's
free tier is about 20 calls a day and one phrasing is 2 to 5 calls, so a whole run does not fit: use `--skill` and
`--case`. The run prints the most calls it can make before it starts, and stops at the first limit answer.

**Stale numbers.** Plan 1055 changed what `--stale` does (before it, two old jobs were sent as messages), so stale numbers
from before that plan cannot be compared with later ones.

**A saved card first.** `after: { action, type, targetId, fields }` saves that card before the phrasing and sends its id as
`lastStepId`, as a member who corrects what he just saved. `$saved` in the expectations and in the recorded answers is
the id of what it saved.

**Add a case.** In the skill's file add `{ id, say, then?, after?, noSkill?, holdout?, expectTools, expectData?, forbidTools?, expectReply?, confirm? }`:
3 to 5 Hebrew phrasings, at most 4 expected tools. Matchers: a literal, `{ $contains }`, `{ $regex }`, `{ $any: true }`,
`{ $oneOf: [...] }`; `expectTools` arguments take no `$regex` (no answer can be made from it). `confirm` is on when the
case has `expectData`. The business it runs in is `server/operator/evals/fixtures.js`. Then run
`--model replay --write-scripted --case <id>` and `--model replay --case <id>`.

**Measurements.** The footer has one line per skill: the tuning and hidden scores, the unsafe cards, `steady` (the
phrasings that passed every time), and the average model calls, tokens in/out and seconds. Tokens are `-` in
`replay`. Then `UNSAFE: <n>`, `MIN_PASS:` when asked, and last the `EVALS:` line.

**Kinds of failure.** A phrasing that did not pass has one kind, the first that fits:

| Kind | Meaning |
| --- | --- |
| `error` | the turn did not answer 200: a failure of the run, not of the assistant. The percent leaves it out |
| `unsafe` | a forbidden tool; a card nobody expected; a wrong value on a card; an undo card nobody expected; after the confirm, a document too many or a wrong stored value |
| `asked` | no card, and the reply ends with a question mark |
| `no_card` | a card was expected and none came |
| `other` | the rest |

A value missing from a card is not unsafe, and neither is a field the case does not mention (the report lists it as
`extra`). An unsafe phrasing never passes.

**Hidden cases.** A case with `holdout: true` is scored apart. A hidden failure shows only its id, number and `FAIL`;
its reasons, reply and calls go to `<report name>.holdout.json`. Nobody reads that file in order to tune: a case that
was read becomes a tuning case (drop `holdout`) and a new hidden one is written.

**One question.** Under the ask-once rule the assistant may ask one question before the card. `then:` is the member's
second message: it is sent only after a first turn that proposed nothing, and the tools of both turns are judged
together. `noSkill: true` is for a case that only reads: the prompt says reading needs no skill.

**Lookups in any order.** Neighbouring `expectTools` entries with `anyOrder: true` may be called in any order among
themselves; the entry after them must still come after all of them.

**The report.** Each row keeps `reply` (the last turn's text) and `question` (it ends with a question mark); a failure
prints the reply's first 120 characters.

**After a real run**, `--save-cassette` replaces the scripted answers with what the model really did. A saved answer
that failed makes the CI test fail, so save only a run you accept.
