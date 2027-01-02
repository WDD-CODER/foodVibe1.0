'use strict';
/** Plan 1014: the display fields of a card and the links of a turn, with the real registry and policy and a fake API. */
const { decoratePlan, linksOf, recentItem } = require('../operator/proposal-view');
const { entityInfo } = require('../operator/registry');
const policy = require('../operator/policy');
const { OPERATOR_WEEKDAY_PATHS, operatorPlanSchema } = require('../generated/schemas/ai-operator.schema');

let seq = 0;
const step = extra => ({ id: `proposal-${++seq}`, action: 'E1', kind: 'create', type: 'menuEvents', label: 'חתונה', fields: {}, ...extra });
const planOf = (...steps) => ({ planId: 'plan-0001', steps });
const apiWith = answer => ({ get: vi.fn(async () => answer) });
const DANA = { status: 200, body: { _id: 'c1', name: 'דנה כהן' } };

describe('decoratePlan', () => {
  it('names the linked items', async () => {
    const api = apiWith(DANA);
    const plan = planOf(step({ fields: { clientId: 'c1' } }), step({ fields: { clientId: 'c1', guestCount: 40 } }));
    const shown = await decoratePlan(plan, { api });
    expect(shown.steps.map(s => s.names)).toEqual([{ clientId: 'דנה כהן' }, { clientId: 'דנה כהן' }]);
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/data/clients/c1');
    expect(DANA.body[entityInfo('clients').nameField]).toBe('דנה כהן');
    expect(operatorPlanSchema.safeParse(shown).success).toBe(true);
    expect(plan.steps[0]).not.toHaveProperty('names');

    for (const status of [404, 403, 0]) {
      const [refused] = (await decoratePlan(plan, { api: apiWith({ status, body: { error: 'x' } }) })).steps;
      expect(refused).not.toHaveProperty('names');
    }
  });

  it('names the old linked item of an update', async () => {
    const api = { get: vi.fn(async path => ({ status: 200, body: { name: path.endsWith('c1') ? 'דנה' : 'אבי' } })) };
    const update = step({ kind: 'update', targetId: 'e1', fields: { clientId: 'c1' }, before: { clientId: 'c2' } });
    const [shown] = (await decoratePlan(planOf(update), { api })).steps;
    expect(shown.names).toEqual({ clientId: 'דנה', 'before.clientId': 'אבי' });
  });

  it('adds the Hebrew label of a special step', async () => {
    const api = apiWith(DANA);
    const waste = step({ action: 'D1', kind: 'special', type: 'wasteEntries' });
    const create = step({ action: 'C1', type: 'suppliers', fields: { nameHebrew: 'א' } });
    const { steps } = await decoratePlan(planOf(waste, create), { api });
    expect(steps[0].actionLabel).toBe(policy.policyFor('D1').label);
    expect(steps[1]).toEqual(create);
    expect(api.get).not.toHaveBeenCalled();
  });

  it('the weekday paths match the registry', () => {
    const paths = ['suppliers', 'products', 'menuEvents', 'clients'].flatMap(type =>
      Object.entries(entityInfo(type).fields).filter(([, field]) => field.kind === 'weekdays').map(([path]) => path));
    expect(paths).toEqual([...OPERATOR_WEEKDAY_PATHS]);
  });
});

describe('recentItem', () => {
  const pageOf = (kind, undoneAt) => recentItem(
    { proposalId: 'p1', createdAt: 1, kind, type: 'suppliers', targetId: 's1', label: 'א', ...(undoneAt && { undoneAt }) },
    { canUndo: false },
  ).page;

  it('opens the Trash for an item that is there, else its own page', () => {
    expect([pageOf('trash'), pageOf('create', 2), pageOf('restore', 2)]).toEqual(['/trash', '/trash', '/trash']);
    const own = '/suppliers/edit/s1';
    expect([pageOf('trash', 2), pageOf('create'), pageOf('restore'), pageOf('update', 2)]).toEqual([own, own, own, own]);
  });
});

describe('linksOf', () => {
  const call = (name, args = {}) => ({ type: 'tool_call', name, args });
  const answer = result => ({ type: 'tool_result', name: 'x', result });
  const turn = (calls, answers) => [{ role: 'user', parts: [{ type: 'text', text: 'בקשה' }] }, { role: 'assistant', parts: calls }, { role: 'user', parts: answers }];
  const offPolicy = policy.createPolicy(require('../operator/actions.json').map(row => ({ ...row, mode: 'off' })));

  it('links each action that is off to its page, once', () => {
    const off = answer({ error: 'action_off', page: '/suppliers/list' });
    const messages = turn(
      [{ type: 'text', text: 'רגע' }, call('propose_create', { type: 'suppliers' }), call('propose_create', { type: 'suppliers' }), call('undo_last')],
      [off, off, answer({ error: 'action_off', page: '/trash' })],
    );
    expect(linksOf(messages, { policy: offPolicy })).toEqual([
      { label: policy.policyFor('C1').label, page: '/suppliers/list' },
      { label: policy.policyFor('L1').label, page: '/trash' },
    ]);
  });

  it('has at most three links and none for another answer', () => {
    const types = ['suppliers', 'clients', 'products', 'venues'];
    const many = turn(
      types.map(type => call('propose_create', { type })),
      types.map(type => answer({ error: 'action_off', page: policy.pageFor(type, 'create') })),
    );
    expect(linksOf(many, { policy: offPolicy })).toHaveLength(3);
    expect(linksOf(turn([call('find_items')], [answer({ items: [] })]))).toEqual([]);
    expect(linksOf([])).toEqual([]);
  });
});

