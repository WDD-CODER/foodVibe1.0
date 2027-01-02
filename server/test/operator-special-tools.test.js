'use strict';
/**
 * Plan 1017: the send tools, the turn with a send, the confirm, the undo after a send and the sends skill, with a
 * scripted model and fake callers. The action log runs on a small fake collection where a test needs it.
 */
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const ACTIONS = require('../operator/actions.json');
const { createPolicy } = require('../operator/policy');
const { allSkills, loadSkill } = require('../operator/skills');
const { actionDeclarations, runActionTool } = require('../services/operator-action-tools');
const { runOperatorTurn } = require('../services/operator-turn');
const { parseResponse } = require('../services/ai/adapters/gemini');
const { allDeclarations } = require('../services/operator-prompt');
const { runUndoTool } = require('../services/operator-undo');
const { confirmPlan, _resetUsedForTests } = require('../services/operator-confirm');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const staff = { userId: 'u2', businessId: 'b', businessRole: 'staff' };
const consultant = { userId: 'u3', businessId: 'b', businessRole: 'consultant' };
const UUID = /^[0-9a-f-]{36}$/;
const IDS = ['C5', 'E6.quote', 'F5', 'F7'];
/** Plan 1027: what is no send; `operator-record-actions.test.js` holds their own cases. */
const RECORDS = ['D1', 'D1.void', 'E3'];
const policyWith = (...off) => createPolicy(ACTIONS.map(row => (off.includes(row.id) ? { ...row, mode: 'off' } : row)));
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

/** Answers `get` by path: a body, or `{ status, body }` under `refused`; a path that is not named is a 404. */
const apiOf = (answers, refused = {}) => ({
  get: vi.fn(async url => {
    if (refused[url]) return refused[url];
    return answers[url] === undefined ? { status: 404, body: { error: 'x' } } : { status: 200, body: answers[url] };
  }),
});

const EMAIL = { to: 'a@b.co', subject: 'הזמנה מ-X — Y', text: 'שלום,\nלהלן הזמנה' };
const ORDER = { _id: 'po1', supplierId: 's1', supplierName: 'ירקות הגליל', updatedAt: 5, status: 'draft' };
const orderApi = (order = ORDER, email = EMAIL, refused) => apiOf(
  { '/data/purchaseOrders/po1': order, '/purchase-orders/po1/email-preview': email }, refused,
);

const QUOTE_MAIL = { to: 'c@d.co', subject: 'הצעת מחיר מ-X', text: 'מצורפת\nhttp://x/q/token' };
const quoteApi = ({
  quotes = [{ _id: 'q1', status: 'active' }, { _id: 'q0', status: 'active' }], mail = QUOTE_MAIL, stage = 'inquiry',
} = {}) => apiOf({
  '/data/menuEvents/e1': { _id: 'e1', name: 'חתונה', stage },
  '/events/e1/quotes': quotes,
  '/events/e1/quotes/q1/email-preview': mail,
});

const requestApi = (status = 'new', extra = {}) => apiOf({
  '/data/requests/r1': { _id: 'r1', guestName: 'דנה כהן', status, ...extra },
});

const PHONE = '972501234567';
const threadApi = ({ conversation = {}, client = {} } = {}) => apiOf({
  '/conversations/c1/messages': {
    conversation: {
      _id: 'c1', clientId: 'cl1', waId: PHONE, status: 'human', windowExpiresAt: Date.now() + 60000, test: false,
      ...conversation,
    },
  },
  '/data/clients/cl1': { _id: 'cl1', name: 'דנה כהן', doNotContact: false, ...client },
});

const propose = (action, targetId, fields, { api, user = owner, policy, log = fakeLog(), ...rest } = {}) => runActionTool(
  'propose_action', { action, targetId, fields: JSON.stringify(fields) }, { api, log, user, policy, ...rest },
);
const cardOf = async (...args) => (await propose(...args)).proposal;

const writer = (answer = { status: 200, body: { sent: true } }) => ({
  post: vi.fn(async () => answer),
  put: vi.fn(async () => answer),
  delete: vi.fn(async () => answer),
});
const writes = api => [...api.post.mock.calls, ...api.put.mock.calls, ...api.delete.mock.calls];

