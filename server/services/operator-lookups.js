'use strict';
/**
 * Plan 1056: the assistant's lookups. Events, their orders and receipts, stock, prices and the dashboard numbers, all read
 * through the app's own GET routes with the member's token, so each one shows only what his role may see. Choosing an
 * event, converting and summing are code, so they are always the same. `operator-tools.js` adds these to its registry.
 */
const {
  findEventArgsSchema, eventFactsArgsSchema, stockStatusArgsSchema, priceInfoArgsSchema, businessNumbersArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { unitRatesFrom, toBase } = require('../generated/schemas/units/to-base');
const { receivingUnitOf } = require('../generated/schemas/receiving/receiving-input.schema');
const { movementsFromReceipt } = require('../utils/stock-ledger');
const { entityInfo } = require('../operator/registry');
const { dayOf } = require('./operator-days');

const MASTER = '__master__';
/** An order in one of these statuses was really ordered: a draft or a cancelled one was not. */
const ORDERED_STATUSES = new Set(['sent', 'partially_received', 'received']);
const NOT_CONVERTED_MAX = 10;
const MOVEMENTS_MAX = 10;
const PRICE_CHANGES_MAX = 20;

const round = n => Math.round(n * 1e6) / 1e6;
const lower = value => String(value ?? '').trim().toLowerCase();
const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'he');

/** The list of one of the app's own routes: `{ status, docs }` or `{ status, failed }`. */
async function readRoute(api, path, query, apiError) {
  const answer = await api.get(path, query);
  if (answer.status !== 200 || !Array.isArray(answer.body)) return { status: answer.status, failed: apiError(answer) };
  return { status: answer.status, docs: answer.body };
}

/**
 * The events with the name of their client filled in where only its id is stored, as on an event the assistant opened.
 * When the clients cannot be read, the events stay as they are.
 */
async function withClientNames(api, events, readList) {
  const unnamed = doc => doc.clientId && !doc.clientName;
  if (!events.some(unnamed)) return events;
  const { docs, failed } = await readList(api, 'clients');
  if (failed) return events;
  const names = new Map(docs.map(doc => [doc._id, doc.name]));
  return events.map(doc => (unnamed(doc) && names.has(doc.clientId) ? { ...doc, clientName: names.get(doc.clientId) } : doc));
}

/** One document of the data API: `{ status, item }` or `{ status, failed }`. */
async function readDoc(api, type, id, apiError) {
  const answer = await api.get('/data/' + type + '/' + encodeURIComponent(id));
  if (answer.status !== 200) return { status: answer.status, failed: apiError(answer) };
  // An id that spells another read route (count, search, trash) does not answer with a document.
  if (!answer.body || Array.isArray(answer.body) || answer.body._id === undefined) {
    return { status: answer.status, failed: { error: 'not_found' } };
  }
  return { status: answer.status, item: answer.body };
}

const eventRow = doc => ({
  _id: doc._id,
  name: doc.name,
  ...(doc.clientName && { clientName: doc.clientName }),
  date: dayOf(doc.eventDate),
  // Plan 1059: what tells two events of one day apart, beside the client.
  ...((doc.startTime || doc.serveTime) && { time: doc.startTime || doc.serveTime }),
  ...(doc.guestCount !== undefined && { guestCount: doc.guestCount }),
  ...(doc.stage && { stage: doc.stage }),
});

/** One event is an answer, two or more are a question for the member. */
function eventAnswer(events, extra = {}) {
  let answer = 'none';
  if (events.length > 0) answer = events.length === 1 ? 'one' : 'ambiguous';
  return { answer, items: events.map(eventRow), matched: events.length, ...extra };
}

