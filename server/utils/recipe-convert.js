'use strict';
/**
 * Plan 914: turning a preparation into a dish (or back) keeps the record's `_id`.
 * The document moves to the other collection in one request and the business's saved events that use it
 * get the new `recipeType`, so nothing that points at the id points at nothing. Reads and writes stay in one business (INV-1).
 */

const { disposeDoc, isMasterClone } = require('../jobs/purge-deleted');

const KIND_OF = { recipes: 'preparation', dishes: 'dish' };

/**
 * Moves `existing` (a live doc of `from`) to `to` with the same `_id`. A copy of a shared item becomes an own item
 * (`_masterId` = its own `_id`, `_userModified: true`) and leaves a stub in `from`. Event items of the business with
 * this `recipeId` get the new `recipeType`. A duplicate-key error from the insert is thrown as is (code 11000).
 */
async function convertRecipeKind(db, existing, from, to, now = Date.now()) {
  const { _id, businessId } = existing;
  const copy = { ...existing };
  if (isMasterClone(existing)) {
    copy._masterId = _id;
    copy._userModified = true;
  }
  await db.collection(to).insertOne(copy);
  await disposeDoc(db.collection(from), existing, now);
  await db.collection('menuEvents').updateMany(
    { businessId, 'sections.items.recipeId': _id },
    { $set: { 'sections.$[].items.$[it].recipeType': KIND_OF[to] } },
    { arrayFilters: [{ 'it.recipeId': _id }] }
  );
  return copy;
}

module.exports = { convertRecipeKind, KIND_OF };
