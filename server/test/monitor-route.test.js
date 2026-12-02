'use strict';
/** Plan 794 — GET /api/v1/monitor/errors: token-protected error count for the uptime workflow. */

const request = require('supertest');
const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app');

const TOKEN = 'a'.repeat(40);
let app;

beforeAll(async () => {
  app = await buildTestApp();
}, 60000);

afterAll(async () => {
  delete process.env.MONITOR_TOKEN;
  await teardownTestApp();
});

beforeEach(async () => {
  process.env.MONITOR_TOKEN = TOKEN;
  await testDb().collection('app_logs').deleteMany({});
});

const get = (query = '', token = TOKEN) => {
  const req = request(app).get(`/api/v1/monitor/errors${query}`);
  if (token) req.set('X-Monitor-Token', token);
  return req;
};

describe('GET /api/v1/monitor/errors', () => {
  it('is 404 when the token env is unset', async () => {
    delete process.env.MONITOR_TOKEN;
    expect((await get()).status).toBe(404);
  });

  it('is 404 when the token env is shorter than 32 characters', async () => {
    process.env.MONITOR_TOKEN = 'short';
    expect((await get('', 'short')).status).toBe(404);
  });

  it('is 401 without a token', async () => {
    const res = await get('', null);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('is 401 with a wrong token', async () => {
    expect((await get('', 'b'.repeat(40))).status).toBe(401);
  });

  it('counts recent errors only, with no other fields', async () => {
    const col = testDb().collection('app_logs');
    const now = new Date();
    await col.insertMany([
      { level: 'error', event: 'x.a', message: 'secret msg', userId: 'u1', url: '/p', context: { a: 1 }, createdAt: now },
      { level: 'error', event: 'x.b', message: 'm', createdAt: now },
      { level: 'warn', event: 'x.c', message: 'm', createdAt: now },
      { level: 'error', event: 'x.old', message: 'm', createdAt: new Date(Date.now() - 3 * 3600 * 1000) },
    ]);
    const res = await get('?minutes=60');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ windowMinutes: 60, errors: 2 });
    for (const key of ['message', 'context', 'userId', 'url', 'event']) {
      expect(res.body).not.toHaveProperty(key);
    }
  });

  it('defaults to 60 and clamps the window to 5..1440', async () => {
    expect((await get()).body.windowMinutes).toBe(60);
    expect((await get('?minutes=abc')).body.windowMinutes).toBe(60);
    expect((await get('?minutes=1')).body.windowMinutes).toBe(5);
    expect((await get('?minutes=999999')).body.windowMinutes).toBe(1440);
  });

  it('a wrong token logs a warn and never an error', async () => {
    await get('', 'b'.repeat(40));
    const col = testDb().collection('app_logs');
    let warn = null;
    for (let i = 0; i < 40 && !warn; i++) {
      warn = await col.findOne({ event: 'monitor.auth_failed' });
      if (!warn) await new Promise(r => setTimeout(r, 25));
    }
    expect(warn?.level).toBe('warn');
    expect(await col.countDocuments({ level: 'error' })).toBe(0);
  });
});
