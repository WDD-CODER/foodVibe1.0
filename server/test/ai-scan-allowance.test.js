'use strict';
/**
 * Plan 803 — the invoice-scan allowance per business: unlimited by default, an optional monthly number the platform
 * admin sets, counted apart from the regular calls, refused with its own code, and reported per business per month.
 */

const request = require('supertest');
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { callGemini, resetForTests } = require('../services/gemini-client');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { clearCapCache } = require('../services/ai-cap');
const { jerusalemDate } = require('../middleware/usage');
const { reserveAiCall, monthOf, renewsOn, _waitForRefundsForTests } = require('../services/ai-allowance');

let app;
let fetchMock;

beforeAll(async () => {
  app = await buildTestApp();
}, 60000);
afterAll(async () => {
  await teardownTestApp();
});

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_MODELS;
  const db = testDb();
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'users']) await db.collection(c).deleteMany({});
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const answer = (text, usageMetadata = { totalTokenCount: 10 }) =>
  jsonResponse(200, { candidates: [{ content: { parts: [{ text }] } }], usageMetadata });
const SCAN_OK = () => answer(JSON.stringify({ header: {}, rows: [] }));
const REGULAR_OK = () => answer('{"type":"dish","confidence":1,"data":{"nameHebrew":"מרק"}}');
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const DAILY_429 = {
  error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }] }] },
};

const thisMonth = () => monthOf(Date.now());
const biz = fields => testDb().collection('businesses').insertOne({ _id: 'bScan', name: 'S', ownerId: 'o', createdAt: 1, ...fields });
const bizDoc = () => testDb().collection('businesses').findOne({ _id: 'bScan' });
const setBiz = (set, unset) => testDb().collection('businesses').updateOne({ _id: 'bScan' }, {
  ...(set ? { $set: set } : {}), ...(unset ? { $unset: unset } : {}),
});
let seq = 0;
async function addUser() {
  seq += 1;
  const _id = `su${seq}`;
  await testDb().collection('users').insertOne({ _id, name: _id, email: `${_id}@t.test` });
  return _id;
}
const as = (userId, extra = {}) => ({
  Authorization: `Bearer ${signTestToken({ userId, name: userId, businessId: 'bScan', businessRole: 'owner', ...extra })}`,
});
const adminAuth = () => ({ Authorization: `Bearer ${signTestToken({ userId: 'platAdminS', role: 'admin', name: 'admin', businessId: 'bizAdmin' })}` });
const scan = (id, extra) => request(app).post('/api/v1/ai/invoices/read').set(as(id, extra))
  .send({ fileBase64: 'aGVsbG8=', mimeType: 'image/jpeg' });
const parseText = id => request(app).post('/api/v1/ai/parse-text').set(as(id)).send({ rawText: 'מרק' });
async function settled() {
  await new Promise(r => setTimeout(r, 20));
  await _waitForRefundsForTests();
  await _waitForUsageWritesForTests();
}
const call = (usage, log = fakeLog()) =>
  callGemini({ body: { contents: [] }, timeoutMs: 1000, log, eventPrefix: 'ai.test', usage: { businessId: 'bScan', feature: 'invoice_read', ...usage } });

