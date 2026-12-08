'use strict';
/**
 * Plan 876 - the pilot demo set: what the pilot cards (plans 846-868) need and the plan-575 demo data lacks.
 * Invoices, month plans, standing-menu dishes, dish sales, price history, supplier orders and receipts, equipment,
 * today's events and two finished past ones, par levels and a stock count. Pure: returns whole documents (and unset-only field patches for the
 * documents the base demo set already makes), writes nothing, takes `now` as a parameter. Every new id is
 * `<prefix>pilot_*`, so a second run finds what the first wrote.
 */

const { jerusalemDate } = require('../../middleware/usage');

const DAY = 86400000;
const HOUR = 3600000;
const round2 = n => Math.round(n * 100) / 100;

/** `YYYY-MM` of the month `back` months before the month of `date` (`YYYY-MM-DD`). */
function monthBefore(date, back) {
  let y = Number(date.slice(0, 4));
  let m = Number(date.slice(5, 7)) - back;
  while (m < 1) { m += 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/** Every string that starts with `demo_` starts with `prefix` instead, so a seeded set never clashes with another. */
function reprefix(value, prefix) {
  if (typeof value === 'string') return value.startsWith('demo_') ? `${prefix}${value.slice(5)}` : value;
  if (Array.isArray(value)) return value.map(v => reprefix(v, prefix));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, reprefix(v, prefix)]));
  return value;
}

/** The business fields both seeds set: only the ones still unset; `deliveryCommission` stays unset on purpose. */
const SETTINGS_DEFAULTS = { profitTargetPct: 25, safetyMarginPct: 10, overrunThresholdPct: 10, priceRiseAlertPct: 5 };
const PILOT_MODULES = ['monthly_plan', 'dish_analysis'];
const BASE_MODULES = ['events', 'event_logistics', 'frontdesk', 'ai_create'];
const MODULE_ORDER = ['events', 'event_logistics', 'frontdesk', 'ai_create', 'consultant_diag', 'dish_analysis', 'monthly_plan', 'menu_design', 'tables'];

/**
 * @param {object | null} business the stored business, or null
 * @returns {Record<string, unknown>} a Mongo `$set` document; empty when nothing is unset (a second run changes nothing)
 */
function businessFieldSets(business) {
  const set = {};
  if (!business) return set;
  const stored = Array.isArray(business.modules) ? business.modules : BASE_MODULES;
  if (PILOT_MODULES.some(key => !stored.includes(key))) {
    const merged = new Set([...stored, ...PILOT_MODULES]);
    set.modules = MODULE_ORDER.filter(key => merged.has(key));
  }
  if (!business.settings) {
    set.settings = { ...SETTINGS_DEFAULTS, vatRatePct: 18, dealerType: 'murshe' };
  } else {
    if (business.settings.dealerType === undefined) set['settings.dealerType'] = 'murshe';
    if (business.settings.vatRatePct === undefined) set['settings.vatRatePct'] = 18;
  }
  return set;
}

const pick = (list, suffix) => {
  const found = list.find(item => item._id.endsWith(suffix));
  if (!found) throw new Error(`demo item missing: ${suffix}`);
  return found;
};

/**
 * @param {{ now: number, ownerId: string, businessId: string, prefix: string, suppliers: object[], products: object[], recipes: object[], dishes: object[], events: object[], staffIds?: string[] }} input
 * the five lists are the base demo set already made with the same prefix (`<prefix>sup_veg`, `<prefix>prod_onion`, ...).
 */
