'use strict';
/**
 * Plan 1008 / 1011: the propose tools, the turn with a plan and the confirm step, with a scripted model and fake
 * callers.
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const policyFile = require('../operator/policy');
const rows = require('../operator/actions.json');
const { TOOLS } = require('../services/operator-tools');
const { runWriteTool, writeDeclarations } = require('../services/operator-write-tools');
const { runOperatorTurn } = require('../services/operator-turn');
const { buildOperatorBody } = require('../services/operator-prompt');
const { confirmPlan } = require('../services/operator-confirm');
const { createWriteCaller } = require('../services/operator-write-api');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const staff = { userId: 'u2', businessId: 'b', businessRole: 'staff' };
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn() });
const UUID = /^[0-9a-f-]{36}$/;

/** A caller with `get` only: a tool that tried to write would throw. `routes` maps a path to its body or [status, body]. */
function fakeApi(routes = {}) {
  return {
    get: vi.fn(async url => {
      const found = routes[url] ?? (/^\/data\/[A-Za-z]+$/.test(url) ? [] : [404, {}]);
      const [status, body] = Array.isArray(found) && typeof found[0] === 'number' ? found : [200, found];
      return { status, body };
    }),
  };
}

const propose = (name, args, { api = fakeApi(), log = fakeLog(), user = owner, policy, stepsMade = 0 } = {}) =>
  runWriteTool(name, args, { api, log, user, policy, stepsMade });
const create = (type, fields, ctx) => propose('propose_create', { type, fields }, ctx);
const update = (type, id, fields, ctx) => propose('propose_update', { type, id, fields }, ctx);
const offPolicy = id => policyFile.createPolicy(rows.map(r => (r.id === id ? { ...r, mode: 'off' } : r)));

const SUPPLIER = 'ירקות הגליל';
const SUPPLIER_FIELDS = {
  nameHebrew: SUPPLIER, deliveryDays: [3, 0], minOrderMov: 150, leadTimeDays: 2, orderCutoffTime: '14:30',
};
const storedSupplier = {
  _id: 's1', nameHebrew: 'א', deliveryDays: [0, 3], minOrderMov: 100, updatedAt: 5, businessId: 'b',
};
const PRODUCT = {
  nameHebrew: 'קמח', baseUnit: 'kg', sources: [{ supplierId: 's1', price: 5 }], purchaseOptions: [], categories: [],
  yieldFactor: 1, allergens: [], minStockLevel: 0, expiryDaysDefault: 0,
};
const UNITS = { '/data/taxonomyTerms': [{ kind: 'unit', key: 'kg' }] };

let stepSeq = 0;
const step = (kind, type, extra = {}) => ({
  id: 'proposal-' + (++stepSeq), action: 'C1', kind, type, label: 'x', fields: {}, ...extra,
});
const createStep = (fields, type = 'suppliers') => step('create', type, { fields });
const planOf = (...steps) => ({ planId: 'plan-' + (++stepSeq) + '-x', steps });
const fakeWriteApi = () => ({
  post: vi.fn(async () => ({ status: 201, body: { _id: 'new1', updatedAt: 9 } })),
  put: vi.fn(async () => ({ status: 200, body: { updatedAt: 9 } })),
  delete: vi.fn(async () => ({ status: 200, body: {} })),
});
const confirm = (plan, { api = fakeApi(), writeApi = fakeWriteApi(), user = owner, log = fakeLog(), ...rest } = {}) =>
  confirmPlan({ plan, api, writeApi, user, log, ...rest });
const writes = writeApi => [writeApi.post, writeApi.put, writeApi.delete].flatMap(fn => fn.mock.calls);

const reply = parts => ({ kind: 'ok', model: 'm1', data: { candidates: [{ content: { role: 'model', parts } }] } });
const createCall = name => ({
  functionCall: { name: 'propose_create', args: { type: 'suppliers', fields: JSON.stringify({ nameHebrew: name }) } },
});
const turnWith = (...answers) => {
  const ask = vi.fn();
  for (const answer of answers) ask.mockResolvedValueOnce(answer);
  const messages = [{ role: 'user', text: 'תוסיף ספק' }];
  return { ask, turn: runOperatorTurn({ messages, ask, api: fakeApi(), log: fakeLog(), user: owner }) };
};

