'use strict';
/**
 * Plan 1011: what the operator assistant may do. One row per action in `actions.json`; changing what it may do is
 * changing one `mode` there. The policy only narrows: `can` (utils/permissions) and the data API decide after it.
 */
const FILE_ROWS = require('./actions.json');

/** The roles that may change money (`editMoney` in utils/permissions). */
const MONEY_ROLES = new Set(['owner', 'consultant']);

/** Where the member does by hand what the assistant may not. */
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
  wasteEntries: '/inventory/waste',
  requests: '/requests',
  conversations: '/inbox',
  eventQuotes: '/menu-library',
  taxonomyTerms: '/settings',
});

function pageFor(entity, kind) {
  if (kind === 'restore') return '/trash';
  return PAGE_OF[entity] ?? '/dashboard';
}

/** Plan 1017: emptying the Trash, permanent delete and bulk delete. No file may turn one of them on. */
const NEVER_IDS = Object.freeze(['X1', 'X2', 'X3']);

function checkNeverRows(rows) {
  const refuse = (id, why) => {
    throw Object.assign(new Error(`policy_invalid: ${id}: ${why}`), { code: 'policy_invalid' });
  };
  for (const id of NEVER_IDS) {
    if (rows.find(row => row.id === id)?.fixed !== true) refuse(id, 'must be there as a fixed row');
  }
  for (const row of rows) {
    if (row.fixed && !NEVER_IDS.includes(row.id)) refuse(row.id, 'cannot be fixed');
    if (NEVER_IDS.includes(row.id) && row.mode !== 'off') refuse(row.id, 'can never be on');
  }
}

/** Plan 1024: more trash steps than this in one turn is a bulk delete, which is the never row X3. */
const BULK_TRASH_MAX = 3;
const BULK_TRASH_REFUSAL = Object.freeze({ error: 'action_off', action: 'X3', page: '/trash' });

/** @param {{ id: string, entity: string | null, kind: string, mode: string, roles: string[], money: boolean, route?: string, label: string }[]} rows */
function createPolicy(rows) {
  checkNeverRows(rows);
  const policyFor = id => rows.find(row => row.id === id) ?? null;

  /** The rows of one entity and kind, then the rows of that kind that hold for every entity. */
  const actionsFor = ({ entity, kind }) => [
    ...rows.filter(row => row.kind === kind && row.entity === entity && entity !== null),
    ...rows.filter(row => row.kind === kind && row.entity === null),
  ];

  const enabledActions = role => rows.filter(row => row.mode !== 'off' && row.roles.includes(role));

  /** @returns `{ ok: true, action }` or `{ ok: false, error, page? }`. */
  function decide({ entity, kind, role, touchesMoney = false }) {
    const found = actionsFor({ entity, kind });
    const row = (touchesMoney && found.find(r => r.money)) || found.find(r => !r.money);
    if (!row || row.mode === 'off') return { ok: false, error: 'action_off', page: pageFor(entity, kind) };
    if (touchesMoney && !MONEY_ROLES.has(role)) return { ok: false, error: 'money_forbidden' };
    if (!row.roles.includes(role)) return { ok: false, error: 'forbidden' };
    return { ok: true, action: row };
  }

  /** One action by its id: `{ ok: true, action }` or `{ ok: false, error, page? }`. */
  function decideAction(id, role) {
    const row = policyFor(id);
    if (!row) return { ok: false, error: 'action_off', page: '/dashboard' };
    if (row.mode === 'off') return { ok: false, error: 'action_off', page: pageFor(row.entity, row.kind) };
    if (!row.roles.includes(role)) return { ok: false, error: 'forbidden' };
    return { ok: true, action: row };
  }

  return { policyFor, actionsFor, enabledActions, decide, decideAction, pageFor };
}

let current = createPolicy(FILE_ROWS);

module.exports = {
  BULK_TRASH_MAX,
  BULK_TRASH_REFUSAL,
  createPolicy,
  pageFor,
  policyFor: id => current.policyFor(id),
  actionsFor: query => current.actionsFor(query),
  enabledActions: role => current.enabledActions(role),
  decide: query => current.decide(query),
  decideAction: (id, role) => current.decideAction(id, role),
  _useRowsForTests: rows => { current = createPolicy(rows); },
  _resetForTests: () => { current = createPolicy(FILE_ROWS); },
};
