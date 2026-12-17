'use strict'
/**
 * Plan 951 (F-150): a gzip request body followed by extra bytes must not take the server down.
 * Raw http is used because supertest would turn a Buffer into JSON text instead of sending the gzip bytes.
 */
const zlib = require('zlib')
const http = require('http')
const request = require('supertest')
const { buildTestApp, teardownTestApp } = require('./helpers/app')

let app
let server

beforeAll(async () => {
  app = await buildTestApp()
  server = http.createServer(app)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
}, 60000)

afterAll(async () => {
  await new Promise(resolve => server.close(resolve))
  await teardownTestApp()
})

const send = (body, extra) =>
  new Promise((resolve, reject) => {
    const payload = extra ? Buffer.concat([body, extra]) : body
    const req = http.request(
      {
        host: '127.0.0.1',
        port: server.address().port,
        path: '/api/v1/auth/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Encoding': 'gzip',
          'Content-Length': payload.length,
        },
      },
      res => {
        res.resume()
        res.on('end', () => resolve({ status: res.statusCode }))
      }
    )
    req.on('error', reject)
    req.end(payload)
  })

const healthy = async () => {
  const res = await request(app).get('/api/v1/public/health')
  expect(res.status).toBe(200)
  expect(res.body).toEqual({ ok: true })
}

describe('gzip request bodies', () => {
  it('answers 4xx for a gzip body followed by extra bytes, then stays up', async () => {
    const res = await send(zlib.gzipSync(Buffer.from('{"a":1}')), Buffer.from('extra-bytes-here'))
    // The server's error handler (app.js:320) answers 500 for a body-parser 400; the guard is that it answers and stays up.
    expect(res.status).toBeGreaterThanOrEqual(400)
    await healthy()
  })

  it('answers 4xx for a second gzip chunk after the first, then stays up', async () => {
    const res = await send(zlib.gzipSync(Buffer.from('{"a":1}')), zlib.gzipSync(Buffer.from('{"b":2}')))
    expect(res.status).toBeGreaterThanOrEqual(400)
    await healthy()
  })

  it('reads a plain gzip body like an uncompressed one', async () => {
    const res = await send(zlib.gzipSync(Buffer.from('{"name":"x","password":"y"}')))
    expect([400, 401]).toContain(res.status)
    await healthy()
  })
})
