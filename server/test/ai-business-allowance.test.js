'use strict';
/**
 * Plan 796 — the monthly AI allowance per business: default 300, atomic reserve, month roll-over, refund,
 * the switch-over from the lifetime per-user counters, the invoice-scan separation, and the `mine` line.
 */

const request = require('supertest');
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { callGemini, resetForTests } = require('../services/gemini-client');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { clearCapCache } = require('../services/ai-cap');
const {
  reserveAiCall, businessAllowanceOf, renewsOn, monthOf, INVOICE_SCAN_FEATURES, _waitForRefundsForTests,
} = require('../services/ai-allowance');
const { AI_BUSINESS_DEFAULT_MONTHLY_CALLS } = require('../generated/schemas/ai-allowance.schema');
const { jerusalemDate } = require('../middleware/usage');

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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const answer = text => jsonResponse(200, { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { totalTokenCount: 10 } });
const OK = () => answer('{"type":"dish","confidence":1,"data":{"nameHebrew":"מרק"}}');
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

const biz = fields => testDb().collection('businesses').insertOne({ _id: 'bAllow', name: 'A', ownerId: 'o', createdAt: 1, ...fields });
const bizDoc = () => testDb().collection('businesses').findOne({ _id: 'bAllow' });
let seq = 0;
async function addUser(fields = {}) {
  seq += 1;
  const _id = `bu${seq}`;
  await testDb().collection('users').insertOne({ _id, name: _id, email: `${_id}@t.test`, ...fields });
  return _id;
}
/** Plan 945: `mine.used` is this month's regular calls in the usage log, not the counter. */
const logCalls = n => testDb().collection('aiUsage').insertMany(Array.from({ length: n }, () => (
  { businessId: 'bAllow', feature: 'parse_text', day: jerusalemDate(Date.now()), ok: true, outcome: 'accepted', at: Date.now() })));
const userDoc = id =>testDb().collection('users').findOne({ _id: id });
const as = (userId, extra = {}) => ({
  Authorization: `Bearer ${signTestToken({ userId, name: userId, businessId: 'bAllow', businessRole: 'staff', ...extra })}`,
});
const parseText = (userId, extra) => request(app).post('/api/v1/ai/parse-text').set(as(userId, extra)).send({ rawText: 'מרק' });
async function settled() {
  await new Promise(r => setTimeout(r, 20));
  await _waitForRefundsForTests();
  await _waitForUsageWritesForTests();
}
const call = (usage, log = fakeLog()) =>
  callGemini({ body: { contents: [] }, timeoutMs: 1000, log, eventPrefix: 'ai.test', usage: { businessId: 'bAllow', feature: 'parse_text', ...usage } });

