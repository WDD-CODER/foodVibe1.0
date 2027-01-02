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
