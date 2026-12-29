'use strict';
/**
 * Plan 1019: the request and the answer every AI feature speaks. Only the adapters know a provider's own shape.
 *
 * @typedef {{ type: 'text', text: string }
 *   | { type: 'image' | 'audio' | 'pdf', mimeType: string, data: string }
 *   | { type: 'tool_call', id?: string, name: string, args: object, providerData?: object }
 *   | { type: 'tool_result', id?: string, name: string, result: object }} Part   `data` is base64
 * @typedef {{ role: 'user' | 'assistant', parts: Part[] }} Message
 * @typedef {object} AiRequest
 * @property {string} [system] the fixed rules
 * @property {Message[]} messages oldest first
 * @property {boolean} [json] the answer must be one JSON value
 * @property {number} [temperature]
 * @property {number} [maxOutputTokens]
 * @property {{ name: string, description: string, parameters: object }[]} [tools]
 * @property {'auto' | 'none' | 'any'} [toolChoice]
 * @property {boolean} [imageOutput] the answer must be a picture
 * @typedef {{ id?: string, name: string, args: object, providerData?: object }} ToolCall
 *   `providerData` belongs to the adapter: it goes back unchanged with the call and nothing else reads it
 * @typedef {{ inputTokens: number, outputTokens: number, totalTokens: number }} Tokens
 * @typedef {{ text: string, toolCalls: ToolCall[], image: { mimeType: string, base64: string } | null, usage: Tokens }} AiAnswer
 */

/** A file as a part: a PDF, a recording or a picture, by its MIME type. */
function filePart(mimeType, data) {
  if (mimeType === 'application/pdf') return { type: 'pdf', mimeType, data };
  return { type: mimeType.startsWith('audio/') ? 'audio' : 'image', mimeType, data };
}

/** The model's own answer as a message of the conversation, so the next request can carry it. */
function assistantMessage({ text, toolCalls }) {
  return {
    role: 'assistant',
    parts: [
      ...(text ? [{ type: 'text', text }] : []),
      ...toolCalls.map(call => ({ type: 'tool_call', ...call })),
    ],
  };
}

/** What a tool answered to one call of the model. */
function toolResultPart({ id, name }, result) {
  return { type: 'tool_result', ...(id !== undefined && { id }), name, result };
}

/** How many parts of a request have one of `types`. */
function countParts(request, types) {
  return (request?.messages ?? []).flatMap(message => message.parts).filter(part => types.includes(part.type)).length;
}

module.exports = { filePart, assistantMessage, toolResultPart, countParts };
