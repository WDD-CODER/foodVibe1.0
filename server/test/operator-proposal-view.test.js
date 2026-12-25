'use strict';
// Plan 1014: what the card gets beyond the proposal. A fake api with GET only; the real registry and policy.
const { decoratePlan, offLinks } = require('../operator/proposal-view');
const { entityInfo } = require('../operator/registry');
const policy = require('../operator/policy');
const { OPERATOR_WEEKDAY_PATHS } = require('../generated/schemas/ai-operator.schema');

const eventStep = (over = {}) => ({
  id: 'proposal-1', action: 'E1', kind: 'create', type: 'menuEvents', label: 'חתונה', fields: { clientId: 'c1' }, ...over,
});
const planOf = (...steps) => ({ planId: 'plan-0001', steps });
const fakeApi = (status, body) => ({ get: vi.fn(async () => ({ status, body })) });

describe('decoratePlan', () => {
  it('names the linked items', async () => {
    const api = fakeApi(200, { _id: 'c1', name: 'דנה כהן' });
    const plan = await decoratePlan(planOf(eventStep(), eventStep({ id: 'proposal-2' })), { api });
    expect(entityInfo('clients').nameField).toBe('name');
    expect(plan.steps.map(step => step.names)).toEqual([{ clientId: 'דנה כהן' }, { clientId: 'דנה כהן' }]);
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/data/clients/c1');

    for (const status of [404, 403]) {
      const [step] = (await decoratePlan(planOf(eventStep()), { api: fakeApi(status, { error: 'no' }) })).steps;
      expect(step).not.toHaveProperty('names');
    }
  });

  it('adds the Hebrew label of a special step', async () => {
    const api = fakeApi(200, {});
    const special = { id: 'proposal-1', action: 'D1', kind: 'special', type: 'wasteEntries', label: 'גזר', fields: {} };
    const create = {
      id: 'proposal-2', action: 'C1', kind: 'create', type: 'suppliers', label: 'א', fields: { nameHebrew: 'א' },
    };
    const { steps } = await decoratePlan(planOf(special, create), { api });
    expect(steps[0].actionLabel).toBe(policy.policyFor('D1').label);
    expect(steps[1]).toBe(create);
    expect(api.get).not.toHaveBeenCalled();
  });

  it('the weekday paths match the registry', () => {
    for (const type of ['suppliers', 'products', 'menuEvents', 'clients']) {
      const days = Object.entries(entityInfo(type).fields)
        .filter(([, field]) => field.kind === 'weekdays')
        .map(([path]) => path);
      expect(days).toEqual(type === 'suppliers' ? [...OPERATOR_WEEKDAY_PATHS] : []);
    }
  });
});

describe('offLinks', () => {
  const round = (...calls) => [
    { role: 'model', parts: calls.map(([name, args]) => ({ functionCall: { name, args } })) },
    { role: 'user', parts: calls.map(([name, , response]) => ({ functionResponse: { name, response } })) },
  ];
  const off = (page) => ({ error: 'action_off', page });

  it('links each refused action once, at most three', () => {
    const create = ['propose_create', { type: 'purchaseOrders' }, off('/inventory/reorder')];
    const contents = [
      { role: 'user', parts: [{ text: 'שלום' }] },
      ...round(create, create, ['find_items', { type: 'products' }, { items: [] }]),
      ...round(
        ['propose_trash', { type: 'suppliers' }, off('/suppliers/list')],
        ['propose_restore', { type: 'clients' }, off('/trash')],
        ['propose_update', { type: 'venues' }, off('/venues/list')],
      ),
    ];
    const links = offLinks(contents);
    expect(links).toHaveLength(3);
    expect(links[0]).toEqual({ label: policy.policyFor('C4').label, page: '/inventory/reorder' });
    expect(links[1]).toEqual({ label: policy.policyFor('C3.trash').label, page: '/suppliers/list' });
  });

  it('is empty when nothing was refused', () => {
    expect(offLinks([{ role: 'user', parts: [{ text: 'שלום' }] }])).toEqual([]);
  });
});
