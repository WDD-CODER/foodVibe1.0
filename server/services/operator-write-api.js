'use strict';
/**
 * Plan 1008: the write calls of the confirm step, on the server's own data API with the caller's token.
 * A file of its own: only the confirm step and its route require it, never a file a model's tool reaches.
 */
const http = require('node:http');

const TIMEOUT_MS = 8000;

/** One item of one type, and nothing else: no query (so never `?permanent`), no sub-route. */
const ITEM_PATH = /^\/data\/[A-Za-z]+\/([^/?#]+)$/;

/** Express matches routes without case, and a URL folds `.` and `..` segments (encoded too) into another path. */
function isSoftDeletePath(path) {
  const id = ITEM_PATH.exec(path)?.[1].toLowerCase();
  return !!id && id !== 'bulk' && id !== 'trash' && !/^(\.|%2e)+$/.test(id);
}

/** @returns {{ post(path: string, body: object): Promise<{ status: number, body: unknown }>, put(path: string, body: object): Promise<{ status: number, body: unknown }>, delete(path: string): Promise<{ status: number, body: unknown }> }} */
function createWriteCaller({ baseUrl, authorization, requestId }) {
  function send(method, path, body) {
    return new Promise(resolve => {
      const fail = () => resolve({ status: 0, body: null });
      try {
        const payload = body === undefined ? '' : JSON.stringify(body);
        const headers = {
          Authorization: authorization,
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          'Content-Length': Buffer.byteLength(payload),
        };
        if (requestId) headers['X-Request-Id'] = String(requestId);
        const options = { method, headers, agent: false, signal: AbortSignal.timeout(TIMEOUT_MS) };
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
    post: (path, body) => send('POST', path, body),
    put: (path, body) => send('PUT', path, body),
    // The plain soft delete only; anything else is answered without a network call.
    delete: path => (isSoftDeletePath(path) ? send('DELETE', path) : Promise.resolve({ status: 0, body: null })),
  };
}

module.exports = { createWriteCaller };