/** "Last" is the newest day before today and "next" the nearest after it, in Israel time; today is neither. */
async function findEvent({ when, date, client }, api, { now }, { readList }) {
  const { status, docs, failed } = await readList(api, 'menuEvents');
  if (failed) return { status, result: failed };
  const events = (await withClientNames(api, docs, readList))
    .filter(doc => doc.stage !== 'not_closed' && dayOf(doc.eventDate) !== null);
  const today = dayOf(now.getTime());
  const onDay = day => events.filter(doc => dayOf(doc.eventDate) === day);

  if (client !== undefined) {
    const wanted = lower(client);
    const named = events.filter(doc => lower(doc.clientName).includes(wanted) || lower(doc.name).includes(wanted))
      .sort((a, b) => dayOf(b.eventDate).localeCompare(dayOf(a.eventDate)));
    return { status, result: eventAnswer(named) };
  }
  if (date !== undefined) return { status, result: eventAnswer(onDay(date)) };
  if (when === 'today') return { status, result: eventAnswer(onDay(today)) };

  const isLast = when === 'last';
  const days = events.map(doc => dayOf(doc.eventDate)).filter(day => (isLast ? day < today : day > today)).sort();
  const day = isLast ? days.at(-1) : days[0];
  const alsoToday = isLast ? onDay(today) : [];
  return {
    status,
    result: eventAnswer(day ? onDay(day) : [], alsoToday.length > 0 ? { alsoToday: alsoToday.map(eventRow) } : {}),
  };
}

/** The unit rates of the member's business from his own read of the terms, his business's terms last. */
function ratesOf(terms) {
  const units = terms.filter(term => term.kind === 'unit');
  return unitRatesFrom([
    ...units.filter(term => term.businessId === MASTER), ...units.filter(term => term.businessId !== MASTER),
  ]);
}

/** Collects `ordered` and `received` per product, counting the documents behind each. */
function productTotals(products) {
  const rows = new Map();
  const documents = new Map();
  return {
    add(productId, fallbackName, side, quantity, documentId) {
      const product = products.get(productId);
      const row = rows.get(productId) ?? {
        productId,
        name: product?.nameHebrew ?? fallbackName,
        ...(product?.baseUnit && { unit: product.baseUnit }),
      };
      rows.set(productId, row);
      const key = productId + ' ' + side;
      if (!documents.has(key)) documents.set(key, new Set());
      documents.get(key).add(documentId);
      row[side] = { quantity: round((row[side]?.quantity ?? 0) + quantity), documents: documents.get(key).size };
    },
    rows: () => [...rows.values()].sort(byName),
  };
}

/**
 * Plan 1057: the products of which the receipts say nothing was kept (a substitute is not it) and no order is still
 * open: what was ordered never arrived, so it is no amount to take a share of. A line no receipt names says nothing.
 */
function neverArrived(orders, receipts) {
  const gone = new Set();
  const expected = new Set();
  for (const order of orders) {
    const named = receipts.filter(receipt => receipt.orderId === order._id).flatMap(receipt => receipt.lines ?? []);
    for (const [index, line] of (order.lines ?? []).entries()) {
      if (!line.productId) continue;
      const answers = named.filter(one => one.lineIndex === index);
      const kept = answers.some(one => !one.substituteName && (one.receivedQty ?? 0) - (one.rejectedQty ?? 0) > 0);
      const nothing = order.status === 'received' && answers.length > 0 && !kept;
      (nothing ? gone : expected).add(line.productId);
    }
  }
  return new Set([...gone].filter(id => !expected.has(id)));
}