let seq = 0;
const planOf = (...steps) => ({ planId: `plan-0000-${++seq}`, steps });
const confirm = (step, { api, writeApi = writer(), user = owner, log = fakeLog(), ...rest }) => confirmPlan({
  plan: planOf(step), api, writeApi, user, log, ...rest,
});

beforeEach(() => _resetUsedForTests());
afterEach(() => vi.restoreAllMocks());

describe('plan 1017: the send tools', () => {
  it('declares propose_action only for the actions that are on for the role', () => {
    const named = options => Object.fromEntries(actionDeclarations(options).map(d => [d.name, d]));
    const forOwner = named({ user: owner });
    expect(Object.keys(forOwner)).toEqual(['propose_action', 'find_conversations']);
    expect(forOwner.propose_action.parameters.properties.action.enum).toEqual([...IDS, ...RECORDS]);
    expect(forOwner.propose_action.parameters.properties.fields.type).toBe('string');
    expect(named({ user: staff }).propose_action.parameters.properties.action.enum).toEqual(['C5', 'F5', 'F7', ...RECORDS]);
    expect(named({ user: owner, policy: policyWith('C5') }).propose_action.parameters.properties.action.enum)
      .toEqual(['E6.quote', 'F5', 'F7', ...RECORDS]);
    expect(actionDeclarations({ user: owner, policy: policyWith(...IDS, ...RECORDS) })).toEqual([]);
  });

  it('a purchase order send becomes a card with the exact e-mail', async () => {
    const api = orderApi();
    const proposal = await cardOf('C5', 'po1', {}, { api });
    expect(proposal).toEqual({
      id: expect.stringMatching(UUID), action: 'C5', kind: 'special', type: 'purchaseOrders', targetId: 'po1',
      label: 'ירקות הגליל', fields: {}, baseUpdatedAt: 5, preview: { channel: 'email', ...EMAIL },
    });
    expect(Object.keys(api)).toEqual(['get']);
  });

  it('refuses an order that was already sent or has no address', async () => {
    expect(await propose('C5', 'po1', {}, { api: orderApi({ ...ORDER, sentAt: 9 }) })).toEqual({ error: 'already_sent' });
    const noEmail = orderApi(ORDER, EMAIL, {
      '/purchase-orders/po1/email-preview': { status: 422, body: { error: 'SUPPLIER_NO_EMAIL' } },
    });
    expect(await propose('C5', 'po1', {}, { api: noEmail })).toEqual({ error: 'no_recipient', page: '/suppliers/list' });
    expect(await propose('C5', 'po9', {}, { api: orderApi() })).toEqual({ error: 'not_found' });
    expect(await propose('C5', 'po1', { to: 'x@y.co' }, { api: orderApi() })).toEqual({ error: 'bad_args', field: 'to' });
  });

  it('a quote goes only to the client\'s saved e-mail', async () => {
    const proposal = await cardOf('E6.quote', 'e1', {}, { api: quoteApi() });
    expect(proposal).toMatchObject({
      action: 'E6.quote', type: 'menuEvents', targetId: 'e1', fields: { quoteId: 'q1' },
      preview: { channel: 'email', to: 'c@d.co', subject: QUOTE_MAIL.subject, text: QUOTE_MAIL.text },
    });
    expect(proposal.preview.note).toContain('הצעה נשלחה');
    expect((await cardOf('E6.quote', 'e1', {}, { api: quoteApi({ stage: 'approved' }) })).preview).not.toHaveProperty('note');
    expect(await propose('E6.quote', 'e1', { to: 'x@evil.co' }, { api: quoteApi() }))
      .toEqual({ error: 'bad_args', field: 'to' });
    expect(await propose('E6.quote', 'e1', {}, { api: quoteApi({ mail: { ...QUOTE_MAIL, to: '' } }) }))
      .toEqual({ error: 'no_recipient', page: '/clients' });
    expect(await propose('E6.quote', 'e1', {}, { api: quoteApi({ quotes: [{ _id: 'q1', status: 'withdrawn' }] }) }))
      .toEqual({ error: 'quote_withdrawn' });
    expect(await propose('E6.quote', 'e1', {}, { api: quoteApi({ quotes: [] }) }))
      .toEqual({ error: 'no_quote', page: '/menu-library' });
    for (const user of [consultant, staff]) {
      expect(await propose('E6.quote', 'e1', {}, { api: quoteApi(), user })).toEqual({ error: 'forbidden' });
    }
  });

  it('a request answer says what the guest will see', async () => {
    const info = await cardOf('F5', 'r1', { status: 'needs_info', note: 'חסר תאריך' }, { api: requestApi() });
    expect(info.fields).toEqual({ status: 'needs_info', note: 'חסר תאריך' });
    expect(info.preview.channel).toBe('request');
    expect(info.preview.text).toContain('חסר מידע');
    expect(info.preview.text).not.toContain('חסר תאריך');
    expect(info.preview.note).toContain('נשמרת בתוך העסק');

    expect(await propose('F5', 'r1', { status: 'declined' }, { api: requestApi() }))
      .toEqual({ error: 'missing_fields', fields: ['reason'] });
    expect(await propose('F5', 'r1', { status: 'declined', reason: 'bored' }, { api: requestApi() }))
      .toEqual({ error: 'bad_args', field: 'reason' });
    const declined = await cardOf('F5', 'r1', { status: 'declined', reason: 'full', text: 'סוד' }, { api: requestApi() });
    expect(declined.preview.text).toContain('אין מקום פנוי');
    expect(declined.preview.text).not.toContain('סוד');
    expect(await propose('F5', 'r1', { status: 'approved' }, { api: requestApi() }))
      .toEqual({ error: 'bad_args', field: 'status' });
    expect(await propose('F5', 'r1', { status: 'cancelled' }, { api: requestApi('approved') }))
      .toEqual({ error: 'bad_status' });
    expect(await cardOf('F5', 'r1', { status: 'qualified' }, { api: requestApi('new', { test: true }) })).toBeDefined();
  });

  it('a WhatsApp reply shows the guest and the exact text', async () => {
    const api = threadApi();
    const proposal = await cardOf('F7', 'c1', { text: '  נתראה מחר בשש  ' }, { api });
    expect(api.get).toHaveBeenCalledWith('/conversations/c1/messages', { peek: '1' });
    expect(proposal.fields).toEqual({ text: 'נתראה מחר בשש' });
    expect(proposal.preview).toEqual({ channel: 'whatsapp', to: `דנה כהן · +${PHONE}`, text: 'נתראה מחר בשש' });

    const refused = [
      [{ conversation: { status: 'closed' } }, 'conversation_closed'],
      [{ conversation: { windowExpiresAt: Date.now() - 1 } }, 'window_closed'],
      [{ client: { doNotContact: true } }, 'do_not_contact'],
      [{ conversation: { test: true } }, 'test_only'],
    ];
    for (const [change, error] of refused) {
      expect(await propose('F7', 'c1', { text: 'שלום' }, { api: threadApi(change) })).toEqual({ error });
    }
    for (const text of ['   ', 'א'.repeat(4001)]) {
      expect(await propose('F7', 'c1', { text }, { api: threadApi() })).toEqual({ error: 'bad_args', field: 'text' });
    }
  });

  it('finds a conversation without opening it', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({
      _id: 'c' + i, status: 'human', unread: i, client: { name: 'א', phone: PHONE }, last: { text: 'ב'.repeat(200) },
    }));
    const api = apiOf({ '/conversations': { conversations: rows } });
    const result = await runActionTool('find_conversations', {}, { api, log: fakeLog(), user: owner });
    expect(api.get.mock.calls).toEqual([['/conversations', { status: 'open', limit: '20' }]]);
    expect(result.items).toHaveLength(20);
    expect(result.items[0]).toEqual({ id: 'c0', clientName: 'א', lastText: 'ב'.repeat(120), unread: 0, status: 'human' });
    expect(await runActionTool('find_conversations', {}, { api, log: fakeLog(), user: owner, policy: policyWith('F7') }))
      .toEqual({ error: 'action_off', page: '/inbox' });
  });
});

