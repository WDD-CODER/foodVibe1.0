'use strict';
/**
 * Plan 1017: the two e-mail preview routes and the sends through the turn and the confirm, with the real app listening.
 * Nothing is really sent: the model is a stubbed global fetch, `mail.sendMail` is spied and the channel is `sim`.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { seedConversation } = require('./helpers/conversation-fixtures');
const { menuEventBody, stored } = require('./helpers/v2-docs');
const { resetForTests } = require('../services/gemini-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { _resetUsedForTests } = require('../services/operator-confirm');
const { setChannelForTest, resetChannelsForTest } = require('../services/channels');
const { MODULE_KEYS } = require('../generated/schemas/modules');
const ACTIONS = require('../operator/actions.json');
const policy = require('../operator/policy');
const mail = require('../services/mail');

const BIZ = 'biz_send';
const OTHER_BIZ = 'biz_other';
const OWNER = { userId: 'own1', name: 'owner', businessId: BIZ, businessRole: 'owner' };
const STAFF = { userId: 'st1', name: 'staff', businessId: BIZ, businessRole: 'staff' };
const OTHER = { userId: 'own2', name: 'other', businessId: OTHER_BIZ, businessRole: 'owner' };

let app;
let server;
let queue;
let sendMail;
const portBefore = process.env.PORT;

beforeAll(async () => {
  process.env.ORDER_EMAIL_LIMIT_MAX = '1000';
  app = await buildTestApp();
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  process.env.PORT = String(server.address().port);
}, 60000);

afterAll(async () => {
  delete process.env.ORDER_EMAIL_LIMIT_MAX;
  await new Promise(resolve => server.close(resolve));
  if (portBefore === undefined) delete process.env.PORT;
  else process.env.PORT = portBefore;
  await teardownTestApp();
});

const db = name => testDb().collection(name);
const modelParts = parts => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }) });
const modelCall = (name, args = {}) => modelParts([{ functionCall: { name, args, id: 'call-1' } }]);
const modelText = text => modelParts([{ text }]);

const sup = (_id, extra = {}) => ({
  _id, schemaVersion: 2, createdAt: 1, updatedAt: 1, businessId: BIZ, userId: 'own1', createdBy: 'own1',
  nameHebrew: 'ירקות הגליל', deliveryDays: [0], minOrderMov: 0, leadTimeDays: 1, ...extra,
});
const orderDoc = (_id, supplierId) => ({
  _id, schemaVersion: 2, createdAt: 1, updatedAt: 1, businessId: BIZ, userId: 'own1', createdBy: 'own1',
  supplierId, supplierName: 'ירקות הגליל', eventIds: [], source: 'stock', status: 'draft', sendCount: 0,
  lines: [{ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 4 }],
});

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  _resetUsedForTests();
  queue = [];
  vi.stubGlobal('fetch', vi.fn(async () => queue.shift()));
  sendMail = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true });
  await _waitForUsageWritesForTests();
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({});
  await db('businesses').insertMany([BIZ, OTHER_BIZ].map(_id => ({
    _id, name: 'מסעדה', ownerId: _id === BIZ ? 'own1' : 'own2', createdAt: 1, modules: [...MODULE_KEYS],
  })));
  await db('suppliers').insertMany([sup('sup1', { email: 'orders@example.com' }), sup('sup2', { nameHebrew: 'בלי מייל' })]);
  await db('purchaseOrders').insertMany([orderDoc('po1', 'sup1'), orderDoc('po2', 'sup2')]);
  await db('clients').insertOne({
    _id: 'client1', businessId: BIZ, userId: 'own1', createdBy: 'own1', name: 'דנה כהן', phone: '050', phoneKey: '050',
    email: 'dana@example.com', createdAt: 1, updatedAt: 1,
  });
  await db('menuEvents').insertOne(stored(menuEventBody({ eventDate: '2027-03-12' }), {
    _id: 'ev1', userId: 'own1', businessId: BIZ, createdBy: 'own1', stage: 'inquiry', stageHistory: [], notes: [],
    guestCount: 50, pricePerGuest: 118, clientId: 'client1',
  }));
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  policy._resetForTests();
  resetChannelsForTest();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` });
const get = (url, user = OWNER) => request(app).get('/api/v1' + url).set(as(user));
const post = (url, body, user = OWNER) => request(app).post('/api/v1' + url).set(as(user)).send(body);
const orderStatus = async () => (await db('purchaseOrders').findOne({ _id: 'po1' })).status;

/** A turn whose model loads the sends skill, asks for one send and answers. */
async function sendTurn(action, targetId, fields = {}, user = OWNER) {
  queue = [
    modelCall('load_skill', { id: 'sends' }),
    modelCall('propose_action', { action, targetId, fields: JSON.stringify(fields) }),
    modelText('הכנתי'),
  ];
  const res = await post('/ai/operator/turn', { messages: [{ role: 'user', text: 'שלח' }] }, user);
  const asked = global.fetch.mock.calls.at(-1)[1].body;
  const heard = JSON.parse(asked).contents
    .flatMap(content => content.parts)
    .filter(part => part.functionResponse?.name === 'propose_action')
    .map(part => part.functionResponse.response)
    .at(-1);
  return { res, heard };
}
const confirm = (plan, user = OWNER) => post('/ai/operator/confirm', { plan }, user);

