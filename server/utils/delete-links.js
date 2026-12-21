'use strict';
/**
 * Plan 913: remember what a delete took away so a restore from the bin can put it back.
 *  - A product delete unlinks its lines in recipes and dishes (unlinkProductFromRecipes); relinkProductLines
 *    links them again (plan 966).
 *  - A supplier delete pulls its prices off products (unlinkSupplierRemembering); relinkSupplier puts them back.
 * Every read and write stays inside one business (INV-1). The snapshot is server-written, never taken from a request.
 */

const MAX_LINES = 2000;
const MAX_SOURCES = 500;
const LINE_COLLECTIONS = ['recipes', 'dishes'];
const LIVE = { deletedAt: { $exists: false } };

/** Thrown when an unlink is refused; `body` is what the route answers with `status`. */
class DeleteLinksRefusal extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.body = body;
  }
}

/**
 * Unlinks every line that points at `product` in the business's live recipes and dishes (plan 966): the line stays,
 * with its name, amount, unit and note, but no link, no supplier and no cost, marked with `removedProductId`.
 * `canEdit(collection, doc)` must answer true for each document first (it may send the 403 itself);
 * a false answer throws `DeleteLinksRefusal(403)` with nothing changed. Over MAX_LINES: refused (409), nothing changed.
 * Returns the lines as they were: { collection, docId, index, line, kept }; `kept` tells the restore the line stayed.
 */
async function unlinkProductFromRecipes(db, scope, product, canEdit) {
  const productId = product._id;
  const entries = [];
  const docsByCollection = [];
  for (const collection of LINE_COLLECTIONS) {
    const docs = await db.collection(collection)
      .find({ ...scope, ...LIVE, 'ingredients.referenceId': productId })
      .toArray();
    docsByCollection.push([collection, docs]);
    for (const doc of docs) {
      if (canEdit && !canEdit(collection, doc)) throw new DeleteLinksRefusal(403, { error: 'Forbidden' });
      (doc.ingredients || []).forEach((line, index) => {
        if (line && line.referenceId === productId) {
          entries.push({ collection, docId: doc._id, index, line, kept: true });
        }
      });
    }
  }
  if (entries.length > MAX_LINES) {
    throw new DeleteLinksRefusal(409, { error: 'Product is used in too many recipe lines to remove at once', lineCount: entries.length });
  }
  const now = Date.now();
  for (const [collection, docs] of docsByCollection) {
    for (const doc of docs) {
      const lines = (doc.ingredients || []).map(line => {
        if (!line || line.referenceId !== productId) return line;
        const { referenceId, type, supplierId, ...rest } = line;
        const nameSnapshot = line.nameSnapshot || product.nameHebrew;
        return { ...rest, ...(nameSnapshot && { nameSnapshot }), calculatedCost: 0, removedProductId: productId };
      });
      await db.collection(collection).updateOne(
        { _id: doc._id, businessId: doc.businessId },
        { $set: { ingredients: lines, updatedAt: now } }
      );
    }
  }
  return entries;
}

/** The unlinked line with its old link, supplier and cost back; the chef's amount, unit and note stay. */
function relinkedLine(current, remembered) {
  const { removedProductId, ...line } = current;
  for (const field of ['referenceId', 'type', 'supplierId', 'calculatedCost']) {
    if (remembered[field] !== undefined) line[field] = remembered[field];
  }
  return line;
}

/**
 * Links the remembered lines of `product.removedFromRecipes` again. A document that is gone or in the bin is skipped,
 * as is a line the chef re-linked or deleted. An entry without `kept` was stripped out before plan 966: it is put back
 * by position (index clamped to the line count) when its document has no line for the product.
 * Returns { restored, skipped } (counts of lines).
 */
async function relinkProductLines(db, scope, product) {
  const remembered = Array.isArray(product.removedFromRecipes) ? product.removedFromRecipes : [];
  const groups = new Map();
  for (const entry of remembered) {
    if (!LINE_COLLECTIONS.includes(entry.collection)) continue;
    const key = `${entry.collection}:${entry.docId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  let restored = 0;
  let skipped = 0;
  const now = Date.now();
  for (const entries of groups.values()) {
    const { collection, docId } = entries[0];
    const doc = await db.collection(collection).findOne({ _id: docId, ...scope, ...LIVE });
    if (!doc) {
      skipped += entries.length;
      continue;
    }
    const lines = [...(doc.ingredients || [])];
    // Read before any change, so the first line put back does not stop the second.
    const hadProductLine = lines.some(line => line && line.referenceId === product._id);
    let changed = false;
    for (const entry of [...entries].sort((a, b) => a.index - b.index)) {
      const at = lines.findIndex(line => line && line._id === entry.line._id);
      if (at >= 0 && !lines[at].referenceId && lines[at].removedProductId === product._id) {
        lines[at] = relinkedLine(lines[at], entry.line);
      } else if (at < 0 && !entry.kept && !hadProductLine) {
        lines.splice(Math.min(entry.index, lines.length), 0, entry.line);
      } else {
        skipped += 1;
        continue;
      }
      restored += 1;
      changed = true;
    }
    if (!changed) continue;
    await db.collection(collection).updateOne(
      { _id: doc._id, businessId: doc.businessId },
      { $set: { ingredients: lines, updatedAt: now } }
    );
  }
  return { restored, skipped };
}

/**
 * Pulls the supplier out of the business's products and returns what it pulled: { productId, source }.
 * Over MAX_SOURCES products: refused (409), nothing changed.
 */
async function unlinkSupplierRemembering(db, businessId, supplierId) {
  const products = await db.collection('products')
    .find({ businessId, 'sources.supplierId': supplierId })
    .toArray();
  const entries = [];
  for (const p of products) {
    for (const source of p.sources || []) {
      if (source.supplierId === supplierId) entries.push({ productId: p._id, source });
    }
  }
  if (entries.length > MAX_SOURCES) {
    throw new DeleteLinksRefusal(409, { error: 'Supplier is linked to too many products to remove at once', productCount: entries.length });
  }
  if (products.length) {
    await db.collection('products').updateMany(
      { businessId, 'sources.supplierId': supplierId },
      { $pull: { sources: { supplierId } }, $set: { updatedAt: Date.now() } }
    );
  }
  return entries;
}

/**
 * Pushes each remembered source back into its product when the product is live and has no source for the supplier.
 * Returns { restored, skipped } (counts of sources).
 */
async function relinkSupplier(db, businessId, supplier) {
  const remembered = Array.isArray(supplier.unlinkedFromProducts) ? supplier.unlinkedFromProducts : [];
  let restored = 0;
  let skipped = 0;
  for (const { productId, source } of remembered) {
    const r = await db.collection('products').updateOne(
      { _id: productId, businessId, ...LIVE, 'sources.supplierId': { $ne: supplier._id } },
      { $push: { sources: source }, $set: { updatedAt: Date.now() } }
    );
    if (r.modifiedCount) restored += 1; else skipped += 1;
  }
  return { restored, skipped };
}

module.exports = {
  DeleteLinksRefusal,
  unlinkProductFromRecipes,
  relinkProductLines,
  unlinkSupplierRemembering,
  relinkSupplier,
};