function buildPilotDemo({ now, ownerId, businessId, prefix, suppliers, products, recipes, dishes, events, staffIds = [] }) {
  const base = { schemaVersion: 2, businessId, createdBy: ownerId };
  const stamp = { ...base, createdAt: now - 30 * DAY, updatedAt: now - 2 * DAY };
  const id = name => `${prefix}pilot_${name}`;
  const today = jerusalemDate(now);
  const lastMonth = monthBefore(today, 1);
  const twoMonthsAgo = monthBefore(today, 2);
  const thisMonth = today.slice(0, 7);
  const atNoon = date => Date.parse(`${date}T09:00:00Z`);

  const sup = key => pick(suppliers, `sup_${key}`);
  const prod = key => pick(products, `prod_${key}`);
  const dish = key => pick(dishes, `dish_${key}`);
  const rec = key => pick(recipes, `rec_${key}`);

  // ---- invoices: 4 last month, 2 this month, 3 suppliers; lines mixed by result
  const line = (productKey, quantity, unitPrice, result, extra = {}) => {
    const p = prod(productKey);
    const lineTotal = round2(quantity * unitPrice);
    return {
      printedName: p.nameHebrew, quantity, unit: p.baseUnit, unitPrice, lineTotal, price: unitPrice, needsReview: false,
      productId: p._id, supplierId: p.sources[0].supplierId, result, ...extra,
    };
  };
  const invoiceSpecs = [
    ['inv_1', 'veg', `${lastMonth}-05`, '513000001', 'A-1041', false, [line('tomato', 20, 6.4, 'updated'), line('cucumber', 15, 5.5, 'same_price'), line('onion', 30, 3.5, 'same_price')]],
    ['inv_2', 'meat', `${lastMonth}-12`, '513000002', 'B-2210', true, [line('chickenBreast', 12, 37.5, 'updated'), line('beefRib', 8, 89, 'same_price'), line('salmon', 5, 92, 'same_price')]],
    ['inv_3', 'dry', `${lastMonth}-19`, null, '', false, [line('flour', 50, 4.8, 'same_price'), line('rice', 25, 11.4, 'updated'), line('tahini', 10, 24, 'unit_pending', { unit: 'unit', needsReview: true })]],
    ['inv_4', 'veg', `${lastMonth}-26`, '513000001', 'A-1077', false, [line('eggplant', 18, 7.3, 'updated'), line('lemon', 10, 8, 'same_price')]],
    ['inv_5', 'meat', `${thisMonth}-01`, '513000002', 'B-2301', true, [line('chickenThigh', 20, 24, 'same_price'), line('lamb', 6, 78, 'same_price')]],
    ['inv_6', 'dry', `${thisMonth}-02`, '513000003', 'C-0098', false, [line('couscous', 15, 10, 'same_price'), line('sugar', 25, 5.4, 'updated')]],
    // Plan 877: VAT stated as "not included" (false, not absent) from a supplier with no tax id — the 2-row export case.
    ['inv_7', 'dry', `${lastMonth}-28`, null, 'C-0071', false, [line('rice', 10, 11.4, 'same_price'), line('sugar', 10, 5.4, 'same_price')], true],
  ];
  const invoices = invoiceSpecs.map(([key, supKey, date, taxId, number, vatIncluded, lines, vatStated], i) => {
    const s = sup(supKey);
    const invoice = {
      _id: id(key), ...stamp, createdAt: atNoon(date), updatedAt: atNoon(date), supplierId: s._id, supplierName: s.nameHebrew,
      source: i % 2 ? 'pdf' : 'photo', lines,
    };
    if (taxId) { invoice.supplierTaxId = taxId; invoice.supplierKey = `tax:${taxId}`; } else invoice.supplierKey = `name:${s.nameHebrew}`;
    if (number) invoice.invoiceNumber = number;
    invoice.invoiceDate = date;
    if (vatIncluded || vatStated) invoice.vatIncluded = vatIncluded;
    return invoice;
  });
  // Plan 881: a credit note of this month (a return to the greengrocer): negative numbers, no price change.
  const creditLine = line('tomato', -5, 6.4, 'no_price', { price: null });
  invoices.push({
    _id: id('inv_credit'), ...stamp, createdAt: atNoon(`${thisMonth}-03`), updatedAt: atNoon(`${thisMonth}-03`),
    supplierId: sup('veg')._id, supplierName: sup('veg').nameHebrew, supplierTaxId: '513000001', supplierKey: 'tax:513000001',
    invoiceNumber: 'A-CR-12', invoiceDate: `${thisMonth}-03`, source: 'photo', isCreditNote: true,
    total: round2(creditLine.lineTotal * 1.18), vatAmount: round2(creditLine.lineTotal * 0.18), lines: [creditLine],
  });
  const invoiceNet = n => round2(invoices[n].lines.reduce((sum, l) => sum + l.lineTotal, 0));

  // ---- month plans: last month open with typed actuals; two months ago closed with a history row
  const targets = { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 10 };
  const closedAt = atNoon(`${twoMonthsAgo}-28`) + 2 * DAY;
  const monthPlans = [
    {
      _id: id(`month_${lastMonth}`), ...stamp, month: lastMonth, status: 'open', targets, vatRatePct: 18, dealerType: 'murshe',
      revenue: { plan: 180000, actual: 172400 }, purchases: { actual: 56800, source: 'typed' },
      labour: { mode: 'employer', factor: 1.3, plan: 58000, actual: 57200 },
    },
    {
      _id: id(`month_${twoMonthsAgo}`), ...stamp, month: twoMonthsAgo, status: 'closed', targets, vatRatePct: 18, dealerType: 'murshe',
      revenue: { plan: 170000, actual: 168900 }, purchases: { actual: 54100, source: 'typed' },
      labour: { mode: 'employer', factor: 1.3, plan: 56000, actual: 55400 },
      closedAt, closedBy: ownerId, history: [{ action: 'closed', at: closedAt, by: ownerId, byName: 'demo-owner' }],
    },
  ];

  // ---- the standing menu: every cost source
  const menuDishSpecs = [
    ['menu_1', 'סלט עגבניות וכוסברה', 'salads', 38, { costSource: 'recipe', recipeId: dish('salsaSalad')._id }],
    ['menu_2', 'חזה עוף במרינדה', 'main', 78, { costSource: 'recipe', recipeId: dish('chickenBreast')._id }],
    ['menu_3', 'קרם שוקולד ואגוזים', 'dessert', 42, { costSource: 'recipe', recipeId: dish('chocMousse')._id }],
    ['menu_4', 'פילה סלמון בגריל', 'main', 96, { costSource: 'product', productId: prod('salmon')._id, productAmount: 0.22, productUnit: 'kg' }],
    ['menu_5', 'לימונדה ביתית', 'drink', 22, { costSource: 'typed', typedCost: 4.5 }],
    ['menu_6', 'לחם הבית', 'starter', 18, { costSource: 'units' }],
    // Plan 883: two recipes and a product in one dish.
    ['menu_7', 'דמו — פלטת עוף וסלט', 'main', 88, {
      costSource: 'components',
      components: [
        ...['chickenBreast', 'salsaSalad'].map(key => ({ kind: 'recipe', id: dish(key)._id, amount: 1, unit: dish(key).yieldUnit })),
        { kind: 'product', id: prod('salmon')._id, amount: 0.1, unit: 'kg' },
      ],
    }],
  ];
  const menuDishes = menuDishSpecs.map(([key, name, course, priceWithVat, source]) => ({
    _id: id(key), ...stamp, name, course, priceWithVat, active: true, ...source,
  }));
  // Plan 884: the salmon dish was accepted when salmon cost about 15% less, so the menu marks it as changed.
  const salmonDish = menuDishes[3];
  const acceptedCost = round2(salmonDish.productAmount * prod('salmon').sources[0].price * 0.85);
  salmonDish.costSnapshot = { cost: acceptedCost, left: round2(salmonDish.priceWithVat / 1.18 - acceptedCost), at: stamp.createdAt };

  // ---- dish sales of last month, one row per menu dish
  const sold = [210, 164, 120, 96, 305, 410, 74];
  const dishSalesMonths = [{
    _id: id(`sales_${lastMonth}`), ...stamp, month: lastMonth,
    rows: menuDishes.map((d, i) => ({
      menuDishId: d._id, nameSnapshot: d.name, sold: sold[i], returned: i === 1 ? 2 : null,
      returnReasons: i === 1 ? [{ reason: 'guest_returned', count: 2 }] : [], source: 'typed',
    })),
  }];

  // ---- plan 885: two things made from a file, so the show-source button has something to open. The stored files do not
  // resolve at any provider: the click answers calmly (storage off, or a link that fails).
  const sourceFile = (key, purpose, name) => ({
    _id: id(key), businessId, kind: 'source', purpose, name, mimeType: 'text/csv', bytes: 120, provider: 'cloudinary',
    providerId: `fv/${businessId}/source/${id(key)}.csv`, resourceType: 'raw', createdBy: ownerId, createdAt: stamp.createdAt,
  });
  const storedFiles = [
    sourceFile('file_prices', 'prices', 'price-list-demo.csv'),
    sourceFile('file_sales', 'sales', 'sales-demo.csv'),
  ];
  const dishSalesDays = [{
    _id: id(`salesday_${lastMonth}`), ...stamp, date: `${lastMonth}-15`, month: lastMonth, sourceFileId: id('file_sales'),
    rows: menuDishes.slice(0, 2).map((d, i) => ({ menuDishId: d._id, nameSnapshot: d.name, sold: 12 - i * 3, source: 'import' })),
  }];

  // ---- price history: three rows for one product, none for another
  const tomato = prod('tomato');
  const priceHistory = [
    { _id: id('ph_1'), businessId, productId: tomato._id, supplierId: tomato.sources[0].supplierId, price: 5.6, at: now - 60 * DAY, by: ownerId, source: 'manual' },
    { _id: id('ph_2'), businessId, productId: tomato._id, supplierId: tomato.sources[0].supplierId, price: 6.4, prevPrice: 5.6, changePct: 14.3, at: invoices[0].createdAt, by: ownerId, source: 'invoice', invoiceId: invoices[0]._id },
    { _id: id('ph_3'), businessId, productId: tomato._id, supplierId: tomato.sources[0].supplierId, price: 6, prevPrice: 6.4, changePct: -6.3, at: now - 9 * DAY, by: ownerId, source: 'import' },
  ];
  const noHistoryProduct = prod('cumin').nameHebrew;

  // ---- supplier orders on the wedding: sent, draft, partially received (+ its receipt)
  const wedding = pick(events, 'evt_wedding');
  const orderLine = (productKey, buyQty, unit, price) => {
    const p = prod(productKey);
    return { productId: p._id, name: p.nameHebrew, unit, buyQty, expectedPrice: round2(buyQty * price) };
  };
  const sentOf = lines => lines.map(({ expectedPrice, ...rest }) => rest);
  const sentLines = [orderLine('beefRib', 77, 'kg', 89), orderLine('chickenBreast', 30, 'kg', 36), orderLine('salmon', 12, 'kg', 92)];
  const draftLines = [orderLine('eggplant', 60, 'kg', 7), orderLine('parsley', 4, 'kg', 22)];
  const partLines = [orderLine('chickpea', 40, 'kg', 9), orderLine('tahini', 25, 'kg', 24), orderLine('flour', 50, 'kg', 4.8)];
  const total = lines => round2(lines.reduce((sum, l) => sum + l.expectedPrice, 0));
  const orderBase = { ...stamp, eventIds: [wedding._id], source: 'event' };
  const partOrderId = id('order_part');
  const purchaseOrders = [
    {
      _id: id('order_sent'), ...orderBase, supplierId: sup('meat')._id, supplierName: sup('meat').nameHebrew, status: 'sent',
      deliveryDate: jerusalemDate(now + 9 * DAY), lines: sentLines, expectedTotal: total(sentLines), sentAt: now - DAY,
      sentVia: 'whatsapp', sentLines: sentOf(sentLines), sendCount: 1,
    },
    {
      _id: id('order_draft'), ...orderBase, supplierId: sup('veg')._id, supplierName: sup('veg').nameHebrew, status: 'draft',
      deliveryDate: jerusalemDate(now + 10 * DAY), lines: draftLines, expectedTotal: total(draftLines), sendCount: 0,
    },
    {
      _id: partOrderId, ...orderBase, supplierId: sup('dry')._id, supplierName: sup('dry').nameHebrew, status: 'partially_received',
      deliveryDate: jerusalemDate(now - DAY), lines: partLines, expectedTotal: total(partLines), sentAt: now - 4 * DAY,
      sentVia: 'whatsapp', sentLines: sentOf(partLines), sendCount: 1,
    },
  ];
  const goodsReceipts = [{
    _id: id('receipt_part'), ...base, createdAt: now - DAY, updatedAt: now - DAY, supplierId: sup('dry')._id, orderId: partOrderId,
    receivedAt: now - DAY, receivedBy: 'demo-owner', closedOrder: false,
    lines: [
      { lineIndex: 0, productId: partLines[0].productId, name: partLines[0].name, unit: 'kg', orderedQty: 40, receivedQty: 40, rejectedQty: 0, outcome: 'ok', expectedPrice: 9, paidPrice: 9 },
      { lineIndex: 1, productId: partLines[1].productId, name: partLines[1].name, unit: 'kg', orderedQty: 25, receivedQty: 20, rejectedQty: 5, outcome: 'damaged', note: 'שקים קרועים', expectedPrice: 24, paidPrice: 24 },
    ],
    creditDue: 120, creditStatus: 'open',
  }];

  // ---- equipment, and the equipment the dishes ask for
  const equipmentSpecs = [
    ['eq_chafing', 'מחמם בופה (שאפינג)', 'heat_source', 2, { perGuests: 50, minQuantity: 0 }],
    ['eq_hotbox', 'קופסת חימום', 'container', 3, undefined],
    ['eq_tongs', 'צבתות הגשה', 'tool', 12, { perGuests: 20, minQuantity: 0 }],
    ['eq_gastro', 'מגש גסטרונום', 'container', 14, undefined],
  ];
  const equipment = equipmentSpecs.map(([key, nameHebrew, category, ownedQuantity, scalingRule]) => ({
    _id: id(key), ...stamp, nameHebrew, category, ownedQuantity, isConsumable: false, ...(scalingRule ? { scalingRule } : {}),
  }));
  const eq = key => id(key);

  // ---- unset-only patches on documents the base set already makes: [collection, _id, { field: value }]
  const patches = [
    ['dishes', dish('beefRib')._id, { logistics: { baseline: [
      { equipmentId: eq('eq_chafing'), quantity: 10, phase: 'service', isCritical: true, notes: '2 לכל 50 סועדים' },
      { equipmentId: eq('eq_gastro'), quantity: 8, phase: 'both', isCritical: false },
    ] } }],
    ['dishes', dish('hummus')._id, { logistics: { baseline: [{ equipmentId: eq('eq_hotbox'), quantity: 4, phase: 'service', isCritical: false }] } }],
    ['dishes', dish('chickenRice')._id, { logistics: { baseline: [{ equipmentId: eq('eq_tongs'), quantity: 6, phase: 'service', isCritical: false }] } }],
    ['dishes', dish('salmon')._id, { prepItems: [{ preparationName: 'ניקוי ופילוט סלמון', categoryName: 'דגים', quantity: 2.2, unit: 'kg' }] }],
    ['recipes', rec('marinade')._id, { par: { base: 6, byWeekday: [null, null, null, null, null, 12, null] }, shelfLifeDays: 3 }],
    ['recipes', rec('tomatoSalsa')._id, { par: { base: 8, byWeekday: [null, null, null, null, null, 14, null] }, shelfLifeDays: 2 }],
    ['recipes', rec('tahiniBase')._id, { par: { base: 5 }, shelfLifeDays: 5 }],
    ['products', prod('onion')._id, { par: { base: 20 } }],
    ['products', prod('tomato')._id, { sourceFileId: id('file_prices') }],
    ['products', prod('tomato')._id, { par: { base: 25, byWeekday: [null, null, null, null, null, 40, null] } }],
    ['products', prod('chickenBreast')._id, { par: { base: 15 } }],
    // Plan 881: a purchase unit that names its supplier and barcode, and a unit still waiting for its amount.
    ['products', prod('rice')._id, { purchaseOptions: [
      { unitSymbol: 'שק', conversionRate: 10, uom: 'kg', priceOverride: 105, supplierIds: [sup('dry')._id], barcode: '7290000008815' },
    ] }],
    ['products', prod('tahini')._id, { pendingUnits: [
      { unitSymbol: 'unit', price: 24, supplierId: sup('dry')._id, at: atNoon(`${lastMonth}-19`), invoiceId: id('inv_3') },
    ] }],
  ];

  // ---- events dated today: one reaches preparations, one has no prep lines
  const corporate = pick(events, 'evt_corporate');
  const todayEvent = (key, name, sections) => ({
    ...corporate, _id: id(key), name, eventDate: today, stage: 'ordering', sections,
  });
  const withPrep = todayEvent('evt_today_prep', 'דמו — אירוע היום עם הכנות', corporate.sections.map((s, n) => ({ ...s, _id: id(`evt_today_prep_s${n + 1}`) })));
  const withoutPrep = todayEvent('evt_today_empty', 'דמו — אירוע היום בלי הכנות', [{ _id: id('evt_today_empty_s1'), name: 'פתיחה', sortOrder: 0, items: [] }]);
  // Plan 877: no dishes, no guests, and the equipment rules start at 0, so nothing reaches it (card ㉛: the empty loading list).
  const noEquipment = {
    ...todayEvent('evt_today_no_equipment', 'דמו — אירוע בלי ציוד', [{ _id: id('evt_today_no_equipment_s1'), name: 'פתיחה', sortOrder: 0, items: [] }]),
    guestCount: 0,
  };
  // Plan 880: two events already done - one still owes money, one is fully paid (so the done mark and the open payments show).
  const pastEvent = (key, name, daysAgo, gross, money) => {
    const { deposit: _deposit, payments: _payments, ...rest } = corporate;
    const revenue = round2(gross / 1.18);
    const profit = round2(revenue - corporate.pricing.foodCost - corporate.extraCosts.amount);
    return {
      ...rest,
      _id: id(key), name, eventDate: jerusalemDate(now - daysAgo * DAY), stage: 'finished',
      stageHistory: [...corporate.stageHistory, { ...corporate.stageHistory.at(-1), stage: 'finished', at: now - daysAgo * DAY }],
      sections: corporate.sections.map((s, n) => ({ ...s, _id: id(`${key}_s${n + 1}`) })),
      pricing: { ...corporate.pricing, revenue, grossRevenue: gross, profit, profitPct: round2((profit / revenue) * 100) },
      ...money,
    };
  };
  const pastOpen = pastEvent('evt_past_open', 'דמו — אירוע שבוצע עם יתרה', 5, 10000, {
    deposit: { amount: 3000, date: jerusalemDate(now - 20 * DAY) },
    payments: [{ _id: id('evt_past_open_pay'), amount: 7000, dueDate: jerusalemDate(now - 3 * DAY) }],
  });
  const pastPaid = pastEvent('evt_past_paid', 'דמו — אירוע שבוצע ושולם', 9, 6000, {
    payments: [{ _id: id('evt_past_paid_pay'), amount: 6000, paidDate: jerusalemDate(now - 8 * DAY), method: 'transfer' }],
  });
  const menuEvents = [withPrep, withoutPrep, noEquipment, pastOpen, pastPaid];

  // ---- stock count: two products counted, one never counted
  const stockCounts = [{
    _id: id('count_1'), ...stamp, countedAt: now - 3 * DAY, status: 'final', source: 'manual', finalAt: now - 3 * DAY + HOUR, finalBy: ownerId,
    lines: [
      { productId: prod('onion')._id, quantity: 12, unit: 'kg', baseQuantity: 12 },
      { productId: prod('tomato')._id, quantity: 9, unit: 'kg', baseQuantity: 9 },
    ],
  }];

  // ---- plan 882: a menu import left open - a dish the book has, a name close to three, and a new one. No menu picture.
  const menuRow = (rowId, name, extra = {}) => ({ id: rowId, name, description: '', selected: false, state: 'idle', ...extra });
  const exact = dish('chickenBreast');
  const menuImports = [{
    _id: id('menu_import_1'), ...stamp, fileName: 'menu-demo.jpg', done: false,
    rows: [menuRow(1, exact.nameHebrew, { linkedRecipeId: exact._id }), menuRow(2, 'שוקולד'), menuRow(3, 'שקשוקה')],
  }];

  return {
    invoices, monthPlans, menuDishes, dishSalesMonths, priceHistory, purchaseOrders, goodsReceipts, equipment, menuEvents, stockCounts, storedFiles, dishSalesDays,
    menuImports,
    patches,
    notes: { lastMonth, twoMonthsAgo, noHistoryProduct, historyProduct: tomato.nameHebrew, neverCountedProduct: prod('chickenBreast').nameHebrew, invoiceNet: invoiceNet(0), staffIds },
  };
}