const reply = parts => ({ kind: 'ok', model: 'm1', answer: parseResponse({ candidates: [{ content: { parts } }] }) });
const call = (name, args) => ({ functionCall: { name, args } });
const load = id => reply([call('load_skill', { id })]);
const createCall = call('propose_create', { type: 'suppliers', fields: JSON.stringify({ nameHebrew: 'ספק' }) });
const sendCall = call('propose_action', { action: 'C5', targetId: 'po1', fields: '{}' });

async function turnOf(...answers) {
  const ask = vi.fn();
  for (const answer of [...answers, reply([{ text: 'הכנתי' }])]) ask.mockResolvedValueOnce(answer);
  const api = orderApi();
  api.get.mockImplementation(async url => {
    if (url === '/data/suppliers') return { status: 200, body: [] };
    return orderApi().get(url);
  });
  const messages = [{ role: 'user', text: 'שלח את ההזמנה' }];
  const turn = await runOperatorTurn({ messages, ask, api, log: fakeLog(), user: owner });
  const responses = ask.mock.calls.at(-1)[0].messages
    .flatMap(message => message.parts)
    .filter(part => part.type === 'tool_result');
  return { turn, responses: responses.filter(one => one.name !== 'load_skill') };
}

describe('plan 1017: a turn with a send', () => {
  it('a send is alone on its card', async () => {
    // Each skill offers its own tools, so the two calls come in two answers of the one turn.
    const after = await turnOf(load('suppliers'), reply([createCall]), load('sends'), reply([sendCall]));
    expect(after.turn.plan.steps.map(step => step.kind)).toEqual(['create']);
    expect(after.responses.at(-1).result).toEqual({ error: 'send_alone' });

    const before = await turnOf(load('sends'), reply([sendCall]), load('suppliers'), reply([createCall]));
    expect(before.turn.plan.steps.map(step => step.action)).toEqual(['C5']);
    expect(before.responses.at(-1).result).toEqual({ error: 'send_alone' });
    expect(before.responses[0].result.pending).toBe(true);
    expect(before.responses[0].result.note).toContain('Nothing is sent until the member confirms.');
    expect(before.responses[0].result).not.toHaveProperty('proposal');

    const twice = await turnOf(load('sends'), reply([sendCall, sendCall]));
    expect(twice.turn.plan.steps).toHaveLength(1);
    expect(twice.responses[1].result).toEqual({ error: 'send_alone' });
  });
});

