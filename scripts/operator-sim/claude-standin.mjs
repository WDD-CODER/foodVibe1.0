#!/usr/bin/env node
/**
 * Plan 1010: development only. A local server that speaks Gemini's generateContent shape and answers through the
 * `claude` program of this PC. The app reaches it only through GEMINI_BASE_URL, never in production. See README.md.
 */
import { spawn as nodeSpawn } from 'node:child_process'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  StandinError, parseClaudeResult, requestKey, toGeminiResponse, translateRequest
} from './lib/gemini-translate.mjs'
import { createReplayCache } from './lib/replay-cache.mjs'

export const DEFAULT_PORT = 3999
export const DEFAULT_MODEL = 'haiku'
export const DEFAULT_CLAUDE_TIMEOUT_MS = 180000
export const STANDIN_SYSTEM_PROMPT = 'You stand in for the language model of an application. '
  + 'The message holds the application\'s instructions, its tools and a conversation. '
  + 'You cannot run the tools yourself: you name the calls and the application runs them. '
  + 'Follow the application\'s instructions and answer only in the given JSON shape.'

const DEFAULT_CACHE_DIR = join(dirname(fileURLToPath(import.meta.url)), 'cache')
const MAX_BODY_BYTES = 5 * 1024 * 1024
const MAX_STDERR_CHARS = 4000
const GENERATE_PATH = /^\/v1beta\/models\/([^/:]+):generateContent$/
const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i

export function assertNotProduction(env) {
  if (env.NODE_ENV === 'production') {
    throw new Error('The Claude stand-in is a development tool and does not start with NODE_ENV=production')
  }
}

export function buildClaudeArgs({ model, schema }) {
  return [
    '-p', '--model', model, '--output-format', 'json', '--no-session-persistence',
    '--json-schema', JSON.stringify(schema), '--tools', '', '--disable-slash-commands',
    '--system-prompt', STANDIN_SYSTEM_PROMPT
  ]
}

/** The child's environment: without ANTHROPIC_API_KEY, so the subscription is used and not an API bill. */
function childEnv(env) {
  const copy = { ...env }
  if (env.OPERATOR_SIM_KEEP_API_KEY === '1') return copy
  // Windows reads variable names without regard to case; a copied object does not.
  for (const name of Object.keys(copy)) {
    if (name.toUpperCase() === 'ANTHROPIC_API_KEY') delete copy[name]
  }
  return copy
}

/** Asks the claude program once. The prompt goes to stdin; @returns the parsed JSON of its stdout. */
export function runClaude({
  prompt, schema, model = DEFAULT_MODEL, spawn = nodeSpawn, env = process.env,
  timeoutMs = DEFAULT_CLAUDE_TIMEOUT_MS, bin = env.CLAUDE_BIN || 'claude'
}) {
  return new Promise((done, fail) => {
    const failure = err => new StandinError(err?.code === 'ENOENT' ? 'claude_missing' : 'claude_failed', err?.code)
    let child
    try {
      // The temporary folder: no CLAUDE.md of this project is read there.
      child = spawn(bin, buildClaudeArgs({ model, schema }), {
        cwd: tmpdir(), env: childEnv(env), shell: false, windowsHide: true
      })
    } catch (err) {
      fail(failure(err))
      return
    }
    const stdout = []
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      fail(new StandinError('claude_timeout'))
    }, timeoutMs)
    child.stdout.on('data', chunk => stdout.push(Buffer.from(chunk)))
    child.stderr.on('data', chunk => {
      stderr = (stderr + chunk).slice(-MAX_STDERR_CHARS)
    })
    child.on('error', err => {
      clearTimeout(timer)
      fail(failure(err))
    })
    child.on('close', code => {
      clearTimeout(timer)
      if (code !== 0) {
        fail(new StandinError('claude_failed', `exit ${code}`))
        return
      }
      try {
        done(JSON.parse(Buffer.concat(stdout).toString('utf8')))
      } catch {
        fail(new StandinError('bad_output'))
      }
    })
    // A child that ends before reading its input is reported by `close`, not by a crash here.
    child.stdin.on('error', () => {})
    child.stdin.end(prompt)
  })
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function sendError(res, code, message, status) {
  send(res, code, { error: { code, message, status } })
}

/** The body as text, or null when it is over the limit (the rest is read and dropped). */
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
 * @returns an http.Server that is not yet listening. `run({ prompt, schema, model })` answers with what
 * `claude -p --output-format json` prints; one request at a time reaches it.
 */