/** The collections `buildPilotDemo` fills, in insert order. */
const PILOT_COLLECTIONS = ['invoices', 'monthPlans', 'menuDishes', 'dishSalesMonths', 'priceHistory', 'purchaseOrders', 'goodsReceipts', 'equipment', 'menuEvents', 'stockCounts', 'storedFiles', 'dishSalesDays', 'menuImports'];

/** An empty list counts as unset (plan 881: the base products start with no purchase units). */
const isUnset = value => value === undefined || (Array.isArray(value) && value.length === 0);

/** Applies the unset-only patches to copies of the base documents, so they can be validated the way they will be stored. */
function applyPatches(data, patches) {
  const out = { ...data };
  for (const [collection, docId, fields] of patches) {
    out[collection] = out[collection].map(doc => {
      if (doc._id !== docId) return doc;
      const set = Object.entries(fields).filter(([key]) => isUnset(doc[key]));
      return { ...doc, ...Object.fromEntries(set) };
    });
  }
  return out;
}

/** Sets each patched field on its document only when that field is still unset; returns how many fields it set (or would set). */
async function writePatches(db, patches, { write }) {
  let count = 0;
  for (const [collection, docId, fields] of patches) {
    for (const [path, value] of Object.entries(fields)) {
      const filter = { _id: docId, $or: [{ [path]: { $exists: false } }, { [path]: { $size: 0 } }] };
      if (write) {
        count += (await db.collection(collection).updateOne(filter, { $set: { [path]: value } })).modifiedCount;
      } else if (await db.collection(collection).countDocuments(filter)) {
        count += 1;
      }
    }
  }
  return count;
}

/** Sets the unset business fields (modules, VAT, dealer type); returns the field names it set (or would set). */
async function writeBusinessFields(db, businessId, { write }) {
  const business = await db.collection('businesses').findOne({ _id: businessId });
  const set = businessFieldSets(business);
  const names = Object.keys(set);
  if (write && names.length) await db.collection('businesses').updateOne({ _id: businessId }, { $set: set });
  return names;
}

module.exports = { isUnset, buildPilotDemo, businessFieldSets, reprefix, applyPatches, monthBefore, writePatches, writeBusinessFields, PILOT_COLLECTIONS, SETTINGS_DEFAULTS };
