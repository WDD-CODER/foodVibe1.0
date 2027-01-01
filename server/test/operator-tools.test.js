'use strict';
/** Plan 1006: the operator assistant's reading tools, with a fake api object. */
const { createApiCaller } = require('../services/operator-api');
const { TOOLS, runTool, declarations } = require('../services/operator-tools');
const ACTIONS = require('../operator/actions.json');
const { createPolicy } = require('../operator/policy');
const { OPERATOR_READ_TYPES, OPERATOR_RESULT_MAX_CHARS } = require('../generated/schemas/ai-operator.schema');

function setup(answer = { status: 200, body: [] }) {
  const api = { get: vi.fn(async () => answer) };
  const log = { info: vi.fn(), warn: vi.fn() };
  return { api, log };
}

const PRODUCTS = [
  { _id: 'p2', nameHebrew: 'עגבנייה', baseUnit: 'kg', sources: [{ price: 4 }] },
  { _id: 'p1', nameHebrew: 'מלח', baseUnit: 'kg' },
  { _id: 'p3', nameHebrew: 'Tomato paste', baseUnit: 'kg' },
];

describe('operator tools', () => {
  it('only GET', async () => {
    const caller = createApiCaller({ baseUrl: 'http://127.0.0.1:1', authorization: 'Bearer x', requestId: 'r' });
    expect(Object.keys(caller)).toEqual(['get']);
    const ctx = setup();
    expect(await runTool('find_items', { type: 'users' }, ctx)).toEqual({ error: 'bad_args' });
    expect(ctx.api.get).not.toHaveBeenCalled();
  });

  it('declares three tools with the closed set of types', () => {
    expect(declarations().map(d => d.name)).toEqual(['find_items', 'get_item', 'count_items']);
    expect(TOOLS).toHaveLength(3);
    for (const d of declarations()) {
      expect(Object.keys(d)).toEqual(['name', 'description', 'parameters']);
      expect(d.parameters.properties.type.enum).toEqual([...OPERATOR_READ_TYPES]);
    }
  });

  it('reads a type outside the old eight', async () => {
    const orders = [{ _id: 'o1', supplierName: 'ירקות הגליל', status: 'draft' }, { _id: 'o2', supplierName: 'משק' }];
    expect(await runTool('find_items', { type: 'purchaseOrders' }, setup({ status: 200, body: orders })))
      .toEqual({ items: [{ _id: 'o1', supplierName: 'ירקות הגליל' }, { _id: 'o2', supplierName: 'משק' }], matched: 2 });
    const ctx = setup({ status: 200, body: [{ _id: 'a1', name: 'מקרר' }] });
    expect(await runTool('count_items', { type: 'stockAreas' }, ctx)).toEqual({ count: 1 });
    expect(ctx.api.get).toHaveBeenCalledWith('/data/stockAreas');
  });

  it('refuses a read when R1 is off', async () => {
    const policy = createPolicy(ACTIONS.map(row => (row.id === 'R1' ? { ...row, mode: 'off' } : row)));
    const ctx = { ...setup(), policy, user: { businessRole: 'owner' } };
    for (const [name, args] of [
      ['find_items', { type: 'products' }], ['get_item', { type: 'products', id: 'p1' }], ['count_items', { type: 'products' }],
    ]) {
      expect(await runTool(name, args, ctx)).toEqual({ error: 'action_off', page: '/dashboard' });
    }
    expect(ctx.api.get).not.toHaveBeenCalled();
  });

  it('refuses an unknown tool without a call', async () => {
    const ctx = setup();
    expect(await runTool('delete_item', { type: 'products' }, ctx)).toEqual({ error: 'unknown_tool' });
    expect(ctx.api.get).not.toHaveBeenCalled();
  });

  it('finds by part of the name, any Latin case, and cuts rows to the row fields', async () => {
    const ctx = setup({ status: 200, body: PRODUCTS });
    expect(await runTool('find_items', { type: 'products', text: 'TOMATO' }, ctx))
      .toEqual({ items: [{ _id: 'p3', nameHebrew: 'Tomato paste', baseUnit: 'kg' }], matched: 1 });
    const all = await runTool('find_items', { type: 'products', limit: 2 }, ctx);
    expect(all.matched).toBe(3);
    expect(all.items).toHaveLength(2);
    expect(all.items.some(row => 'sources' in row)).toBe(false);
    expect(ctx.api.get).toHaveBeenCalledWith('/data/products');
  });

  it('finds an event by the name of its client', async () => {
    const events = [
      { _id: 'e1', name: 'מסיבת יום הולדת 40', clientId: 'c2', clientName: 'מיכל אברהמי', clientPhone: '050', stage: 'quote_sent' },
      { _id: 'e2', name: 'חתונה', clientName: 'דנה לוי' },
      { _id: 'e3', name: 'השקת מוצר' },
    ];
    const find = text => runTool('find_items', { type: 'menuEvents', text }, setup({ status: 200, body: events }));
    expect(await find('מיכל אברהמי'))
      .toEqual({ items: [{ _id: 'e1', name: 'מסיבת יום הולדת 40', clientName: 'מיכל אברהמי' }], matched: 1 });
    expect((await find('השקת')).items).toEqual([{ _id: 'e3', name: 'השקת מוצר' }]);
    // Any other type is still found by its own name only.
    const quotes = setup({ status: 200, body: [{ _id: 'p1', nameHebrew: 'מלח', clientName: 'מיכל' }] });
    expect((await runTool('find_items', { type: 'products', text: 'מיכל' }, quotes)).matched).toBe(0);
  });

  it('gets one item without the tenant fields, with the id encoded', async () => {
    const ctx = setup({ status: 200, body: { _id: 'a/b', name: 'x', businessId: 'b', userId: 'u', schemaVersion: 2 } });
    expect(await runTool('get_item', { type: 'clients', id: 'a/b' }, ctx)).toEqual({ item: { _id: 'a/b', name: 'x' } });
    expect(ctx.api.get).toHaveBeenCalledWith('/data/clients/a%2Fb');
  });

  it('answers not_found for an id that reads a list route', async () => {
    const ctx = setup({ status: 200, body: [] });
    expect(await runTool('get_item', { type: 'products', id: 'trash' }, ctx)).toEqual({ error: 'not_found' });
  });

  it('counts', async () => {
    const ctx = setup({ status: 200, body: PRODUCTS });
    expect(await runTool('count_items', { type: 'products' }, ctx)).toEqual({ count: 3 });
  });

  it('turns API refusals into tool errors', async () => {
    const cases = [
      [{ status: 403, body: { error: 'MODULE_OFF' } }, 'module_off'],
      [{ status: 403, body: { error: 'other' } }, 'unavailable'],
      [{ status: 404, body: {} }, 'not_found'],
      [{ status: 500, body: null }, 'unavailable'],
      [{ status: 0, body: null }, 'unavailable'],
    ];
    for (const [answer, error] of cases) {
      expect(await runTool('count_items', { type: 'menuEvents' }, setup(answer))).toEqual({ error });
    }
  });

  it('drops whole rows from a long result and says how many', async () => {
    const body = Array.from({ length: 20 }, (_, i) => ({ _id: 'p' + i, nameHebrew: 'x'.repeat(600) }));
    const result = await runTool('find_items', { type: 'products', limit: 20 }, setup({ status: 200, body }));
    expect(JSON.stringify(result).length).toBeLessThanOrEqual(OPERATOR_RESULT_MAX_CHARS);
    expect(result.matched).toBe(20);
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.leftOut).toBe(20 - result.items.length);
  });

  it('logs the tool, type, status, count and duration only', async () => {
    const ctx = setup({ status: 200, body: PRODUCTS });
    await runTool('find_items', { type: 'products', text: 'מלח' }, ctx);
    const [fields] = ctx.log.info.mock.calls[0];
    expect(Object.keys(fields).sort()).toEqual(['count', 'event', 'ms', 'status', 'tool', 'type']);
    expect(fields.event).toBe('operator.tool.ok');
    await runTool('מלח', { type: 'מלח' }, ctx);
    expect(ctx.log.warn.mock.calls[0][0]).toMatchObject({ event: 'operator.tool.failed', tool: 'unknown', type: null });
  });
});