describe('operator write tools', () => {
  it('declares the four propose tools and no tool that writes', () => {
    const declared = writeDeclarations({ user: owner });
    expect(declared.map(d => d.name)).toEqual(['propose_create', 'propose_update', 'propose_trash', 'propose_restore']);
    expect(declared[2].parameters.properties.type.enum)
      .toEqual(['products', 'recipes', 'dishes', 'suppliers', 'menuEvents', 'clients']);
    const staffTypes = writeDeclarations({ user: staff })[0].parameters.properties.type.enum;
    expect(staffTypes).toContain('products');
    expect(staffTypes).not.toContain('suppliers');
    expect(declared[0].parameters.properties.fields.type).toBe('string');
    expect(TOOLS.map(t => t.name)).toEqual(['find_items', 'get_item', 'count_items']);
  });

  it('a supplier with delivery days becomes a JSON proposal', async () => {
    const api = fakeApi();
    const result = await create('suppliers', JSON.stringify(SUPPLIER_FIELDS), { api });
    expect(result.proposal).toEqual({
      id: expect.stringMatching(UUID),
      action: 'C1',
      kind: 'create',
      type: 'suppliers',
      label: SUPPLIER,
      fields: { ...SUPPLIER_FIELDS, deliveryDays: [0, 3] },
    });
    expect(Object.keys(api)).toEqual(['get']);
    const fromObject = await create('suppliers', SUPPLIER_FIELDS);
    expect({ ...fromObject.proposal, id: '' }).toEqual({ ...result.proposal, id: '' });
  });

  it('asks for what is missing and refuses what is not allowed', async () => {
    expect(await create('clients', { name: 'דנה' })).toEqual({ error: 'missing_fields', fields: ['phone'] });
    const refused = [
      ['suppliers', { nameHebrew: 'א', deliveryDays: [9] }],
      ['suppliers', { nameHebrew: 'א', unlinkedFromProducts: [] }],
      ['suppliers', 'not json'],
      ['suppliers', '["a"]'],
      ['recipes', { nameHebrew: 'א', ingredients: [{ _id: 'i1', referenceId: 'p1', amount: 1, unit: 'kg' }] }],
    ];
    for (const [type, fields] of refused) {
      const api = fakeApi();
      expect(await create(type, fields, { api })).toEqual({ error: 'bad_args' });
      expect(api.get).not.toHaveBeenCalled();
    }
  });

  it('staff are refused money and owner-only types', async () => {
    expect(await create('suppliers', { nameHebrew: 'א' }, { user: staff })).toEqual({ error: 'forbidden' });
    const api = fakeApi({ ...UNITS, '/data/suppliers/s1': storedSupplier });
    expect(await create('products', PRODUCT, { api, user: staff })).toEqual({ error: 'money_forbidden' });
    expect((await create('products', PRODUCT, { api })).proposal.action).toBe('A1');
    const stored = { ...PRODUCT, _id: 'p1', updatedAt: 3, businessId: 'b', sources: [{ supplierId: 's1', price: 4 }] };
    const priced = fakeApi({ '/data/products/p1': stored, '/data/suppliers/s1': storedSupplier });
    const changed = await update('products', 'p1', { sources: [{ supplierId: 's1', price: 6 }] }, { api: priced });
    expect(changed.proposal.action).toBe('A3');
    for (const tool of ['propose_create', 'propose_update', 'propose_trash', 'propose_restore']) {
      const args = { type: 'suppliers', ...(tool !== 'propose_create' && { id: 's1' }),
        ...((tool === 'propose_create' || tool === 'propose_update') && { fields: { nameHebrew: 'א' } }) };
      expect(await propose(tool, args, { user: null })).toEqual({ error: 'forbidden' });
    }
  });

  it('an action that is off is refused with its page', async () => {
    const policy = offPolicy('C1');
    const api = fakeApi();
    expect(await create('suppliers', { nameHebrew: 'א' }, { api, policy }))
      .toEqual({ error: 'action_off', page: '/suppliers/list' });
    expect(api.get).not.toHaveBeenCalled();
    const body = buildOperatorBody({
      messages: [{ role: 'user', text: 'שלום' }], now: new Date(), toolsAllowed: true, user: owner, policy,
    });
    expect(body.system_instruction.parts[0].text).not.toContain(rows.find(r => r.id === 'C1').label);
  });

  it('a key that does not exist is not guessed', async () => {
    const api = fakeApi({ ...UNITS, '/data/suppliers/s1': storedSupplier });
    expect(await create('products', { ...PRODUCT, baseUnit: 'xyz' }, { api }))
      .toEqual({ error: 'unknown_key', field: 'baseUnit', kind: 'unit' });
    expect((await create('products', PRODUCT, { api })).proposal.fields.baseUnit).toBe('kg');
    const event = { _id: 'e1', name: 'חתונה', updatedAt: 1, businessId: 'b' };
    const events = fakeApi({ '/data/menuEvents/e1': event });
    expect(await update('menuEvents', 'e1', { clientId: 'c9' }, { api: events }))
      .toEqual({ error: 'unknown_link', field: 'clientId' });
  });

  it('does not propose a name or a phone another item has', async () => {
    const suppliers = fakeApi({ '/data/suppliers': [{ _id: 's1', nameHebrew: SUPPLIER }] });
    expect(await create('suppliers', { nameHebrew: ' ' + SUPPLIER }, { api: suppliers }))
      .toEqual({ error: 'already_exists', id: 's1' });
    const client = { _id: 'c1', name: 'דנה', phone: '0501111111', businessId: 'b' };
    const clients = fakeApi({
      '/data/clients/c1': client, '/data/clients': [client, { _id: 'c2', name: 'רון', phone: '052-765-4321' }],
    });
    expect(await update('clients', 'c1', { phone: '0527654321' }, { api: clients }))
      .toEqual({ error: 'already_exists', id: 'c2' });
  });

  it('an update compares lists and numbers as values', async () => {
    const api = fakeApi({ '/data/suppliers/s1': storedSupplier });
    const result = await update('suppliers', 's1', { deliveryDays: [3, 0], minOrderMov: 150 }, { api });
    expect(result.proposal).toMatchObject({
      fields: { minOrderMov: 150 }, before: { minOrderMov: 100 }, targetId: 's1', baseUpdatedAt: 5,
    });
    expect(Object.keys(result.proposal.fields)).toEqual(['minOrderMov']);
    expect(await update('suppliers', 's1', { deliveryDays: [3, 0], minOrderMov: 100 }, { api }))
      .toEqual({ error: 'no_change' });
    expect(await update('suppliers', 's9', { minOrderMov: 1 }, { api })).toEqual({ error: 'not_found' });
  });

  it('trash and restore are prepared, not done', async () => {
    const api = fakeApi({
      '/data/suppliers/s1': storedSupplier,
      '/data/suppliers/trash': [storedSupplier],
      '/data/venues/v1': { _id: 'v1', nameHebrew: 'אולם', businessId: 'b' },
    });
    const trash = await propose('propose_trash', { type: 'suppliers', id: 's1' }, { api });
    expect(trash.proposal).toMatchObject({ kind: 'trash', action: 'C3.trash', fields: {}, baseUpdatedAt: 5 });
    const restore = await propose('propose_restore', { type: 'suppliers', id: 's1' }, { api });
    expect(api.get).toHaveBeenCalledWith('/data/suppliers/trash');
    expect(restore.proposal).toMatchObject({ kind: 'restore', action: 'C3.restore', targetId: 's1', fields: {} });
    expect(await propose('propose_restore', { type: 'suppliers', id: 's9' }, { api })).toEqual({ error: 'not_found' });
    expect(await propose('propose_trash', { type: 'venues', id: 'v1' }, { api }))
      .toEqual({ error: 'action_off', page: '/venues/list' });
    expect(Object.keys(api)).toEqual(['get']);
  });

  it('the turn collects up to 20 steps into one plan', async () => {
    const { ask, turn } = turnWith(reply([createCall('א'), createCall('ב'), createCall('ג')]), reply([{ text: 'כן' }]));
    const three = await turn;
    expect(three.plan.planId).toMatch(UUID);
    expect(three.plan.steps.map(s => s.label)).toEqual(['א', 'ב', 'ג']);
    expect(three).not.toHaveProperty('proposal');
    const answers = ask.mock.calls[1][0].contents.at(-1).parts.map(p => p.functionResponse.response);
    expect(answers.map(a => a.step)).toEqual([1, 2, 3]);
    for (const answer of answers) {
      expect(answer.pending).toBe(true);
      expect(answer).not.toHaveProperty('proposal');
      expect(answer.note).toContain('Nothing is saved until the member confirms');
    }

    const one = await turnWith(reply([createCall('א')]), reply([{ text: 'כן' }])).turn;
    expect(one.plan.steps).toHaveLength(1);
    expect(one.proposal).toEqual(one.plan.steps[0]);

    const many = turnWith(reply(Array.from({ length: 21 }, (_, i) => createCall('ספק ' + i))), reply([{ text: 'כן' }]));
    expect((await many.turn).plan.steps).toHaveLength(20);
    const last = many.ask.mock.calls[1][0].contents.at(-1).parts.at(-1).functionResponse.response;
    expect(last).toEqual({ error: 'plan_full' });
  });

  it('the request declares the tools the policy allows', () => {
    const build = user => buildOperatorBody({
      messages: [{ role: 'user', text: 'שלום' }], now: new Date(), toolsAllowed: true, user,
    });
    const body = build(owner);
    expect(body.tools[0].functionDeclarations.map(d => d.name)).toEqual([
      'find_items', 'get_item', 'count_items', 'propose_create', 'propose_update', 'propose_trash', 'propose_restore',
    ]);
    const system = body.system_instruction.parts[0].text;
    expect(system).toContain('nothing is saved until the member confirms');
    expect(system).toContain('הוספת ספק');
    expect(system).toContain('0 = Sunday');
    const forStaff = build(staff).system_instruction.parts[0].text;
    for (const word of ['הוספת ספק', 'עריכת ספק', 'pricePerGuest', 'deposit', 'payments', 'labour', 'extraCosts',
      'expectedTotal']) expect(forStaff).not.toContain(word);
  });

  it('no file the model reaches requires the write caller', () => {
    const files = ['services/operator-tools.js', 'services/operator-write-tools.js', 'services/operator-turn.js',
      'services/operator-prompt.js', 'operator/policy.js', 'operator/registry.js'];
    for (const file of files) {
      expect(fs.readFileSync(path.join(__dirname, '..', file), 'utf8')).not.toContain('operator-write-api');
    }
    const caller = createWriteCaller({ baseUrl: 'http://127.0.0.1:1', authorization: 'Bearer x', requestId: 'r' });
    expect(Object.keys(caller)).toEqual(['post', 'put', 'delete']);
  });

  it('the write caller refuses permanent and bulk deletes', async () => {
    const seen = [];
    const server = http.createServer((req, res) => {
      seen.push(req.method + ' ' + req.url);
      res.end('{}');
    });
    await new Promise(resolve => server.listen(0, resolve));
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    const caller = createWriteCaller({ baseUrl, authorization: 'Bearer x', requestId: 'r' });
    const refused = ['/data/suppliers/s1?permanent=true', '/data/suppliers/bulk', '/data/suppliers/trash',
      '/data/suppliers/s1/restore', '/data/suppliers/Bulk', '/data/suppliers/..', '/data/suppliers/%2E%2E'];
    for (const url of refused) expect(await caller.delete(url)).toEqual({ status: 0, body: null });
    expect(seen).toEqual([]);
    expect((await caller.delete('/data/suppliers/s1')).status).toBe(200);
    expect(seen).toEqual(['DELETE /api/v1/data/suppliers/s1']);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });

  it("confirm keeps the member's values over the defaults", async () => {
    const writeApi = fakeWriteApi();
    const given = { nameHebrew: 'א', minOrderMov: 150, leadTimeDays: 2, deliveryDays: [1] };
    expect((await confirm(planOf(createStep(given)), { writeApi })).ok).toBe(true);
    expect((await confirm(planOf(createStep({ nameHebrew: 'ב' })), { writeApi })).ok).toBe(true);
    expect(writeApi.post.mock.calls).toEqual([
      ['/data/suppliers', given],
      ['/data/suppliers', { nameHebrew: 'ב', deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 }],
    ]);
  });

  it('a plan runs in order and stops at the first failure', async () => {
    const writeApi = fakeWriteApi();
    writeApi.post
      .mockResolvedValueOnce({ status: 201, body: { _id: 'n1' } })
      .mockResolvedValueOnce({ status: 409, body: { error: 'PHONE_TAKEN' } });
    const steps = ['א', 'ב', 'ג'].map(name => createStep({ nameHebrew: name }));
    const onStep = vi.fn();
    const result = await confirm(planOf(...steps), { writeApi, onStep });
    expect(result).toEqual({
      ok: false,
      error: 'already_exists',
      failedStep: 1,
      done: [{ id: steps[0].id, action: 'C1', kind: 'create', type: 'suppliers', targetId: 'n1', label: 'א' }],
    });
    expect(writeApi.post).toHaveBeenCalledTimes(2);
    expect(onStep.mock.calls.map(([call]) => [call.index, call.ok])).toEqual([[0, true], [1, false]]);
  });

  it('a proposal id works once', async () => {
    const writeApi = fakeWriteApi();
    const plan = planOf(createStep({ nameHebrew: 'א' }));
    expect((await confirm(plan, { writeApi })).ok).toBe(true);
    expect(await confirm(plan, { writeApi })).toEqual({ ok: false, error: 'already_used', failedStep: 0, done: [] });
    expect(writeApi.post).toHaveBeenCalledTimes(1);
    const twice = createStep({ nameHebrew: 'ב' });
    expect(await confirm(planOf(twice, twice), { writeApi })).toEqual({ ok: false, error: 'invalid' });
    const many = Array.from({ length: 21 }, (_, i) => createStep({ nameHebrew: 'ג' + i }));
    expect(await confirm(planOf(...many), { writeApi })).toEqual({ ok: false, error: 'invalid' });
    expect(writeApi.post).toHaveBeenCalledTimes(1);
  });

  it('trash is the plain delete and restore is the restore route', async () => {
    const api = fakeApi({ '/data/suppliers/s1': storedSupplier, '/data/suppliers/trash': [storedSupplier] });
    const move = (kind, extra) => step(kind, 'suppliers', { targetId: 's1', ...extra });
    const trash = fakeWriteApi();
    expect((await confirm(planOf(move('trash', { baseUpdatedAt: 5 })), { api, writeApi: trash })).ok).toBe(true);
    expect(writes(trash)).toEqual([['/data/suppliers/s1']]);
    expect(trash.delete).toHaveBeenCalledTimes(1);
    const restore = fakeWriteApi();
    expect((await confirm(planOf(move('restore')), { api, writeApi: restore })).ok).toBe(true);
    expect(restore.put.mock.calls).toEqual([['/data/suppliers/s1/restore', {}]]);
    expect(writes(restore)).toHaveLength(1);
    const stale = fakeWriteApi();
    const change = move('update', { fields: { minOrderMov: 1 }, baseUpdatedAt: 4 });
    expect(await confirm(planOf(change), { api, writeApi: stale })).toMatchObject({ error: 'changed_since' });
    expect(writes(stale)).toEqual([]);
  });

  it('refuses at confirm what the tool would refuse', async () => {
    const writeApi = fakeWriteApi();
    const error = async (one, ctx) => (await confirm(planOf(one), { writeApi, ...ctx })).error;
    expect(await error(createStep({ nameHebrew: 'א' }), { user: staff })).toBe('forbidden');
    expect(await error(createStep(PRODUCT, 'products'), { user: staff })).toBe('money_forbidden');
    expect(await error(step('special', 'suppliers'))).toBe('invalid');
    expect(await error(createStep({ nameHebrew: 'א' }), { policy: offPolicy('C1') })).toBe('action_off');
    expect(writes(writeApi)).toEqual([]);
  });

  it('logs ids and types only', async () => {
    const log = fakeLog();
    const phone = '0509876543';
    const stored = { _id: 's1', nameHebrew: SUPPLIER, phone: '0501112223', updatedAt: 5, businessId: 'b' };
    const api = fakeApi({ '/data/suppliers/s1': stored, '/data/suppliers/trash': [stored] });
    const proposals = [
      await create('suppliers', { nameHebrew: 'משק הדרום', phone, minOrderMov: 98765 }, { log }),
      await update('suppliers', 's1', { phone }, { log, api }),
      await propose('propose_trash', { type: 'suppliers', id: 's1' }, { log, api }),
      await propose('propose_restore', { type: 'suppliers', id: 's1' }, { log, api }),
    ].map(result => result.proposal);
    expect((await confirm(planOf(proposals[0]), { log })).ok).toBe(true);
    const logged = [...log.info.mock.calls, ...log.warn.mock.calls].map(([fields]) => fields);
    expect(logged).toHaveLength(5);
    const allowed = ['event', 'tool', 'action', 'kind', 'type', 'id', 'status', 'count', 'error', 'ms'];
    for (const fields of logged) {
      expect(Object.keys(fields).filter(key => !allowed.includes(key))).toEqual([]);
      const text = JSON.stringify(fields);
      for (const secret of [SUPPLIER, 'משק הדרום', phone, stored.phone, '98765']) expect(text).not.toContain(secret);
    }
  });
});
