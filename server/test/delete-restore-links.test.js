'use strict';
/**
 * Plan 913: a delete remembers what it took away and the restore from the bin puts it back
 * (product -> recipe/dish lines, supplier -> product prices); a client that events use is never deleted.
 * In-memory test DB only (helpers/app).
 */

const request = require('supertest');
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');

let app;

beforeAll(async () => {
  app = await buildTestApp();
}, 60000);

afterAll(async () => {
  await teardownTestApp();
});

beforeEach(async () => {
  const db = testDb();
  const collections = await db.listCollections().toArray();
  await Promise.all(
    collections
      .filter(c => c.type === 'collection')
      .map(c => db.collection(c.name).deleteMany({}))
  );
});

const OWNER = { userId: 'userA', businessId: 'b_userA', businessRole: 'owner' };
const bearer = (user = OWNER) => `Bearer ${signTestToken(user)}`;
const base = { userId: 'userA', businessId: 'b_userA' };
const line = (_id, referenceId, extra = {}) => ({ _id, referenceId, type: 'product', amount: 1, unit: 'kg', ...extra });
const lemonLine = (n) => line(`L${n}`, 'lemon', { nameSnapshot: 'לימון' });
const other = (n) => line(`O${n}`, `other${n}`);

async function linesOf(collection, _id) {
  const doc = await testDb().collection(collection).findOne({ _id });
  return doc.ingredients;
}

