'use strict';
/** Plan 1024: only what the member must give is required; the form's defaults fill the rest. */
const { entityInfo, checkFields, createDefaults } = require('../operator/registry');
const { runWriteTool } = require('../services/operator-write-tools');
const { confirmPlan } = require('../services/operator-confirm');

const required = type => Object.entries(entityInfo(type).fields)
  .filter(([, field]) => field.required)
  .map(([name]) => name)
  .sort();

describe('operator registry', () => {
  it('only real musts are required', () => {
    expect(required('products')).toEqual(['baseUnit', 'nameHebrew']);
    expect(required('suppliers')).toEqual(['nameHebrew']);
    expect(required('clients')).toEqual(['name', 'phone']);
    expect(required('recipes')).toEqual(['nameHebrew']);
    expect(required('menuEvents')).toEqual(['name']);
    expect(required('equipment')).toEqual(['nameHebrew']);
    expect(required('venues')).toEqual(['nameHebrew']);
    const fields = { nameHebrew: 'מלח', baseUnit: 'kg' };
    expect(checkFields({ type: 'products', fields, mode: 'create', role: 'owner' })).toMatchObject({ ok: true, missing: [] });
  });

  it('a member value wins over a default', async () => {
    const user = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
    const log = { info: vi.fn(), warn: vi.fn() };
    const terms = [{ _id: 't1', kind: 'unit', key: 'kg' }];
    const api = { get: vi.fn(async url => ({ status: 200, body: url === '/data/taxonomyTerms' ? terms : [] })) };
    const writeApi = { post: vi.fn(async (_url, body) => ({ status: 201, body: { ...body, _id: 'new1', updatedAt: 9 } })) };
    const fields = { nameHebrew: 'מלח', baseUnit: 'kg', minStockLevel: 5 };

    const { proposal } = await runWriteTool('propose_create', { type: 'products', fields }, { api, log, user });
    const plan = { planId: 'plan-1024', steps: [proposal] };
    await confirmPlan({ plan, api, writeApi, user, log });

    expect(writeApi.post).toHaveBeenCalledWith('/data/products', {
      ...createDefaults('products'), ...fields,
    });
    expect(writeApi.post.mock.calls[0][1]).toMatchObject({ minStockLevel: 5, expiryDaysDefault: 0, yieldFactor: 1 });
  });
});

describe('plan 1056: the date and status field of each type', () => {
  const { entityInfo: info, readableTypes } = require('../operator/registry');

  it('names a field the schema of the type has', () => {
    const dated = readableTypes().filter(type => info(type)?.dateField);
    expect(dated.sort()).toEqual([
      'bookings', 'goodsReceipts', 'invoices', 'menuEvents', 'purchaseOrders', 'requests', 'stockCounts', 'wasteEntries',
    ]);
    for (const type of dated) {
      expect(info(type).fields).toHaveProperty([info(type).dateField.split('.')[0]]);
    }
    for (const type of readableTypes().filter(one => info(one)?.statusField)) {
      expect(info(type).fields).toHaveProperty([info(type).statusField]);
    }
    expect(info('products')).toMatchObject({ dateField: null, statusField: null });
  });
});

describe('plan 1059: what the card needs of a field', () => {
  const { entityInfo: info, takesNumber } = require('../operator/registry');

  it('marks the day fields and tells which numbers a schema takes', () => {
    expect(info('menuEvents').fields.eventDate.day).toBe(true);
    expect(info('purchaseOrders').fields.deliveryDate.day).toBe(true);
    expect(info('menuEvents').fields.name.day).toBeUndefined();
    expect([takesNumber('menuEvents', 'pricePerGuest', -1), takesNumber('menuEvents', 'pricePerGuest', 0)]).toEqual([false, true]);
  });
});
