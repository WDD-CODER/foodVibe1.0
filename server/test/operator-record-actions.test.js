'use strict';
/**
 * Plan 1027: the assistant records waste (D1) and moves an event's stage (E3), with a scripted model and fake callers. The
 * action log runs on a small fake collection where a test needs it.
 */
const mongoose = require('mongoose');
const ACTIONS = require('../operator/actions.json');
const { createPolicy } = require('../operator/policy');
const { operatorPlanSchema } = require('../generated/schemas/ai-operator.schema');
const { runActionTool } = require('../services/operator-action-tools');
const { runOperatorTurn } = require('../services/operator-turn');
const { parseResponse } = require('../services/ai/adapters/gemini');
const { runUndoTool } = require('../services/operator-undo');
const { confirmPlan, _resetUsedForTests } = require('../services/operator-confirm');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const staff = { userId: 'u2', businessId: 'b', businessRole: 'staff' };
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const policyWith = (...off) => createPolicy(ACTIONS.map(row => (off.includes(row.id) ? { ...row, mode: 'off' } : row)));

/** Answers `get` by path; a path that is not named is a 404. */
const apiOf = answers => ({
  get: vi.fn(async url => (answers[url] === undefined
    ? { status: 404, body: { error: 'x' } }
    : { status: 200, body: answers[url] })),
});
const TOMATO = { _id: 'p1', nameHebrew: 'עגבניות', baseUnit: 'kg', updatedAt: 3 };
const ONION = { _id: 'p2', nameHebrew: 'בצל', baseUnit: 'kg', updatedAt: 3 };
const wasteApi = () => apiOf({ '/data/products/p1': TOMATO, '/data/products/p2': ONION, '/data/recipes/r1': { _id: 'r1', nameHebrew: 'רוטב' } });
const EVENT = {
  _id: 'e1', businessId: 'b', createdBy: 'u1', name: 'חתונה - אבי', stage: 'quote_sent', eventDate: '2027-03-12', updatedAt: 7,
};
const eventApi = (extra = {}) => apiOf({ '/data/menuEvents/e1': { ...EVENT, ...extra } });

