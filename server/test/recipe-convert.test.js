'use strict';
/**
 * Plan 914 (F-057): a preparation turned into a dish keeps its _id, so the saved events that use it keep working.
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
const rows = () => [1, 2, 3, 4, 5].map(n => ({ _id: `L${n}`, referenceId: `p${n}`, type: 'product', amount: n, unit: 'kg' }));
const convert = (type, id, user) => request(app).put(`/api/v1/data/${type}/${id}/convert`).set('Authorization', bearer(user));

async function seedSauce(extra = {}) {
  await testDb().collection('recipes').insertOne({ _id: 'sauce', ...base, nameHebrew: 'רוטב', recipeType: 'preparation', ingredients: rows(), ...extra });
  await testDb().collection('menuEvents').insertOne({
    _id: 'ev1', ...base,
    items: [{ recipeId: 'sauce', recipeType: 'preparation' }, { recipeId: 'other', recipeType: 'dish' }],
  });
}

describe('PUT /data/:type/:id/convert', () => {
  it('moves a preparation to dishes with the same _id and updates the event item', async () => {
    await seedSauce();
    const res = await convert('recipes', 'sauce');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, converted: true });
    const dish = await testDb().collection('dishes').findOne({ _id: 'sauce' });
    expect(dish.deletedAt).toBeUndefined();
    expect(dish.ingredients).toHaveLength(5);
    expect(await testDb().collection('recipes').findOne({ _id: 'sauce' })).toBeNull();
    const ev = await testDb().collection('menuEvents').findOne({ _id: 'ev1' });
    expect(ev.items[0]).toMatchObject({ recipeId: 'sauce', recipeType: 'dish' });
    expect(ev.items[1]).toMatchObject({ recipeId: 'other', recipeType: 'dish' });
  });

  it('a second call answers 200 converted:false', async () => {
    await seedSauce();
    await convert('recipes', 'sauce');
    const again = await convert('recipes', 'sauce');
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ ok: true, converted: false });
  });

  it('moves a dish back to recipes and sets the event item to preparation', async () => {
    await testDb().collection('dishes').insertOne({ _id: 'd1', ...base, nameHebrew: 'מנה', ingredients: rows() });
    await testDb().collection('menuEvents').insertOne({ _id: 'ev2', ...base, items: [{ recipeId: 'd1', recipeType: 'dish' }] });
    expect((await convert('dishes', 'd1')).status).toBe(200);
    expect(await testDb().collection('recipes').findOne({ _id: 'd1' })).not.toBeNull();
    expect((await testDb().collection('menuEvents').findOne({ _id: 'ev2' })).items[0].recipeType).toBe('preparation');
  });

  it('answers 404 for an id found nowhere and 400 for another type', async () => {
    expect((await convert('recipes', 'nope')).status).toBe(404);
    expect((await convert('products', 'x')).status).toBe(400);
  });

  it('a copy of a shared item becomes an own item and leaves a stub in recipes', async () => {
    await seedSauce({ _masterId: 'masterSauce' });
    expect((await convert('recipes', 'sauce')).status).toBe(200);
    const dish = await testDb().collection('dishes').findOne({ _id: 'sauce' });
    expect(dish._masterId).toBe('sauce');
    expect(dish._userModified).toBe(true);
    const stub = await testDb().collection('recipes').findOne({ _id: 'sauce' });
    expect(stub.purgedAt).toBeDefined();
    expect(stub._masterId).toBe('masterSauce');
    expect(stub.ingredients).toBeUndefined();
  });

  it('does not touch another business\'s event or record', async () => {
    await seedSauce();
    await testDb().collection('menuEvents').insertOne({
      _id: 'evB', userId: 'userB', businessId: 'b_userB', items: [{ recipeId: 'sauce', recipeType: 'preparation' }],
    });
    await convert('recipes', 'sauce');
    expect((await testDb().collection('menuEvents').findOne({ _id: 'evB' })).items[0].recipeType).toBe('preparation');
    const otherUser = { userId: 'userB', businessId: 'b_userB', businessRole: 'owner' };
    expect((await convert('recipes', 'sauce', otherUser)).status).toBe(404);
  });

  it('a staff member who may not delete the recipe gets 403 and nothing moves', async () => {
    await seedSauce({ createdBy: 'userA' });
    const staff = { userId: 'st1', businessId: 'b_userA', businessRole: 'staff' };
    const res = await convert('recipes', 'sauce', staff);
    expect(res.status).toBe(403);
    expect(await testDb().collection('recipes').findOne({ _id: 'sauce' })).not.toBeNull();
    expect(await testDb().collection('dishes').findOne({ _id: 'sauce' })).toBeNull();
    expect((await testDb().collection('menuEvents').findOne({ _id: 'ev1' })).items[0].recipeType).toBe('preparation');
  });
});
