'use strict';
/**
 * business-slice.js — which rows of a backup belong to ONE business (plan 793). Pure, no database.
 * sliceBusiness({ name: docs[] }, businessId) → { rows: { name: docs[] }, skipped: [{ name, reason }] }
 */
const MASTER = '__master__';
const GLOBAL_COLLECTIONS = ['migrations', 'MASTER_META'];
const USER_LINKED = ['notifications', 'DICTIONARY_OVERRIDES'];

function sliceBusiness(collections, businessId) {
  if (typeof businessId !== 'string' || businessId.trim() === '' || businessId === MASTER) {
    throw new Error('A real business id is required (not empty, not __master__).');
  }
  const rows = {};
  const skipped = [];
  const userIds = new Set(
    ((collections && collections.users) || []).filter(u => u && u.businessId === businessId).map(u => String(u._id))
  );
  for (const [name, docs] of Object.entries(collections || {})) {
    const list = Array.isArray(docs) ? docs : [];
    if (GLOBAL_COLLECTIONS.includes(name)) {
      skipped.push({ name, reason: 'global, not per business' });
    } else if (name === 'businesses') {
      rows[name] = list.filter(d => d && String(d._id) === businessId);
    } else if (USER_LINKED.includes(name)) {
      rows[name] = list.filter(d => d && d.userId != null && userIds.has(String(d.userId)));
    } else if (list.length > 0 && !list.some(d => d && typeof d === 'object' && 'businessId' in d) && name !== 'users') {
      skipped.push({ name, reason: 'not business-scoped (unknown collection)' });
    } else {
      rows[name] = list.filter(d => d && d.businessId === businessId);
    }
  }
  return { rows, skipped };
}

module.exports = { sliceBusiness };