/** One card of each send, with the reads that made it. */
async function cards() {
  const made = async (action, targetId, fields, api) => ({ api, card: await cardOf(action, targetId, fields, { api }) });
  return {
    order: await made('C5', 'po1', {}, orderApi()),
    quote: await made('E6.quote', 'e1', {}, quoteApi()),
    info: await made('F5', 'r1', { status: 'needs_info', note: 'n' }, requestApi()),
    declined: await made('F5', 'r1', { status: 'declined', reason: 'full', text: 't' }, requestApi()),
    reply: await made('F7', 'c1', { text: 'נתראה מחר בשש' }, threadApi()),
  };
}

describe('plan 1017: the confirm of a send', () => {
  it('the confirm sends through the app\'s own route with the member\'s token', async () => {
    const all = await cards();
    const slow = { timeoutMs: 20000 };
    const expected = {
      order: ['post', '/purchase-orders/po1/send-email', {}, slow],
      quote: ['post', '/events/e1/quotes/q1/email', { to: 'c@d.co' }, slow],
      info: ['put', '/requests/r1/status', { status: 'needs_info', note: 'n' }],
      declined: ['post', '/requests/r1/decline', { reason: 'full', text: 't' }, slow],
      reply: ['post', '/conversations/c1/messages', { text: 'נתראה מחר בשש' }, slow],
    };
    for (const [name, [method, ...args]] of Object.entries(expected)) {
      const { api, card } = all[name];
      const writeApi = writer();
      const result = await confirm(card, { api, writeApi });
      expect(result, name).toEqual({
        ok: true,
        planId: expect.any(String),
        steps: [{ id: card.id, action: card.action, kind: 'special', type: card.type, targetId: card.targetId, label: card.label }],
      });
      expect(writeApi[method].mock.calls, name).toEqual([args]);
      expect(writes(writeApi), name).toHaveLength(1);
      expect(writeApi.delete).not.toHaveBeenCalled();
    }
  });

  it('the confirm refuses when what the card showed changed', async () => {
    const { card } = (await cards()).order;
    const changed = [
      orderApi({ ...ORDER, updatedAt: 6 }),
      orderApi({ ...ORDER, sentAt: 7 }),
      orderApi(ORDER, { ...EMAIL, to: 'new@b.co' }),
      orderApi(ORDER, { ...EMAIL, text: 'אחר' }),
    ];
    for (const api of changed) {
      _resetUsedForTests();
      const writeApi = writer();
      expect(await confirm(card, { api, writeApi })).toEqual({ ok: false, error: 'changed_since', failedStep: 0, done: [] });
      expect(writes(writeApi)).toEqual([]);
    }
    _resetUsedForTests();
    const writeApi = writer();
    const edited = { ...card, preview: { ...card.preview, to: 'x@evil.co' } };
    expect(await confirm(edited, { api: orderApi(), writeApi })).toMatchObject({ error: 'changed_since' });
    expect(writes(writeApi)).toEqual([]);
  });

  it('the confirm says why a send did not happen', async () => {
    const { api, card } = (await cards()).order;
    const table = [
      [200, { sent: false, reason: 'MAIL_NOT_CONFIGURED' }, 'not_sent'],
      [422, { error: 'SUPPLIER_NO_EMAIL' }, 'no_recipient'],
      [429, { error: 'TOO_SOON' }, 'too_soon'],
      [502, { error: 'MAIL_FAILED' }, 'send_failed'],
      [502, { error: 'SEND_FAILED' }, 'send_failed'],
      [409, { error: 'WINDOW_CLOSED' }, 'window_closed'],
      [409, { error: 'DO_NOT_CONTACT' }, 'do_not_contact'],
      [409, { error: 'TEST_ONLY' }, 'not_live'],
      [409, { error: 'NOT_LIVE' }, 'not_live'],
      [409, { error: 'BAD_STATUS' }, 'conflict'],
      [409, { error: 'ALREADY_DECIDED' }, 'conflict'],
      [409, { error: 'QUOTE_WITHDRAWN' }, 'conflict'],
      [403, { error: 'MODULE_OFF' }, 'module_off'],
      [404, { error: 'x' }, 'not_found'],
      [0, null, 'unavailable'],
    ];
    for (const [status, body, error] of table) {
      _resetUsedForTests();
      expect(await confirm(card, { api, writeApi: writer({ status, body }) }), error)
        .toEqual({ ok: false, error, failedStep: 0, done: [] });
    }
  });

  it('an action that is off or not allowed is refused at confirm', async () => {
    const all = await cards();
    const writeApi = writer();
    expect(await confirm(all.order.card, { api: all.order.api, writeApi, policy: policyWith('C5') }))
      .toMatchObject({ error: 'action_off' });
    expect(await confirm(all.quote.card, { api: all.quote.api, writeApi, user: staff })).toMatchObject({ error: 'forbidden' });
    const other = { id: 'proposal-other', action: 'D1', kind: 'special', type: 'wasteEntries', label: 'א', fields: {} };
    expect(await confirm(other, { api: apiOf({}), writeApi })).toMatchObject({ error: 'invalid' });
    expect(writes(writeApi)).toEqual([]);

    expect(await confirm(all.order.card, { api: all.order.api, writeApi })).toMatchObject({ ok: true });
    expect(await confirm(all.order.card, { api: all.order.api, writeApi })).toMatchObject({ error: 'already_used' });
    expect(writes(writeApi)).toHaveLength(1);
  });

  it('the log of a send holds ids and codes, never the message', async () => {
    const all = await cards();
    const log = fakeLog();
    const onStep = vi.fn();
    for (const name of ['order', 'quote', 'reply']) {
      await confirm(all[name].card, { api: all[name].api, log, onStep });
    }
    const last = onStep.mock.calls.at(-1)[0];
    expect(last.after).toEqual({ sent: true });
    for (const key of ['text', 'to', 'subject', 'preview']) expect(last).not.toHaveProperty(key);
    const logged = JSON.stringify([log.info.mock.calls, log.warn.mock.calls, onStep.mock.calls]);
    const secret = [EMAIL.to, EMAIL.subject, 'להלן הזמנה', QUOTE_MAIL.to, QUOTE_MAIL.subject, PHONE, 'נתראה מחר בשש'];
    for (const value of secret) expect(logged).not.toContain(value);
  });
});

