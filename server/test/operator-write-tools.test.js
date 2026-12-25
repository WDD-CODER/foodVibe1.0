'use strict';
/** Plan 1008: the propose tools, the turn with a proposal and the confirm step, with a scripted model and fake callers. */
const fs = require('node:fs');
const path = require('node:path');
const {
  OPERATOR_WRITE_TYPES, OPERATOR_CREATE_FIELDS, OPERATOR_UPDATE_FIELDS,
} = require('../generated/schemas/ai-operator.schema');
const { TOOLS } = require('../services/operator-tools');
const { runWriteTool, writeDeclarations } = require('../services/operator-write-tools');
const { runOperatorTurn } = require('../services/operator-turn');
const { buildOperatorBody } = require('../services/operator-prompt');
const { confirmProposal } = require('../services/operator-confirm');
const { createWriteCaller } = require('../services/operator-write-api');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn() });
/** A caller with `get` only: a tool that tried to write would throw. */
const fakeApi = (body, status = 200) => ({ get: vi.fn(async () => ({ status, body })) });
const propose = (name, args, { api = fakeApi([]), log = fakeLog(), user = owner } = {}) =>
  runWriteTool(name, args, { api, log, user, proposalMade: false });
const create = (type, fields, ctx) => propose('propose_create_item', { type, fields }, ctx);
const update = (type, id, fields, ctx) => propose('propose_update_item', { type, id, fields }, ctx);

const SUPPLIER = 'ירקות הגליל';
const storedSupplier = {
  _id: 's1', nameHebrew: SUPPLIER, phone: '050', updatedAt: 5, businessId: 'b', createdBy: 'u',
};
const supplierProposal = {
  action: 'create', type: 'suppliers', label: SUPPLIER, fields: { nameHebrew: SUPPLIER, phone: '0501234567' },
};

const reply = parts => ({ kind: 'ok', model: 'm1', data: { candidates: [{ content: { role: 'model', parts } }] } });
const createCall = name => ({ functionCall: { name: 'propose_create_item', args: { type: 'suppliers', fields: { nameHebrew: name } } } });
const turnWith = (...answers) => {
  const ask = vi.fn();
  for (const answer of answers) ask.mockResolvedValueOnce(answer);
  const messages = [{ role: 'user', text: 'תוסיף ספק' }];
  return { ask, turn: runOperatorTurn({ messages, ask, api: fakeApi([]), log: fakeLog(), user: owner }) };
};