describe('product delete with ?removeFromRecipes=true, then restore', () => {
  async function seedLemon() {
    await testDb().collection('products').insertOne({ _id: 'lemon', ...base, nameHebrew: 'לימון', sources: [] });
    const recipes = [];
    for (let i = 0; i < 19; i++) recipes.push({ _id: `r${i}`, ...base, nameHebrew: `מתכון ${i}`, ingredients: [other(1), lemonLine(`r${i}`), other(2)] });
    const dishes = [];
    for (let i = 0; i < 38; i++) dishes.push({ _id: `d${i}`, ...base, nameHebrew: `מנה ${i}`, ingredients: [lemonLine(`d${i}`), other(3)] });
    await testDb().collection('recipes').insertMany(recipes);
    await testDb().collection('dishes').insertMany(dishes);
  }

  const deleteLemon = () =>
    request(app).delete('/api/v1/data/products/lemon?removeFromRecipes=true').set('Authorization', bearer());
  const restoreLemon = () => request(app).put('/api/v1/data/products/lemon/restore').set('Authorization', bearer());

  async function allLines() {
    const all = [];
    for (const c of ['recipes', 'dishes']) {
      for (const d of await testDb().collection(c).find({}).toArray()) all.push(...d.ingredients);
    }
    return all;
  }

  it('keeps 57 lines unlinked with their name, amount and unit, and restore links them again', async () => {
    await seedLemon();
    const full = line('Lr0', 'lemon', { nameSnapshot: 'לימון', amount: 3, unit: 'unit', calculatedCost: 6, supplierId: 's1', note: 'טרי' });
    await testDb().collection('recipes').updateOne({ _id: 'r0' }, { $set: { 'ingredients.1': full } });

    expect((await deleteLemon()).status).toBe(200);
    const lines = await allLines();
    expect(lines.filter(l => l.referenceId === 'lemon')).toHaveLength(0);
    const removed = lines.filter(l => l.removedProductId === 'lemon');
    expect(removed).toHaveLength(57);
    for (const l of removed) {
      expect(l).toMatchObject({ nameSnapshot: 'לימון', calculatedCost: 0 });
      expect(l.referenceId).toBeUndefined();
      expect(l.type).toBeUndefined();
    }
    expect((await linesOf('recipes', 'r0'))[1]).toEqual({
      _id: 'Lr0', amount: 3, unit: 'unit', note: 'טרי', nameSnapshot: 'לימון', calculatedCost: 0, removedProductId: 'lemon',
    });
    const trashed = await testDb().collection('products').findOne({ _id: 'lemon' });
    expect(trashed.deletedAt).toBeDefined();
    expect(trashed.removedFromRecipes).toHaveLength(57);

    const res = await restoreLemon();
    expect(res.status).toBe(200);
    expect(res.body.removedFromRecipes).toBeUndefined();
    const back = await allLines();
    expect(back.filter(l => l.referenceId === 'lemon')).toHaveLength(57);
    expect(back.filter(l => l.removedProductId)).toHaveLength(0);
    expect((await linesOf('recipes', 'r0'))[1]).toEqual(full);
    const live = await testDb().collection('products').findOne({ _id: 'lemon' });
    expect(live.deletedAt).toBeUndefined();
    expect(live.removedFromRecipes).toBeUndefined();
  });

  it('a recipe keeps its line count, and a line with no name snapshot gets the product name', async () => {
    await seedLemon();
    await testDb().collection('recipes').insertOne({
      _id: 'tahini', ...base, nameHebrew: 'טחינה ירוקה',
      ingredients: [other(1), other(2), line('Lt', 'lemon'), other(3), other(4), other(5), other(6)],
    });
    await deleteLemon();
    const kept = await linesOf('recipes', 'tahini');
    expect(kept).toHaveLength(7);
    expect(kept[2]).toMatchObject({ _id: 'Lt', nameSnapshot: 'לימון', removedProductId: 'lemon' });
  });

  it('a restore keeps the chef\'s edits and leaves deleted, re-linked and binned lines alone', async () => {
    await seedLemon();
    await deleteLemon();
    const recipes = testDb().collection('recipes');
    await recipes.updateOne({ _id: 'r0' }, { $set: { deletedAt: 5 } });
    await recipes.updateOne({ _id: 'r1' }, { $pull: { ingredients: { _id: 'Lr1' } } });
    await recipes.updateOne({ _id: 'r2' }, {
      $set: { 'ingredients.1.referenceId': 'lime' },
      $unset: { 'ingredients.1.removedProductId': '' },
    });
    await recipes.updateOne({ _id: 'r3' }, { $set: { 'ingredients.1.amount': 9 } });

    expect((await restoreLemon()).status).toBe(200);
    expect((await linesOf('recipes', 'r0'))[1].referenceId).toBeUndefined();
    expect((await linesOf('recipes', 'r1')).map(l => l._id)).toEqual(['O1', 'O2']);
    expect((await linesOf('recipes', 'r2'))[1]).toMatchObject({ _id: 'Lr2', referenceId: 'lime' });
    expect((await linesOf('recipes', 'r3'))[1]).toMatchObject({ referenceId: 'lemon', amount: 9 });
  });

  it('a line stripped before plan 966 comes back by position, unless the recipe has one for the product', async () => {
    const entry = (docId) => ({ collection: 'recipes', docId, index: 1, line: lemonLine(docId) });
    await testDb().collection('products').insertOne({
      _id: 'lemon', ...base, nameHebrew: 'לימון', sources: [], deletedAt: 5, removedFromRecipes: [entry('a'), entry('b')],
    });
    await testDb().collection('recipes').insertMany([
      { _id: 'a', ...base, ingredients: [other(1), other(2)] },
      { _id: 'b', ...base, ingredients: [line('mine', 'lemon')] },
    ]);
    expect((await restoreLemon()).status).toBe(200);
    expect((await linesOf('recipes', 'a')).map(l => l._id)).toEqual(['O1', 'La', 'O2']);
    expect((await linesOf('recipes', 'b')).map(l => l._id)).toEqual(['mine']);
  });

  it('without the flag a product in use still answers 409 and nothing changes', async () => {
    await seedLemon();
    const res = await request(app).delete('/api/v1/data/products/lemon').set('Authorization', bearer());
    expect(res.status).toBe(409);
    expect(await linesOf('dishes', 'd0')).toHaveLength(2);
    expect((await testDb().collection('products').findOne({ _id: 'lemon' })).deletedAt).toBeUndefined();
  });

  it('a staff member who may not edit one recipe is refused and nothing changes', async () => {
    const staff = { userId: 'st1', businessId: 'b_userA', businessRole: 'staff' };
    await testDb().collection('products').insertOne({ _id: 'lemon', ...base, createdBy: 'st1', nameHebrew: 'לימון', sources: [] });
    await testDb().collection('recipes').insertMany([
      { _id: 'mine', ...base, createdBy: 'st1', ingredients: [lemonLine('a')] },
      { _id: 'notmine', ...base, createdBy: 'userA', ingredients: [lemonLine('b')] },
    ]);
    const res = await request(app).delete('/api/v1/data/products/lemon?removeFromRecipes=true').set('Authorization', bearer(staff));
    expect(res.status).toBe(403);
    expect(await linesOf('recipes', 'mine')).toHaveLength(1);
    expect(await linesOf('recipes', 'notmine')).toHaveLength(1);
    expect((await testDb().collection('products').findOne({ _id: 'lemon' })).deletedAt).toBeUndefined();
  });
});