describe('plan 1057: a waste entry of an event', () => {
  const waste = extra => step({
    action: 'D1', kind: 'special', type: 'wasteEntries', targetId: 'p1',
    fields: { kind: 'product', quantity: 12, unit: 'kg', reason: 'spoiled', eventId: 'e1' }, ...extra,
  });
  const feast = apiWith({ status: 200, body: { _id: 'e1', name: 'חתונה - לוי' } });
  const share = source => ({ percent: 40, base: 30, unit: 'kg', source });

  it('names the event and says how the amount was reached, in two wordings', async () => {
    const plan = planOf(waste({ share: share('received') }), waste({ share: share('ordered') }));
    const shown = await decoratePlan(plan, { api: feast });
    expect(shown.steps[0].names).toEqual({ eventId: 'חתונה - לוי' });
    expect(shown.steps.map(one => one.shareNote)).toEqual([
      '40% מתוך 30 ק"ג שהתקבלו = 12 ק"ג',
      '40% מתוך 30 ק"ג שהוזמנו = 12 ק"ג',
    ]);
    expect(operatorPlanSchema.safeParse(shown).success).toBe(true);
  });

  it('a card without an event holds neither', async () => {
    const plain = waste({ fields: { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' } });
    const [shown] = (await decoratePlan(planOf(plain), { api: feast })).steps;
    expect(shown).not.toHaveProperty('names');
    expect(shown).not.toHaveProperty('shareNote');
  });
});

describe('plan 1058: the jobs the panel starts with', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const evals = path.join(__dirname, '../operator/evals');

  it('has an eval case of its own for each job', () => {
    const util = fs.readFileSync(path.join(__dirname, '../../src/app/core/utils/assistant-starters.util.ts'), 'utf8');
    const named = [...util.matchAll(/evalCase: '([a-z0-9-]+)'/g)].map(match => match[1]);
    const cases = new Set(fs.readdirSync(evals).filter(file => file.endsWith('.yaml'))
      .flatMap(file => [...fs.readFileSync(path.join(evals, file), 'utf8').matchAll(/^\s*- id: (\S+)/gm)])
      .map(match => match[1]));

    expect(named.length).toBeGreaterThanOrEqual(6);
    expect(new Set(named).size).toBe(named.length);
    expect(named.filter(id => !cases.has(id))).toEqual([]);
  });
});

describe('plan 1059: what a card may change', () => {
  const { choicesOf } = require('../operator/proposal-view');
  const TERMS = [
    { _id: 't1', kind: 'unit', key: 'gram', gramRate: 1 },
    { _id: 't2', kind: 'unit', key: 'kg', gramRate: 1000 },
    { _id: 't3', kind: 'unit', key: 'liter', gramRate: 1000 },
    { _id: 't4', kind: 'unit', key: 'crate' },
  ];
  const PACKED = { _id: 'p1', nameHebrew: 'עוף', baseUnit: 'kg', purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10 }] };
  const api = {
    get: async path => {
      if (path === '/data/taxonomyTerms') return { status: 200, body: TERMS };
      if (path === '/data/products/p1') return { status: 200, body: PACKED };
      return { status: 404, body: {} };
    },
  };
  const OWNER = { businessRole: 'owner' };
  const editableOf = async (extra, user = OWNER) => (await decoratePlan(planOf(step(extra)), { api, user })).steps[0].editable;
  const waste = {
    action: 'D1', kind: 'special', type: 'wasteEntries', targetId: 'p1',
    fields: { kind: 'product', quantity: 12, unit: 'kg', reason: 'spoiled', eventId: 'e1' },
  };

  it('offers a waste entry the amount, the reason and only units the product converts from', async () => {
    const editable = await editableOf(waste);
    expect(Object.keys(editable)).toEqual(['quantity', 'unit', 'reason']);
    expect(editable.quantity).toEqual({ kind: 'number', min: Number.MIN_VALUE });
    expect(editable.unit.options).toContain('ארגז');
    expect(editable.unit.options).toContain('gram');
    expect(editable.unit.options).not.toContain('crate');
    expect(editable.reason.options).toContain('expired');
    const dated = await editableOf({ ...waste, fields: { ...waste.fields, wastedOn: '2027-03-09' } });
    expect(dated.wastedOn).toEqual({ kind: 'date' });
  });

  it('names numbers, days and closed lists of a create, and leaves names and lists as text', async () => {
    const editable = await editableOf({ fields: { name: 'חתונה', eventDate: '2027-03-12', guestCount: 40 } });
    expect(editable).toEqual({ eventDate: { kind: 'date' }, guestCount: expect.objectContaining({ kind: 'number' }) });
    const unit = await editableOf({ action: 'A1', type: 'products', fields: { nameHebrew: 'א', baseUnit: 'kg' } });
    expect(unit).toEqual({ baseUnit: { kind: 'choice', options: ['kg', 'gram', 'liter'] } });
  });

  it('takes no number below zero, also where the schema of the entity would', async () => {
    const { checkFields } = require('../operator/registry');
    const guests = { action: 'E4', kind: 'update', type: 'menuEvents', targetId: 'e1', fields: { guestCount: 70 } };
    expect((await editableOf(guests)).guestCount).toEqual({ kind: 'number', min: 0 });
    const checked = checkFields({ type: 'menuEvents', fields: { guestCount: -5 }, mode: 'update', role: 'owner' });
    expect(checked).toMatchObject({ ok: false, field: 'guestCount' });
  });

  it('gives a member who may not write money no price', async () => {
    const priced = { action: 'E4', kind: 'update', type: 'menuEvents', targetId: 'e1', fields: { pricePerGuest: 90 } };
    expect((await editableOf(priced)).pricePerGuest).toEqual({ kind: 'number', min: 0, money: true });
    expect(await editableOf(priced, { businessRole: 'staff' })).toBeUndefined();
  });

  it('gives a send, an undo, a stage move and a trash none', async () => {
    const cards = [
      { action: 'C5', kind: 'special', type: 'purchaseOrders', targetId: 'o1' },
      { action: 'L1', kind: 'trash', type: 'suppliers', targetId: 's1' },
      { action: 'E3', kind: 'special', type: 'menuEvents', targetId: 'e1', fields: { stage: 'deposit_paid' } },
      { action: 'C3.trash', kind: 'trash', type: 'suppliers', targetId: 's1' },
    ];
    for (const card of cards) expect(await editableOf(card)).toBeUndefined();
  });

  describe('choicesOf', () => {
    const answered = (...results) => [
      { role: 'user', parts: [{ type: 'text', text: 'x' }] },
      { role: 'user', parts: results.map(result => ({ type: 'tool_result', name: 't', result })) },
    ];
    const event = (name, clientName, time, date = '2027-03-09') => ({ _id: name + time, name, clientName, time, date });

    it('tells two events of one day apart by client and time', () => {
      const found = { answer: 'ambiguous', items: [event('חתונה', 'לוי', '19:00'), event('בר מצווה', 'כהן', '12:00')] };
      expect(choicesOf(answered(found))).toEqual([
        { label: 'חתונה', detail: 'לוי · 19:00', text: 'חתונה' },
        { label: 'בר מצווה', detail: 'כהן · 12:00', text: 'בר מצווה' },
      ]);
    });

    it('puts the detail into the text of two with one name, and offers at most six', () => {
      const found = { answer: 'ambiguous', items: [event('חתונה', 'לוי', '19:00'), event('חתונה', 'כהן', '12:00')] };
      expect(choicesOf(answered(found)).map(choice => choice.text)).toEqual(['חתונה, לוי · 19:00', 'חתונה, כהן · 12:00']);
      const many = { error: 'ambiguous', candidates: Array.from({ length: 9 }, (_, i) => ({ id: 'p' + i, name: 'מוצר ' + i })) };
      expect(choicesOf(answered(many))).toHaveLength(6);
    });

    it('keeps the question when something else was looked up beside it or after it', () => {
      const found = { answer: 'ambiguous', items: [event('חתונה', 'לוי', '19:00'), event('בר מצווה', 'כהן', '12:00')] };
      expect(choicesOf(answered(found, { id: 'p1', name: 'עוף' }))).toHaveLength(2);
      const later = [...answered(found), ...answered({ id: 'p1', name: 'עוף' })];
      expect(choicesOf(later)).toHaveLength(2);
    });

    it('offers the past event and today\'s when find_event also found one today', () => {
      const found = { answer: 'one', items: [event('חתונה', 'לוי', '19:00')], alsoToday: [event('ברית', 'כהן', '10:00', '2027-03-16')] };
      expect(choicesOf(answered(found))).toEqual([
        { label: 'חתונה', detail: 'לוי · 09.03.2027 · 19:00', text: 'חתונה' },
        { label: 'ברית', detail: 'כהן · 16.03.2027 · 10:00', text: 'ברית' },
      ]);
    });

    it('drops the question once the model went on with one of the found items', () => {
      const ambiguous = { error: 'ambiguous', candidates: [{ id: 'p1', name: 'א' }, { id: 'p2', name: 'ב' }] };
      const call = { role: 'assistant', parts: [{ type: 'tool_call', name: 'get_item', args: { id: 'p2' } }] };
      expect(choicesOf([...answered(ambiguous), call])).toEqual([]);
      expect(choicesOf([...answered(ambiguous), ...answered({ id: 'p1', name: 'א' })])).toEqual([]);
      expect(choicesOf([{ role: 'user', parts: [{ type: 'text', text: 'x' }] }])).toEqual([]);
    });
  });
});
