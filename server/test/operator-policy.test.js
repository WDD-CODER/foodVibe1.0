'use strict';
/** Plan 1011: the action policy and the entity registry of the operator assistant. */
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../operator/policy');
const rows = require('../operator/actions.json');
const { entityInfo, writableFields, checkFields } = require('../operator/registry');
const { OPERATOR_READ_TYPES, OPERATOR_WRITE_TYPES } = require('../generated/schemas/ai-operator.schema');
const { ALL_USER_ENTITY_TYPES, SOFT_DELETE_TYPES } = require('../constants/collections');

const KINDS = ['read', 'create', 'update', 'trash', 'restore', 'special'];
const MODES = ['auto', 'confirm', 'off'];
const ROLES = ['owner', 'consultant', 'staff'];
const row = id => rows.find(r => r.id === id);
const withOff = id => policy.createPolicy(rows.map(r => (r.id === id ? { ...r, mode: 'off' } : r)));

describe('operator policy', () => {
  it('holds a row for every action of actions.md with its default mode', () => {
    const text = fs.readFileSync(path.join(__dirname, '../../docs/operator/actions.md'), 'utf8');
    const lines = text.split(/\r?\n/)
      .map(line => line.split('|').map(cell => cell.trim()))
      .filter(cells => cells.length >= 4 && /^[A-Z]\d+$/.test(cells[1]));
    expect(lines.length).toBeGreaterThan(40);
    for (const [, id, , byDefault] of lines) {
      const matching = rows.filter(r => r.id === id || r.id.split('.')[0] === id);
      expect(matching.length, id).toBeGreaterThan(0);
      for (const found of matching) expect(found.mode, found.id).toBe(byDefault.split(/\s/)[0]);
    }
  });

  it('has valid rows', () => {
    expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
    for (const r of rows) {
      expect(KINDS, r.id).toContain(r.kind);
      expect(MODES, r.id).toContain(r.mode);
      expect(r.roles.length, r.id).toBeGreaterThan(0);
      expect(r.roles.filter(role => !ROLES.includes(role)), r.id).toEqual([]);
      expect(r.label, r.id).toMatch(/[א-ת]/);
      if (r.kind === 'special') expect(r.route, r.id).toMatch(/^(GET|POST|PUT|DELETE) \/\S+$/);
      if (['create', 'update', 'trash', 'restore'].includes(r.kind)) expect(entityInfo(r.entity), r.id).not.toBeNull();
      if (r.kind === 'trash' || r.kind === 'restore') expect(SOFT_DELETE_TYPES, r.id).toContain(r.entity);
    }
  });

  it('decides by mode, role and money', () => {
    expect(policy.decide({ entity: 'suppliers', kind: 'create', role: 'owner' })).toEqual({ ok: true, action: row('C1') });
    expect(policy.decide({ entity: 'suppliers', kind: 'create', role: 'staff' })).toEqual({ ok: false, error: 'forbidden' });
    expect(withOff('C1').decide({ entity: 'suppliers', kind: 'create', role: 'owner' }))
      .toEqual({ ok: false, error: 'action_off', page: '/suppliers/list' });
    expect(policy.decide({ entity: 'products', kind: 'update', role: 'owner', touchesMoney: true }).action.id).toBe('A3');
    expect(policy.decide({ entity: 'products', kind: 'update', role: 'staff', touchesMoney: true }))
      .toEqual({ ok: false, error: 'money_forbidden' });
    expect(policy.decide({ entity: 'floorPlans', kind: 'update', role: 'owner' }).error).toBe('action_off');
  });

  it('lists only what is on for the role', () => {
    const staff = policy.enabledActions('staff');
    expect(staff.map(r => r.id)).toContain('A1');
    expect(staff.filter(r => r.entity === 'suppliers')).toEqual([]);
    const owner = policy.enabledActions('owner');
    expect(owner.map(r => r.id)).toContain('C1');
    expect(owner.filter(r => r.mode === 'off')).toEqual([]);
  });

  it('the registry knows the writable types', () => {
    const suppliers = entityInfo('suppliers');
    expect(suppliers.fields.deliveryDays).toMatchObject({ kind: 'weekdays', required: true });
    expect(suppliers.fields.minOrderMov.kind).toBe('number');
    expect(entityInfo('clients').fields.phone.required).toBe(true);
    expect(entityInfo('products').fields.baseUnit).toMatchObject({ kind: 'key', keyFamily: 'unit' });
    expect(entityInfo('menuEvents').fields.deposit.money).toBe(true);
    expect(suppliers.softDelete).toBe(true);
    expect(entityInfo('eventTemplates').softDelete).toBe(false);
    expect(suppliers.ownerOnly).toBe(true);
    expect(entityInfo('nope')).toBeNull();
  });

  it('keeps server-owned fields out', () => {
    const suppliers = Object.keys(writableFields('suppliers', 'owner'));
    for (const name of ['_id', 'businessId', 'createdBy', 'updatedAt', 'schemaVersion', 'unlinkedFromProducts',
      'sourceFileId', 'supplierLogoUrl', '_masterId']) expect(suppliers).not.toContain(name);
    const clients = Object.keys(writableFields('clients', 'owner'));
    for (const name of ['phoneKey', 'kinds', 'counters', 'doNotContact', 'mergedInto', 'consent']) {
      expect(clients).not.toContain(name);
    }
    for (const name of ['stage', 'closing', 'notes']) {
      expect(Object.keys(writableFields('menuEvents', 'owner'))).not.toContain(name);
    }
  });

  it('money fields only for a role that may change money', () => {
    const staff = Object.keys(writableFields('menuEvents', 'staff'));
    expect(staff).not.toContain('deposit');
    expect(staff).not.toContain('payments');
    expect(Object.keys(writableFields('menuEvents', 'consultant'))).toEqual(expect.arrayContaining(['deposit', 'payments']));
    expect(Object.keys(writableFields('products', 'staff'))).toContain('nameHebrew');
  });

  it('checks values against the entity schema', () => {
    const check = fields => checkFields({ type: 'suppliers', fields, mode: 'update', role: 'owner' });
    expect(check({ deliveryDays: [3, 0, 3], minOrderMov: 150, leadTimeDays: 2, orderCutoffTime: '14:30' })).toEqual({
      ok: true,
      missing: [],
      fields: { deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2, orderCutoffTime: '14:30' },
    });
    const refused = [
      ['deliveryDays', [7]], ['deliveryDays', ['sun']], ['minOrderMov', 'x'], ['orderCutoffTime', '25:00'],
      ['email', 'x'], ['createdBy', 'u'],
    ];
    for (const [field, value] of refused) {
      expect(check({ [field]: value })).toMatchObject({ ok: false, error: 'bad_args', field });
    }
    expect(check({ phone: '', email: null }).fields).toEqual({});
    expect(check({ deliveryDays: [] }).fields).toEqual({ deliveryDays: [] });
  });

  it('names the same readable types as the collections', () => {
    const bookkeeping = ['VERSION_HISTORY', 'activity_log', 'DICTIONARY_OVERRIDES'];
    expect([...OPERATOR_READ_TYPES]).toEqual(ALL_USER_ENTITY_TYPES.filter(type => !bookkeeping.includes(type)));
    const written = new Set(rows
      .filter(r => r.mode !== 'off' && ['create', 'update', 'trash', 'restore'].includes(r.kind))
      .map(r => r.entity));
    expect([...OPERATOR_WRITE_TYPES].sort()).toEqual([...written].sort());
  });
});
