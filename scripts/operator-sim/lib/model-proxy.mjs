// Plan 1015: the one door between the app and any model. It records every function call, and either answers from a
// script or forwards to another server. The query string carries the key: it is passed on and never logged or stored.
import { createServer } from 'node:http'

const PATH = '/v1beta/models'
const MODEL_REQUEST = /^\/v1beta\/models\/[^/?]+:generateContent(\?|$)/

const readBody = req => new Promise((resolve, reject) => {
  const chunks = []
  req.on('data', chunk => chunks.push(chunk))
  req.on('end', () => resolve(Buffer.concat(chunks)))
  req.on('error', reject)
})

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(body)
}

const sendError = (res, status, message) => send(res, status, JSON.stringify({
  error: { code: status, message, status: 'FAILED_PRECONDITION' },
}))

/** The code a refusal starts with (the stand-in's `claude_timeout: …`); `null` for any other message. */
function errorCodeOf(body) {
  try {
    return /^([a-z]+(?:_[a-z]+)+)(?::|$)/.exec(JSON.parse(body.toString('utf8')).error.message)?.[1] ?? null
  } catch {
    return null
  }
}

/** A Gemini answer as a cassette holds it: its function calls, else its text. */
function read(answer) {
  const parts = answer?.candidates?.[0]?.content?.parts ?? []
  const calls = parts.filter(part => part.functionCall)
    .map(({ functionCall: { name, args } }) => ({ name, args: args ?? {} }))
  const text = parts.filter(part => typeof part.text === 'string' && !part.thought).map(part => part.text).join('')
  return calls.length > 0 ? { calls } : { text }
}

/** `{ mode: 'script' }`, or `{ mode: 'forward', upstream }` with the upstream's origin. */
export async function startModelProxy({ mode, upstream }) {
  let script = []
  let answers = []
  let ids = 0
  let requests = 0
  let tokens = { in: null, out: null }
  let modelError = null

  /** The token numbers of one answer, when it reports any. */
  function addTokens(usage) {
    if (!usage) return
    tokens = {
      in: (tokens.in ?? 0) + (usage.promptTokenCount ?? 0),
      out: (tokens.out ?? 0) + (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    }
  }

  function scripted(res) {
    const next = script.shift()
    if (!next) {
      modelError = 'script_exhausted'
      return sendError(res, 400, modelError)
    }
    const parts = next.calls
      ? next.calls.map(({ name, args }) => ({ functionCall: { name, args, id: `scripted-${++ids}` } }))
      : [{ text: next.text }]
    const body = { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] }
    answers.push(read(body))
    return send(res, 200, JSON.stringify(body))
  }

  async function forward(req, res, body) {
    let answer
    let status
    try {
      const got = await fetch(upstream.replace(/\/+$/, '') + req.url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
      })
      status = got.status
      answer = Buffer.from(await got.arrayBuffer())
    } catch {
      // Never the error itself: it may name the address, which holds the key.
      modelError = 'upstream_failed'
      return sendError(res, 400, modelError)
    }
    if (status !== 200) modelError = errorCodeOf(answer)
    if (status === 200) {
      try {
        const parsed = JSON.parse(answer.toString('utf8'))
        answers.push(read(parsed))
        addTokens(parsed.usageMetadata)
      } catch {
        // Not JSON: passed on, nothing to record.
      }
    }
    return send(res, status, answer)
  }

  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'POST' || !MODEL_REQUEST.test(req.url)) return sendError(res, 404, 'not found')
      requests++
      const body = await readBody(req)
      return mode === 'forward' ? await forward(req, res, body) : scripted(res)
    } catch {
      return sendError(res, 400, 'proxy_failed')
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}${PATH}`,
    /** Every function call since the last reset, in order. */
    observed: () => answers.flatMap(answer => answer.calls ?? []),
    /** Every answer since the last reset, as a cassette holds it. */
    answers: () => [...answers],
    /** The requests since the last reset, failed ones too, and their tokens; `null` when none was reported. */
    metrics: () => ({ modelCalls: requests, tokensIn: tokens.in, tokensOut: tokens.out }),
    /** The code of the last refused request since the last reset, or `null`. */
    modelError: () => modelError,
    setScript: given => { script = [...given] },
    reset: () => {
      script = []
      answers = []
      requests = 0
      tokens = { in: null, out: null }
      modelError = null
    },
    close: () => new Promise(resolve => {
      server.closeAllConnections()
      server.close(() => resolve())
    }),
  }
}
