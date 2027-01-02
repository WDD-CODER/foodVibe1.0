/**
 * Plan 1010, development only: a local server that answers Gemini's generateContent requests through `claude -p`.
 * How to run it: scripts/operator-sim/README.md.
 *
 *   node scripts/operator-sim/claude-standin.mjs [--port 3999] [--cache record|replay|off] [--model haiku]
 */
import { spawn as nodeSpawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { StandinError, parseClaudeResult, requestKey, toGeminiResponse, translateRequest } from './lib/gemini-translate.mjs'
import { createReplayCache } from './lib/replay-cache.mjs'

const DEFAULT_PORT = 3999
const DEFAULT_MODEL = 'haiku'
const DEFAULT_TIMEOUT_MS = 180000
const DEFAULT_CACHE_DIR = join(dirname(fileURLToPath(import.meta.url)), 'cache')
const MAX_BODY_BYTES = 5 * 1024 * 1024
const STDERR_CHARS = 2000
const LOCAL_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i
const MODEL_PATH = /^\/v1beta\/models\/([^/:]+):generateContent$/

export const STANDIN_SYSTEM_PROMPT = [
  'You stand in for a language model behind an application.',
  'The message holds the instructions of the application, the tools it offers and the conversation so far.',
  'Give only the next step of the assistant, in the JSON shape you were given: either tool calls or a text.',
  'You cannot run the tools yourself; the application runs the ones you ask for and sends you their results.',
  'Every listed tool is available to you: you call it by putting it in `calls`. An answer with a text alone ends the turn.',
].join(' ')

export function assertNotProduction(env) {
  if (env.NODE_ENV === 'production') {
    throw new Error('The Claude stand-in is for development only and does not start with NODE_ENV=production.')
  }
}

export function buildClaudeArgs({ model, schema }) {
  return [
    '-p',
    '--model', model,
    '--output-format', 'json',
    '--no-session-persistence',
    // Not the developer's own settings: their hooks (a sound on every answer) would fire on every phrasing.
    '--setting-sources', 'local',
    '--json-schema', JSON.stringify(schema),
    '--tools', '',
    '--disable-slash-commands',
    '--system-prompt', STANDIN_SYSTEM_PROMPT,
  ]
}

/** The child's environment: without the API key, so the developer's subscription answers and no API bill starts. */
function childEnv(env) {
  if (env.OPERATOR_SIM_KEEP_API_KEY === '1') return { ...env }
  // Windows reads variable names without case.
  return Object.fromEntries(Object.entries(env).filter(([name]) => name.toUpperCase() !== 'ANTHROPIC_API_KEY'))
}

/** Asks the local `claude` program once, the prompt on stdin. @returns the JSON document it printed. */
export function runClaude({
  prompt, schema, model = DEFAULT_MODEL, spawn = nodeSpawn, env = process.env, timeoutMs = DEFAULT_TIMEOUT_MS,
  bin = env.CLAUDE_BIN || 'claude',
}) {
  return new Promise((resolve, reject) => {
    const failure = err => new StandinError(err?.code === 'ENOENT' ? 'claude_missing' : 'claude_failed', err?.code)
    let child
    try {
      // The temporary folder: no CLAUDE.md of this project is read.
      child = spawn(bin, buildClaudeArgs({ model, schema }), {
        cwd: tmpdir(), env: childEnv(env), shell: false, windowsHide: true,
      })
    } catch (err) {
      reject(failure(err))
      return
    }
    const stdout = []
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new StandinError('claude_timeout', `no answer within ${timeoutMs} ms`))
    }, timeoutMs)
    const settle = (done, value) => {
      clearTimeout(timer)
      done(value)
    }
    child.on('error', err => settle(reject, failure(err)))
    child.stdout.on('data', chunk => stdout.push(Buffer.from(chunk)))
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-STDERR_CHARS) })
    child.on('close', code => {
      if (code !== 0) {
        settle(reject, new StandinError('claude_failed', `exit ${code} ${stderr.trim()}`.trim()))
        return
      }
      try {
        settle(resolve, JSON.parse(Buffer.concat(stdout).toString('utf8')))
      } catch {
        settle(reject, new StandinError('bad_output', 'claude did not print JSON'))
      }
    })
    // A child that ends before it reads its input must not crash the server; `close` reports it.
    child.stdin.on('error', () => {})
    child.stdin.end(prompt, 'utf8')
  })
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

const sendError = (res, code, message, status) => send(res, code, { error: { code, message, status } })

/** @returns the body as text, or null when it is over the limit (the rest is read and thrown away). */
async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size <= MAX_BODY_BYTES) chunks.push(chunk)
  }
  return size > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString('utf8')
}