const quoteInput = {
  eventName: 'חתונה', eventDate: '2027-03-12', guestCount: 50, pricePerGuest: 118, vatRatePct: 18, total: 5900,
  vatAmount: 900, netTotal: 5000, sections: [{ title: 'ראשונות', dishes: ['סלט'] }], validityDays: 14,
};
async function makeQuote() {
  const res = await post('/events/ev1/quotes', quoteInput);
  expect(res.status).toBe(201);
  return res.body;
}

describe('plan 1017: the send routes', () => {
  it('the order e-mail preview is what is sent', async () => {
    const preview = await get('/purchase-orders/po1/email-preview');
    expect(preview.status).toBe(200);
    expect(preview.body).toEqual({ to: 'orders@example.com', subject: expect.any(String), text: expect.any(String) });
    expect(sendMail).not.toHaveBeenCalled();
    const untouched = await db('purchaseOrders').findOne({ _id: 'po1' });
    expect(untouched.status).toBe('draft');
    expect(untouched).not.toHaveProperty('sentAt');

    expect((await post('/purchase-orders/po1/send-email', {})).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject(preview.body);
    expect((await get('/purchase-orders/po1/email-preview', OTHER)).status).toBe(404);
    const noMail = await get('/purchase-orders/po2/email-preview');
    expect([noMail.status, noMail.body.error]).toEqual([422, 'SUPPLIER_NO_EMAIL']);
  });

  it('the quote e-mail preview is what is sent', async () => {
    const quote = await makeQuote();
    const url = `/events/ev1/quotes/${quote._id}`;
    const preview = await get(url + '/email-preview');
    expect(preview.status).toBe(200);
    expect(preview.body.to).toBe('dana@example.com');
    expect(preview.body.text).toContain('/q/' + quote.token);
    expect((await db('menuEvents').findOne({ _id: 'ev1' })).stage).toBe('inquiry');
    expect((await get(url + '/email-preview', STAFF)).status).toBe(403);

    expect((await post(url + '/email', { to: preview.body.to })).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject(preview.body);

    await db('menuEvents').updateOne({ _id: 'ev1' }, { $unset: { clientId: '' } });
    expect((await get(url + '/email-preview')).body.to).toBe('');
    expect((await post(url + '/withdraw', {})).status).toBe(200);
    const withdrawn = await get(url + '/email-preview');
    expect([withdrawn.status, withdrawn.body.error]).toEqual([409, 'QUOTE_WITHDRAWN']);
  });

  it('a turn prepares a send and the confirm sends it once', async () => {
    const { res, heard } = await sendTurn('C5', 'po1');
    expect(res.status).toBe(200);
    expect(heard.pending).toBe(true);
    expect(res.body.plan.steps).toHaveLength(1);
    expect(res.body.plan.steps[0]).toMatchObject({
      kind: 'special', actionLabel: 'שליחת הזמנה לספק', preview: { to: 'orders@example.com' },
    });
    expect(sendMail).not.toHaveBeenCalled();

    const done = await confirm(res.body.plan);
    expect([done.status, done.body.ok]).toEqual([200, true]);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].to).toBe('orders@example.com');
    expect(await orderStatus()).toBe('sent');
    const rows = await db('assistantActions').find({}).toArray();
    expect(rows.find(row => row.row === 'step').after).toEqual({ sent: true });
    expect(JSON.stringify(rows)).not.toContain('orders@example.com');

    const again = await confirm(res.body.plan);
    expect([again.status, again.body.error]).toEqual([409, 'already_used']);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('a WhatsApp reply goes out only after the confirm, through the one sender', async () => {
    const send = vi.fn(async () => ({ providerMessageId: 'sim:1', status: 'delivered' }));
    setChannelForTest('sim', { name: 'sim', real: false, clientSource: 'manual', send });
    await db('frontDeskProfiles').insertOne({
      _id: 'fdp1', businessId: BIZ, status: 'active', schemaVersion: 2, createdAt: 1, updatedAt: 1, createdBy: 'own1',
    });
    const { conversation } = await seedConversation(testDb(), { businessId: BIZ, at: Date.now() });
    await db('conversations').updateOne({ _id: conversation._id }, { $set: { status: 'human' } });

    const { res } = await sendTurn('F7', conversation._id, { text: 'נתראה מחר בשש' });
    expect(res.status).toBe(200);
    const [step] = res.body.plan.steps;
    expect(step.preview.text).toBe('נתראה מחר בשש');
    expect(send).not.toHaveBeenCalled();

    const done = await confirm(res.body.plan);
    expect([done.status, done.body.ok]).toEqual([200, true]);
    expect(send).toHaveBeenCalledTimes(1);
    const out = await db('messages').find({ direction: 'out' }).toArray();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ author: 'member', text: 'נתראה מחר בשש' });

    await db('conversations').updateOne({ _id: conversation._id }, { $set: { status: 'closed' } });
    const closed = await sendTurn('F7', conversation._id, { text: 'שוב' });
    expect(closed.res.body).not.toHaveProperty('plan');
    expect(closed.heard).toEqual({ error: 'conversation_closed' });
  });

  it('mail that is not set up is not reported as sent', async () => {
    sendMail.mockResolvedValue({ ok: true, skipped: true });
    const { res } = await sendTurn('C5', 'po1');
    const done = await confirm(res.body.plan);
    expect([done.status, done.body.error]).toEqual([502, 'not_sent']);
    expect(await orderStatus()).toBe('draft');
  });

  it('an action that is off answers with its page and a link', async () => {
    policy._useRowsForTests(ACTIONS.map(row => (row.id === 'C5' ? { ...row, mode: 'off' } : row)));
    const off = await sendTurn('C5', 'po1');
    expect(off.heard).toEqual({ error: 'action_off', page: '/inventory/reorder' });
    expect(off.res.body).not.toHaveProperty('plan');
    expect(off.res.body.links).toEqual([{ label: 'שליחת הזמנה לספק', page: '/inventory/reorder' }]);
    expect(sendMail).not.toHaveBeenCalled();

    policy._resetForTests();
    expect((await sendTurn('C5', 'po1')).res.body.plan.steps).toHaveLength(1);
  });

  it('a staff member cannot send a quote and the confirm refuses it too', async () => {
    const quote = await makeQuote();
    const turn = await sendTurn('E6.quote', 'ev1', {}, STAFF);
    expect(turn.res.body).not.toHaveProperty('plan');
    expect(turn.heard).toEqual({ error: 'forbidden' });

    const made = (await sendTurn('E6.quote', 'ev1')).res.body.plan;
    expect(made.steps[0].fields).toEqual({ quoteId: quote._id });
    const byStaff = await confirm(made, STAFF);
    expect([byStaff.status, byStaff.body.error]).toEqual([403, 'forbidden']);
    const byOther = await confirm(made, OTHER);
    expect([byOther.status, byOther.body.error]).toEqual([404, 'not_found']);
    expect(sendMail).not.toHaveBeenCalled();
  });
});