describe('operator write tools', () => {
  it('declares two propose tools and no tool that writes', () => {
    const declared = writeDeclarations();
    expect(declared.map(d => d.name)).toEqual(['propose_create_item', 'propose_update_item']);
    for (const d of declared) expect(d.parameters.properties.type.enum).toEqual(['suppliers', 'clients']);
    expect(TOOLS.map(t => t.name)).toEqual(['find_items', 'get_item', 'count_items']);
  });

  it('knows the two write types', () => {
    expect(OPERATOR_WRITE_TYPES).toEqual(['suppliers', 'clients']);
    const suppliers = OPERATOR_CREATE_FIELDS.suppliers;
    expect(suppliers.safeParse({ nameHebrew: 'א' }).success).toBe(true);
    expect(suppliers.safeParse({}).success).toBe(false);
    expect(suppliers.safeParse({ nameHebrew: 'א', deliveryDays: [] }).success).toBe(false);
    expect(OPERATOR_CREATE_FIELDS.clients.safeParse({ name: 'דנה' }).success).toBe(false);
    expect(OPERATOR_UPDATE_FIELDS.suppliers.safeParse({}).success).toBe(false);
    expect(OPERATOR_UPDATE_FIELDS.suppliers.safeParse({ email: 'a@b.co' }).success).toBe(true);
  });

  it('a create proposal holds the checked fields and writes nothing', async () => {
    const api = fakeApi([]);
    const result = await create('suppliers', { nameHebrew: ' ' + SUPPLIER + ' ', phone: '0501234567' }, { api });
    expect(result).toEqual({ proposal: supplierProposal });
    expect(Object.keys(api)).toEqual(['get']);
  });

  it('drops empty values and refuses what is not allowed', async () => {
    const ok = await create('suppliers', { nameHebrew: 'א', phone: '', email: null });
    expect(ok.proposal.fields).toEqual({ nameHebrew: 'א' });
    const refused = [
      ['suppliers', { nameHebrew: 'א', deliveryDays: [1] }],
      ['suppliers', { nameHebrew: 'א', price: '5' }],
      ['suppliers', { nameHebrew: 'א', createdBy: 'u' }],
      ['products', { nameHebrew: 'א' }],
      ['clients', { name: 'דנה' }],
      ['clients', { name: 'דנה', phone: 'abc' }],
      ['suppliers', { nameHebrew: 'א', email: 'x' }],
      ['suppliers', { nameHebrew: 'א'.repeat(501) }],
    ];
    for (const [type, fields] of refused) {
      const api = fakeApi([]);
      expect(await create(type, fields, { api })).toEqual({ error: 'bad_args' });
      expect(api.get).not.toHaveBeenCalled();
    }
  });

  it('does not propose a name that exists', async () => {
    const suppliers = fakeApi([{ _id: 's1', nameHebrew: SUPPLIER }]);
    expect(await create('suppliers', { nameHebrew: ' ' + SUPPLIER }, { api: suppliers }))
      .toEqual({ error: 'already_exists', id: 's1' });
    const clients = fakeApi([{ _id: 'c1', name: 'דנה', phone: '050-123-4567' }]);
    expect(await create('clients', { name: 'אחר', phone: '0501234567' }, { api: clients }))
      .toEqual({ error: 'already_exists', id: 'c1' });
  });

  it('an update shows the old value', async () => {
    expect(await update('suppliers', 's1', { phone: '0501234567' }, { api: fakeApi(storedSupplier) })).toEqual({
      proposal: {
        action: 'update', type: 'suppliers', id: 's1', label: SUPPLIER,
        fields: { phone: '0501234567' }, before: { phone: '050' }, baseUpdatedAt: 5,
      },
    });
    expect(await update('suppliers', 's1', { phone: '050' }, { api: fakeApi(storedSupplier) }))
      .toEqual({ error: 'no_change' });
  });

  it('does not propose a rename or a phone another item has', async () => {
    const listWith = (item, other) => ({
      get: async url => ({ status: 200, body: url.endsWith('/' + item._id) ? item : [item, other] }),
    });
    const suppliers = listWith(storedSupplier, { _id: 's2', nameHebrew: 'משק' });
    expect(await update('suppliers', 's1', { nameHebrew: 'משק' }, { api: suppliers }))
      .toEqual({ error: 'already_exists', id: 's2' });
    const client = { _id: 'c1', name: 'דנה', phone: '0501111111', businessId: 'b' };
    const clients = listWith(client, { _id: 'c2', name: 'רון', phone: '052-765-4321' });
    expect(await update('clients', 'c1', { phone: '0527654321' }, { api: clients }))
      .toEqual({ error: 'already_exists', id: 'c2' });
  });

  it('staff are refused before any card', async () => {
    const staff = { userId: 'u2', businessId: 'b', businessRole: 'staff' };
    for (const user of [staff, null]) {
      const api = fakeApi(storedSupplier);
      expect(await create('suppliers', { nameHebrew: 'א' }, { api, user })).toEqual({ error: 'forbidden' });
      expect(await update('suppliers', 's1', { phone: '1' }, { api, user })).toEqual({ error: 'forbidden' });
      expect(api.get).not.toHaveBeenCalled();
    }
  });

  it('turns API refusals into tool errors', async () => {
    expect(await update('suppliers', 's1', { phone: '1' }, { api: fakeApi({ error: 'x' }, 404) }))
      .toEqual({ error: 'not_found' });
    expect(await create('clients', { name: 'דנה', phone: '0501234567' }, { api: fakeApi({ error: 'MODULE_OFF' }, 403) }))
      .toEqual({ error: 'module_off' });
  });

  it('the turn returns the proposal and tells the model nothing is saved', async () => {
    const { ask, turn } = turnWith(reply([createCall(SUPPLIER)]), reply([{ text: 'הכנתי כרטיס' }]));
    expect(await turn).toEqual({
      ok: true,
      reply: 'הכנתי כרטיס',
      proposal: { action: 'create', type: 'suppliers', label: SUPPLIER, fields: { nameHebrew: SUPPLIER } },
      steps: [{ tool: 'propose_create_item', ok: true, count: 1 }],
      model: 'm1',
    });
    const [{ functionResponse }] = ask.mock.calls[1][0].contents.at(-1).parts;
    expect(functionResponse.response.pending).toBe(true);
    expect(functionResponse.response).not.toHaveProperty('proposal');
    expect(functionResponse.response.note).toContain('Nothing is saved until the member confirms');
  });

  it('only one proposal per turn', async () => {
    const { ask, turn } = turnWith(reply([createCall('א'), createCall('ב')]), reply([{ text: 'כן' }]));
    expect((await turn).proposal.label).toBe('א');
    const [first, second] = ask.mock.calls[1][0].contents.at(-1).parts.map(p => p.functionResponse.response);
    expect(first.pending).toBe(true);
    expect(second).toEqual({ error: 'one_change_at_a_time' });
  });

  it('the request declares the propose tools and the prompt says nothing is saved until confirm', () => {
    const body = buildOperatorBody({ messages: [{ role: 'user', text: 'שלום' }], now: new Date(), toolsAllowed: true });
    expect(body.tools[0].functionDeclarations.map(d => d.name))
      .toEqual(['find_items', 'get_item', 'count_items', 'propose_create_item', 'propose_update_item']);
    const system = body.system_instruction.parts[0].text;
    expect(system).toContain('nothing is saved until the member confirms');
    expect(system).not.toContain('cannot create or change anything yet');
  });

  it('no file the model reaches requires the write caller', () => {
    for (const file of ['operator-tools.js', 'operator-write-tools.js', 'operator-turn.js', 'operator-prompt.js']) {
      expect(fs.readFileSync(path.join(__dirname, '../services', file), 'utf8')).not.toContain('operator-write-api');
    }
    const caller = createWriteCaller({ baseUrl: 'http://127.0.0.1:1', authorization: 'Bearer x', requestId: 'r' });
    expect(Object.keys(caller)).toEqual(['post', 'put']);
  });

  it('logs ids and types only', async () => {
    const log = fakeLog();
    await create('suppliers', supplierProposal.fields, { log });
    await update('suppliers', 's1', { phone: '0501234567' }, { log, api: fakeApi(storedSupplier) });
    const writeApi = { post: vi.fn(async () => ({ status: 201, body: { _id: 'new1' } })), put: vi.fn() };
    const confirmed = await confirmProposal({ proposal: supplierProposal, api: fakeApi([]), writeApi, user: owner, log });
    expect(confirmed).toEqual({ ok: true, action: 'create', type: 'suppliers', id: 'new1', label: SUPPLIER });
    const logged = [...log.info.mock.calls, ...log.warn.mock.calls].map(([fields]) => fields);
    expect(logged).toHaveLength(3);
    const allowed = ['event', 'tool', 'action', 'type', 'id', 'status', 'count', 'error', 'ms'];
    for (const fields of logged) {
      expect(Object.keys(fields).filter(key => !allowed.includes(key))).toEqual([]);
      expect(JSON.stringify(fields)).not.toContain(SUPPLIER);
      expect(JSON.stringify(fields)).not.toContain('0501234567');
    }
  });
});