export function createStandinServer({
  run = runClaude, cacheDir = DEFAULT_CACHE_DIR, cacheMode = 'record', claudeModel = DEFAULT_MODEL, log = console.log
} = {}) {
  const cache = createReplayCache({ dir: cacheDir, mode: cacheMode })
  let queue = Promise.resolve()

  const inTurn = job => {
    const result = queue.then(job)
    queue = result.catch(() => {})
    return result
  }

  /** @returns `{ answer, usage?, promptChars, source }` from the cache, else from claude. */
  async function answerFor(body, key) {
    const request = translateRequest(body)
    const promptChars = request.prompt.length
    const stored = () => {
      const entry = cache.get(key)
      return entry && { answer: entry.answer, promptChars, source: 'hit' }
    }
    const hit = stored()
    if (hit) return hit
    if (cache.mode === 'replay') throw new StandinError('replay_miss', `no recorded answer for ${key}`)
    return inTurn(async () => {
      // An equal request may have been answered while this one waited.
      const late = stored()
      if (late) return late
      const doc = await run({ prompt: request.prompt, schema: request.schema, model: claudeModel })
      const { usage, ...answer } = parseClaudeResult(doc, request)
      cache.put(key, { key, answer, claudeModel, recordedAt: new Date().toISOString() })
      return { answer, usage, promptChars, source: 'call' }
    })
  }

  async function generate(req, res, model) {
    const started = Date.now()
    const text = await readBody(req)
    if (text === null) {
      log('[standin] refused: body over 5 MB')
      sendError(res, 413, 'operator stand-in: body_too_large', 'INVALID_ARGUMENT')
      return
    }
    let key = '-'
    try {
      let body
      try {
        body = JSON.parse(text)
      } catch {
        throw new StandinError('bad_request', 'the body is not JSON')
      }
      key = requestKey(body)
      const { answer, usage, promptChars, source } = await answerFor(body, key)
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      log(`[standin] ${key.slice(0, 8)} ${source} ${seconds}s calls=${answer.calls.length}`)
      send(res, 200, toGeminiResponse(answer, { key, model, usage, promptChars }))
    } catch (err) {
      // Always 400: the app tries a 5xx again, and each try here is a slow call.
      const known = err instanceof StandinError
      const code = known ? err.code : 'claude_failed'
      log(`[standin] ${key.slice(0, 8)} error ${known ? err.message : code}`)
      const status = code === 'bad_request' ? 'INVALID_ARGUMENT' : 'FAILED_PRECONDITION'
      sendError(res, 400, `operator stand-in: ${known ? err.message : code}`, status)
    }
  }

  return createServer((req, res) => {
    if (!LOCAL_HOST.test(req.headers.host ?? '')) {
      sendError(res, 403, 'operator stand-in: only a local address is served', 'PERMISSION_DENIED')
      return
    }
    const path = (req.url ?? '').split('?')[0]
    if (req.method === 'GET' && path === '/health') {
      send(res, 200, { ok: true, cache: cache.mode })
      return
    }
    const match = req.method === 'POST' && GENERATE_PATH.exec(path)
    if (!match) {
      sendError(res, 404, 'operator stand-in: not found', 'NOT_FOUND')
      return
    }
    // Only a broken connection reaches this catch.
    generate(req, res, match[1]).catch(() => res.destroy())
  })
}

/** `--name=value` or `--name value`. */
function option(args, name) {
  const at = args.findIndex(arg => arg === `--${name}` || arg.startsWith(`--${name}=`))
  if (at === -1) return undefined
  return args[at].includes('=') ? args[at].slice(args[at].indexOf('=') + 1) : args[at + 1]
}

function main(args = process.argv.slice(2), env = process.env) {
  assertNotProduction(env)
  const port = Number(option(args, 'port') ?? env.OPERATOR_SIM_PORT ?? DEFAULT_PORT)
  const cacheMode = option(args, 'cache') ?? 'record'
  const claudeModel = option(args, 'model') ?? env.OPERATOR_SIM_MODEL ?? DEFAULT_MODEL
  const timeoutMs = Number(env.OPERATOR_SIM_CLAUDE_TIMEOUT_MS) || DEFAULT_CLAUDE_TIMEOUT_MS
  const server = createStandinServer({
    run: request => runClaude({ ...request, env, timeoutMs }),
    cacheDir: env.OPERATOR_SIM_CACHE_DIR || DEFAULT_CACHE_DIR,
    cacheMode,
    claudeModel
  })
  server.listen(port, '127.0.0.1', () => {
    const address = `http://127.0.0.1:${server.address().port}`
    console.log([
      `[standin] listening on ${address} (cache: ${cacheMode}, model: ${claudeModel})`,
      '[standin] set these where the app server starts (PowerShell):',
      '  $env:GEMINI_API_KEY = "standin"',
      `  $env:GEMINI_BASE_URL = "${address}/v1beta/models"`,
      '  $env:OPERATOR_MODEL_TIMEOUT_MS = "60000"'
    ].join('\n'))
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
