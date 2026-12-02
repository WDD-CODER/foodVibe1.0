'use strict';
/** Plan 794 — GET /api/v1/monitor/errors: a machine-token protected error count. */

const request = require('supertest');
const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app');

const TOKEN = 'a'.repeat(40);
let app;
let saved;

beforeAll(async () => {
  saved = process.env.MONITOR_TOKEN;
  app = await buildTestApp();
}, 60000);

afterAll(async () => {
  if (saved === undefined) delete process.env.MONITOR_TOKEN;
  else process.env.MONITOR_TOKEN = saved;
  await teardownTestApp();
});

const get = (query = '', token) => {
  const req = request(app).get(`/api/v1/monitor/errors${query}`);
  if (token) req.set('X-Monitor-Token', token);
  return req;
};

describe('GET /api/v1/monitor/errors', () => {
  it('404 when MONITOR_TOKEN is unset', async () => {
    delete process.env.MONITOR_TOKEN;
    expect((await get('', TOKEN)).status).toBe(404);
  });

  it('404 when MONITOR_TOKEN is under 32 characters', async () => {
    process.env.MONITOR_TOKEN = 'short-token';
    expect((await get('', 'short-token')).status).toBe(404);
  });

  it('401 without a token and with a wrong token', async () => {
    process.env.MONITOR_TOKEN = TOKEN;
    const none = await get();
    expect(none.status).toBe(401);
    expect(none.body).toEqual({ error: 'Unauthorized' });
    expect((await get('', 'b'.repeat(40))).status).toBe(401);
  });

  it('200 with the count of recent errors only, and no detail fields', async () => {
    process.env.MONITOR_TOKEN = TOKEN;
    const col = testDb().collection('app_logs');
    const now = new Date();
    await col.deleteMany({ event: /^test\.monitor\./ });
    await col.insertMany([
      { source: 'server', level: 'error', event: 'test.monitor.a', message: 'secret msg', context: { x: 1 }, userId: 'u1', url: '/x', createdAt: now },
      { source: 'server', level: 'error', event: 'test.monitor.b', message: 'm', createdAt: new Date(now.getTime() - 10 * 60 * 1000) },
      { source: 'server', level: 'error', event: 'test.monitor.old', message: 'm', createdAt: new Date(now.getTime() - 3 * 3600 * 1000) },
      { source: 'server', level: 'warn', event: 'test.monitor.warn', message: 'm', createdAt: now },
    ]);
    const base = await col.countDocuments({ level: 'error', createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) } });
    const res = await get('?minutes=60', TOKEN);
    expect(res.status).toBe(200);
    expect(res.body.windowMinutes).toBe(60);
    expect(res.body.errors).toBe(base);
    expect(res.body.errors).toBeGreaterThanOrEqual(2);
    for (const key of ['message', 'context', 'userId', 'url', 'event']) {
      expect(res.body).not.toHaveProperty(key);
    }
    await col.deleteMany({ event: /^test\.monitor\./ });
  });

  it('clamps the window to 5..1440 and defaults to 60', async () => {
    process.env.MONITOR_TOKEN = TOKEN;
    expect((await get('?minutes=1', TOKEN)).body.windowMinutes).toBe(5);
    expect((await get('?minutes=99999', TOKEN)).body.windowMinutes).toBe(1440);
    expect((await get('?minutes=abc', TOKEN)).body.windowMinutes).toBe(60);
    expect((await get('', TOKEN)).body.windowMinutes).toBe(60);
  });

  it('a wrong token logs a warn, never an error', async () => {
    process.env.MONITOR_TOKEN = TOKEN;
    const col = testDb().collection('app_logs');
    await get('', 'c'.repeat(40));
    const deadline = Date.now() + 2000;
    let doc = null;
    while (!doc && Date.now() < deadline) {
      doc = await col.findOne({ event: 'monitor.auth_failed' });
      if (!doc) await new Promise(r => setTimeout(r, 25));
    }
    expect(doc).not.toBeNull();
    expect(doc.level).toBe('warn');
    expect(await col.countDocuments({ event: 'monitor.auth_failed', level: 'error' })).toBe(0);
  });
});
