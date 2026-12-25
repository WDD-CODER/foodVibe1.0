'use strict';
/**
 * Plan 1015: one small made-up business for the scenario evals. Fixed ids and times, so a request to the model is the
 * same on every run. The documents follow the entity schemas; nothing here is real data.
 */
const AT = Date.UTC(2026, 0, 1);

function base(businessId, userId) {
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
      product('eval_prod_cherry', 'עגבניות שרי', 'kg', { categories: ['vegetables'] }),
      product('eval_prod_onion', 'בצל יבש', 'kg', { categories: ['vegetables'], minStockLevel: 4 }),
      product('eval_prod_lemon', 'לימון', 'unit', { categories: ['fruits'] }),
    ],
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
    })],
  };
}

const FIXTURES = Object.freeze({ base });

/** @returns the documents of fixture `name` by collection, a new copy on every call. */
function buildFixture(name, { businessId, userId }) {
  if (!Object.hasOwn(FIXTURES, name)) throw new Error(`unknown fixture ${name}`);
  return FIXTURES[name](businessId, userId);
}

module.exports = { buildFixture };
