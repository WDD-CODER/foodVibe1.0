# Operator stand-in: Claude answers instead of Gemini (development only)

`claude-standin.mjs` is a small server on this PC that speaks Gemini's `generateContent` shape and answers through the
`claude` program, with your own subscription. The app, its route and its tools run unchanged, so a Hebrew phrasing, a
prompt change or a new tool can be tried without spending Gemini calls. It never runs in production.

You need the `claude` program installed and signed in.

## Run it (PowerShell, one line at a time)

In the first terminal, in the project folder, the stand-in:

```powershell
pnpm run operator:standin
```

In a second terminal, in the slot's folder, the app:

```powershell
$env:GEMINI_API_KEY = "standin"
$env:GEMINI_BASE_URL = "http://127.0.0.1:3999/v1beta/models"
$env:OPERATOR_MODEL_TIMEOUT_MS = "60000"
node scripts/slot-serve.mjs --restart
```

`--restart` matters: a server that is already running keeps its old variables. In the main folder, start the server the
usual way from that same terminal. To go back to Gemini, close the terminal and restart the servers from a new one.

The stand-in prints one line per request: the short key, `hit` or `call`, the seconds and the number of tool calls.

## Cache modes

Answers are kept in `scripts/operator-sim/cache/`, one file per request.

| Script | Flag | What it does |
| --- | --- | --- |
| `pnpm run operator:standin` | `--cache=record` (default) | a recorded answer is replayed; a new request asks Claude and is stored |
| `pnpm run operator:standin:replay` | `--cache=replay` | recorded answers only; a new request is an error naming its key |
| `pnpm run operator:standin:fresh` | `--cache=off` | Claude is asked every time; nothing is read or written |

The key is the whole request body. The order of object keys and the date and time lines of the system text do not
change it, so a recording still answers on another day. A file holds the key, the answer, the Claude model and the time,
never the prompt. Delete a file to ask that request again.

## Variables

| Variable | Read by | Default |
| --- | --- | --- |
| `GEMINI_BASE_URL` | the app server | Google's address. Accepted only outside production, as `http` on `127.0.0.1`, `localhost` or `[::1]` |
| `OPERATOR_MODEL_TIMEOUT_MS` | the app server | 20000 (1000 to 600000; ignored in production) |
| `GEMINI_API_KEY` | the app server | your key; any text does for the stand-in |
| `OPERATOR_SIM_PORT` (or `--port`) | the stand-in | 3999 |
| `OPERATOR_SIM_MODEL` (or `--model`) | the stand-in | `haiku` |
| `OPERATOR_SIM_CACHE_DIR` | the stand-in | `scripts/operator-sim/cache/` |
| `OPERATOR_SIM_CLAUDE_TIMEOUT_MS` | the stand-in | 180000 |
| `OPERATOR_SIM_KEEP_API_KEY` | the stand-in | not set: `ANTHROPIC_API_KEY` is removed from the child. `1` keeps it (an API bill) |
| `CLAUDE_BIN` | the stand-in | `claude`. Point it at the `.exe` when the program is not found |

## Security

The stand-in sends nothing anywhere itself except to the `claude` program on the same PC, started as a child process.
That program then talks to Anthropic with your own sign-in, exactly as when you use Claude Code, so **everything in the
prompt goes to Anthropic**: the system text, and the tool results, which are the business data the tools read. Run it
against demo or fixture data, never real customers' data. The cache stores answers only, and an answer may repeat names
from the data, so **do not commit a cache made from real data**.

It listens on `127.0.0.1` only and refuses a request for another host name. The child runs in the temporary folder with
no tools (`--tools ""`). The app ignores `GEMINI_BASE_URL` when `NODE_ENV` is `production`, and the stand-in does not
start there.

## Known limits

- About 20 seconds a call, so a turn of 3 rounds takes about a minute. One call runs at a time.
- Claude is not Gemini: an answer here proves the server, the tools and the prompt, not Gemini's own quality.
- The browser or a proxy may cut a request that waits over a minute. The answer is still recorded, so asking again is
  fast.
- Only the operator assistant's request shape is translated: text and function calls. Images, PDFs and the JSON mode of
  other AI features are not.
