# Operator stand-in: Claude answers instead of Gemini (plan 1010)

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
$env:GEMINI_API_KEY = "standin"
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
| `GEMINI_API_KEY` | from `server/.env` | Must be set; the stand-in does not check it |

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