const WASTE = { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' };
const propose = (action, targetId, fields, { api, user = owner, policy, log = fakeLog(), ...rest } = {}) => runActionTool(
  'propose_action', { action, targetId, fields: JSON.stringify(fields) }, { api, log, user, policy, ...rest },
);
const waste = (fields = WASTE, options = {}) => propose('D1', 'p1', fields, { api: wasteApi(), ...options });
const move = (fields, extra, options = {}) => propose('E3', 'e1', fields, { api: eventApi(extra), ...options });

const writer = answer => ({ post: vi.fn(async () => answer), put: vi.fn(async () => answer), delete: vi.fn(async () => answer) });
const writes = api => [...api.post.mock.calls, ...api.put.mock.calls, ...api.delete.mock.calls];
let seq = 0;
const confirm = (steps, { user = owner, log = fakeLog(), ...rest }) => confirmPlan({
  plan: { planId: `plan-0000-${++seq}`, steps: [steps].flat() }, user, log, ...rest,
});

beforeEach(() => _resetUsedForTests());

describe('plan 1027: a waste entry', () => {
  it('waste is prepared, then written once', async () => {
    const api = wasteApi();
    const { proposal } = await waste(WASTE, { api });
    expect(proposal).toEqual({
      id: expect.any(String), action: 'D1', kind: 'special', type: 'wasteEntries', targetId: 'p1', label: 'עגבניות', fields: WASTE,
    });
    expect(Object.keys(api)).toEqual(['get']);
    expect(operatorPlanSchema.safeParse({ planId: 'plan-0000-0', steps: [proposal] }).success).toBe(true);

    const writeApi = writer({ status: 201, body: { _id: 'w1', updatedAt: 9, ...WASTE } });
    const onStep = vi.fn();
    const done = await confirm(proposal, { api, writeApi, onStep });
    expect(done).toMatchObject({ ok: true, steps: [{ action: 'D1', type: 'wasteEntries', targetId: 'w1', label: 'עגבניות' }] });
    expect(writeApi.post.mock.calls).toEqual([['/waste', { itemId: 'p1', ...WASTE }]]);
    expect(onStep.mock.calls[0][0]).toMatchObject({ ok: true, targetId: 'w1', updatedAtAfter: 9, before: {}, after: WASTE });

    expect(await confirm(proposal, { api, writeApi })).toMatchObject({ ok: false, error: 'already_used' });
    expect(writes(writeApi)).toHaveLength(1);
  });

  it('a preparation is read from the recipes', async () => {
    const { proposal } = await propose('D1', 'r1', { ...WASTE, kind: 'prep' }, { api: wasteApi() });
    expect(proposal.label).toBe('רוטב');
  });

  it('waste asks for what is missing', async () => {
    expect(await waste({ kind: 'product' })).toEqual({ error: 'missing_fields', fields: ['quantity', 'unit', 'reason'] });
    expect(await waste({ ...WASTE, reason: undefined })).toEqual({ error: 'missing_fields', fields: ['reason'] });
    expect(await waste({ ...WASTE, reason: 'bored' })).toEqual({ error: 'bad_args', field: 'reason' });
    expect(await waste({ ...WASTE, quantity: 0 })).toEqual({ error: 'bad_args', field: 'quantity' });
    expect(await waste({ ...WASTE, itemId: 'p9' })).toEqual({ error: 'bad_args', field: 'itemId' });
    expect(await propose('D1', 'p9', WASTE, { api: wasteApi() })).toEqual({ error: 'not_found' });
  });

  it('a unit the item cannot be measured in is told', async () => {
    const { proposal } = await waste({ ...WASTE, unit: 'liter' });
    const onStep = vi.fn();
    const writeApi = writer({ status: 400, body: { error: 'UNIT_NOT_CONVERTIBLE' } });
    expect(await confirm(proposal, { api: wasteApi(), writeApi, onStep }))
      .toEqual({ ok: false, error: 'unit_not_convertible', failedStep: 0, done: [], field: 'unit' });
    expect(onStep.mock.calls[0][0]).toMatchObject({ ok: false, after: null });

    _resetUsedForTests();
    const gone = writer({ status: 400, body: { error: 'UNKNOWN_ITEM' } });
    expect(await confirm(proposal, { api: wasteApi(), writeApi: gone })).toMatchObject({ error: 'not_found' });

    for (const status of [429, 502]) {
      _resetUsedForTests();
      const busy = writer({ status, body: { error: 'x' } });
      expect(await confirm(proposal, { api: wasteApi(), writeApi: busy })).toMatchObject({ error: 'unavailable' });
    }
  });

  it('no note reaches the app log', async () => {
    const log = fakeLog();
    const { proposal } = await waste({ ...WASTE, note: 'סוד מהמטבח' }, { log });
    await confirm(proposal, { api: wasteApi(), writeApi: writer({ status: 201, body: { _id: 'w1' } }), log });
    expect(JSON.stringify([log.info.mock.calls, log.warn.mock.calls])).not.toContain('סוד');
  });
});

describe('plan 1027: a stage move', () => {
  it('a stage move shows old and new', async () => {
    const { proposal } = await move({ stage: 'deposit_paid' });
    expect(proposal).toEqual({
      id: expect.any(String), action: 'E3', kind: 'special', type: 'menuEvents', targetId: 'e1', label: 'חתונה - אבי',
      fields: { stage: 'deposit_paid' }, before: { stage: 'quote_sent' }, baseUpdatedAt: 7,
    });
    const writeApi = writer({ status: 200, body: { ...EVENT, stage: 'deposit_paid', updatedAt: 8 } });
    expect(await confirm(proposal, { api: eventApi(), writeApi })).toMatchObject({ ok: true });
    expect(writeApi.put.mock.calls).toEqual([['/events/e1/stage', { stage: 'deposit_paid' }]]);
    expect(writes(writeApi)).toHaveLength(1);
  });

  it('"לא נסגר" goes with its reason, and only it does', async () => {
    const { proposal } = await move({ stage: 'not_closed', notClosedReason: 'price', notClosedText: 'יקר להם' });
    const writeApi = writer({ status: 200, body: { ...EVENT, stage: 'not_closed' } });
    await confirm(proposal, { api: eventApi(), writeApi });
    expect(writeApi.put.mock.calls).toEqual([['/events/e1/stage', { stage: 'not_closed', reason: 'price', reasonText: 'יקר להם' }]]);
    expect((await move({ stage: 'deposit_paid', notClosedReason: 'price' })).proposal.fields).toEqual({ stage: 'deposit_paid' });
  });

  it('a stage move that cannot work makes no card', async () => {
    expect(await move({ stage: 'deposit_paid' }, { eventDate: undefined })).toEqual({ error: 'missing_fields', fields: ['eventDate'] });
    expect(await move({ stage: 'not_closed' })).toEqual({ error: 'missing_fields', fields: ['notClosedReason'] });
    expect(await move({})).toEqual({ error: 'missing_fields', fields: ['stage'] });
    expect(await move({ stage: 'quote_sent' })).toEqual({ error: 'already_there' });
    expect(await move({ stage: 'inquiry' }, { stage: undefined })).toEqual({ error: 'already_there' });
    expect(await move({ stage: 'not_closed', notClosedReason: 'price' }, { stage: 'deposit_paid' })).toEqual({ error: 'bad_status' });
    for (const late of ['ordering', 'execution', 'post_production', 'finished']) {
      expect(await move({ stage: late })).toEqual({ error: 'use_page', page: '/menu-library' });
      expect(await move({ stage: 'deposit_paid' }, { stage: late })).toEqual({ error: 'use_page', page: '/menu-library' });
    }
  });

  it('an event changed after the card is not moved', async () => {
    const { proposal } = await move({ stage: 'deposit_paid' });
    for (const changed of [{ updatedAt: 8 }, { stage: 'deposit_paid' }, { stage: 'ordering' }]) {
      _resetUsedForTests();
      const writeApi = writer({ status: 200, body: {} });
      expect(await confirm(proposal, { api: eventApi(changed), writeApi })).toMatchObject({ error: 'changed_since' });
      expect(writes(writeApi)).toEqual([]);
    }
    _resetUsedForTests();
    const raced = writer({ status: 409, body: { error: 'STAGE_CHANGED' } });
    expect(await confirm(proposal, { api: eventApi(), writeApi: raced })).toMatchObject({ error: 'changed_since' });
  });
});

describe('plan 1027: who and how many', () => {
  it('who may', async () => {
    expect(await move({ stage: 'deposit_paid' }, {}, { user: staff })).toEqual({ error: 'forbidden' });
    expect((await move({ stage: 'deposit_paid' }, { createdBy: 'u2' }, { user: staff })).proposal).toBeDefined();
    expect((await waste(WASTE, { user: staff })).proposal).toBeDefined();
    const policy = policyWith('D1', 'E3');
    expect(await waste(WASTE, { policy })).toEqual({ error: 'action_off', page: '/inventory/waste' });
    expect(await move({ stage: 'deposit_paid' }, {}, { policy })).toEqual({ error: 'action_off', page: '/menu-library' });
  });

  const reply = parts => ({ kind: 'ok', model: 'm1', answer: parseResponse({ candidates: [{ content: { parts } }] }) });
  const call = (name, args) => ({ functionCall: { name, args } });
  const load = id => reply([call('load_skill', { id })]);
  const wasteCall = targetId => call('propose_action', { action: 'D1', targetId, fields: JSON.stringify(WASTE) });
  const sendCall = call('propose_action', { action: 'C5', targetId: 'po1', fields: '{}' });
  const turnOf = async (...answers) => {
    const ask = vi.fn();
    for (const answer of [...answers, reply([{ text: 'הכנתי' }])]) ask.mockResolvedValueOnce(answer);
    const api = apiOf({
      '/data/products/p1': TOMATO,
      '/data/products/p2': ONION,
      '/data/purchaseOrders/po1': { _id: 'po1', supplierName: 'ירקות', updatedAt: 5, status: 'draft' },
      '/purchase-orders/po1/email-preview': { to: 'a@b.co', subject: 'הזמנה', text: 'שלום' },
    });
    const turn = await runOperatorTurn({ messages: [{ role: 'user', text: 'זרקתי' }], ask, api, log: fakeLog(), user: owner });
    const results = ask.mock.calls.at(-1)[0].messages.flatMap(message => message.parts)
      .filter(part => part.type === 'tool_result' && part.name === 'propose_action').map(part => part.result);
    return { turn, results };
  };

  it('two waste entries fit one card, a send stays alone', async () => {
    const two = await turnOf(load('waste'), reply([wasteCall('p1'), wasteCall('p2')]), load('sends'), reply([sendCall]));
    expect(two.turn.plan.steps.map(step => [step.action, step.label])).toEqual([['D1', 'עגבניות'], ['D1', 'בצל']]);
    expect(two.results[0].note).toContain('Nothing is saved');
    expect(two.results.at(-1)).toEqual({ error: 'send_alone' });

    const after = await turnOf(load('sends'), reply([sendCall]), load('waste'), reply([wasteCall('p1')]));
    expect(after.turn.plan.steps.map(step => step.action)).toEqual(['C5']);
    expect(after.results.at(-1)).toEqual({ error: 'send_alone' });
  });
});

/** The rows of the action log, newest first, for a query the test does not need to read. */
const fakeDb = rows => ({
  collection: () => ({
    find: query => {
      const kinds = query.$or?.[0].kind.$in;
      const found = rows.filter(row => !kinds || kinds.includes(row.kind) || row.action === 'D1').sort((a, b) => b.createdAt - a.createdAt);
      const cursor = { sort: () => cursor, limit: () => cursor, toArray: async () => found };
      return cursor;
    },
  }),
});

describe('plan 1027: undo', () => {
  it('undo does not reach past a cancelled waste entry or a stage move', async () => {
    const row = extra => ({ businessId: 'b', userId: 'u1', row: 'step', ok: true, label: 'א', createdAt: 2, ...extra });
    const older = row({ _id: 'old', kind: 'update', action: 'C2', type: 'suppliers', targetId: 's1', createdAt: 1, before: { phone: '1' } });
    const db = mongoose.connection.db;
    try {
      for (const newest of [{ action: 'D1.void', type: 'wasteEntries' }, { action: 'E3', type: 'menuEvents' }]) {
        mongoose.connection.db = fakeDb([older, row({ _id: 'new', kind: 'special', ...newest })]);
        const api = apiOf({});
        expect(await runUndoTool('undo_last', {}, { api, log: fakeLog(), user: owner }))
          .toEqual({ error: 'cannot_undo', reason: 'not_supported' });
        expect(api.get).not.toHaveBeenCalled();
      }
    } finally {
      mongoose.connection.db = db;
    }
  });
});

describe('plan 1055: a correction of a waste entry', () => {
  const ENTRY = {
    _id: 'w1', businessId: 'b', createdBy: 'u1', itemName: 'עגבניות', kind: 'product', quantity: 2, unit: 'kg',
    reason: 'spoiled', updatedAt: 9,
  };
  const api = (extra = {}) => apiOf({ '/data/products/p1': TOMATO, '/data/wasteEntries/w1': { ...ENTRY, ...extra } });
  const cancel = (options = {}) => propose('D1.void', 'w1', {}, { api: api(), ...options });
  const FIXED = { ...WASTE, quantity: 3 };

  it('shows the stored entry and takes no fields', async () => {
    const { proposal } = await cancel();
    expect(proposal).toMatchObject({
      action: 'D1.void', type: 'wasteEntries', targetId: 'w1', label: 'עגבניות', fields: {},
      before: { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' }, baseUpdatedAt: 9,
    });
    expect(await propose('D1.void', 'w1', { quantity: 1 }, { api: api() })).toEqual({ error: 'bad_args', field: 'quantity' });
  });

  it('is offered only for an entry the member may cancel and that stands', async () => {
    expect(await cancel({ api: api({ voidedAt: 5 }) })).toEqual({ error: 'already_voided' });
    expect(await cancel({ user: staff })).toEqual({ error: 'forbidden' });
    const { proposal } = await cancel();
    const writeApi = writer({ status: 200, body: {} });
    expect(await confirm(proposal, { api: api({ updatedAt: 10 }), writeApi })).toMatchObject({ error: 'changed_since' });
    expect(writes(writeApi)).toEqual([]);
  });

  it('runs the new entry first and the cancelling second', async () => {
    const reply = parts => ({ kind: 'ok', model: 'm1', answer: parseResponse({ candidates: [{ content: { parts } }] }) });
    const call = (action, targetId, fields) => ({
      functionCall: { name: 'propose_action', args: { action, targetId, fields: JSON.stringify(fields) } },
    });
    const ask = vi.fn()
      .mockResolvedValueOnce(reply([{ functionCall: { name: 'load_skill', args: { id: 'waste' } } }]))
      // Cancelling asked for first: the card still holds it last.
      .mockResolvedValueOnce(reply([call('D1.void', 'w1', {}), call('D1', 'p1', FIXED)]))
      .mockResolvedValueOnce(reply([{ text: 'הכנתי' }]));
    const turn = await runOperatorTurn({ messages: [{ role: 'user', text: 'לא, 3' }], ask, api: api(), log: fakeLog(), user: owner });
    expect(turn.plan.steps.map(step => step.action)).toEqual(['D1', 'D1.void']);

    const writeApi = writer({ status: 201, body: { _id: 'w2', updatedAt: 11 } });
    writeApi.post.mockImplementation(async path => ({ status: path === '/waste' ? 201 : 200, body: { _id: 'w2' } }));
    expect(await confirm(turn.plan.steps, { api: api(), writeApi })).toMatchObject({ ok: true });
    expect(writeApi.post.mock.calls.map(([path]) => path)).toEqual(['/waste', '/waste/w1/void']);
  });

  it('a refused new entry leaves the old one untouched', async () => {
    const { proposal: added } = await waste(FIXED);
    const { proposal: cancelled } = await cancel();
    const writeApi = writer({ status: 400, body: { error: 'UNIT_NOT_CONVERTIBLE' } });
    expect(await confirm([added, cancelled], { api: api(), writeApi }))
      .toMatchObject({ ok: false, failedStep: 0, done: [] });
    expect(writeApi.post.mock.calls.map(([path]) => path)).toEqual(['/waste']);
  });
});

describe('plan 1057: a share of what an event received', () => {
  const FEAST = { _id: 'e1', name: 'חתונה - אבי', eventDate: '2027-03-05', updatedAt: 7 };
  const orderOf = (kg, eventIds = ['e1']) => ({
    _id: 'o1', status: 'received', eventIds, supplierId: 's1',
    lines: [{ productId: 'p1', name: 'עגבניות', unit: 'kg', buyQty: kg }],
  });
  const receiptOf = kg => ({
    _id: 'r1', orderId: 'o1', receivedAt: 1,
    lines: [{ lineIndex: 0, productId: 'p1', name: 'עגבניות', unit: 'kg', receivedQty: kg, rejectedQty: 0, baseQuantity: kg }],
  });
  const api = ({ ordered = 32, received = 30, eventIds } = {}) => apiOf({
    '/data/products/p1': TOMATO,
    '/data/recipes/r1': { _id: 'r1', nameHebrew: 'רוטב' },
    '/data/menuEvents/e1': FEAST,
    '/data/products': [{ ...TOMATO, purchaseOptions: [] }],
    '/data/taxonomyTerms': [],
    '/data/purchaseOrders': [orderOf(ordered, eventIds)],
    '/data/goodsReceipts': received ? [receiptOf(received)] : [],
  });
  const SHARE = { kind: 'product', percent: 40, eventId: 'e1', reason: 'spoiled' };
  const share = (fields = SHARE, options = {}) => propose('D1', 'p1', fields, { api: api(), ...options });

  it('prepares the amount, and keeps the percent only beside it', async () => {
    const { proposal } = await share();
    expect(proposal.fields).toEqual({ kind: 'product', quantity: 12, unit: 'kg', reason: 'spoiled', eventId: 'e1' });
    expect(proposal.share).toEqual({ percent: 40, base: 30, unit: 'kg', source: 'received' });
    expect(operatorPlanSchema.safeParse({ planId: 'plan-0001', steps: [proposal] }).success).toBe(true);
  });

  it('takes the ordered amount when nothing was received', async () => {
    const { proposal } = await share(SHARE, { api: api({ received: 0 }) });
    expect(proposal.fields.quantity).toBe(12.8);
    expect(proposal.share).toMatchObject({ base: 32, source: 'ordered' });
  });

  it('refuses both an amount and a percent, and a percent with no event', async () => {
    expect(await share({ ...SHARE, quantity: 2 })).toEqual({ error: 'bad_args', field: 'percent' });
    expect(await share({ ...SHARE, unit: 'kg' })).toEqual({ error: 'bad_args', field: 'percent' });
    const { eventId: _none, ...noEvent } = SHARE;
    expect(await share(noEvent)).toEqual({ error: 'bad_args', field: 'percent' });
    expect(await share({ ...SHARE, percent: 0 })).toEqual({ error: 'bad_args', field: 'percent' });
    expect(await share({ ...SHARE, percent: 101 })).toEqual({ error: 'bad_args', field: 'percent' });
  });

  it('asks for the amount of a dish or a preparation, and for the kilos when only a shared order exists', async () => {
    expect(await propose('D1', 'r1', { ...SHARE, kind: 'prep' }, { api: api() }))
      .toEqual({ error: 'missing_fields', fields: ['quantity', 'unit'] });
    expect(await share(SHARE, { api: api({ eventIds: ['e1', 'e2'] }) })).toEqual({ error: 'no_base_amount' });
    expect(await share({ ...SHARE, percent: 0.001 })).toEqual({ error: 'zero_amount' });
  });

  it('takes no share of an order that was closed with nothing delivered', async () => {
    const nothing = apiOf({
      '/data/products/p1': TOMATO,
      '/data/menuEvents/e1': FEAST,
      '/data/products': [{ ...TOMATO, purchaseOptions: [] }],
      '/data/taxonomyTerms': [],
      '/data/purchaseOrders': [{ ...orderOf(32), status: 'received' }],
      '/data/goodsReceipts': [receiptOf(0)],
    });
    expect(await share(SHARE, { api: nothing })).toEqual({ error: 'no_base_amount' });
  });

  it('a waste entry of kilos may name an event that must exist', async () => {
    const { proposal } = await share({ ...WASTE, eventId: 'e1' });
    expect(proposal.fields.eventId).toBe('e1');
    expect(proposal).not.toHaveProperty('share');
    expect(await share({ ...WASTE, eventId: 'e9' })).toEqual({ error: 'not_found' });
  });

  it('writes the amount and never the percent', async () => {
    const { proposal } = await share();
    const writeApi = writer({ status: 201, body: { _id: 'w1' } });
    expect(await confirm(proposal, { api: api(), writeApi })).toMatchObject({ ok: true });
    expect(writeApi.post).toHaveBeenCalledWith('/waste', {
      itemId: 'p1', kind: 'product', quantity: 12, unit: 'kg', reason: 'spoiled', eventId: 'e1',
    });
  });

  it('is refused when the base changed between the card and the confirm', async () => {
    for (const now of [{ received: 20 }, { received: 0, ordered: 30 }]) {
      const { proposal } = await share();
      const writeApi = writer({ status: 201, body: { _id: 'w1' } });
      expect(await confirm(proposal, { api: api(now), writeApi })).toMatchObject({ error: 'changed_since' });
      expect(writes(writeApi)).toEqual([]);
    }
  });
});

describe('plan 1057: waste of another day', () => {
  const NOW = new Date('2027-03-10T08:00:00Z');
  beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); _resetUsedForTests(); });
  afterEach(() => vi.useRealTimers());

  it('keeps the day the member named and writes it as a time of that day', async () => {
    const { proposal } = await waste({ ...WASTE, wastedOn: '2027-03-09' });
    expect(proposal.fields).toEqual({ ...WASTE, wastedOn: '2027-03-09' });
    const writeApi = writer({ status: 201, body: { _id: 'w1' } });
    expect(await confirm(proposal, { api: wasteApi(), writeApi })).toMatchObject({ ok: true });
    expect(writeApi.post).toHaveBeenCalledWith('/waste', {
      itemId: 'p1', ...WASTE, wastedAt: Date.parse('2027-03-09T10:00:00Z'),
    });
  });

  it('leaves today out, and refuses a day to come, one too old and one that does not exist', async () => {
    expect((await waste({ ...WASTE, wastedOn: '2027-03-10' })).proposal.fields).toEqual(WASTE);
    expect((await waste({ ...WASTE, wastedOn: '2027-02-09' })).proposal).toBeDefined();
    for (const wastedOn of ['2027-03-11', '2027-02-08', '2027-02-30']) {
      expect(await waste({ ...WASTE, wastedOn })).toEqual({ error: 'bad_day' });
    }
    expect(await waste({ ...WASTE, wastedOn: 'אתמול' })).toEqual({ error: 'bad_args', field: 'wastedOn' });
  });

  it('shows the day of a stored entry of another day on the card that cancels it', async () => {
    const entry = {
      _id: 'w1', businessId: 'b', createdBy: 'u1', ...WASTE, itemName: 'עגבניות', updatedAt: 1,
      createdAt: NOW.getTime(), wastedAt: Date.parse('2027-03-09T10:00:00Z'),
    };
    const { proposal } = await propose('D1.void', 'w1', {}, { api: apiOf({ '/data/wasteEntries/w1': entry }) });
    expect(proposal.before).toEqual({ ...WASTE, wastedOn: '2027-03-09' });
  });
});

