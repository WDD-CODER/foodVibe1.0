'use strict';
/** Plan 1022: what a member must give for a new item, and what the app's own form fills in. */
const ACTIONS = require('../operator/actions.json');
const {
  entityInfo, writableFields, checkFields, createDefaults, describeForPrompt,
} = require('../operator/registry');
const { confirmPlan, _resetUsedForTests } = require('../services/operator-confirm');

const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const musts = type => Object.entries(writableFields(type, 'owner')).filter(([, field]) => field.required).map(([name]) => name);
const PRODUCT_DEFAULTS = {
  sources: [], purchaseOptions: [], categories: [], allergens: [], yieldFactor: 1, minStockLevel: 0, expiryDaysDefault: 0,
};
const TERMS = [{ _id: 't1', kind: 'unit', key: 'kg' }];

let seq = 0;
/** Confirms one create and answers the body the data API was sent. */
async function savedBody(type, fields) {
  const writeApi = {
    post: vi.fn(async (_url, body) => ({ status: 201, body: { ...body, _id: 'new1', updatedAt: 9 } })), put: vi.fn(), delete: vi.fn(),
  };
  const api = { get: vi.fn(async url => ({ status: 200, body: url === '/data/taxonomyTerms' ? TERMS : [] })) };
  const step = { id: `registry-step-${++seq}`, action: 'X', kind: 'create', type, label: 'א', fields };
  const done = await confirmPlan({
    plan: { planId: 'plan-0001', steps: [step] }, api, writeApi, user: owner, log: { info: () => {}, warn: () => {} },
  });
  expect(done).toMatchObject({ ok: true });
  expect(writeApi.post).toHaveBeenCalledTimes(1);
  return writeApi.post.mock.calls[0][1];
}

beforeEach(() => _resetUsedForTests());

describe('operator registry: musts and defaults', () => {
  it('only real musts are required', async () => {
    expect(musts('products').sort()).toEqual(['baseUnit', 'nameHebrew']);
    for (const name of ['minStockLevel', 'expiryDaysDefault', 'yieldFactor']) {
      expect(entityInfo('products').fields[name].required, name).toBe(false);
    }
    const given = { nameHebrew: 'דבש', baseUnit: 'kg' };
    expect(checkFields({ type: 'products', fields: given, mode: 'create', role: 'owner' }))
      .toEqual({ ok: true, fields: given, missing: [] });
    expect(await savedBody('products', given)).toEqual({ ...PRODUCT_DEFAULTS, ...given });

    // The member's values reach the data API, each in place of its default.
    const own = { ...given, minStockLevel: 6, expiryDaysDefault: 7, yieldFactor: 0.8 };
    expect(await savedBody('products', own)).toEqual({
      ...given, sources: [], purchaseOptions: [], categories: [], allergens: [], minStockLevel: 6, expiryDaysDefault: 7, yieldFactor: 0.8,
    });
  });

  it('the other types ask only for what their form insists on', () => {
    expect(musts('suppliers')).toEqual(['nameHebrew']);
    expect(musts('clients').sort()).toEqual(['name', 'phone']);
    expect(musts('menuEvents')).toEqual(['name']);
    expect(musts('equipment')).toEqual(['nameHebrew']);
    expect(musts('venues')).toEqual(['nameHebrew']);
    // The recipe form does not save without an ingredient, nor a preparation without its yield.
    expect(musts('dishes').sort()).toEqual(['ingredients', 'nameHebrew']);
    expect(musts('recipes').sort()).toEqual(['ingredients', 'nameHebrew', 'yieldAmount']);
    expect(musts('taxonomyTerms').sort()).toEqual(['key', 'kind']);
  });

  it('every default is a value the entity schema takes', () => {
    for (const type of new Set(ACTIONS.filter(row => row.kind === 'create').map(row => row.entity))) {
      const defaults = createDefaults(type);
      const checked = checkFields({ type, fields: defaults, mode: 'update', role: 'owner' });
      expect(checked.ok, type).toBe(true);
      for (const name of Object.keys(defaults)) expect(entityInfo(type).fields[name].required, `${type}.${name}`).toBe(false);
    }
  });

  it('a new unit gets a weight, another term does not', async () => {
    expect(await savedBody('taxonomyTerms', { kind: 'unit', key: 'בקבוקון' }))
      .toEqual({ kind: 'unit', key: 'בקבוקון', sortOrder: 0, gramRate: 1 });
    expect(await savedBody('taxonomyTerms', { kind: 'unit', key: 'ארגז', gramRate: 5000 })).toMatchObject({ gramRate: 5000 });
    expect(await savedBody('taxonomyTerms', { kind: 'ingredientCategory', key: 'יבשים' }))
      .toEqual({ kind: 'ingredientCategory', key: 'יבשים', sortOrder: 0 });
  });

  it('the model reads the star only on a must', () => {
    const line = describeForPrompt(['products'], 'owner');
    expect(line).toContain('nameHebrew*');
    expect(line).toContain('baseUnit*');
    expect(line.match(/\*/g)).toHaveLength(2);
  });
});