/**
 * @returns an `http.Server` that is not listening yet. `run({ prompt, schema, model })` asks the model and gives the
 * document of `claude --output-format json`. Every failure of a request is a 400, so the app never repeats it.
 */
export function createStandinServer({
  run = runClaude, cacheDir = DEFAULT_CACHE_DIR, cacheMode = 'record', claudeModel = DEFAULT_MODEL, log = console.log,
} = {}) {
  const cache = createReplayCache({ dir: cacheDir, mode: cacheMode })
  let queue = Promise.resolve()

  /** One request at a time reaches `run`. */
  function inTurn(job) {
    const result = queue.then(job)
    queue = result.catch(() => {})
    return result
  }

  async function answer(body, model) {
    const request = translateRequest(body)
    const key = requestKey(body)
    const started = Date.now()
    const line = text => log(`${key} ${text} ${((Date.now() - started) / 1000).toFixed(1)}s`)
    const reply = (given, how) => {
      line(`${how} calls=${given.calls.length}`)
      return toGeminiResponse(given, { key, model, usage: given.usage, promptChars: request.prompt.length })
    }
    const stored = () => {
      const entry = cache.get(key)
      return entry && reply(parseClaudeResult({ structured_output: entry.answer }, request), 'hit')
    }
    const ask = async () => {
      // The same request may have been answered while this one waited.
      const again = stored()
      if (again) return again
      if (cache.mode === 'replay') throw new StandinError('replay_miss', `no recorded answer for ${key}`)
      const doc = await run({ prompt: request.prompt, schema: request.schema, model: claudeModel })
      const given = parseClaudeResult(doc, request)
      cache.put(key, {
        key,
        answer: { calls: given.calls, text: given.text },
        claudeModel,
        recordedAt: new Date().toISOString(),
      })
      return reply(given, 'call')
    }
    try {
      return stored() || await inTurn(ask)
    } catch (err) {
      line(`error ${err?.code ?? 'claude_failed'}`)
      throw err
    }
  }

  async function handle(req, res) {
    if (!LOCAL_HOST.test(req.headers.host ?? '')) return sendError(res, 403, 'local requests only', 'PERMISSION_DENIED')
    const [pathname] = req.url.split('?')
    if (req.method === 'GET' && pathname === '/health') return send(res, 200, { ok: true, cache: cache.mode })
    const match = req.method === 'POST' && MODEL_PATH.exec(pathname)
    if (!match) return sendError(res, 404, 'not found', 'NOT_FOUND')

    const text = await readBody(req)
    if (text === null) return sendError(res, 413, 'body_too_large', 'INVALID_ARGUMENT')
    let body
    try {
      body = JSON.parse(text)
    } catch {
      return sendError(res, 400, 'bad_json: the body is not JSON', 'INVALID_ARGUMENT')
    }
    return send(res, 200, await answer(body, match[1]))
  }

  return createServer((req, res) => {
    handle(req, res).catch(err => {
      const message = err instanceof StandinError ? err.message : `claude_failed: ${err?.message ?? 'unknown error'}`
      sendError(res, 400, message, err?.code === 'bad_request' ? 'INVALID_ARGUMENT' : 'FAILED_PRECONDITION')
    })
  })
}

function main() {
  assertNotProduction(process.env)
  const { values } = parseArgs({ options: { port: { type: 'string' }, cache: { type: 'string' }, model: { type: 'string' } } })
  const port = Number(values.port ?? process.env.OPERATOR_SIM_PORT ?? DEFAULT_PORT)
  const claudeModel = values.model ?? process.env.OPERATOR_SIM_MODEL ?? DEFAULT_MODEL
  const timeoutMs = Number(process.env.OPERATOR_SIM_CLAUDE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS
  const cacheMode = values.cache ?? 'record'
  const server = createStandinServer({
    run: request => runClaude({ ...request, timeoutMs }),
    cacheDir: process.env.OPERATOR_SIM_CACHE_DIR || DEFAULT_CACHE_DIR,
    cacheMode,
    claudeModel,
  })
  server.listen(port, '127.0.0.1', () => {
    const address = `http://127.0.0.1:${server.address().port}`
    console.log(`Claude stand-in on ${address} (model ${claudeModel}, cache ${cacheMode}). Set in the server's terminal:`)
    console.log('$env:AI_PROVIDER = "gemini"')
    console.log('$env:AI_API_KEY = "standin"')
    console.log(`$env:GEMINI_BASE_URL = "${address}/v1beta/models"`)
    console.log('$env:OPERATOR_MODEL_TIMEOUT_MS = "60000"')
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    main()
  } catch (err) {
    console.error(err.message)
    process.exitCode = 1
  }
}
