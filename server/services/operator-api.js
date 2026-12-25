'use strict';
/**
 * Plan 1006: the operator assistant reads through the server's own API as the caller, so the API's scope, staff,
 * money and module rules apply. GET only. `node:http`, not `fetch`: the tests stub the global `fetch` for the model.
 */
const http = require('node:http');

const TIMEOUT_MS = 8000;

/** The server itself, on the port it listens on. */
function defaultBaseUrl() {
  return 'http://127.0.0.1:' + (process.env.PORT || 3000);
}

/** @returns {{ get(path: string, query?: Record<string, string>): Promise<{ status: number, body: unknown }> }} */
function createApiCaller({ baseUrl, authorization, requestId }) {
  function get(path, query) {
    const search = query ? new URLSearchParams(query).toString() : '';
    const url = baseUrl + '/api/v1' + path + (search ? '?' + search : '');
    return new Promise(resolve => {
      const fail = () => resolve({ status: 0, body: null });
      try {
        const headers = { Authorization: authorization };
        if (requestId) headers['X-Request-Id'] = String(requestId);
        const req = http.get(url, { headers, agent: false, signal: AbortSignal.timeout(TIMEOUT_MS) }, res => {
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
      } catch {
        fail();
      }
    });
  }
  return { get };
}

module.exports = { createApiCaller, defaultBaseUrl };
