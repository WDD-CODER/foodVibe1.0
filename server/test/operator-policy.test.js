'use strict';
/** Plan 1011: what the assistant may do (`actions.json`, the policy) and what each item looks like (the registry). */
const fs = require('node:fs');
const path = require('node:path');
const ACTIONS = require('../operator/actions.json');
const policy = require('../operator/policy');
const {
  entityInfo, writableFields, checkFields, keyRefs, linkRefs, createDefaults, readableTypes, describeForPrompt,
} = require('../operator/registry');
const { OPERATOR_READ_TYPES, OPERATOR_WRITE_TYPES } = require('../generated/schemas/ai-operator.schema');
const { ALL_USER_ENTITY_TYPES, SOFT_DELETE_TYPES } = require('../constants/collections');

const rowOf = id => ACTIONS.find(row => row.id === id);
const withMode = (id, mode) => policy.createPolicy(ACTIONS.map(row => (row.id === id ? { ...row, mode } : row)));
const check = (type, fields, mode = 'update', role = 'owner') => checkFields({ type, fields, mode, role });

describe('operator policy', () => {
  it('holds a row for every action of actions.md with its default mode', () => {
    const text = fs.readFileSync(path.join(__dirname, '../../docs/operator/actions.md'), 'utf8');
    const lines = text.split('\n')
      .filter(line => /^\| [A-Z]\d+(\.\w+)? \|/.test(line))
      .map(line => line.split('|').map(cell => cell.trim()))
      .map(cells => ({ id: cells[1], mode: cells[3].split(' ')[0] }));
    expect(lines.length).toBeGreaterThan(40);
    const lineOf = row => lines.find(line => line.id === row.id) ?? lines.find(line => line.id === row.id.split('.')[0]);
    for (const id of ['X1', 'X2', 'X3', 'E6.quote', 'E6.finish']) expect(lines.map(line => line.id)).toContain(id);
    for (const { id, mode } of lines) {
      const rows = ACTIONS.filter(row => row.id === id || row.id.split('.')[0] === id);
      expect(rows.length, id).toBeGreaterThan(0);
      for (const row of rows) expect([row.id, row.mode]).toEqual([row.id, mode]);
    }
    expect(ACTIONS.filter(row => !lineOf(row))).toEqual([]);
  });

  it('has valid rows', () => {
    expect(new Set(ACTIONS.map(row => row.id)).size).toBe(ACTIONS.length);
    for (const row of ACTIONS) {
      expect(['read', 'create', 'update', 'trash', 'restore', 'special'], row.id).toContain(row.kind);
      expect(['auto', 'confirm', 'off'], row.id).toContain(row.mode);
      expect(row.roles.length, row.id).toBeGreaterThan(0);
      expect(row.roles.filter(role => !['owner', 'consultant', 'staff'].includes(role)), row.id).toEqual([]);
      expect(typeof row.money, row.id).toBe('boolean');
      expect(row.label, row.id).toMatch(/[א-ת]/);
      if (row.kind === 'special') expect(row.route, row.id).toMatch(/^(GET|POST|PUT|DELETE) \/\S+$/);
      if (['create', 'update', 'trash', 'restore'].includes(row.kind)) expect(entityInfo(row.entity), row.id).not.toBeNull();
      if (row.kind === 'trash' || row.kind === 'restore') expect(SOFT_DELETE_TYPES, row.id).toContain(row.entity);
    }
  });

  it('decides by mode, role and money', () => {
    const { decide } = policy;
    expect(decide({ entity: 'suppliers', kind: 'create', role: 'owner' })).toEqual({ ok: true, action: rowOf('C1') });
    expect(decide({ entity: 'suppliers', kind: 'create', role: 'staff' })).toEqual({ ok: false, error: 'forbidden' });
    expect(withMode('C1', 'off').decide({ entity: 'suppliers', kind: 'create', role: 'owner' }))
      .toEqual({ ok: false, error: 'action_off', page: '/suppliers/list' });
    const price = { entity: 'products', kind: 'update', touchesMoney: true };
    expect(decide({ ...price, role: 'owner' })).toEqual({ ok: true, action: rowOf('A3') });
    expect(decide({ ...price, role: 'consultant' }).ok).toBe(true);
    expect(decide({ ...price, role: 'staff' })).toEqual({ ok: false, error: 'money_forbidden' });
    expect(decide({ entity: 'products', kind: 'create', role: 'owner', touchesMoney: true }).action.id).toBe('A1');
    expect(decide({ entity: 'floorPlans', kind: 'create', role: 'owner' }))
      .toEqual({ ok: false, error: 'action_off', page: '/dashboard' });
    expect(decide({ entity: null, kind: 'read', role: 'staff' }).action.id).toBe('R1');
    expect(policy.pageFor('suppliers', 'restore')).toBe('/trash');
  });

  it('lists only what is on for the role', () => {
    const staff = policy.enabledActions('staff');
    expect(staff.map(row => row.id)).toContain('A1');
    expect(staff.filter(row => row.entity === 'suppliers')).toEqual([]);
    const owner = policy.enabledActions('owner');
    expect(owner.map(row => row.id)).toContain('C1');
    expect(owner.filter(row => row.mode === 'off')).toEqual([]);
  });

  it('turns the four sends on and keeps the finish off', () => {
    for (const id of ['C5', 'E6.quote', 'F5', 'F7']) expect(rowOf(id).mode, id).toBe('confirm');
    expect(rowOf('E6.finish').mode).toBe('off');
    expect(rowOf('E6.quote').roles).toEqual(['owner']);
    for (const id of ['C5', 'F5', 'F7']) expect(rowOf(id).roles, id).toEqual(['owner', 'consultant', 'staff']);
    for (const row of ACTIONS.filter(one => one.kind === 'special')) expect(row.route, row.id).toBeTruthy();
  });

  it('the never rows are fixed off', () => {
    const routes = { X1: 'DELETE /data/:type/trash', X2: 'DELETE /data/:type/:id?permanent=true', X3: 'DELETE /data/:type/bulk' };
    for (const [id, route] of Object.entries(routes)) {
      expect(rowOf(id)).toMatchObject({ route, kind: 'special', mode: 'off', fixed: true });
    }
    const changed = (id, change) => ACTIONS.map(row => (row.id === id ? { ...row, ...change } : row));
    const broken = [
      ['X1', changed('X1', { mode: 'confirm' })],
      ['X2', changed('X2', { mode: 'auto' })],
      ['X3', ACTIONS.filter(row => row.id !== 'X3')],
      ['X1', changed('X1', { fixed: false })],
    ];
    const caught = run => {
      try {
        run();
      } catch (err) {
        return err;
      }
      return undefined;
    };
    for (const [id, rows] of broken) {
      for (const load of [() => policy.createPolicy(rows), () => policy._useRowsForTests(rows)]) {
        const error = caught(load);
        expect(error?.code, id).toBe('policy_invalid');
        expect(error.message).toContain(id);
      }
      expect(policy.policyFor('C5').mode).toBe('confirm');
      expect(policy.policyFor(id).mode).toBe('off');
    }
    const on = policy.enabledActions('owner').map(row => row.id);
    for (const id of ['X1', 'X2', 'X3']) expect(on).not.toContain(id);
    expect(policy.policyFor('X2').mode).toBe('off');
  });

  it('decides one action by its id', () => {
    expect(policy.decideAction('C5', 'owner')).toEqual({ ok: true, action: rowOf('C5') });
    const pages = { C5: '/inventory/reorder', F7: '/inbox', F5: '/requests', 'E6.quote': '/menu-library' };
    for (const [id, page] of Object.entries(pages)) {
      expect(withMode(id, 'off').decideAction(id, 'owner')).toEqual({ ok: false, error: 'action_off', page });
    }
    for (const role of ['staff', 'consultant']) {
      expect(policy.decideAction('E6.quote', role)).toEqual({ ok: false, error: 'forbidden' });
    }
    expect(policy.decideAction('nope', 'owner')).toEqual({ ok: false, error: 'action_off', page: '/dashboard' });
  });

  it('the registry knows the writable types', () => {
    const suppliers = entityInfo('suppliers');
    // Plan 1022: the supplier form saves without days, so they are not a must.
    expect(suppliers.fields.deliveryDays).toMatchObject({ kind: 'weekdays', required: false });
    expect(suppliers.fields.nameHebrew.required).toBe(true);
    expect(suppliers.fields.minOrderMov.kind).toBe('number');
    expect(entityInfo('clients').fields.phone.required).toBe(true);
    expect(entityInfo('products').fields.baseUnit).toMatchObject({ kind: 'key', keyFamily: 'unit' });
    expect(entityInfo('products').fields.sources).toMatchObject({ kind: 'rows', money: false, moneyPaths: ['sources[].price'] });
    expect(entityInfo('products').fields.sources.rowFields.supplierId).toMatchObject({ kind: 'link', linkType: 'suppliers' });
    expect(entityInfo('menuEvents').fields.deposit.money).toBe(true);
    expect(entityInfo('menuEvents').fields.clientId).toMatchObject({ kind: 'link', linkType: 'clients' });
    expect(suppliers.softDelete).toBe(true);
    expect(entityInfo('eventTemplates').softDelete).toBe(false);
    expect(suppliers.ownerOnly).toBe(true);
    expect(entityInfo('clients').module).toEqual(['events', 'frontdesk']);
    expect(entityInfo('nope')).toBeNull();
    for (const type of OPERATOR_READ_TYPES) expect(entityInfo(type), type).not.toBeNull();
    expect(entityInfo('taxonomyTerms').fields.kind.values).toContain('unit');
  });

  it('keeps server-owned fields out', () => {
    const suppliers = writableFields('suppliers', 'owner');
    for (const field of ['_id', 'businessId', 'createdBy', 'updatedAt', 'schemaVersion', 'unlinkedFromProducts',
      'sourceFileId', 'supplierLogoUrl', '_masterId']) expect(suppliers).not.toHaveProperty(field);
    const clients = writableFields('clients', 'owner');
    for (const field of ['phoneKey', 'kinds', 'counters', 'doNotContact', 'mergedInto', 'consent']) {
      expect(clients).not.toHaveProperty(field);
    }
    // The data API drops these from every write of an event: a card with one would say saved and save nothing.
    for (const field of ['stage', 'notes', 'closing', 'dietaryNeeds']) {
      expect(writableFields('menuEvents', 'owner')).not.toHaveProperty(field);
    }
    expect(writableFields('frontDeskProfiles', 'owner')).not.toHaveProperty('status');
  });

  it('money fields only for a role that may change money', () => {
    const staff = writableFields('menuEvents', 'staff');
    expect(staff).not.toHaveProperty('deposit');
    expect(staff).not.toHaveProperty('payments');
    expect(writableFields('menuEvents', 'consultant')).toMatchObject({ deposit: {}, payments: {} });
    expect(writableFields('products', 'staff')).toHaveProperty('nameHebrew');
    expect(check('menuEvents', { deposit: { amount: 5 } }, 'update', 'staff'))
      .toEqual({ ok: false, error: 'money_forbidden', field: 'deposit' });
  });

  it('checks values against the entity schema', () => {
    expect(check('suppliers', { deliveryDays: [3, 0, 3], minOrderMov: 150, leadTimeDays: 2, orderCutoffTime: '14:30' }))
      .toEqual({ ok: true, fields: { deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2, orderCutoffTime: '14:30' } });
    const refused = [
      { deliveryDays: [7] }, { deliveryDays: ['sun'] }, { minOrderMov: 'x' }, { orderCutoffTime: '25:00' }, { email: 'x' },
      { createdBy: 'u' }, { contactPerson: 'x'.repeat(2001) },
    ];
    for (const fields of refused) {
      expect(check('suppliers', fields)).toMatchObject({ ok: false, error: 'bad_args', field: Object.keys(fields)[0] });
    }
    expect(check('suppliers', JSON.parse('{"__proto__":"x"}'))).toMatchObject({ ok: false, error: 'bad_args' });
    expect(check('suppliers', { phone: '', email: null, contactPerson: ' דנה ' }).fields).toEqual({ contactPerson: 'דנה' });
    expect(check('suppliers', { deliveryDays: [] }).fields).toEqual({ deliveryDays: [] });
  });

  it('a create names what is missing, without the fixed defaults', () => {
    expect(createDefaults('suppliers')).toEqual({ deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 });
    expect(createDefaults('products')).toEqual({
      sources: [], purchaseOptions: [], categories: [], allergens: [], yieldFactor: 1, minStockLevel: 0, expiryDaysDefault: 0,
    });
    expect(createDefaults('purchaseOrders')).toEqual({});
    expect(check('products', { minStockLevel: 3 }, 'create').missing).toEqual(['nameHebrew', 'baseUnit']);
    expect(check('suppliers', { phone: '050' }, 'create').missing).toEqual(['nameHebrew']);
    expect(check('clients', { name: 'דנה' }, 'create').missing).toEqual(['phone']);
    // The general station is the empty text, so a recipe without one can still be made.
    expect(check('recipes', { defaultStation: '' }, 'create').missing).not.toContain('defaultStation');
  });

  it('a purchase order is prepared as a draft', () => {
    const order = {
      supplierId: 's1', supplierName: 'ספק', eventIds: [], source: 'stock', status: 'draft', sendCount: 0,
      lines: [{ productId: 'p1', name: 'מלח', unit: 'kg', buyQty: 2 }],
    };
    expect(check('purchaseOrders', order, 'create')).toEqual({ ok: true, fields: order, missing: [] });
    expect(check('purchaseOrders', { ...order, status: 'sent' }, 'create')).toMatchObject({ error: 'bad_args', field: 'status' });
    expect(check('purchaseOrders', { ...order, sentAt: 5 }, 'create')).toMatchObject({ error: 'bad_args', field: 'sentAt' });
    // A rule between two fields: only a stock order has no event.
    expect(check('purchaseOrders', { ...order, source: 'manual' }, 'create')).toMatchObject({ error: 'bad_args', field: 'eventIds' });
  });

  it('finds the keys and links inside the values', () => {
    const fields = {
      baseUnit: 'kg', categories: ['dairy', 'dairy'], purchaseOptions: [{ unitSymbol: 'box' }], sources: [{ supplierId: 's1' }],
    };
    expect(keyRefs('products', fields)).toEqual(expect.arrayContaining([
      { path: 'baseUnit', kind: 'unit', key: 'kg' },
      { path: 'purchaseOptions.unitSymbol', kind: 'unit', key: 'box' },
      { path: 'categories', kind: 'ingredientCategory', key: 'dairy' },
    ]));
    expect(keyRefs('products', fields)).toHaveLength(3);
    expect(linkRefs('products', fields)).toEqual([{ path: 'sources.supplierId', type: 'suppliers', id: 's1' }]);
    expect(linkRefs('menuEvents', { clientId: 'c1' })).toEqual([{ path: 'clientId', type: 'clients', id: 'c1' }]);
  });

  it('describes the fields for the model', () => {
    const line = describeForPrompt(['suppliers'], 'owner');
    expect(line).toContain('deliveryDays: numbers, 0 = Sunday … 6 = Saturday');
    expect(line).toContain('nameHebrew* (text)');
    expect(line).not.toContain('minOrderMov*');
  });

  it('names the same readable types as the collections', () => {
    const bookkeeping = ['VERSION_HISTORY', 'activity_log', 'DICTIONARY_OVERRIDES'];
    expect([...OPERATOR_READ_TYPES]).toEqual(ALL_USER_ENTITY_TYPES.filter(type => !bookkeeping.includes(type)));
    expect(readableTypes()).toEqual([...OPERATOR_READ_TYPES]);
    const written = ACTIONS
      .filter(row => ['create', 'update', 'trash', 'restore'].includes(row.kind) && row.mode !== 'off')
      .map(row => row.entity);
    expect([...OPERATOR_WRITE_TYPES].sort()).toEqual([...new Set(written)].sort());
  });
});
