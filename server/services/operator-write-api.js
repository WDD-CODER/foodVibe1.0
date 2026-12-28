'use strict';
/**
 * Plan 1008: the write calls of the confirm step, on the server's own data API with the caller's token.
 * Plan 1011: `delete` moves one item to the Trash and can do nothing else.
 * A file of its own: only the confirm step and its route require it, never a file a model's tool reaches.
 */
const http = require('node:http');

const TIMEOUT_MS = 8000;

/** True for `/data/<type>/<id>` alone: never a query (`?permanent`), `/bulk`, `/trash` or a deeper path. */
function isPlainDelete(path) {
  const id = /^\/data\/[A-Za-z]+\/([^/?#]+)$/.exec(path)?.[1];
  return id !== undefined && !/^(bulk|trash|\.{1,2})$/i.test(id);
}

/**
 * @typedef {Promise<{ status: number, body: unknown }>} Answer
 * Plan 1017: a send may wait longer than the default for the mail or the channel.
 * @returns {{ post(path: string, body: object, options?: { timeoutMs?: number }): Answer, put(path: string, body: object): Answer, delete(path: string): Answer }}
 */
function createWriteCaller({ baseUrl, authorization, requestId }) {
  function send(method, path, body, timeoutMs = TIMEOUT_MS) {
    return new Promise(resolve => {
      const fail = () => resolve({ status: 0, body: null });
      try {
        const payload = body === undefined ? undefined : JSON.stringify(body);
        const headers = {
          Authorization: authorization,
          ...(payload !== undefined && {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          }),
        };
        if (requestId) headers['X-Request-Id'] = String(requestId);
        const options = { method, headers, agent: false, signal: AbortSignal.timeout(timeoutMs) };
        const req = http.request(baseUrl + '/api/v1' + path, options, res => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('error', fail);
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
            } catch {
              resolve({ status: res.statusCode, body: null });
            }
          });
        });
        req.on('error', fail);
        req.end(payload);
      } catch {
        fail();
      }
    });
  }
  return {
    post: (path, body, { timeoutMs } = {}) => send('POST', path, body, timeoutMs),
    put: (path, body) => send('PUT', path, body),
    delete: async path => (isPlainDelete(path) ? send('DELETE', path) : { status: 0, body: null }),
  };
}

module.exports = { createWriteCaller };