/** A collection of rows in memory with the few operators the action log uses. */
function fakeDb(rows) {
  const matches = (row, query) => Object.entries(query).every(([key, value]) => {
    if (key === '$or') return value.some(one => matches(row, one));
    if (value && typeof value === 'object') {
      if ('$in' in value) return value.$in.includes(row[key]);
      if ('$gt' in value) return row[key] > value.$gt;
      if ('$gte' in value) return row[key] >= value.$gte;
      if ('$exists' in value) return (row[key] !== undefined) === value.$exists;
    }
    return row[key] === value;
  });
  return {
    collection: () => ({
      find: query => {
        const found = rows.filter(row => matches(row, query)).sort((a, b) => b.createdAt - a.createdAt);
        const cursor = { sort: () => cursor, limit: () => cursor, toArray: async () => found };
        return cursor;
      },
    }),
  };
}

describe('plan 1017: after a send', () => {
  const row = (extra) => ({
    businessId: 'b', userId: 'u1', row: 'step', ok: true, label: 'א', createdAt: Date.now(), ...extra,
  });
  const older = row({
    _id: 'old', kind: 'update', action: 'C2', type: 'suppliers', targetId: 's1', createdAt: Date.now() - 5000,
    before: { phone: '1' }, updatedAtAfter: 5,
  });
  const sent = row({ _id: 'send', kind: 'special', action: 'F7', type: 'conversations', targetId: 'c1', label: 'דנה כהן' });
  const api = apiOf({ '/data/suppliers/s1': { _id: 's1', phone: '2', updatedAt: 5, businessId: 'b', createdBy: 'u1' } });

  const withRows = async (rows, run) => {
    const before = mongoose.connection.db;
    mongoose.connection.db = fakeDb(rows);
    try {
      return await run();
    } finally {
      mongoose.connection.db = before;
    }
  };
  const tool = name => runUndoTool(name, {}, { api, log: fakeLog(), user: owner });

  it('undo_last does not reach past a send', async () => {
    await withRows([older, sent], async () => {
      expect(await tool('undo_last')).toEqual({ error: 'cannot_undo', reason: 'sent' });
      const today = await tool('my_actions_today');
      expect(today.items[0]).toMatchObject({ action: 'F7', label: 'דנה כהן' });
      expect(today.items[0]).not.toHaveProperty('text');
    });
    await withRows([older, { ...sent, ok: false }], async () => {
      expect((await tool('undo_last')).proposal).toMatchObject({ targetId: 's1' });
    });
    const failed = { ...sent, _id: 'late', ok: false, createdAt: sent.createdAt + 1000 };
    await withRows([older, sent, failed], async () => {
      expect(await tool('undo_last')).toEqual({ error: 'cannot_undo', reason: 'sent' });
    });
  });
});

describe('plan 1017: the sends skill', () => {
  it('the sends skill is valid', () => {
    const skill = allSkills().find(one => one.id === 'sends');
    expect(skill.actions).toEqual(IDS);
    expect(skill.processes).toEqual(['P23', 'P34', 'P35', 'P51', 'P54']);
    const declared = allDeclarations().map(d => d.name);
    for (const name of skill.tools) expect(declared).toContain(name);
    expect(loadSkill('sends', { role: 'staff' }).actions.map(a => a.id)).toEqual(['C5', 'F5', 'F7']);
  });

  it('no send file requires the write caller', () => {
    for (const file of ['../services/operator-action-tools.js', '../operator/special-actions.js']) {
      expect(fs.readFileSync(path.join(__dirname, file), 'utf8')).not.toContain('operator-write-api');
    }
  });
});
