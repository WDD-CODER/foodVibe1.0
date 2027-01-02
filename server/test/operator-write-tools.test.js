'use strict';
/**
 * Plans 1008 and 1011: the propose tools, the turn with a plan and the confirm step, with a scripted model and fake
 * callers.
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const ACTIONS = require('../operator/actions.json');
const { createPolicy } = require('../operator/policy');
const { MONEY_FIELDS } = require('../generated/schemas/money-fields');
const { operatorPlanSchema } = require('../generated/schemas/ai-operator.schema');
const { TOOLS } = require('../services/operator-tools');
const { runWriteTool, writeDeclarations } = require('../services/operator-write-tools');
const { runOperatorTurn } = require('../services/operator-turn');
const { parseResponse } = require('../services/ai/adapters/gemini');
const { buildOperatorBody } = require('../services/operator-prompt');
const { confirmPlan, _resetUsedForTests } = require('../services/operator-confirm');
const { createWriteCaller } = require('../services/operator-write-api');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const staff = { userId: 'u2', businessId: 'b', businessRole: 'staff' };
const UUID = /^[0-9a-f-]{36}$/;
const policyWith = changes => createPolicy(ACTIONS.map(row => ({ ...row, ...changes[row.id] })));

const fakeLog = () => ({ info: vi.fn(), warn: vi.fn() });
/** A caller with `get` only: a tool that tried to write would throw. */
const fakeApi = (body, status = 200) => ({ get: vi.fn(async () => ({ status, body })) });
/** Answers by path; a path that is not named is a 404. */
const apiOf = answers => ({
  get: vi.fn(async url => (answers[url] === undefined ? { status: 404, body: { error: 'x' } } : { status: 200, body: answers[url] })),
});
const propose = (name, args, { api = fakeApi([]), log = fakeLog(), user = owner, ...rest } = {}) =>
  runWriteTool(name, args, { api, log, user, ...rest });
const create = (type, fields, ctx) => propose('propose_create', { type, fields: JSON.stringify(fields) }, ctx);
const update = (type, id, fields, ctx) => propose('propose_update', { type, id, fields: JSON.stringify(fields) }, ctx);

const SUPPLIER = 'ירקות הגליל';
const storedSupplier = {
  _id: 's1', nameHebrew: SUPPLIER, phone: '050', deliveryDays: [0, 3], minOrderMov: 100, updatedAt: 5, businessId: 'b', createdBy: 'u',
};
const suppliersApi = (item = storedSupplier) => apiOf({ '/data/suppliers': [item], '/data/suppliers/s1': item });

const TERMS = [
  { _id: 't1', kind: 'unit', key: 'kg' }, { _id: 't2', kind: 'eventType', key: 'wedding' }, { _id: 't3', kind: 'menuType', key: 'buffet' },
];
const product = (extra = {}) => ({
  nameHebrew: 'מלח', baseUnit: 'kg', sources: [], purchaseOptions: [], categories: [], yieldFactor: 1, allergens: [],
  minStockLevel: 0, expiryDaysDefault: 30, ...extra,
});
const PRICED = { sources: [{ supplierId: 's1', price: 5 }] };
const storedProduct = { _id: 'p1', ...product(PRICED), updatedAt: 7, businessId: 'b', createdBy: 'u1' };
const productsApi = () => apiOf({
  '/data/products': [storedProduct], '/data/products/p1': storedProduct, '/data/taxonomyTerms': TERMS,
  '/data/suppliers/s1': storedSupplier,
});
const newProductApi = () => apiOf({ '/data/products': [], '/data/taxonomyTerms': TERMS, '/data/suppliers/s1': storedSupplier });

const reply = parts => ({ kind: 'ok', model: 'm1', answer: parseResponse({ candidates: [{ content: { parts } }] }) });
const createCall = name => ({
  functionCall: { name: 'propose_create', args: { type: 'suppliers', fields: JSON.stringify({ nameHebrew: name }) } },
});
const turnWith = (...answers) => {
  const ask = vi.fn();
  // Plan 1013: a propose tool is offered only after its skill is loaded.
  const load = reply([{ functionCall: { name: 'load_skill', args: { id: 'suppliers' } } }]);
  for (const answer of [load, ...answers]) ask.mockResolvedValueOnce(answer);
  const messages = [{ role: 'user', text: 'תוסיף ספק' }];
  return { ask, turn: runOperatorTurn({ messages, ask, api: fakeApi([]), log: fakeLog(), user: owner }) };
};
const heard = (ask, call) => ask.mock.calls[call][0].messages.at(-1).parts.map(p => p.result);

