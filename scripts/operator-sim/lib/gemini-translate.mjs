/**
 * Plan 1010: a Gemini generateContent request as one prompt for Claude, and Claude's answer back as a Gemini answer.
 * Pure: no network, no files.
 */
import { createHash } from 'node:crypto'

/** Every way the stand-in refuses; `code` is what the error message of the HTTP answer names. */
export class StandinError extends Error {
  constructor(code, detail) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'StandinError'
    this.code = code
  }
}

const CLOSING = [
  'Now write the next step of the assistant.',
  'Answer only with the JSON of the schema.',
  'Call a tool only when it is needed, and never invent a tool.',
  'When you answer in words, answer in the language of the user.'
].join(' ')

const DATE_LINE = /^(?:Today is |Today's date: |Tomorrow's date: |Current time: ).*$/gm

const partsOf = content => (Array.isArray(content?.parts) ? content.parts : [])

function systemText(body) {
  return partsOf(body.system_instruction)
    .map(part => part.text)
    .filter(text => typeof text === 'string')
    .join('\n')
}

function declarationsOf(body) {
  const tools = Array.isArray(body.tools) ? body.tools : []
  return tools.flatMap(tool => tool?.functionDeclarations ?? []).filter(d => typeof d?.name === 'string')
}

function toolText({ name, description, parameters }) {
  return [`- ${name}: ${description ?? ''}`, `  parameters: ${JSON.stringify(parameters ?? {})}`].join('\n')
}

/** One line per part; a thoughtSignature and a thought part are left out. */
function partText(role, part) {
  if (part?.functionCall) {
    return `Assistant called ${part.functionCall.name} with ${JSON.stringify(part.functionCall.args ?? {})}`
  }
  if (part?.functionResponse) {
    return `Result of ${part.functionResponse.name}: ${JSON.stringify(part.functionResponse.response ?? {})}`
  }
  if (typeof part?.text !== 'string' || part.thought) return null
  return `${role === 'model' ? 'Assistant' : 'User'}: ${part.text}`
}

function answerSchema(mode, names) {
  const text = { type: 'string' }
  if (mode === 'NONE' || names.length === 0) return { type: 'object', properties: { text }, required: ['text'] }
  const calls = {
    type: 'array',
    items: {
      type: 'object',
      properties: { name: { type: 'string', enum: names }, args: { type: 'object' } },
      required: ['name', 'args']
    }
  }
  if (mode !== 'ANY') return { type: 'object', properties: { calls, text } }
  return { type: 'object', properties: { calls: { ...calls, minItems: 1 }, text }, required: ['calls'] }
}

/** @returns `{ prompt, schema, mode, toolNames, allowedNames }` of a generateContent body. */
export function translateRequest(body) {
  if (!Array.isArray(body?.contents) || body.contents.length === 0) throw new StandinError('bad_request', 'no contents')
  const config = body.toolConfig?.functionCallingConfig ?? {}
  const mode = ['NONE', 'ANY'].includes(config.mode) ? config.mode : 'AUTO'
  const declarations = declarationsOf(body)
  const toolNames = declarations.map(d => d.name)
  const only = Array.isArray(config.allowedFunctionNames) ? config.allowedFunctionNames : []
  const allowedNames = mode === 'ANY' && only.length ? toolNames.filter(name => only.includes(name)) : toolNames
  if (mode === 'ANY' && allowedNames.length === 0) throw new StandinError('bad_request', 'mode ANY without a tool')

  const conversation = body.contents
    .flatMap(content => partsOf(content).map(part => partText(content.role, part)))
    .filter(line => line !== null)
  const prompt = [
    systemText(body),
    declarations.length ? `TOOLS\n${declarations.map(toolText).join('\n')}` : 'TOOLS\nnone',
    `CONVERSATION\n${conversation.join('\n')}`,
    CLOSING
  ].filter(Boolean).join('\n\n')

  return { prompt, schema: answerSchema(mode, allowedNames), mode, toolNames, allowedNames }
}

/** The JSON of `structured_output`, else of the `result` text. */
function outputOf(doc) {
  if (doc.structured_output && typeof doc.structured_output === 'object') return doc.structured_output
  let parsed
  try {
    parsed = JSON.parse(doc.result)
  } catch {
    throw new StandinError('bad_output')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new StandinError('bad_output')
  return parsed
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function usageOf(doc) {
  const input = doc.usage?.input_tokens
  const output = doc.usage?.output_tokens
  return Number.isInteger(input) && Number.isInteger(output) ? { input, output } : undefined
}

/**
 * Reads what `claude -p --output-format json` printed. With `request` (the result of translateRequest) the answer is
 * also held to what the request allowed. @returns `{ calls, text, usage? }`.
 */
export function parseClaudeResult(doc, request) {
  if (!isObject(doc)) throw new StandinError('bad_output')
  if (doc.is_error === true) throw new StandinError('claude_failed')
  const output = outputOf(doc)
  const raw = output.calls ?? (output.call ? [output.call] : [])
  if (!Array.isArray(raw)) throw new StandinError('bad_output')
  const calls = raw.map(call => {
    const args = call?.args ?? {}
    if (typeof call?.name !== 'string' || !isObject(args)) throw new StandinError('bad_output')
    return { name: call.name, args }
  })
  const text = typeof output.text === 'string' ? output.text : ''

  if (request) {
    const { mode, toolNames, allowedNames } = request
    if (calls.some(call => !toolNames.includes(call.name))) throw new StandinError('unknown_function')
    if (calls.length && (mode === 'NONE' || calls.some(call => !allowedNames.includes(call.name)))) {
      throw new StandinError('calls_not_allowed')
    }
    if (!calls.length && mode === 'ANY' && text.trim()) throw new StandinError('call_required')
  }
  if (!calls.length && !text.trim()) throw new StandinError('empty_answer')

  const usage = usageOf(doc)
  return { calls, text, ...(usage && { usage }) }
}

/** The Gemini answer of `{ calls, text }`: the calls when there are any, else one text part. */
export function toGeminiResponse(answer, { key, model, usage, promptChars = 0 }) {
  const calls = answer.calls ?? []
  const parts = calls.length
    ? calls.map(({ name, args }, index) => ({
      functionCall: { name, args, id: `standin-${key.slice(0, 8)}-${index}` }
    }))
    : [{ text: answer.text }]
  const promptTokenCount = usage?.input ?? Math.ceil(promptChars / 4)
  const candidatesTokenCount = usage?.output ?? Math.ceil(JSON.stringify(parts).length / 4)
  return {
    candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP', index: 0 }],
    usageMetadata: {
      promptTokenCount,
      candidatesTokenCount,
      totalTokenCount: promptTokenCount + candidatesTokenCount
    },
    modelVersion: model
  }
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (!isObject(value)) return value
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
}

/** 16 hex of the request body: key order and the date lines of the system text do not change it. */
export function requestKey(body) {
  const system = body?.system_instruction
  const stable = !system ? body : {
    ...body,
    system_instruction: {
      ...system,
      parts: partsOf(system).map(part => (
        typeof part.text === 'string' ? { ...part, text: part.text.replace(DATE_LINE, '<date>') } : part
      ))
    }
  }
  return createHash('sha256').update(JSON.stringify(sortKeys(stable))).digest('hex').slice(0, 16)
}
