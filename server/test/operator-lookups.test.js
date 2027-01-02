'use strict';
/** Plan 1056: the lookups, with a fake api object and a fixed "now". */
const { runTool } = require('../services/operator-tools');
const { readOpenPage, shareOfEvent } = require('../services/operator-lookups');

const NOW = new Date('2027-03-10T10:00:00Z');
const OWNER = { businessRole: 'owner' };
const STAFF = { businessRole: 'staff' };

/** An api that answers by path; a path it does not hold answers 404. */
function fakeApi(routes) {
  return {
    get: vi.fn(async path => {
      if (!Object.hasOwn(routes, path)) return { status: 404, body: null };
      const answer = routes[path];
      return answer?.status ? answer : { status: 200, body: answer };
    }),
  };
}

const log = { info: () => {}, warn: () => {} };
const run = (name, args, routes, { user = OWNER, now = NOW } = {}) =>
  runTool(name, args, { api: fakeApi(routes), log, user, now });

const event = (_id, eventDate, extra = {}) => ({ _id, name: 'אירוע ' + _id, eventDate, guestCount: 50, ...extra });
const events = list => ({ '/data/menuEvents': list });
const ids = result => result.items.map(row => row._id);

describe('find_event', () => {
  const list = [
    event('old', '2027-02-01'), event('a', '2027-03-05', { clientName: 'לוי' }), event('b', '2027-03-05'),
    event('dropped', '2027-03-08', { stage: 'not_closed' }), event('later', '2027-03-20'), event('undated'),
  ];

  it('the last day before today answers all its events, and two of them are ambiguous', async () => {
    const result = await run('find_event', { when: 'last' }, events(list));
    expect(result).toMatchObject({ answer: 'ambiguous', matched: 2 });
    expect(ids(result)).toEqual(['a', 'b']);
    expect(result.items[0]).toMatchObject({ name: 'אירוע a', clientName: 'לוי', guestCount: 50, date: '2027-03-05' });
    expect(result).not.toHaveProperty('alsoToday');
  });

  it('an event today is neither last nor next, and last says so', async () => {
    const withToday = events([...list, event('now', '2027-03-10')]);
    const last = await run('find_event', { when: 'last' }, withToday);
    expect(ids(last)).toEqual(['a', 'b']);
    expect(last.alsoToday.map(row => row._id)).toEqual(['now']);
    expect(ids(await run('find_event', { when: 'next' }, withToday))).toEqual(['later']);
    expect(await run('find_event', { when: 'today' }, withToday)).toMatchObject({ answer: 'one', matched: 1 });
  });

  it('with only future events there is no last one', async () => {
    const result = await run('find_event', { when: 'last' }, events([event('later', '2027-03-20')]));
    expect(result).toMatchObject({ answer: 'none', matched: 0 });
  });

  it('counts the day in Israel time, just before and after midnight', async () => {
    const two = events([event('a', '2027-03-09'), event('b', '2027-03-10')]);
    // 23:30 of the 9th and 00:30 of the 10th in Israel (UTC+2).
    const before = await run('find_event', { when: 'today' }, two, { now: new Date('2027-03-09T21:30:00Z') });
    const after = await run('find_event', { when: 'today' }, two, { now: new Date('2027-03-09T22:30:00Z') });
    expect([ids(before), ids(after)]).toEqual([['a'], ['b']]);
  });

  it('finds by a day and by a client', async () => {
    expect(ids(await run('find_event', { date: '2027-02-01' }, events(list)))).toEqual(['old']);
    expect(ids(await run('find_event', { client: 'לוי' }, events(list)))).toEqual(['a']);
  });

  it('takes exactly one of the three arguments', async () => {
    expect(await run('find_event', {}, events(list))).toEqual({ error: 'bad_args' });
    expect(await run('find_event', { when: 'last', date: '2027-02-01' }, events(list))).toEqual({ error: 'bad_args' });
  });
});