describe('the scan allowance', () => {
  it('a business with no scan number is unlimited and never refused', async () => {
    await biz({ aiScanPeriod: thisMonth(), aiScanUsed: 5000 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    for (let n = 0; n < 3; n++) expect((await scan(id)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('an unlimited business still counts its scans', async () => {
    await biz({});
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    expect((await scan(id)).status).toBe(200);
    expect((await scan(id)).status).toBe(200);
    await settled();
    expect(await bizDoc()).toMatchObject({ aiScanUsed: 2, aiScanPeriod: thisMonth() });
  });

  it('a number refuses the scan after the last one with code AI_SCAN_ALLOWANCE_EXHAUSTED and no fetch', async () => {
    await biz({ aiMonthlyScans: 1 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    expect((await scan(id)).status).toBe(200);
    await settled();
    fetchMock.mockClear();
    const res = await scan(id);
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({
      error: 'AI_SCAN_ALLOWANCE_EXHAUSTED', code: 'AI_SCAN_ALLOWANCE_EXHAUSTED', renewsOn: renewsOn(Date.now()),
    });
    expect(typeof res.body.contactEmail).toBe('string');
    expect(fetchMock).not.toHaveBeenCalled();
    await settled();
    expect((await bizDoc()).aiScanUsed).toBe(1);
  });

  it('a refused scan does not touch the regular count', async () => {
    await biz({ aiMonthlyScans: 0, aiMonthPeriod: thisMonth(), aiMonthUsed: 4 });
    const id = await addUser();
    expect((await scan(id)).status).toBe(402);
    await settled();
    expect(await bizDoc()).toMatchObject({ aiMonthUsed: 4 });
  });

  it('regular calls at zero do not block scans', async () => {
    await biz({ aiMonthlyCalls: 1, aiMonthPeriod: thisMonth(), aiMonthUsed: 1, aiMonthlyScans: 3 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    expect((await scan(id)).status).toBe(200);
    expect((await parseText(id)).body.code).toBe('AI_BUDGET_EXHAUSTED');
  });

  it('scans at the limit do not block regular calls', async () => {
    await biz({ aiMonthlyScans: 1, aiScanPeriod: thisMonth(), aiScanUsed: 1 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => REGULAR_OK());
    expect((await scan(id)).status).toBe(402);
    expect((await parseText(id)).status).toBe(200);
    await settled();
    expect(await bizDoc()).toMatchObject({ aiMonthUsed: 1, aiScanUsed: 1 });
  });

  it('changing unlimited to a number to unlimited takes effect on the next call', async () => {
    await biz({ aiScanPeriod: thisMonth(), aiScanUsed: 500 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    expect((await scan(id)).status).toBe(200);
    await setBiz({ aiMonthlyScans: 20 });
    expect((await scan(id)).status).toBe(402);
    await setBiz(null, { aiMonthlyScans: '' });
    expect((await scan(id)).status).toBe(200);
    await setBiz({ aiMonthlyScans: null });
    expect((await scan(id)).status).toBe(200);
  });

  it('the month rollover resets both the scan and the regular counter', async () => {
    await biz({
      aiMonthlyScans: 2, aiScanPeriod: '2026-11', aiScanUsed: 2, aiMonthlyCalls: 5, aiMonthPeriod: '2026-11', aiMonthUsed: 5,
    });
    const db = testDb();
    const now = Date.parse('2026-12-05T10:00:00Z');
    expect(await reserveAiCall(db, { reserved: false }, 'u', { businessId: 'bScan', feature: 'invoice_read', now })).toBe('reserved');
    expect(await reserveAiCall(db, { reserved: false }, 'u', { businessId: 'bScan', feature: 'parse_text', now })).toBe('reserved');
    expect(await bizDoc()).toMatchObject({ aiScanPeriod: '2026-12', aiScanUsed: 1, aiMonthPeriod: '2026-12', aiMonthUsed: 1 });
  });

  it('a failed scan (502) is refunded', async () => {
    await biz({ aiMonthlyScans: 3 });
    const id = await addUser();
    fetchMock.mockResolvedValue(jsonResponse(500, { error: { message: 'x' } }));
    const res = await scan(id);
    expect(res.status).toBeGreaterThanOrEqual(500);
    await settled();
    expect((await bizDoc()).aiScanUsed).toBe(0);
    const rows = await testDb().collection('aiUsage').find({ feature: 'invoice_read' }).toArray();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(r => r.kind === 'scan')).toBe(true);
  });

  it('five parallel scans at limit 2 reach the model exactly twice', async () => {
    await biz({ aiMonthlyScans: 2 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => scan(id)));
    expect(answers.map(r => r.status).sort()).toEqual([200, 200, 402, 402, 402]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await settled();
    expect((await bizDoc()).aiScanUsed).toBe(2);
  });

  it("a platform admin's scan is never counted", async () => {
    await biz({ aiMonthlyScans: 0 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => SCAN_OK());
    expect((await scan(id, { role: 'admin', isPlatformAdmin: true })).status).toBe(200);
    await settled();
    expect((await bizDoc()).aiScanUsed ?? 0).toBe(0);
  });

  it('a database error lets a scan through', async () => {
    await biz({ aiMonthlyScans: 0 });
    const log = fakeLog();
    const spy = vi.spyOn(testDb().collection('businesses').constructor.prototype, 'findOneAndUpdate').mockRejectedValue(new Error('boom'));
    fetchMock.mockResolvedValueOnce(SCAN_OK());
    const res = await call({ userId: 'u1', allowance: { reserved: false } }, log);
    spy.mockRestore();
    expect(res.kind).toBe('ok');
    expect(log.warn).toHaveBeenCalledWith({ event: 'ai.scan_allowance.check_failed', businessId: 'bScan' });
  });

  it('daily_limit_reached answers with scan true for a scan and scan false for a regular call', async () => {
    await biz({});
    const id = await addUser();
    fetchMock.mockResolvedValue(jsonResponse(429, DAILY_429));
    const { DEFAULT_MODELS } = require('../services/gemini-client');
    for (const model of DEFAULT_MODELS) await request(app).post('/api/v1/ai/parse-text').set(as(id)).send({ rawText: 'x', model });
    const forScan = await scan(id);
    const forRegular = await parseText(id);
    expect(forScan.status).toBe(429);
    expect(forScan.body).toMatchObject({ code: 'daily_limit_reached', scan: true });
    expect(typeof forScan.body.contactEmail).toBe('string');
    expect(forRegular.body).toMatchObject({ code: 'daily_limit_reached', scan: false });
    await settled();
    expect((await bizDoc()).aiScanUsed ?? 0).toBe(0);
  });

  it('scan tokens are summed apart from regular tokens (kind scan)', async () => {
    await biz({});
    const id = await addUser();
    const tokens = { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5, totalTokenCount: 125 };
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify({ header: {}, rows: [] }), tokens));
    fetchMock.mockResolvedValueOnce(answer('{"type":"dish","confidence":1,"data":{"nameHebrew":"מרק"}}', { ...tokens, promptTokenCount: 7 }));
    expect((await scan(id)).status).toBe(200);
    expect((await parseText(id)).status).toBe(200);
    await settled();
    const res = await request(app).get('/api/v1/admin/ai-usage?groupBy=month&kind=scan&businessId=bScan').set(adminAuth());
    expect(res.body.totals).toMatchObject({ calls: 1, inputTokens: 100, outputTokens: 25, totalTokens: 125 });
  });
});

describe('the report and the admin routes', () => {
  const day = jerusalemDate(Date.now());
  async function seedRows() {
    const base = { businessId: 'bScan', ok: true, model: 'gemini-3.1-flash-lite', latencyMs: 1, at: 1, estCostUsd: 0.001 };
    await testDb().collection('aiUsage').insertMany([
      { ...base, feature: 'invoice_read', kind: 'scan', day: '2026-10-05', inputTokens: 10, outputTokens: 2, totalTokens: 12 },
      { ...base, feature: 'invoice_read', day: '2026-10-20', inputTokens: 10, outputTokens: 3, totalTokens: 13, ok: false },
      { ...base, feature: 'receipt_photo', kind: 'scan', day: '2026-11-02', inputTokens: 20, outputTokens: 4, totalTokens: 24 },
      { ...base, feature: 'parse_text', day: '2026-11-03', inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    ]);
  }
  const report = qs => request(app).get(`/api/v1/admin/ai-usage?from=2026-10-01&to=2026-11-30&businessId=bScan&${qs}`).set(adminAuth());

  it('GET /admin/ai-usage groupBy month with kind scan returns one row per month with calls and tokens of scans only', async () => {
    await seedRows();
    const res = await report('groupBy=month&kind=scan');
    expect(res.status).toBe(200);
    expect(res.body.rows.map(r => [r.key, r.calls, r.failedCalls, r.inputTokens, r.outputTokens, r.totalTokens])).toEqual([
      ['2026-10', 2, 1, 20, 5, 25],
      ['2026-11', 1, 0, 20, 4, 24],
    ]);
    expect((await report('groupBy=month&kind=bad')).status).toBe(400);
  });

  it('kind regular excludes scans', async () => {
    await seedRows();
    const res = await report('groupBy=month&kind=regular');
    expect(res.body.rows.map(r => [r.key, r.calls])).toEqual([['2026-11', 1]]);
  });

  it('csv carries the same rows', async () => {
    await seedRows();
    const res = await report('groupBy=month&kind=scan&format=csv');
    expect(res.status).toBe(200);
    const lines = res.text.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe('key,label,calls,failedCalls,inputTokens,outputTokens,totalTokens,estCostUsd');
    expect(lines).toHaveLength(3);
    expect(lines[1].startsWith('2026-10,')).toBe(true);
    expect(lines[2].startsWith('2026-11,')).toBe(true);
  });

  it('the platform write sets aiMonthlyScans, null clears it, history row written', async () => {
    await biz({});
    const put = body => request(app).put('/api/v1/admin/businesses/bScan/platform').set(adminAuth()).send({ reason: 'pilot price', ...body });
    const set = await put({ aiMonthlyScans: 20 });
    expect(set.status).toBe(200);
    expect(set.body.aiMonthlyScans).toBe(20);
    expect((await bizDoc()).aiMonthlyScans).toBe(20);
    const cleared = await put({ aiMonthlyScans: null });
    expect(cleared.body.aiMonthlyScans).toBeNull();
    expect((await bizDoc()).aiMonthlyScans).toBeUndefined();
    const history = (await bizDoc()).platformHistory;
    expect(history[0].changes).toEqual([{ field: 'aiMonthlyScans', from: 'unlimited', to: '20' }]);
    expect(history[1].changes).toEqual([{ field: 'aiMonthlyScans', from: '20', to: 'unlimited' }]);
    expect((await put({ aiMonthlyScans: 1000001 })).status).toBe(400);
    expect((await put({ aiMonthlyScans: -1 })).status).toBe(400);
  });

  it('GET /businesses rows carry aiMonthlyScans, aiScansThisMonth and aiScanTokensThisMonth', async () => {
    await biz({ aiMonthlyScans: 9, aiScanPeriod: thisMonth(), aiScanUsed: 4 });
    await testDb().collection('aiUsage').insertMany([
      { businessId: 'bScan', feature: 'invoice_read', kind: 'scan', day, ok: true, inputTokens: 1, outputTokens: 1, totalTokens: 30, at: 1 },
      { businessId: 'bScan', feature: 'parse_text', day, ok: true, inputTokens: 1, outputTokens: 1, totalTokens: 99, at: 1 },
    ]);
    const res = await request(app).get('/api/v1/admin/businesses').set(adminAuth());
    expect(res.status).toBe(200);
    expect(res.body.rows.find(r => r._id === 'bScan')).toMatchObject({
      aiMonthlyScans: 9, aiScansThisMonth: 4, aiScanTokensThisMonth: 30,
    });
  });

  it('GET /ai/usage carries scans with used, allowance (null when unlimited) and renewsOn', async () => {
    await biz({ aiScanPeriod: thisMonth(), aiScanUsed: 7 });
    const id = await addUser();
    const open = await request(app).get('/api/v1/ai/usage').set(as(id));
    expect(open.body.scans).toEqual({ used: 7, allowance: null, remaining: null, renewsOn: renewsOn(Date.now()) });
    expect(open.body.mine.scans).toBeUndefined();
    await setBiz({ aiMonthlyScans: 10 });
    const capped = await request(app).get('/api/v1/ai/usage').set(as(id));
    expect(capped.body.scans).toEqual({ used: 7, allowance: 10, remaining: 3, renewsOn: renewsOn(Date.now()) });
  });

  it('an owner cannot change the scan number through business settings', async () => {
    await biz({});
    const id = await addUser();
    const res = await request(app).put('/api/v1/business').set(as(id)).send({ aiMonthlyScans: 5, aiScanUsed: 0 });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await bizDoc()).aiMonthlyScans).toBeUndefined();
    const viaAdmin = await request(app).put('/api/v1/admin/businesses/bScan/platform').set(as(id)).send({ aiMonthlyScans: 5, reason: 'try it' });
    expect(viaAdmin.status).toBe(403);
    expect((await bizDoc()).aiMonthlyScans).toBeUndefined();
  });
});