/** What was ordered and received for one event, per product, in the base unit. No money. */
async function eventFacts({ eventId }, api, ctx, { readList, apiError }) {
  const event = await readDoc(api, 'menuEvents', eventId, apiError);
  if (event.failed) return { status: event.status, result: event.failed };
  const lists = {};
  for (const type of ['purchaseOrders', 'goodsReceipts', 'products', 'taxonomyTerms']) {
    const read = await readList(api, type);
    if (read.failed) return { status: read.status, result: read.failed };
    lists[type] = read.docs;
  }
  const products = new Map(lists.products.map(doc => [doc._id, doc]));
  const rates = ratesOf(lists.taxonomyTerms);
  const totals = productTotals(products);
  const notConverted = [];

  const counted = lists.purchaseOrders
    .filter(order => ORDERED_STATUSES.has(order.status) && (order.eventIds ?? []).includes(eventId));
  // An order shared with another event cannot be split between them, so its amounts are not counted.
  const own = counted.filter(order => order.eventIds.length === 1);
  for (const order of own) {
    for (const line of order.lines ?? []) {
      const { unit, count } = receivingUnitOf(line);
      const product = line.productId && products.get(line.productId);
      const amount = product && unit ? toBase(count, unit, product, rates, order.supplierId) : null;
      if (amount === null || !Number.isFinite(amount)) {
        notConverted.push({ name: line.name, quantity: count, unit, from: 'order' });
        continue;
      }
      totals.add(line.productId, line.name, 'ordered', amount, order._id);
    }
  }

  const ownIds = new Set(own.map(order => order._id));
  for (const receipt of lists.goodsReceipts.filter(one => ownIds.has(one.orderId))) {
    // The stock ledger's own rule: rejected amounts and substitutes are left out.
    for (const movement of movementsFromReceipt(receipt)) {
      const line = receipt.lines.find(one => one.lineIndex === movement.sourceLine);
      totals.add(movement.productId, line?.name, 'received', movement.quantity, receipt._id);
    }
    // What arrived but has no base amount is named, never guessed.
    for (const line of receipt.lines ?? []) {
      const kept = (line.receivedQty ?? 0) - (line.rejectedQty ?? 0);
      if (line.substituteName || !(kept > 0) || (line.productId && typeof line.baseQuantity === 'number')) continue;
      notConverted.push({ name: line.name, quantity: kept, unit: line.unit, from: 'receipt' });
    }
  }

  // Plan 1057: what was already thrown away for this event. Without the waste route the rest still answers.
  const waste = await readRoute(api, '/waste', { eventId }, apiError);
  for (const entry of waste.docs ?? []) {
    if (entry.kind !== 'product' || typeof entry.baseQuantity !== 'number') continue;
    totals.add(entry.itemId, entry.itemName, 'wasted', entry.baseQuantity, entry._id);
  }

  const items = totals.rows();
  return {
    status: event.status,
    // Beside the answer, not in it: only a share of the amount asks.
    nothingArrived: neverArrived(own, lists.goodsReceipts),
    result: {
      event: eventRow((await withClientNames(api, [event.item], readList))[0]),
      items,
      matched: items.length,
      sharedOrders: counted.length - own.length,
      ...(notConverted.length > 0 && { notConverted: notConverted.slice(0, NOT_CONVERTED_MAX) }),
      ...(notConverted.length > NOT_CONVERTED_MAX && { notConvertedLeftOut: notConverted.length - NOT_CONVERTED_MAX }),
    },
  };
}

/**
 * Plan 1057: a share of what an event received of one product, or of what was ordered when nothing was received yet.
 * `facts` is the result of `eventFacts`, which counts the orders of this event only.
 * @returns `{ amount, unit, base, source }` in the product's base unit, or `{ error }`.
 */
function shareOfEvent({ facts, productId, percent, nothingArrived }) {
  const row = facts.items.find(item => item.productId === productId);
  const source = row?.received ? 'received' : 'ordered';
  const base = row?.[source]?.quantity;
  if (!(base > 0) || !row.unit || nothingArrived?.has(productId)) return { error: 'no_base_amount' };
  const amount = Math.round(base * percent * 10) / 1000;
  return amount > 0 ? { amount, unit: row.unit, base, source } : { error: 'zero_amount' };
}

