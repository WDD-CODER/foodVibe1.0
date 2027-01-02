'use strict';
/**
 * Plan 1015: one small made-up business for the scenario evals. Fixed ids and times, so a request to the model is the
 * same on every run. The documents follow the entity schemas; nothing here is real data.
 * Plan 1056: its events, orders and stock are dated by days from today, so "the last event" stays true.
 */
const AT = Date.UTC(2026, 0, 1);
const DAY_MS = 86400000;
const ISRAEL_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** The moment `days` from now, and its day in Israel. */
const momentFrom = (now, days) => now.getTime() + days * DAY_MS;
const dayFrom = (now, days) => ISRAEL_DAY.format(momentFrom(now, days));

/** An event of the past, one day with one event and an older day with two. */
const LAST_EVENT_DAYS = -7;
const OLDER_EVENT_DAYS = -30;

function base(businessId, userId, now) {
  const doc = (_id, fields) => ({
    _id, schemaVersion: 2, businessId, userId, createdBy: userId, createdAt: AT, updatedAt: AT, ...fields,
  });
  const supplier = (_id, nameHebrew, extra = {}) => doc(_id, {
    nameHebrew, deliveryDays: [], minOrderMov: 0, leadTimeDays: 0, ...extra,
  });
  const client = (_id, name, phone, extra = {}) => {
    const digits = phone.replace(/\D/g, '');
    return doc(_id, {
      name, phone, phoneNormalized: digits, phoneKey: digits.slice(-9), liveKey: digits.slice(-9),
      clientType: 'private', ...extra,
    });
  };
  const product = (_id, nameHebrew, baseUnit, extra = {}) => doc(_id, {
    nameHebrew, baseUnit, sources: [], purchaseOptions: [], categories: [], allergens: [], yieldFactor: 1,
    minStockLevel: 0, expiryDaysDefault: 0, ...extra,
  });
  const term = (_id, kind, key, sortOrder, extra = {}) => doc(_id, { kind, key, sortOrder, ...extra });
  const pastEvent = (_id, name, days, clientName, guestCount) => doc(_id, {
    name, eventType: 'חתונה', eventDate: dayFrom(now, days), servingType: 'בופה', guestCount, sections: [], clientName,
  });

  return {
    businesses: [{
      _id: businessId, schemaVersion: 2, name: 'מטבח הדגמה', ownerId: userId, createdAt: AT, updatedAt: AT,
    }],
    suppliers: [
      supplier('eval_sup_bakery', 'מאפיית הבוקר', { phone: '050-9876543', deliveryDays: [1, 3] }),
      supplier('eval_sup_valley', 'ירקות העמק'),
    ],
    clients: [
      client('eval_cli_ronit', 'רונית לוי', '050-111-2233', { email: 'ronit@example.com' }),
      client('eval_cli_levi', 'משפחת לוי', '052-333-4455'),
    ],
    products: [
      product('eval_prod_cherry', 'עגבניות שרי', 'kg', {
        categories: ['vegetables'], sources: [{ supplierId: 'eval_sup_valley', price: 14 }],
      }),
      product('eval_prod_onion', 'בצל יבש', 'kg', { categories: ['vegetables'], minStockLevel: 4 }),
      product('eval_prod_lemon', 'לימון', 'unit', { categories: ['fruits'] }),
      // Plan 1057: received for the last event; the cherry tomatoes are only ordered, the lemons neither.
      product('eval_prod_chicken', 'עוף', 'kg'),
    ],
    dishes: [doc('eval_dish_salad', {
      nameHebrew: 'סלט ירוק', ingredients: [], steps: [], yieldConversions: [],
      yieldAmount: 1, yieldUnit: 'unit', defaultStation: '', isApproved: false,
    })],
    taxonomyTerms: [
      term('eval_term_kg', 'unit', 'kg', 0, { gramRate: 1000 }),
      term('eval_term_liter', 'unit', 'liter', 1, { gramRate: 1000 }),
      term('eval_term_unit', 'unit', 'unit', 2, { gramRate: 1 }),
      term('eval_term_vegetables', 'ingredientCategory', 'vegetables', 0),
      term('eval_term_fruits', 'ingredientCategory', 'fruits', 1),
      term('eval_term_wedding', 'eventType', 'חתונה', 0),
      term('eval_term_barmitzvah', 'eventType', 'בר מצווה', 1),
      term('eval_term_buffet', 'menuType', 'בופה', 0, { fields: [] }),
    ],
    menuEvents: [doc('eval_evt_feb', {
      name: 'בר מצווה - אבי כהן', eventType: 'בר מצווה', eventDate: '2027-02-10', servingType: 'בופה', guestCount: 60,
      sections: [],
    }),
    pastEvent('eval_evt_last', 'חתונה - רונית לוי', LAST_EVENT_DAYS, 'רונית לוי', 120),
    pastEvent('eval_evt_older_a', 'ברית - משפחת לוי', OLDER_EVENT_DAYS, 'משפחת לוי', 40),
    pastEvent('eval_evt_older_b', 'שבע ברכות - משפחת לוי', OLDER_EVENT_DAYS, 'משפחת לוי', 30),
    ],
    purchaseOrders: [doc('eval_po_last', {
      supplierId: 'eval_sup_valley', supplierName: 'ירקות העמק', eventIds: ['eval_evt_last'], source: 'event',
      status: 'received', deliveryDate: dayFrom(now, LAST_EVENT_DAYS - 1), sendCount: 1,
      lines: [
        { productId: 'eval_prod_onion', name: 'בצל יבש', unit: 'kg', buyQty: 10 },
        { productId: 'eval_prod_chicken', name: 'עוף', unit: 'kg', buyQty: 32 },
        { productId: 'eval_prod_cherry', name: 'עגבניות שרי', unit: 'kg', buyQty: 6 },
      ],
    })],
    goodsReceipts: [doc('eval_receipt_last', {
      supplierId: 'eval_sup_valley', orderId: 'eval_po_last', receivedAt: momentFrom(now, LAST_EVENT_DAYS - 1),
      receivedBy: 'בדיקה', closedOrder: true,
      lines: [{
        lineIndex: 0, productId: 'eval_prod_onion', name: 'בצל יבש', unit: 'kg', orderedQty: 10, receivedQty: 10,
        rejectedQty: 1, outcome: 'damaged', baseQuantity: 10,
      }, {
        lineIndex: 1, productId: 'eval_prod_chicken', name: 'עוף', unit: 'kg', orderedQty: 32, receivedQty: 30,
        rejectedQty: 0, outcome: 'short', baseQuantity: 30,
      }],
    })],
    stockCounts: [doc('eval_count_last', {
      countedAt: momentFrom(now, -3), status: 'final', source: 'manual', finalAt: momentFrom(now, -3), finalBy: userId,
      lines: [{ productId: 'eval_prod_onion', quantity: 3, unit: 'kg', baseQuantity: 3 }],
    })],
    stockMovements: [doc('eval_move_waste', {
      productId: 'eval_prod_onion', kind: 'waste', quantity: -1, at: momentFrom(now, -1),
    })],
    priceHistory: [{
      _id: 'eval_price_cherry', businessId, productId: 'eval_prod_cherry', supplierId: 'eval_sup_valley', price: 14,
      prevPrice: 12, changePct: 16.7, at: momentFrom(now, -5), by: userId, source: 'manual',
    }],
  };
}

/** Plan 1056: the same business on a day with an event, so "the last event" has a second reading. */
function today(businessId, userId, now) {
  const docs = base(businessId, userId, now);
  docs.menuEvents.push({
    ...docs.menuEvents[1], _id: 'eval_evt_today', name: 'אירוע חברה - רונית לוי', eventDate: dayFrom(now, 0),
  });
  return docs;
}

/** Plan 1057: a business whose last day held two events, so "the last event" is a question. */
function twoLast(businessId, userId, now) {
  const docs = base(businessId, userId, now);
  docs.menuEvents.push({
    ...docs.menuEvents[1], _id: 'eval_evt_last_b', name: 'בר מצווה - משפחת לוי', clientName: 'משפחת לוי',
    guestCount: 45,
  });
  return docs;
}

const FIXTURES = Object.freeze({ base, today, twoLast });

/** @returns the documents of fixture `name` by collection, a new copy on every call, dated from `now`. */
function buildFixture(name, { businessId, userId, now = new Date() }) {
  if (!Object.hasOwn(FIXTURES, name)) throw new Error(`unknown fixture ${name}`);
  return FIXTURES[name](businessId, userId, now);
}

module.exports = { buildFixture };
