'use strict';
/**
 * Plan 879 — POST /api/v1/ai/patch-menu is told today's date in Jerusalem.
 * Gemini is mocked by stubbing global fetch; in-memory Mongo test app.
 */

const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken } = require('./helpers/app');
const { resetForTests } = require('../services/gemini-client');

// 22:30 UTC on Tuesday 14.1.2031 is already Wednesday the 15th in Jerusalem.
const NOW = Date.UTC(2031, 0, 14, 22, 30);

let app;
let fetchMock;

beforeAll(async () => {
  app = await buildTestApp();
}, 60000);

afterAll(async () => {
  await teardownTestApp();
});

beforeEach(() => {
  resetForTests();
  delete process.env.GEMINI_MODELS;
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const modelAnswer = text => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const token = () => signTestToken({ userId: 'patchUserDate', role: 'user', businessId: 'bizPatchDate' });

describe('POST /patch-menu knows today (plan 879)', () => {
  it('sends today, tomorrow and the weekday of Jerusalem in the user message, and no 2025 example', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    fetchMock.mockResolvedValue(modelAnswer(JSON.stringify({ changes: { eventDate: '2031-01-16' } })));
    const res = await request(app).post('/api/v1/ai/patch-menu').set('Authorization', `Bearer ${token()}`)
      .send({ currentMenu: { sections: [] }, instruction: 'העבר למחר' });
    expect(res.status).toBe(200);
    expect(res.body.changes).toEqual({ eventDate: '2031-01-16' });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    const text = sent.contents[0].parts[0].text;
    expect(text).toContain('=== TODAY (data) ===');
    expect(text).toContain('Today is Wednesday.');
    expect(text).toContain("Today's date: 2031-01-15");
    expect(text).toContain("Tomorrow's date: 2031-01-16");
    expect(text).toContain('העבר למחר');
    expect(JSON.stringify(sent)).not.toContain('2025');
    const system = sent.system_instruction.parts[0].text;
    expect(system).toContain('Never default to a past year');
    expect(system).not.toContain('2031');
  });
});