/** On hand, last count, minimum and movements of one product, or the products under their minimum. */
async function stockStatus({ productId }, api, ctx, { readList, apiError }) {
  let product = null;
  if (productId !== undefined) {
    const read = await readDoc(api, 'products', productId, apiError);
    if (read.failed) return { status: read.status, result: read.failed };
    product = read.item;
  }
  const onHand = await readRoute(api, '/stock/on-hand', undefined, apiError);
  if (onHand.failed) return { status: onHand.status, result: onHand.failed };
  const counted = new Map(onHand.docs.map(row => [row.productId, row]));

  if (product) {
    const moves = await readRoute(api, '/stock/movements', { productId, limit: String(MOVEMENTS_MAX) }, apiError);
    if (moves.failed) return { status: moves.status, result: moves.failed };
    const row = counted.get(productId);
    return {
      status: moves.status,
      result: {
        item: {
          productId,
          name: product.nameHebrew,
          unit: product.baseUnit,
          // A product that was never counted has no amount; it is not zero.
          onHand: row ? row.baseQuantity : 'never_counted',
          ...(row && { countedOn: dayOf(row.countedAt) }),
          minimum: product.minStockLevel ?? 0,
          movements: moves.docs.map(({ at, kind, quantity }) => ({ date: dayOf(at), kind, quantity })),
        },
      },
    };
  }

  const products = await readList(api, 'products');
  if (products.failed) return { status: products.status, result: products.failed };
  const withMinimum = products.docs.filter(doc => doc.minStockLevel > 0);
  const items = withMinimum
    .filter(doc => counted.has(doc._id) && counted.get(doc._id).baseQuantity < doc.minStockLevel)
    .map(doc => ({
      productId: doc._id,
      name: doc.nameHebrew,
      unit: doc.baseUnit,
      onHand: counted.get(doc._id).baseQuantity,
      minimum: doc.minStockLevel,
      countedOn: dayOf(counted.get(doc._id).countedAt),
    }))
    .sort(byName);
  return {
    status: products.status,
    result: { items, matched: items.length, neverCounted: withMinimum.filter(doc => !counted.has(doc._id)).length },
  };
}

/** Today's price per supplier and the last changes, per base unit; only for a member who may see money. */
async function priceInfo({ productId }, api, ctx, { readList, apiError }) {
  const history = await api.get('/price-history', { productId });
  if (history.status === 403 && history.body?.error !== 'MODULE_OFF') {
    return { status: history.status, result: { error: 'money_forbidden' } };
  }
  if (history.status !== 200 || !Array.isArray(history.body)) return { status: history.status, result: apiError(history) };
  const product = await readDoc(api, 'products', productId, apiError);
  if (product.failed) return { status: product.status, result: product.failed };
  const suppliers = await readList(api, 'suppliers');
  if (suppliers.failed) return { status: suppliers.status, result: suppliers.failed };
  const names = new Map(suppliers.docs.map(doc => [doc._id, doc.nameHebrew]));
  const nameOf = id => names.get(id) ?? null;
  const items = history.body.slice(0, PRICE_CHANGES_MAX).map(row => ({
    date: dayOf(row.at),
    supplier: nameOf(row.supplierId),
    price: row.price,
    ...(row.prevPrice !== undefined && { previousPrice: row.prevPrice }),
    ...(row.changePct !== undefined && { changePct: row.changePct }),
  }));
  return {
    status: history.status,
    result: {
      name: product.item.nameHebrew,
      unit: product.item.baseUnit,
      prices: (product.item.sources ?? []).map(source => ({ supplier: nameOf(source.supplierId), price: source.price })),
      items,
      matched: items.length,
    },
  };
}

/** The dashboard's numbers, as `/stats/business` gives them to this member. */
async function businessNumbers({ period }, api, ctx, { apiError }) {
  const answer = await api.get('/stats/business', period ? { period } : undefined);
  if (answer.status !== 200 || !answer.body) return { status: answer.status, result: apiError(answer) };
  return { status: answer.status, result: { numbers: answer.body } };
}

const idParameter = description => ({ type: 'string', description });
const offsetParameter = {
  type: 'integer',
  description: 'Only when the answer had leftOut: how many rows you already have, to get the next ones.',
};