let seq = 0;
const step = (kind, type, extra = {}) => ({
  id: `proposal-${++seq}`, action: 'X', kind, type, label: 'א', fields: {}, ...extra,
});
const supplierStep = (fields = { nameHebrew: 'ספק ' + seq }) => step('create', 'suppliers', { fields });
const writer = () => ({
  post: vi.fn(async (_url, body) => ({ status: 201, body: { ...body, _id: 'new1', updatedAt: 9 } })),
  put: vi.fn(async (_url, body) => ({ status: 200, body: { ...body, updatedAt: 9 } })),
  delete: vi.fn(async () => ({ status: 200, body: { ok: true } })),
});
const planOf = (...steps) => ({ planId: 'plan-0001', steps });
const confirm = (plan, { api = fakeApi([]), writeApi = writer(), user = owner, log = fakeLog(), ...rest } = {}) =>
  confirmPlan({ plan, api, writeApi, user, log, ...rest });
const writes = writeApi => [writeApi.post, writeApi.put, writeApi.delete].flatMap(fn => fn.mock.calls);

beforeEach(() => _resetUsedForTests());

const call = (name, args) => ({ functionCall: { name, args } });
const trashItems = count => Object.fromEntries(Array.from({ length: count }, (_, i) => [
  '/data/suppliers/s' + i, { ...storedSupplier, _id: 's' + i },
]));
/** A whole turn of one skill: the model loads it, makes `calls` in one answer, then answers in words. */
const skillTurn = async (skill, calls, { api, user = owner }) => {
  const ask = vi.fn()
    .mockResolvedValueOnce(reply([call('load_skill', { id: skill })]))
    .mockResolvedValueOnce(reply(calls))
    .mockResolvedValueOnce(reply([{ text: 'בסדר' }]));
  const messages = [{ role: 'user', text: 'בבקשה' }];
  const turn = await runOperatorTurn({ messages, ask, api, log: fakeLog(), user });
  return { turn, heard: heard(ask, 2) };
};

describe('plan 1024', () => {
  const trashes = count => Array.from({ length: count }, (_, i) => call('propose_trash', { type: 'suppliers', id: 's' + i }));

  it('many trash steps are refused as a bulk delete', async () => {
    const api = apiOf(trashItems(5));
    const three = await skillTurn('suppliers', trashes(3), { api });
    expect(three.turn.plan.steps).toHaveLength(3);
    const five = await skillTurn('suppliers', trashes(5), { api });
    expect(five.turn.plan).toBeUndefined();
    expect(five.turn.proposal).toBeUndefined();
    expect(five.heard[3]).toEqual({ error: 'action_off', action: 'X3', page: '/trash' });
    expect(five.heard[4]).toEqual({ error: 'action_off', action: 'X3', page: '/trash' });
  });

  it('the same step proposed twice is one step', async () => {
    const [once] = trashes(1);
    const { turn } = await skillTurn('suppliers', [once, once], { api: apiOf(trashItems(1)) });
    expect(turn.plan.steps).toHaveLength(1);
  });
});

describe('plan 1025', () => {
  const NEW_UNIT = { kind: 'unit', key: 'בקבוקון', gramRate: 330 };
  const NEW_CATEGORY = { kind: 'ingredientCategory', key: 'יבשים' };
  const NEW_PRODUCT = { nameHebrew: 'ניסיון 123', baseUnit: 'בקבוקון', categories: ['יבשים'] };
  const UNKNOWN_UNIT = { error: 'unknown_key', field: 'baseUnit', kind: 'unit' };
  const creating = (type, fields) => call('propose_create', { type, fields: JSON.stringify(fields) });

  it('a missing unit is a step before the product', async () => {
    const calls = [
      creating('taxonomyTerms', NEW_UNIT), creating('taxonomyTerms', NEW_CATEGORY), creating('products', NEW_PRODUCT),
    ];
    const { turn } = await skillTurn('products', calls, { api: newProductApi() });
    expect(turn.plan.steps.map(one => [one.action, one.type])).toEqual([
      ['J1', 'taxonomyTerms'], ['J1', 'taxonomyTerms'], ['A1', 'products'],
    ]);
    expect(turn.plan.steps.map(one => one.fields)).toEqual([NEW_UNIT, NEW_CATEGORY, NEW_PRODUCT]);

    const asStaff = await skillTurn('products', calls, { api: newProductApi(), user: staff });
    expect(asStaff.heard.slice(0, 2)).toEqual([{ error: 'forbidden' }, { error: 'forbidden' }]);
    expect(asStaff.heard[2]).toMatchObject({ error: 'unknown_key' });
    expect(asStaff.turn.plan).toBeUndefined();
  });

  it('a product before its missing unit is refused', async () => {
    const calls = [creating('products', { nameHebrew: 'ניסיון', baseUnit: 'בקבוקון' }), creating('taxonomyTerms', NEW_UNIT)];
    const { turn, heard } = await skillTurn('products', calls, { api: newProductApi() });
    expect(heard[0]).toEqual(UNKNOWN_UNIT);
    expect(turn.plan.steps.map(one => one.type)).toEqual(['taxonomyTerms']);
  });

  it('a term of one turn is not known to the next', async () => {
    const api = newProductApi();
    await skillTurn('products', [creating('taxonomyTerms', NEW_UNIT)], { api });
    const product = creating('products', { nameHebrew: 'ניסיון', baseUnit: 'בקבוקון' });
    const { heard } = await skillTurn('products', [product], { api });
    expect(heard[0]).toEqual(UNKNOWN_UNIT);
  });

  it('a new unit asks its gram rate', async () => {
    const { turn, heard } = await skillTurn('products', [
      creating('taxonomyTerms', { kind: 'unit', key: 'בקבוקון' }),
      creating('products', { nameHebrew: 'ניסיון', baseUnit: 'בקבוקון' }),
    ], { api: newProductApi() });
    expect(heard).toEqual([{ error: 'missing_fields', fields: ['gramRate'] }, UNKNOWN_UNIT]);
    expect(turn.plan).toBeUndefined();
  });

  it('a product update may use a term of an earlier step', async () => {
    const calls = [
      creating('taxonomyTerms', NEW_CATEGORY),
      call('propose_update', { type: 'products', id: 'p1', fields: JSON.stringify({ categories: ['יבשים'] }) }),
    ];
    const { turn } = await skillTurn('products', calls, { api: productsApi() });
    expect(turn.plan.steps.map(one => one.kind)).toEqual(['create', 'update']);
  });
});