describe('the business allowance', () => {
  it('default is 300 for a business with no number', async () => {
    expect(AI_BUSINESS_DEFAULT_MONTHLY_CALLS).toBe(300);
    expect(businessAllowanceOf({}).allowance).toBe(300);
    await biz({});
    const id = await addUser();
    fetchMock.mockImplementation(async () => OK());
    expect((await parseText(id)).status).toBe(200);
    await settled();
    expect((await bizDoc()).aiMonthUsed).toBe(1);
  });

  it('the 301st call of a month is 402 with no fetch', async () => {
    await biz({ aiMonthPeriod: monthOf(Date.now()), aiMonthUsed: 300 });
    const id = await addUser();
    const res = await parseText(id);
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ code: 'AI_BUDGET_EXHAUSTED', scope: 'business', renewsOn: renewsOn(Date.now()) });
    expect(fetchMock).not.toHaveBeenCalled();
    await settled();
    expect((await bizDoc()).aiMonthUsed).toBe(300);
  });

  it('a new month starts again at zero', async () => {
    await biz({ aiMonthlyCalls: 2, aiMonthPeriod: '2026-01', aiMonthUsed: 2 });
    const feb = Date.parse('2026-02-10T10:00:00Z');
    expect(await reserveAiCall(testDb(), { reserved: false }, 'u', { businessId: 'bAllow', now: feb })).toBe('reserved');
    expect(await bizDoc()).toMatchObject({ aiMonthPeriod: '2026-02', aiMonthUsed: 1 });
    expect(await reserveAiCall(testDb(), { reserved: false }, 'u', { businessId: 'bAllow', now: feb })).toBe('reserved');
    expect(await reserveAiCall(testDb(), { reserved: false }, 'u', { businessId: 'bAllow', now: feb })).toBe('over');
    expect(renewsOn(Date.parse('2026-12-15T10:00:00Z'))).toBe('2027-01-01');
    // the Israel month: 22:30 UTC on 30 Nov is already December
    expect(monthOf(Date.parse('2026-11-30T22:30:00Z'))).toBe('2026-12');
  });

  it('five parallel calls with allowance 2 reach the model exactly twice', async () => {
    await biz({ aiMonthlyCalls: 2 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => OK());
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => parseText(id)));
    expect(answers.map(r => r.status).sort()).toEqual([200, 200, 402, 402, 402]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await settled();
    expect((await bizDoc()).aiMonthUsed).toBe(2);
  });

  it('a 502 answer is refunded', async () => {
    await biz({});
    const id = await addUser();
    fetchMock.mockResolvedValue(jsonResponse(500, { error: { message: 'x' } }));
    const res = await parseText(id);
    expect(res.status).toBeGreaterThanOrEqual(500);
    await settled();
    expect((await bizDoc()).aiMonthUsed).toBe(0);
  });

  it('a platform admin is never counted', async () => {
    await biz({ aiMonthlyCalls: 0 });
    const id = await addUser();
    fetchMock.mockImplementation(async () => OK());
    const res = await parseText(id, { role: 'admin', isPlatformAdmin: true });
    expect(res.status).toBe(200);
    await settled();
    expect((await bizDoc()).aiMonthUsed ?? 0).toBe(0);
  });

  it('a database error lets the call through', async () => {
    await biz({});
    const log = fakeLog();
    const spy = vi.spyOn(testDb().collection('businesses').constructor.prototype, 'findOneAndUpdate').mockRejectedValue(new Error('boom'));
    fetchMock.mockResolvedValueOnce(OK());
    const res = await call({ userId: 'u1', allowance: { reserved: false } }, log);
    spy.mockRestore();
    expect(res.kind).toBe('ok');
    expect(log.warn).toHaveBeenCalledWith({ event: 'ai.allowance.check_failed', businessId: 'bAllow' });
  });

  it('a user whose lifetime 100 is used up still works inside a business with calls left (switch-over)', async () => {
    await biz({});
    const id = await addUser({ aiAllowance: 100, aiCallsUsed: 100 });
    fetchMock.mockImplementation(async () => OK());
    expect((await parseText(id)).status).toBe(200);
    await settled();
    expect((await userDoc(id)).aiCallsUsed).toBe(100);
    expect((await bizDoc()).aiMonthUsed).toBe(1);
  });

  it('a user with no business keeps the lifetime rule', async () => {
    const id = await addUser({ aiAllowance: 1 });
    fetchMock.mockImplementation(async () => OK());
    const first = await parseText(id, { businessId: '__platform__' });
    expect(first.status).toBe(200);
    const second = await parseText(id, { businessId: '__platform__' });
    expect(second.status).toBe(402);
    expect(second.body.scope).toBe('user');
    expect(second.body.renewsOn).toBeUndefined();
  });

  it('GET /ai/usage mine carries scope business, used, allowance and renewsOn', async () => {
    await biz({ aiMonthlyCalls: 50, aiMonthPeriod: monthOf(Date.now()), aiMonthUsed: 7 });
    await logCalls(7);
    const id = await addUser();
    const res = await request(app).get('/api/v1/ai/usage').set(as(id));
    expect(res.status).toBe(200);
    expect(res.body.mine).toEqual({
      allowance: 50, used: 7, remaining: 43, unlimited: false, scope: 'business', renewsOn: renewsOn(Date.now()),
    });
  });

  it('an owner cannot change the number through business settings', async () => {
    await biz({});
    const id = await addUser();
    const res = await request(app).put('/api/v1/business').set(as(id, { businessRole: 'owner' })).send({ aiMonthlyCalls: 99999, aiMonthUsed: 0 });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await bizDoc()).aiMonthlyCalls).toBeUndefined();
    const viaAdmin = await request(app).put('/api/v1/admin/businesses/bAllow/platform').set(as(id, { businessRole: 'owner' })).send({ aiMonthlyCalls: 99999, reason: 'try it' });
    expect(viaAdmin.status).toBe(403);
    expect((await bizDoc()).aiMonthlyCalls).toBeUndefined();
  });
});

