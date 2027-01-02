/**
 * Plan 1010: a Gemini generateContent request as one prompt for Claude, and Claude's answer back in Gemini's shape.
 * Pure: no network, no files.
 */
import { createHash } from 'node:crypto'

export class StandinError extends Error {
  constructor(code, detail) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'StandinError'
    this.code = code
  }
}

const CLOSING = [
  'Answer only with the JSON of the schema.',
  'Call a tool only when it is needed, and never invent a tool.',
  'Every listed tool is available: call it by putting it in `calls`. A text alone ends the turn.',
  "Answer in the user's language.",
].join(' ')

/** The lines of the system text that change with the clock; the cache key does not see them. */
const DATE_LINES = /^(?:Today is |Today's date: |Tomorrow's date: |Current time: ).*$/gm

const systemTextOf = body => (body.system_instruction?.parts ?? []).map(p => p?.text ?? '').join('\n')

function partLine(role, part) {
  if (typeof part?.text === 'string') return `${role === 'model' ? 'Assistant' : 'User'}: ${part.text}`
  if (part?.functionCall) {
    const { name, args, id } = part.functionCall
    return `Assistant called the tool ${name}${id ? ` (${id})` : ''} with: ${JSON.stringify(args ?? {})}`
  }
  if (part?.functionResponse) {
    const { name, response, id } = part.functionResponse
    return `Result of the tool ${name}${id ? ` (${id})` : ''}: ${JSON.stringify(response ?? {})}`
  }
  return null
}

function answerSchema(mode, names) {
  const properties = {}
  const required = []
  if (mode !== 'NONE' && names.length > 0) {
    properties.calls = {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string', enum: names }, args: { type: 'object' } },
        required: ['name', 'args'],
      },
    }
    if (mode === 'ANY') {
      properties.calls.minItems = 1
      required.push('calls')
    }
  }
  properties.text = { type: 'string' }
  if (mode === 'NONE') required.push('text')
  return { type: 'object', properties, ...(required.length > 0 && { required }) }
}

/** @returns `{ prompt, schema, mode, toolNames, allowedNames }`. `generationConfig` and `thoughtSignature` are dropped. */
export function translateRequest(body) {
  if (!Array.isArray(body?.contents)) throw new StandinError('bad_request', 'the request has no contents')
  const calling = body.toolConfig?.functionCallingConfig ?? {}
  const mode = ['NONE', 'ANY'].includes(calling.mode) ? calling.mode : 'AUTO'
  const declarations = (body.tools ?? []).flatMap(t => t?.functionDeclarations ?? [])
  const toolNames = declarations.map(d => d.name)
  const only = mode === 'ANY' && Array.isArray(calling.allowedFunctionNames) ? calling.allowedFunctionNames : null
  const allowedNames = mode === 'NONE' ? [] : toolNames.filter(name => !only || only.includes(name))

  const tools = declarations.map(d =>
    `- ${d.name}: ${d.description ?? ''}\n  parameters: ${JSON.stringify(d.parameters ?? {})}`)
  const conversation = body.contents
    .flatMap(content => (content?.parts ?? []).map(part => partLine(content.role, part)))
    .filter(line => line !== null)
  const prompt = [
    systemTextOf(body),
    ...(tools.length > 0 ? [`Tools:\n${tools.join('\n')}`] : []),
    `Conversation:\n${conversation.join('\n')}`,
    CLOSING,
  ].filter(Boolean).join('\n\n')

  return { prompt, schema: answerSchema(mode, allowedNames), mode, toolNames, allowedNames }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function outputOf(doc) {
  if (isObject(doc.structured_output)) return doc.structured_output
  try {
    const parsed = JSON.parse(doc.result)
    if (isObject(parsed)) return parsed
  } catch {
    // Falls through to the error below.
  }
  throw new StandinError('bad_output')
}

/**
 * Reads the JSON document of `claude -p --output-format json` and checks it against what the request allowed
 * (`request` is what translateRequest returned).
 * @returns `{ calls: [{ name, args }], text, usage? }`
 */
export function parseClaudeResult(doc, { mode, toolNames, allowedNames }) {
  if (!isObject(doc)) throw new StandinError('bad_output')
  if (doc.is_error === true) throw new StandinError('claude_failed')
  const output = outputOf(doc)
  const raw = output.calls ?? (output.call ? [output.call] : [])
  const text = output.text ?? ''
  if (!Array.isArray(raw) || typeof text !== 'string') throw new StandinError('bad_output')
  const calls = raw.map(call => {
    if (!isObject(call) || typeof call.name !== 'string') throw new StandinError('bad_output')
    if (call.args !== undefined && !isObject(call.args)) throw new StandinError('bad_output')
    if (!toolNames.includes(call.name)) throw new StandinError('unknown_function', call.name)
    if (!allowedNames.includes(call.name)) throw new StandinError('calls_not_allowed', call.name)
    return { name: call.name, args: call.args ?? {} }
  })
  if (calls.length === 0 && mode === 'ANY') throw new StandinError('call_required')
  if (calls.length === 0 && !text.trim()) throw new StandinError('empty_answer')
  return { calls, text, ...(isObject(doc.usage) && { usage: doc.usage }) }
}

const tokensOf = chars => Math.ceil(chars / 4)

/** The answer as Gemini gives it: function calls, or one text part. Token numbers are estimated without `usage`. */
export function toGeminiResponse({ calls = [], text }, { key, model, usage, promptChars = 0 }) {
  const parts = calls.length > 0
    ? calls.map(({ name, args }, i) => ({ functionCall: { name, args, id: `standin-${key.slice(0, 8)}-${i}` } }))
    : [{ text }]
  const count = (given, chars) => (Number.isInteger(given) ? given : tokensOf(chars))
  // Claude counts the cached part of the input apart from `input_tokens`.
  const input = Number.isInteger(usage?.input_tokens)
    ? usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0)
    : undefined
  const promptTokenCount = count(input, promptChars)
  const candidatesTokenCount = count(usage?.output_tokens, JSON.stringify(parts).length)
  return {
    candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP', index: 0 }],
    usageMetadata: {
      promptTokenCount,
      candidatesTokenCount,
      totalTokenCount: promptTokenCount + candidatesTokenCount,
    },
    modelVersion: model,
  }
}

function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted)
  if (!isObject(value)) return value
  return Object.fromEntries(Object.keys(value).sort().map(k => [k, sorted(value[k])]))
}

/** 16 hex characters that name a request: the body with sorted keys and without the date lines of the system text. */
export function requestKey(body) {
  const parts = body?.system_instruction?.parts
  const steady = Array.isArray(parts)
    ? {
        ...body,
        system_instruction: {
          ...body.system_instruction,
          parts: parts.map(p => (typeof p?.text === 'string' ? { ...p, text: p.text.replace(DATE_LINES, 'DATE') } : p)),
        },
      }
    : body
  return createHash('sha256').update(JSON.stringify(sorted(steady))).digest('hex').slice(0, 16)
}