describe('event_facts', () => {
  const line = (productId, buyQty, extra = {}) => ({ productId, name: productId, unit: 'kg', buyQty, ...extra });
  const order = (_id, status, eventIds, lines) => ({ _id, status, eventIds, supplierId: 's1', lines });
  const received = (lineIndex, productId, receivedQty, baseQuantity, extra = {}) => ({
    lineIndex, productId, name: productId, unit: 'kg', receivedQty, rejectedQty: 0, baseQuantity, ...extra,
  });
  const routes = {
    '/data/menuEvents/e1': event('e1', '2027-03-05'),
    '/data/products': [
      { _id: 'onion', nameHebrew: 'בצל', baseUnit: 'kg', purchaseOptions: [] },
      { _id: 'oil', nameHebrew: 'שמן', baseUnit: 'liter', purchaseOptions: [{ unitSymbol: 'פח', conversionRate: 18 }] },
    ],
    '/data/taxonomyTerms': [],
    '/data/purchaseOrders': [
      order('o1', 'received', ['e1'], [
        line('onion', 10, { expectedPrice: 99 }), line('oil', 30, { purchase: { unit: 'פח', count: 2 } }),
        line('onion', 3, { unit: 'ארגז' }),
      ]),
      order('o2', 'sent', ['e1', 'e2'], [line('onion', 100)]),
      order('o3', 'draft', ['e1'], [line('onion', 100)]),
      order('o4', 'cancelled', ['e1'], [line('onion', 100)]),
    ],
    '/data/goodsReceipts': [
      {
        _id: 'r1', orderId: 'o1', receivedAt: 1, lines: [
          received(0, 'onion', 10, 10, { rejectedQty: 5, paidPrice: 7 }),
          received(1, 'oil', 2, 36, { substituteName: 'שמן אחר' }),
        ],
      },
      { _id: 'r2', orderId: 'o2', receivedAt: 1, lines: [received(0, 'onion', 100, 100)] },
    ],
  };

  it('adds the orders and receipts of this event only, in the base unit, without money', async () => {
    const result = await run('event_facts', { eventId: 'e1' }, routes);
    expect(result.items).toEqual([
      {
        productId: 'onion', name: 'בצל', unit: 'kg',
        ordered: { quantity: 10, documents: 1 }, received: { quantity: 5, documents: 1 },
      },
      { productId: 'oil', name: 'שמן', unit: 'liter', ordered: { quantity: 36, documents: 1 } },
    ]);
    expect(result.sharedOrders).toBe(1);
    expect(result.notConverted).toEqual([{ name: 'onion', quantity: 3, unit: 'ארגז', from: 'order' }]);
    expect(JSON.stringify(result)).not.toMatch(/price|total/i);
  });

  it('plan 1057: adds what was already wasted for the event', async () => {
    const waste = (_id, baseQuantity, extra = {}) => ({
      _id, kind: 'product', itemId: 'onion', itemName: 'בצל', baseQuantity, ...extra,
    });
    const withWaste = { ...routes, '/waste': [waste('w1', 1), waste('w2', 0.5), waste('w3', 9, { kind: 'dish' })] };
    const result = await run('event_facts', { eventId: 'e1' }, withWaste);
    expect(result.items[0].wasted).toEqual({ quantity: 1.5, documents: 2 });
    expect(result.items[1]).not.toHaveProperty('wasted');
  });

  it('an unknown event is not found', async () => {
    expect(await run('event_facts', { eventId: 'nope' }, routes)).toEqual({ error: 'not_found' });
  });
});

describe('stock_status, price_info and business_numbers', () => {
  const products = [
    { _id: 'onion', nameHebrew: 'בצל', baseUnit: 'kg', minStockLevel: 4 },
    { _id: 'salt', nameHebrew: 'מלח', baseUnit: 'kg', minStockLevel: 2 },
  ];
  const stock = {
    '/data/products': products,
    '/data/products/onion': products[0],
    '/data/products/salt': products[1],
    '/stock/on-hand': [{ productId: 'onion', baseQuantity: 1, countedAt: Date.parse('2027-03-08T10:00:00Z') }],
    '/stock/movements': [{ at: Date.parse('2027-03-09T10:00:00Z'), kind: 'waste', quantity: -1 }],
  };

  it('answers a product with its count, and a never counted one is not zero', async () => {
    expect((await run('stock_status', { productId: 'onion' }, stock)).item).toEqual({
      productId: 'onion', name: 'בצל', unit: 'kg', onHand: 1, countedOn: '2027-03-08', minimum: 4,
      movements: [{ date: '2027-03-09', kind: 'waste', quantity: -1 }],
    });
    expect((await run('stock_status', { productId: 'salt' }, stock)).item.onHand).toBe('never_counted');
  });

  it('without a product it lists what is under its minimum', async () => {
    const result = await run('stock_status', {}, stock);
    expect(result).toMatchObject({ matched: 1, neverCounted: 1 });
    expect(result.items[0]).toMatchObject({ productId: 'onion', onHand: 1, minimum: 4 });
  });

  const prices = {
    '/price-history': [{ supplierId: 's1', price: 14, prevPrice: 12, changePct: 16.7, at: Date.parse('2027-03-01') }],
    '/data/products/onion': { ...products[0], sources: [{ supplierId: 's1', price: 14 }] },
    '/data/suppliers': [{ _id: 's1', nameHebrew: 'ירקות' }],
  };

  it('gives the price per supplier and the changes', async () => {
    const result = await run('price_info', { productId: 'onion' }, prices);
    expect(result.prices).toEqual([{ supplier: 'ירקות', price: 14 }]);
    expect(result.items).toEqual([
      { date: '2027-03-01', supplier: 'ירקות', price: 14, previousPrice: 12, changePct: 16.7 },
    ]);
  });

  it('refuses a price to staff, by the policy row and by the route', async () => {
    const api = fakeApi(prices);
    expect(await runTool('price_info', { productId: 'onion' }, { api, log, user: STAFF }))
      .toEqual({ error: 'money_forbidden' });
    expect(api.get).not.toHaveBeenCalled();
    const refused = { ...prices, '/price-history': { status: 403, body: { error: 'Forbidden' } } };
    expect(await run('price_info', { productId: 'onion' }, refused)).toEqual({ error: 'money_forbidden' });
  });

  it('gives the dashboard numbers of the period', async () => {
    const api = fakeApi({ '/stats/business': { upcoming: [] } });
    expect(await runTool('business_numbers', { period: '30' }, { api, log, user: STAFF }))
      .toEqual({ numbers: { upcoming: [] } });
    expect(api.get).toHaveBeenCalledWith('/stats/business', { period: '30' });
  });
});