describe('invoice scans stay out of the regular count', () => {
  const invoice = (id, extra = {}) => request(app).post('/api/v1/ai/invoices/read').set(as(id, { businessRole: 'owner' }))
    .send({ fileBase64: 'aGVsbG8=', mimeType: 'image/jpeg', ...extra });
  const receipt = id => request(app).post('/api/v1/ai/parse-receipt-photo').set(as(id, { businessRole: 'owner' }))
    .send({ imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' });
  const spent = () => biz({ aiMonthlyCalls: 2, aiMonthPeriod: monthOf(Date.now()), aiMonthUsed: 2 });

  it('the scan list is frozen and holds the two scan features', () => {
    expect(Object.isFrozen(INVOICE_SCAN_FEATURES)).toBe(true);
    expect([...INVOICE_SCAN_FEATURES]).toEqual(['invoice_read', 'receipt_photo']);
  });

  it('an invoice read with regular calls at zero still succeeds', async () => {
    await spent();
    const id = await addUser();
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify({ header: {}, rows: [] })));
    const res = await invoice(id);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a receipt photo read with regular calls at zero still succeeds', async () => {
    await spent();
    const id = await addUser();
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify({ rows: [] })));
    const res = await receipt(id);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a scan does not lower the regular count', async () => {
    await biz({ aiMonthlyCalls: 5, aiMonthPeriod: monthOf(Date.now()), aiMonthUsed: 1 });
    await logCalls(1);
    const id = await addUser();
    fetchMock.mockResolvedValue(answer(JSON.stringify({ header: {}, rows: [] })));
    expect((await invoice(id)).status).toBe(200);
    await settled();
    expect((await bizDoc()).aiMonthUsed).toBe(1);
    const mine = await request(app).get('/api/v1/ai/usage').set(as(id));
    expect(mine.body.mine.used).toBe(1);
  });

  it('a non-scan call (parse-price-list, generate) at zero still gets 402', async () => {
    await spent();
    const id = await addUser();
    const a = await request(app).post('/api/v1/ai/parse-price-list').set(as(id, { businessRole: 'owner' })).send({ rawText: 'עגבניות 5' });
    expect(a.status).toBe(402);
    const b = await request(app).post('/api/v1/ai/generate').set(as(id, { businessRole: 'owner' })).send({ prompt: 'מרק עגבניות' });
    expect(b.status).toBe(402);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a request body field cannot make another feature a scan', async () => {
    await spent();
    const id = await addUser();
    const res = await request(app).post('/api/v1/ai/parse-text').set(as(id))
      .send({ rawText: 'מרק', feature: 'invoice_read', kind: 'scan', usage: { feature: 'receipt_photo' } });
    expect(res.status).toBe(402);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a scan still stops at the monthly token cap (429 ai_monthly_cap_reached)", async () => {
    await biz({ aiMonthlyTokenCap: 1 });
    await testDb().collection('aiUsage').insertOne({
      businessId: 'bAllow', day: new Date().toISOString().slice(0, 10), totalTokens: 50, feature: 'parse_text', ok: true, at: Date.now(),
    });
    const id = await addUser();
    const res = await invoice(id);
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('ai_monthly_cap_reached');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a scan's usage row carries kind scan and a regular row does not", async () => {
    await biz({});
    const id = await addUser();
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify({ header: {}, rows: [] })));
    expect((await invoice(id)).status).toBe(200);
    fetchMock.mockResolvedValueOnce(OK());
    expect((await parseText(id)).status).toBe(200);
    await settled();
    const rows = await testDb().collection('aiUsage').find({}).toArray();
    expect(rows.find(r => r.feature === 'invoice_read').kind).toBe('scan');
    expect(rows.find(r => r.feature === 'parse_text').kind).toBeUndefined();
  });
});