describe('operator write tools', () => {
  it('declares the four propose tools and no tool that writes', () => {
    const declared = writeDeclarations({ user: owner });
    expect(declared.map(d => d.name)).toEqual(['propose_create', 'propose_update', 'propose_trash', 'propose_restore']);
    const typesOf = (name, user) => writeDeclarations({ user }).find(d => d.name === name).parameters.properties.type.enum;
    expect(typesOf('propose_trash', owner)).toEqual(['products', 'recipes', 'dishes', 'suppliers', 'menuEvents', 'clients']);
    expect(typesOf('propose_create', staff)).toContain('products');
    expect(typesOf('propose_create', staff)).not.toContain('suppliers');
    expect(declared[0].parameters.properties.fields.type).toBe('string');
    for (const d of declared) expect(d.description).toContain('it saves nothing');
    expect(TOOLS.map(t => t.name).filter(name => name.startsWith('propose_'))).toEqual([]);
  });

  it('a supplier with delivery days becomes a JSON proposal', async () => {
    const fields = '{"nameHebrew":"ירקות הגליל","deliveryDays":[3,0],"minOrderMov":150,"leadTimeDays":2,"orderCutoffTime":"14:30"}';
    const expected = {
      kind: 'create', action: 'C1', type: 'suppliers', label: SUPPLIER, id: expect.stringMatching(UUID),
      fields: { nameHebrew: SUPPLIER, deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2, orderCutoffTime: '14:30' },
    };
    const api = fakeApi([]);
    expect(await propose('propose_create', { type: 'suppliers', fields }, { api })).toEqual({ proposal: expected });
    expect(Object.keys(api)).toEqual(['get']);
    expect(await propose('propose_create', { type: 'suppliers', fields: JSON.parse(fields) })).toEqual({ proposal: expected });
  });

  it('asks for what is missing and refuses what is not allowed', async () => {
    expect(await create('clients', { name: 'דנה' })).toEqual({ error: 'missing_fields', fields: ['phone'] });
    const recipe = {
      nameHebrew: 'רוטב', ingredients: [{ _id: 'i1', referenceId: 'p1', amount: 1, unit: 'kg' }], steps: [], yieldAmount: 1,
      yieldUnit: 'kg', defaultStation: '', isApproved: false,
    };
    const refused = [
      ['suppliers', { nameHebrew: 'א', deliveryDays: [9] }],
      ['suppliers', { nameHebrew: 'א', unlinkedFromProducts: [] }],
      ['suppliers', { nameHebrew: 'א', price: '5' }],
      ['suppliers', { nameHebrew: 'א', createdBy: 'u' }],
      ['suppliers', { nameHebrew: 'א', email: 'x' }],
      ['suppliers', { nameHebrew: 'א'.repeat(501) }],
      ['suppliers', ['א']],
      ['clients', { name: 'דנה', phone: 'abc' }],
      ['bookings', { name: 'דנה' }],
      ['recipes', recipe],
    ];
    for (const [type, fields] of refused) {
      const api = fakeApi([]);
      expect(await create(type, fields, { api })).toEqual({ error: 'bad_args' });
      expect(api.get).not.toHaveBeenCalled();
    }
    for (const fields of ['not json', '[1]', '"x"', 'null', [1]]) {
      const api = fakeApi([]);
      expect(await propose('propose_create', { type: 'suppliers', fields }, { api })).toEqual({ error: 'bad_args' });
      expect(api.get).not.toHaveBeenCalled();
    }
    const named = { ...recipe, ingredients: [{ ...recipe.ingredients[0], nameSnapshot: 'מלח' }] };
    expect((await create('recipes', named, { api: newProductApi() })).proposal.action).toBe('B1.recipes');
    const ok = await create('suppliers', { nameHebrew: ' א ', phone: '', email: null });
    expect(ok.proposal.fields).toEqual({ nameHebrew: 'א' });
  });

  it('does not propose a name or a phone that exists', async () => {
    const suppliers = fakeApi([{ _id: 's1', nameHebrew: SUPPLIER }]);
    expect(await create('suppliers', { nameHebrew: ' ' + SUPPLIER }, { api: suppliers }))
      .toEqual({ error: 'already_exists', id: 's1' });
    const clients = fakeApi([{ _id: 'c1', name: 'דנה', phone: '050-123-4567' }]);
    expect(await create('clients', { name: 'אחר', phone: '0501234567' }, { api: clients }))
      .toEqual({ error: 'already_exists', id: 'c1' });
    expect(await create('products', product({ nameHebrew: 'מלח ' }), { api: productsApi() }))
      .toEqual({ error: 'already_exists', id: 'p1' });
  });

  it('does not propose a rename or a phone another item has', async () => {
    const listWith = (type, item, other) => apiOf({ [`/data/${type}/${item._id}`]: item, [`/data/${type}`]: [item, other] });
    const suppliers = listWith('suppliers', storedSupplier, { _id: 's2', nameHebrew: 'משק' });
    expect(await update('suppliers', 's1', { nameHebrew: 'משק' }, { api: suppliers }))
      .toEqual({ error: 'already_exists', id: 's2' });
    const client = { _id: 'c1', name: 'דנה', phone: '0501111111', businessId: 'b' };
    const clients = listWith('clients', client, { _id: 'c2', name: 'רון', phone: '052-765-4321' });
    expect(await update('clients', 'c1', { phone: '0527654321' }, { api: clients }))
      .toEqual({ error: 'already_exists', id: 'c2' });
  });

  it('staff are refused money and owner-only types', async () => {
    const api = fakeApi([]);
    expect(await create('suppliers', { nameHebrew: 'א' }, { api, user: staff })).toEqual({ error: 'forbidden' });
    expect(await update('suppliers', 's1', { phone: '1' }, { api, user: staff })).toEqual({ error: 'forbidden' });
    expect(await create('products', product(PRICED), { api, user: staff })).toEqual({ error: 'money_forbidden' });
    expect(await create('products', PRICED, { api, user: staff })).toEqual({ error: 'money_forbidden' });
    expect(api.get).not.toHaveBeenCalled();
    expect((await create('products', product(PRICED), { api: newProductApi() })).proposal.action).toBe('A1');
    const newPrice = { sources: [{ supplierId: 's1', price: 6 }] };
    expect((await update('products', 'p1', newPrice, { api: productsApi() })).proposal.action).toBe('A3');
    expect((await update('products', 'p1', { minStockLevel: 3 }, { api: productsApi() })).proposal.action).toBe('A2');
    // Staff may change only what they made themselves.
    expect(await update('products', 'p1', { minStockLevel: 3 }, { api: productsApi(), user: staff })).toEqual({ error: 'forbidden' });
    for (const name of ['propose_create', 'propose_update', 'propose_trash', 'propose_restore']) {
      const args = { type: 'suppliers', ...(name !== 'propose_create' && { id: 's1' }), ...(/create|update/.test(name) && { fields: '{"phone":"1"}' }) };
      expect(await propose(name, args, { api, user: null })).toEqual({ error: 'forbidden' });
    }
    expect(api.get).not.toHaveBeenCalled();
  });

  it('an action that is off is refused with its page', async () => {
    const policy = policyWith({ C1: { mode: 'off' } });
    const api = fakeApi([]);
    expect(await create('suppliers', { nameHebrew: 'א' }, { api, policy })).toEqual({ error: 'action_off', page: '/suppliers/list' });
    expect(api.get).not.toHaveBeenCalled();
    const systemOf = extra => buildOperatorBody({
      messages: [{ role: 'user', text: 'שלום' }], now: new Date(), toolsAllowed: true, user: owner, ...extra,
    }).system;
    expect(systemOf({})).toContain('הוספת ספק');
    expect(systemOf({ policy })).not.toContain('הוספת ספק');
    // The price of a product stays possible when the other changes are off.
    const onlyPrice = policyWith({ A2: { mode: 'off' } });
    const newPrice = { sources: [{ supplierId: 's1', price: 6 }] };
    expect((await update('products', 'p1', newPrice, { api: productsApi(), policy: onlyPrice })).proposal.action).toBe('A3');
    expect(await update('products', 'p1', { minStockLevel: 3 }, { api: productsApi(), policy: onlyPrice }))
      .toEqual({ error: 'action_off', page: '/inventory/list' });
  });

  it('a key that does not exist is not guessed', async () => {
    expect(await create('products', product({ baseUnit: 'xyz' }), { api: newProductApi() }))
      .toEqual({ error: 'unknown_key', field: 'baseUnit', kind: 'unit' });
    expect((await create('products', product(), { api: newProductApi() })).proposal.type).toBe('products');
    const event = { name: 'חתונה', eventType: 'wedding', servingType: 'buffet', guestCount: 80, sections: [], clientId: 'c9' };
    expect(await create('menuEvents', event, { api: apiOf({ '/data/taxonomyTerms': TERMS }) }))
      .toEqual({ error: 'unknown_link', field: 'clientId' });
    // A key the item already holds is not the member's mistake.
    const old = { ...storedProduct, purchaseOptions: [{ unitSymbol: 'gone', conversionRate: 2 }] };
    const api = apiOf({ '/data/products/p1': old, '/data/taxonomyTerms': TERMS });
    const options = [{ unitSymbol: 'gone', conversionRate: 3 }];
    expect((await update('products', 'p1', { purchaseOptions: options }, { api })).proposal.fields).toEqual({ purchaseOptions: options });
  });

  it('an update compares lists and numbers as values', async () => {
    const stored = { _id: 's1', deliveryDays: [0, 3], minOrderMov: 100, updatedAt: 5, businessId: 'b', nameHebrew: 'א' };
    expect(await update('suppliers', 's1', { deliveryDays: [3, 0], minOrderMov: 150 }, { api: suppliersApi(stored) })).toEqual({
      proposal: {
        id: expect.stringMatching(UUID), action: 'C2', kind: 'update', type: 'suppliers', targetId: 's1', label: 'א',
        fields: { minOrderMov: 150 }, before: { minOrderMov: 100 }, baseUpdatedAt: 5,
      },
    });
    expect(await update('suppliers', 's1', { deliveryDays: [3, 0], minOrderMov: 100 }, { api: suppliersApi(stored) }))
      .toEqual({ error: 'no_change' });
  });

  it('an update shows the old value, cut to what a card holds', async () => {
    expect((await update('suppliers', 's1', { phone: '0501234567' }, { api: suppliersApi() })).proposal)
      .toMatchObject({ fields: { phone: '0501234567' }, before: { phone: '050' }, baseUpdatedAt: 5 });
    expect(await update('suppliers', 's1', { phone: '050' }, { api: suppliersApi() })).toEqual({ error: 'no_change' });
    const rows = Array.from({ length: 200 }, (_, i) => ({ supplierId: 'supplier-' + i, price: i + 1, supplierProductName: 'x'.repeat(60) }));
    const long = { ...storedProduct, sources: rows };
    const { proposal } = await update('products', 'p1', { sources: [] }, { api: apiOf({ '/data/products/p1': long }) });
    expect(proposal.before.sources.length).toBeGreaterThan(0);
    expect(operatorPlanSchema.safeParse(planOf(proposal)).success).toBe(true);
  });

  it('trash and restore are prepared, not done', async () => {
    const live = suppliersApi();
    expect((await propose('propose_trash', { type: 'suppliers', id: 's1' }, { api: live })).proposal).toMatchObject({
      kind: 'trash', action: 'C3.trash', type: 'suppliers', targetId: 's1', label: SUPPLIER, fields: {}, baseUpdatedAt: 5,
    });
    const trash = apiOf({ '/data/suppliers/trash': [{ ...storedSupplier, deletedAt: 6 }] });
    const restored = { kind: 'restore', action: 'C3.restore', type: 'suppliers', targetId: 's1', label: SUPPLIER, fields: {} };
    expect((await propose('propose_restore', { type: 'suppliers', id: 's1' }, { api: trash })).proposal).toMatchObject(restored);
    expect(trash.get).toHaveBeenCalledWith('/data/suppliers/trash');
    // No tool lists the Trash, so the exact name finds the item too.
    expect((await propose('propose_restore', { type: 'suppliers', id: SUPPLIER }, { api: trash })).proposal).toMatchObject(restored);
    expect(await propose('propose_restore', { type: 'suppliers', id: 's9' }, { api: trash })).toEqual({ error: 'not_found' });
    expect(await propose('propose_trash', { type: 'venues', id: 'v1' }, { api: live })).toEqual({ error: 'action_off', page: '/venues/list' });
    for (const api of [live, trash]) expect(Object.keys(api)).toEqual(['get']);
    // A type without a Trash is never deleted, whatever the file says.
    const policy = createPolicy([
      { id: 'Z', entity: 'eventTemplates', kind: 'trash', mode: 'confirm', roles: ['owner'], money: false, label: 'א' },
      // Plan 1017: a policy without the three fixed rows does not load.
      ...ACTIONS.filter(row => row.fixed),
    ]);
    expect(await propose('propose_trash', { type: 'eventTemplates', id: 'e1' }, { api: live, policy }))
      .toEqual({ error: 'action_off', page: '/menu-library' });
  });

  it('turns API refusals into tool errors', async () => {
    expect(await update('suppliers', 's1', { phone: '1' }, { api: fakeApi({ error: 'x' }, 404) })).toEqual({ error: 'not_found' });
    expect(await create('clients', { name: 'דנה', phone: '0501234567' }, { api: fakeApi({ error: 'MODULE_OFF' }, 403) }))
      .toEqual({ error: 'module_off' });
    expect(await propose('delete_item', { type: 'suppliers', id: 's1' })).toEqual({ error: 'unknown_tool' });
  });

  it('the turn collects up to 20 steps into one plan', async () => {
    const three = turnWith(reply([createCall('א'), createCall('ב'), createCall('ג')]), reply([{ text: 'הכנתי' }]));
    const turn = await three.turn;
    expect(turn.plan.planId).toMatch(UUID);
    expect(turn.plan.steps.map(s => s.label)).toEqual(['א', 'ב', 'ג']);
    expect(operatorPlanSchema.safeParse(turn.plan).success).toBe(true);
    expect(turn).not.toHaveProperty('proposal');
    const answers = heard(three.ask, 2);
    expect(answers.map(a => a.step)).toEqual([1, 2, 3]);
    for (const answer of answers) {
      expect(answer.pending).toBe(true);
      expect(answer).not.toHaveProperty('proposal');
      expect(answer.note).toContain('Nothing is saved until the member confirms');
    }

    const one = await turnWith(reply([createCall(SUPPLIER)]), reply([{ text: 'הכנתי כרטיס' }])).turn;
    expect(one).toEqual({
      ok: true, reply: 'הכנתי כרטיס', model: 'm1', steps: [{ tool: 'load_skill', ok: true, count: 0 }, { tool: 'propose_create', ok: true, count: 1 }],
      plan: { planId: expect.stringMatching(UUID), steps: [one.proposal] },
      proposal: expect.objectContaining({ kind: 'create', label: SUPPLIER, fields: { nameHebrew: SUPPLIER } }),
    });

    const many = turnWith(reply(Array.from({ length: 21 }, (_, i) => createCall('ספק ' + i))), reply([{ text: 'הכנתי' }]));
    expect((await many.turn).plan.steps).toHaveLength(20);
    expect(heard(many.ask, 2)[20]).toEqual({ error: 'plan_full' });
  });

  it('the request declares the tools the policy allows', () => {
    const bodyFor = user => buildOperatorBody({ messages: [{ role: 'user', text: 'שלום' }], now: new Date(), toolsAllowed: true, user });
    const body = bodyFor(owner);
    expect(body.tools.map(d => d.name)).toEqual([
      'find_items', 'get_item', 'count_items', 'find_event', 'event_facts', 'stock_status', 'price_info',
      'business_numbers', 'propose_create', 'propose_update', 'propose_trash', 'propose_restore',
      'undo_last', 'my_actions_today', 'load_skill', 'resolve_key', 'resolve_weekdays', 'resolve_item', 'propose_action',
      'find_conversations', 'show_link',
    ]);
    const system = body.system;
    expect(system).toContain('nothing is saved until the member confirms');
    expect(system).toContain('הוספת ספק');
    expect(system).toContain('0 = Sunday');
    const forStaff = bodyFor(staff).system;
    for (const row of ACTIONS.filter(r => r.entity === 'suppliers')) expect(forStaff).not.toContain(row.label);
    for (const field of MONEY_FIELDS.menuEvents.filter(p => /^\w+$/.test(p))) expect(forStaff).not.toMatch(new RegExp(`\\b${field}\\b`));
  });

  it('no file the model reaches requires the write caller', () => {
    const files = [
      ...['operator-tools.js', 'operator-write-tools.js', 'operator-turn.js', 'operator-prompt.js'].map(f => '../services/' + f),
      '../operator/policy.js', '../operator/registry.js',
    ];
    for (const file of files) expect(fs.readFileSync(path.join(__dirname, file), 'utf8')).not.toContain('operator-write-api');
    const caller = createWriteCaller({ baseUrl: 'http://127.0.0.1:1', authorization: 'Bearer x', requestId: 'r' });
    expect(Object.keys(caller)).toEqual(['post', 'put', 'delete']);
  });

  it('the write caller refuses permanent and bulk deletes', async () => {
    const seen = [];
    const server = http.createServer((req, res) => {
      seen.push([req.method, req.url]);
      res.end('{"ok":true}');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const caller = createWriteCaller({ baseUrl: `http://127.0.0.1:${server.address().port}`, authorization: 'Bearer x' });
      const refused = ['s1?permanent=true', 'bulk', 'trash', 's1/restore', 'BULK', '..', ''];
      for (const end of refused) expect(await caller.delete('/data/suppliers/' + end)).toEqual({ status: 0, body: null });
      expect(seen).toEqual([]);
      expect(await caller.delete('/data/suppliers/s1')).toEqual({ status: 200, body: { ok: true } });
      expect(seen).toEqual([['DELETE', '/api/v1/data/suppliers/s1']]);
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  });
});

describe('operator confirm', () => {
  it("confirm keeps the member's values over the defaults", async () => {
    const writeApi = writer();
    const fields = { nameHebrew: 'א', minOrderMov: 150, leadTimeDays: 2, deliveryDays: [1] };
    expect((await confirm(planOf(supplierStep(fields)), { writeApi })).ok).toBe(true);
    expect(writeApi.post).toHaveBeenCalledWith('/data/suppliers', fields);
    await confirm(planOf(supplierStep({ nameHebrew: 'ב' })), { writeApi });
    expect(writeApi.post).toHaveBeenLastCalledWith('/data/suppliers', {
      nameHebrew: 'ב', deliveryDays: [], minOrderMov: 0, leadTimeDays: 0,
    });
  });

  it('a plan runs in order and stops at the first failure', async () => {
    const writeApi = writer();
    writeApi.post
      .mockResolvedValueOnce({ status: 201, body: { _id: 'new1' } })
      .mockResolvedValueOnce({ status: 409, body: { error: 'PRODUCT_NAME_TAKEN' } });
    const onStep = vi.fn();
    const plan = planOf(supplierStep({ nameHebrew: 'א' }), supplierStep({ nameHebrew: 'ב' }), supplierStep({ nameHebrew: 'ג' }));
    const first = { id: plan.steps[0].id, action: 'C1', kind: 'create', type: 'suppliers', targetId: 'new1', label: 'א' };
    expect(await confirm(plan, { writeApi, onStep })).toEqual({ ok: false, error: 'already_exists', failedStep: 1, done: [first] });
    expect(writeApi.post).toHaveBeenCalledTimes(2);
    expect(onStep.mock.calls.map(([s]) => [s.index, s.ok, s.error])).toEqual([[0, true, null], [1, false, 'already_exists']]);
  });

  it('a proposal id works once', async () => {
    const writeApi = writer();
    const plan = planOf(supplierStep({ nameHebrew: 'א' }));
    expect((await confirm(plan, { writeApi })).ok).toBe(true);
    expect(await confirm(plan, { writeApi })).toEqual({ ok: false, error: 'already_used', failedStep: 0, done: [] });
    expect(writeApi.post).toHaveBeenCalledTimes(1);
    const twice = supplierStep();
    expect(await confirm(planOf(twice, twice), { writeApi })).toMatchObject({ ok: false, error: 'invalid' });
    const long = planOf(...Array.from({ length: 21 }, () => supplierStep()));
    expect(await confirm(long, { writeApi })).toMatchObject({ ok: false, error: 'invalid' });
    expect(writeApi.post).toHaveBeenCalledTimes(1);
  });

  it('trash is the plain delete and restore is the restore route', async () => {
    const writeApi = writer();
    const trash = step('trash', 'suppliers', { targetId: 's1', baseUpdatedAt: 5 });
    expect((await confirm(planOf(trash), { api: suppliersApi(), writeApi })).steps[0]).toMatchObject({ action: 'C3.trash', label: SUPPLIER });
    expect(writes(writeApi)).toEqual([['/data/suppliers/s1']]);
    expect(writeApi.delete).toHaveBeenCalledTimes(1);

    const restoreApi = writer();
    const inTrash = apiOf({ '/data/suppliers/trash': [storedSupplier] });
    await confirm(planOf(step('restore', 'suppliers', { targetId: 's1' })), { api: inTrash, writeApi: restoreApi });
    expect(restoreApi.put.mock.calls).toEqual([['/data/suppliers/s1/restore', {}]]);
    expect(writes(restoreApi)).toHaveLength(1);

    const stale = writer();
    for (const old of [
      step('update', 'suppliers', { targetId: 's1', baseUpdatedAt: 4, fields: { phone: '051' } }),
      step('trash', 'suppliers', { targetId: 's1', baseUpdatedAt: 4 }),
    ]) {
      expect(await confirm(planOf(old), { api: suppliersApi(), writeApi: stale })).toMatchObject({ error: 'changed_since' });
    }
    expect(writes(stale)).toEqual([]);
  });

  it('tells the step hook what was there before and after', async () => {
    const onStep = vi.fn();
    const reserve = vi.fn(async () => ({ ok: true, token: 'tok' }));
    const change = step('update', 'suppliers', { targetId: 's1', baseUpdatedAt: 5, fields: { phone: '051', phone2: '052' } });
    await confirm(planOf(change), { api: suppliersApi(), onStep, reserve });
    expect(reserve).toHaveBeenCalledWith(change, 0);
    expect(onStep).toHaveBeenCalledWith(expect.objectContaining({
      index: 0, proposal: change, token: 'tok', ok: true, error: null, status: 200,
      before: { phone: '050' }, beforeAbsent: ['phone2'], after: { phone: '051', phone2: '052', updatedAt: 9 }, updatedAtAfter: 9,
    }));
    await confirm(planOf(step('trash', 'suppliers', { targetId: 's1', baseUpdatedAt: 5 })), { api: suppliersApi(), onStep, reserve });
    expect(onStep).toHaveBeenLastCalledWith(expect.objectContaining({ after: null, updatedAtAfter: 5 }));
  });

  it('refuses at confirm what the tool would refuse', async () => {
    const writeApi = writer();
    const priced = step('create', 'products', { fields: product(PRICED) });
    const cases = [
      [supplierStep({ nameHebrew: 'א' }), { user: staff }, 'forbidden'],
      [supplierStep({ nameHebrew: 'א' }), { user: null }, 'forbidden'],
      [priced, { user: staff }, 'money_forbidden'],
      [step('special', 'suppliers'), {}, 'invalid'],
      [supplierStep({ nameHebrew: 'א' }), { policy: policyWith({ C1: { mode: 'off' } }) }, 'action_off'],
      [supplierStep({ phone: '050' }), {}, 'missing_fields'],
      [supplierStep({ nameHebrew: 'א', createdBy: 'u' }), {}, 'invalid'],
      [step('create', 'products', { fields: product({ baseUnit: 'xyz' }) }), { api: newProductApi() }, 'unknown_key'],
      [step('create', 'products', { fields: product({ sources: [{ supplierId: 's9', price: 1 }] }) }), { api: newProductApi() }, 'unknown_link'],
      [step('update', 'suppliers', { targetId: 's1', fields: { phone: '051' } }), { api: suppliersApi() }, 'invalid'],
      [step('trash', 'products', { targetId: 'p1', baseUpdatedAt: 7 }), { api: productsApi(), user: staff }, 'forbidden'],
    ];
    for (const [proposal, ctx, error] of cases) {
      expect(await confirm(planOf(proposal), { ...ctx, writeApi })).toMatchObject({ ok: false, error, failedStep: 0, done: [] });
    }
    expect(writes(writeApi)).toEqual([]);
  });

  it('names each refusal of the data API', async () => {
    const answers = [
      [{ status: 400 }, 'invalid'],
      [{ status: 403, body: { error: 'MODULE_OFF' } }, 'module_off'],
      [{ status: 403, body: { error: 'FORBIDDEN' } }, 'forbidden'],
      [{ status: 404 }, 'not_found'],
      [{ status: 409, body: { error: 'PHONE_TAKEN' } }, 'already_exists'],
      [{ status: 409, body: { error: 'CLIENT_IN_USE' } }, 'in_use'],
      [{ status: 409, body: { error: 'Product is used in one or more recipes' } }, 'in_use'],
      [{ status: 409, body: { error: 'CLIENT_MERGED' } }, 'not_restorable'],
      [{ status: 409, body: { error: 'Entity already exists' } }, 'conflict'],
      [{ status: 0, body: null }, 'unavailable'],
    ];
    for (const [answer, error] of answers) {
      const writeApi = { ...writer(), post: async () => answer };
      expect(await confirm(planOf(supplierStep({ nameHebrew: 'א' })), { writeApi })).toMatchObject({ ok: false, error });
    }
    const known = { ...writer(), post: async () => ({ status: 200, body: { _id: 'c1' } }) };
    const client = step('create', 'clients', { fields: { name: 'דנה', phone: '0501234567' } });
    expect(await confirm(planOf(client), { writeApi: known })).toMatchObject({ error: 'already_exists' });
  });

  it('logs ids and types only', async () => {
    const log = fakeLog();
    const values = { nameHebrew: 'סודי מאוד', phone: '0501234567', minOrderMov: 98765 };
    await create('suppliers', values, { log });
    await update('suppliers', 's1', { phone: '0501234567' }, { log, api: suppliersApi() });
    await propose('propose_trash', { type: 'suppliers', id: 's1' }, { log, api: suppliersApi() });
    await propose('propose_restore', { type: 'suppliers', id: SUPPLIER }, { log, api: apiOf({ '/data/suppliers/trash': [storedSupplier] }) });
    await create('suppliers', { ...values, email: 'x' }, { log });
    await confirm(planOf(supplierStep(values)), { log });
    await confirm(planOf(supplierStep({ ...values, email: 'x' })), { log });
    const logged = [...log.info.mock.calls, ...log.warn.mock.calls].map(([fields]) => fields);
    expect(logged).toHaveLength(7);
    const allowed = ['event', 'tool', 'action', 'kind', 'type', 'id', 'status', 'count', 'error', 'ms'];
    for (const fields of logged) {
      expect(Object.keys(fields).filter(key => !allowed.includes(key))).toEqual([]);
      expect(fields).toMatchObject({ event: expect.any(String), type: 'suppliers', ms: expect.any(Number) });
      expect('tool' in fields || 'action' in fields).toBe(true);
      const text = JSON.stringify(fields);
      for (const secret of [...Object.values(values).map(String), SUPPLIER]) expect(text).not.toContain(secret);
    }
  });
});
