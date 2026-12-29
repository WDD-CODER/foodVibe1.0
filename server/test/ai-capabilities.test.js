'use strict';
/** Plan 1020: GET /api/v1/ai/capabilities, and the refusal of what the provider cannot do. */
const request = require('supertest');

process.env.AI_PROVIDER = 'claude';
process.env.AI_API_KEY = 'sk-ant-test';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/ai/ai-client');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');

let app;
let fetchMock;

beforeAll(async () => {
  app = await buildTestApp();
}, 60000);

afterAll(async () => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
  await teardownTestApp();
});

beforeEach(() => {
  resetForTests();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const bearer = (payload) => ({ Authorization: `Bearer ${signTestToken(payload)}` });

describe('GET /capabilities', () => {
  it('says what Claude can do to a signed-in user', async () => {
    const res = await request(app).get('/api/v1/ai/capabilities').set(bearer({ userId: 'cap1' }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ provider: 'claude', images: true, pdf: true, tools: true, audio: false, imageOutput: false });
  });

  it('answers 401 without a token', async () => {
    const res = await request(app).get('/api/v1/ai/capabilities');
    expect(res.status).toBe(401);
  });
});

describe('a feature the provider cannot do', () => {
  it('a voice note answers 422, with no call to the provider and nothing counted', async () => {
    await testDb().collection('users').insertOne({ _id: 'cap2', aiAllowance: 100, aiCallsUsed: 0 });
    const res = await request(app)
      .post('/api/v1/ai/voice/transcribe')
      .set(bearer({ userId: 'cap2' }))
      .send({ audioBase64: Buffer.from('x').toString('base64'), mimeType: 'audio/webm', purpose: 'logistics' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('AI_FEATURE_UNSUPPORTED');
    await _waitForUsageWritesForTests();
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await testDb().collection('users').findOne({ _id: 'cap2' })).aiCallsUsed).toBe(0);
    expect(await testDb().collection('aiUsage').countDocuments({})).toBe(0);
  });
});