describe('supplier delete, then restore', () => {
  it('remembers the ₪10.00 source, and restore puts it back (a 2 kg line keeps calculatedCost 20)', async () => {
    await testDb().collection('suppliers').insertOne({ _id: 's1', ...base, nameHebrew: 'ספק' });
    await testDb().collection('products').insertOne({ _id: 'p1', ...base, nameHebrew: 'מוצר', sources: [{ supplierId: 's1', price: 10 }] });
    await testDb().collection('recipes').insertOne({ _id: 'r1', ...base, ingredients: [line('x', 'p1', { amount: 2, calculatedCost: 20 })] });

    const del = await request(app).delete('/api/v1/data/suppliers/s1').set('Authorization', bearer());
    expect(del.status).toBe(200);
    expect((await testDb().collection('products').findOne({ _id: 'p1' })).sources).toEqual([]);
    const trashed = await testDb().collection('suppliers').findOne({ _id: 's1' });
    expect(trashed.unlinkedFromProducts).toEqual([{ productId: 'p1', source: { supplierId: 's1', price: 10 } }]);

    const res = await request(app).put('/api/v1/data/suppliers/s1/restore').set('Authorization', bearer());
    expect(res.status).toBe(200);
    const product = await testDb().collection('products').findOne({ _id: 'p1' });
    expect(product.sources).toEqual([{ supplierId: 's1', price: 10 }]);
    expect((await testDb().collection('suppliers').findOne({ _id: 's1' })).unlinkedFromProducts).toBeUndefined();
    expect((await linesOf('recipes', 'r1'))[0].calculatedCost).toBe(20);
  });

  it('does not add a second source when the product already has one for the supplier', async () => {
    await testDb().collection('suppliers').insertOne({ _id: 's1', ...base, nameHebrew: 'ספק' });
    await testDb().collection('products').insertOne({ _id: 'p1', ...base, nameHebrew: 'מוצר', sources: [{ supplierId: 's1', price: 10 }] });
    await request(app).delete('/api/v1/data/suppliers/s1').set('Authorization', bearer());
    await testDb().collection('products').updateOne({ _id: 'p1' }, { $push: { sources: { supplierId: 's1', price: 12 } } });
    await request(app).put('/api/v1/data/suppliers/s1/restore').set('Authorization', bearer());
    expect((await testDb().collection('products').findOne({ _id: 'p1' })).sources).toEqual([{ supplierId: 's1', price: 12 }]);
  });
});

describe('client delete', () => {
  async function seedClient() {
    await testDb().collection('clients').insertOne({ _id: 'c1', ...base, name: 'לקוח' });
    await testDb().collection('menuEvents').insertMany([1, 2, 3].map(n => ({ _id: `e${n}`, ...base, clientId: 'c1' })));
  }

  it('answers 409 CLIENT_IN_USE with eventCount 3 and keeps the client live', async () => {
    await seedClient();
    const res = await request(app).delete('/api/v1/data/clients/c1').set('Authorization', bearer());
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'CLIENT_IN_USE', messageKey: 'client_in_use', eventCount: 3 });
    expect((await testDb().collection('clients').findOne({ _id: 'c1' })).deletedAt).toBeUndefined();
  });

  it('refuses ?permanent=true too', async () => {
    await seedClient();
    const res = await request(app).delete('/api/v1/data/clients/c1?permanent=true').set('Authorization', bearer());
    expect(res.status).toBe(409);
    expect(res.body.eventCount).toBe(3);
    expect(await testDb().collection('clients').findOne({ _id: 'c1' })).not.toBeNull();
  });

  it('deletes a client whose events were moved (no live event points at it)', async () => {
    await seedClient();
    await testDb().collection('menuEvents').updateMany({}, { $set: { clientId: 'c2' } });
    const res = await request(app).delete('/api/v1/data/clients/c1').set('Authorization', bearer());
    expect(res.status).toBe(200);
  });
});