describe('plan 1059: a card changed before the confirm', () => {
  const api = () => apiOf({ '/data/products/p1': TOMATO, '/data/menuEvents/e1': { _id: 'e1', name: 'חתונה' } });

  it('a percent card with a changed amount sends no share, keeps the event and writes the typed amount', async () => {
    const changed = {
      id: 'proposal-1059', action: 'D1', kind: 'special', type: 'wasteEntries', targetId: 'p1', label: 'עגבניות',
      fields: { kind: 'product', quantity: 10, unit: 'kg', reason: 'spoiled', eventId: 'e1' },
    };
    const writeApi = writer({ status: 201, body: { _id: 'w1' } });
    expect(await confirm(changed, { api: api(), writeApi })).toMatchObject({ ok: true });
    expect(writeApi.post).toHaveBeenCalledWith('/waste', { itemId: 'p1', ...changed.fields });
  });

  it('names the refused field and writes nothing', async () => {
    const { proposal } = await waste();
    const writeApi = writer({ status: 201, body: {} });
    const empty = { ...proposal, fields: { ...proposal.fields, quantity: '' } };
    expect(await confirm(empty, { api: wasteApi(), writeApi })).toMatchObject({ ok: false, field: 'quantity' });
    const bad = { ...proposal, id: 'proposal-bad-1', fields: { ...proposal.fields, reason: 'bored' } };
    expect(await confirm(bad, { api: wasteApi(), writeApi })).toMatchObject({ ok: false, error: 'invalid', field: 'reason' });
    expect(writes(writeApi)).toEqual([]);
  });
});