describe('the open page', () => {
  it('reads the item with its type and name, a dish behind a recipe page too', async () => {
    const api = fakeApi({ '/data/dishes/d1': { _id: 'd1', nameHebrew: 'מוקפץ' } });
    expect(await readOpenPage({ route: 'recipe', id: 'd1' }, api)).toEqual({ type: 'dishes', id: 'd1', name: 'מוקפץ' });
  });

  it('an item that cannot be read, or no id, adds nothing', async () => {
    const api = fakeApi({});
    expect(await readOpenPage({ route: 'product', id: 'other' }, api)).toBeNull();
    expect(await readOpenPage({ route: 'product' }, api)).toBeNull();
    expect(await readOpenPage(undefined, api)).toBeNull();
  });
});

describe('long lists and client ids', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({
    _id: 'p' + i, nameHebrew: 'מוצר ' + String(i).padStart(3, '0'), baseUnit: 'kg', purchaseOptions: [],
  }));
  const factsRoutes = (count, unit = 'kg') => ({
    '/data/menuEvents/e1': event('e1', '2027-03-05'),
    '/data/products': many.slice(0, count),
    '/data/taxonomyTerms': [],
    '/data/goodsReceipts': [],
    '/data/purchaseOrders': [{
      _id: 'o1', status: 'sent', eventIds: ['e1'],
      lines: many.slice(0, count).map(p => ({ productId: p._id, name: p.nameHebrew, unit, buyQty: 2 })),
    }],
  });

  it('event_facts gives every product of a large event, and the rest of a very large one by offset', async () => {
    const large = await run('event_facts', { eventId: 'e1' }, factsRoutes(60));
    expect([large.items.length, large.leftOut]).toEqual([60, undefined]);
    const first = await run('event_facts', { eventId: 'e1' }, factsRoutes(300));
    expect(first.leftOut).toBe(300 - first.items.length);
    const next = await run('event_facts', { eventId: 'e1', offset: first.items.length }, factsRoutes(300));
    expect(next.items[0].productId).toBe('p' + first.items.length);
    expect(next.matched).toBe(300);
  });

  it('says how many unconverted amounts it did not list', async () => {
    const result = await run('event_facts', { eventId: 'e1' }, factsRoutes(14, 'קרטון'));
    expect([result.notConverted.length, result.notConvertedLeftOut]).toEqual([10, 4]);
  });

  it('finds an event that holds only the id of its client', async () => {
    const routes = {
      ...events([event('a', '2027-03-05', { clientId: 'c1' }), event('b', '2027-04-05', { clientName: 'לוי' })]),
      '/data/clients': [{ _id: 'c1', name: 'לוי' }],
    };
    const found = await run('find_event', { client: 'לוי' }, routes);
    expect(ids(found)).toEqual(['b', 'a']);
    expect(found.items[1].clientName).toBe('לוי');
    expect(ids(await run('find_items', { type: 'menuEvents', text: 'לוי' }, routes)).sort()).toEqual(['a', 'b']);
  });
});

describe('plan 1057: shareOfEvent', () => {
  const row = sides => ({ items: [{ productId: 'p', name: 'עוף', unit: 'kg', ...sides }] });
  const of = (facts, percent = 40) => shareOfEvent({ facts, productId: 'p', percent });
  const amount = quantity => ({ quantity, documents: 1 });

  it('received wins over ordered', () => {
    expect(of(row({ ordered: amount(32), received: amount(30) })))
      .toEqual({ amount: 12, unit: 'kg', base: 30, source: 'received' });
    expect(of(row({ ordered: amount(32) }))).toEqual({ amount: 12.8, unit: 'kg', base: 32, source: 'ordered' });
  });

  it('rounds to three decimals and refuses nothing', () => {
    expect(of(row({ received: amount(10) }), 33.3).amount).toBe(3.33);
    expect(of(row({ received: amount(1) }), 12.34567).amount).toBe(0.123);
    expect(of(row({ received: amount(1) }), 0.01)).toEqual({ error: 'zero_amount' });
  });

  it('has no base without an order or a receipt of this event', () => {
    expect(of({ items: [] })).toEqual({ error: 'no_base_amount' });
    expect(of(row({ wasted: amount(3) }))).toEqual({ error: 'no_base_amount' });
  });
});
