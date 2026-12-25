'use strict';
/**
 * Plan 1011: the one place that says what the operator assistant may do. The rows are `actions.json`; changing what the
 * assistant may do is changing one value there. It only narrows: `can` (permissions) and the data API still decide.
 */
const ROWS = require('./actions.json');

const PAGE_OF = Object.freeze({
  products: '/inventory/list',
  recipes: '/recipe-book',
  dishes: '/recipe-book',
  suppliers: '/suppliers/list',
  clients: '/clients',
  venues: '/venues/list',
  equipment: '/inventory/equipment',
  menuEvents: '/menu-library',
  eventTemplates: '/menu-library',
  purchaseOrders: '/inventory/reorder',
  stockAreas: '/inventory/count',
  taxonomyTerms: '/settings',
});

const mayChangeMoney = role => role === 'owner' || role === 'consultant';

/** The page where the member does by hand what the assistant may not. */
function pageFor(entity, kind) {
  if (kind === 'restore') return '/trash';
  return Object.hasOwn(PAGE_OF, entity) ? PAGE_OF[entity] : '/dashboard';
}

function createPolicy(rows) {
  const policyFor = id => rows.find(row => row.id === id) ?? null;

  const actionsFor = ({ entity, kind }) =>
    rows.filter(row => row.kind === kind && (row.entity === entity || row.entity === null));

  const enabledActions = role => rows.filter(row => row.mode !== 'off' && row.roles.includes(role));

  /** @returns `{ ok: true, action }` or `{ ok: false, error: 'action_off', page }` / `money_forbidden` / `forbidden`. */
  function decide({ entity, kind, role, touchesMoney = false }) {
    const matching = actionsFor({ entity, kind });
    const row = (touchesMoney && matching.find(r => r.money)) || matching.find(r => !r.money);
    if (!row || row.mode === 'off') return { ok: false, error: 'action_off', page: pageFor(entity, kind) };
    if (touchesMoney && !mayChangeMoney(role)) return { ok: false, error: 'money_forbidden' };
    if (!row.roles.includes(role)) return { ok: false, error: 'forbidden' };
    return { ok: true, action: row };
  }

  return { policyFor, actionsFor, enabledActions, decide, pageFor };
}

let current = createPolicy(ROWS);

module.exports = {
  createPolicy,
  mayChangeMoney,
  pageFor,
  policyFor: id => current.policyFor(id),
  actionsFor: query => current.actionsFor(query),
  enabledActions: role => current.enabledActions(role),
  decide: query => current.decide(query),
  _useRowsForTests(rows) {
    current = createPolicy(rows);
  },
  _resetForTests() {
    current = createPolicy(ROWS);
  },
};