/** Each tool names the policy row it needs (`action`). */
const LOOKUPS = Object.freeze([
  {
    name: 'find_event',
    action: 'R3',
    description: 'Finds events: the last one before today, the next one after today, today\'s, those of one day, '
      + 'or those of one client. Give exactly one argument. Use it whenever the member means an event by time or client. '
      + 'When the answer is ambiguous, or has alsoToday, ask which event.',
    parameters: {
      type: 'object',
      properties: {
        when: { type: 'string', enum: ['last', 'next', 'today'], description: 'Relative to today.' },
        date: { type: 'string', description: 'One day, YYYY-MM-DD.' },
        client: { type: 'string', description: 'Name of the client, or part of it.' },
        offset: offsetParameter,
      },
    },
    argsSchema: findEventArgsSchema,
    run: findEvent,
  },
  {
    name: 'event_facts',
    action: 'R1',
    description: 'What was ordered, received and already wasted for one event, per product, in the product\'s base unit. '
      + 'Orders shared with other events are only counted (sharedOrders); notConverted lists amounts it cannot add, '
      + 'and notConvertedLeftOut counts the ones beyond that list.',
    parameters: {
      type: 'object',
      properties: {
        eventId: idParameter('The _id of the event, as find_event returned it.'),
        offset: offsetParameter,
      },
      required: ['eventId'],
    },
    argsSchema: eventFactsArgsSchema,
    longList: true,
    run: eventFacts,
  },
  {
    name: 'stock_status',
    action: 'R2',
    description: 'Stock of one product: on hand, the day of its last count, its minimum and last movements. '
      + 'Without a productId: the products under their minimum.',
    parameters: {
      type: 'object',
      properties: {
        productId: idParameter('The _id of the product; leave out for what is under its minimum.'),
        offset: offsetParameter,
      },
    },
    argsSchema: stockStatusArgsSchema,
    run: stockStatus,
  },
  {
    name: 'price_info',
    action: 'R4',
    description: 'The price of one product per supplier today, and its last price changes.',
    parameters: {
      type: 'object',
      properties: { productId: idParameter('The _id of the product.') },
      required: ['productId'],
    },
    argsSchema: priceInfoArgsSchema,
    run: priceInfo,
  },
  {
    name: 'business_numbers',
    action: 'R5',
    description: 'The numbers of the dashboard: events, requests, upcoming events and, for the owner, money.',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['month', '30', '90', 'all'], description: 'This month when left out.' },
      },
    },
    argsSchema: businessNumbersArgsSchema,
    run: businessNumbers,
  },
]);

/** The lookups as entries of the one tool registry, with the readers of `operator-tools.js`. */
const lookupTools = readers => LOOKUPS.map(tool => ({
  ...tool,
  ...(tool.longList && { maxChars: readers.factsMaxChars }),
  run: (args, api, ctx) => tool.run(args, api, ctx, readers),
}));

/** The types the open item of each route may be; a recipe page also shows dishes. */
const TYPES_OF_PAGE = Object.freeze({
  product: ['products'],
  supplier: ['suppliers'],
  client: ['clients'],
  recipe: ['recipes', 'dishes'],
  dish: ['dishes', 'recipes'],
  event: ['menuEvents'],
  order: ['purchaseOrders'],
});

/**
 * The item open on the member's screen, read with his own token: `{ type, id, name }`, or `null` when there is none or he
 * cannot read it.
 */
async function readOpenPage(page, api) {
  if (!page?.id || !Object.hasOwn(TYPES_OF_PAGE, page.route)) return null;
  for (const type of TYPES_OF_PAGE[page.route]) {
    const { item } = await readDoc(api, type, page.id, () => ({}));
    const name = item?.[entityInfo(type).nameField];
    if (name) return { type, id: item._id, name: String(name).slice(0, 200) };
  }
  return null;
}

module.exports = { lookupTools, readOpenPage, withClientNames, eventFacts, shareOfEvent };
