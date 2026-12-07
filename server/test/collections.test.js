'use strict';
/**
 * Plan 321 Phase 1 — server/constants/collections.js is now the single source of
 * truth every derived list (ALL_USER_ENTITY_TYPES, CLONEABLE_TYPES,
 * SEARCHABLE_ENTITY_TYPES, and BACKUP_ENTITY_TYPES) comes from.
 */

const { COLLECTIONS, ALL_USER_ENTITY_TYPES, CLONEABLE_TYPES, SEARCHABLE_ENTITY_TYPES, BACKUP_ENTITY_TYPES, ROUTER_WRITE_TYPES } = require('../constants/collections');

describe('server/constants/collections.js', () => {
  it('every entry declares all four flags as booleans', () => {
    for (const entry of COLLECTIONS) {
      expect(typeof entry.name).toBe('string');
      expect(entry.name.length).toBeGreaterThan(0);
      expect(typeof entry.userData).toBe('boolean');
      expect(typeof entry.cloneable).toBe('boolean');
      expect(typeof entry.backup).toBe('boolean');
      expect(typeof entry.searchable).toBe('boolean');
    }
  });

  it('has no duplicate collection names', () => {
    const names = COLLECTIONS.map(c => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every cloneable/backup/searchable entry is also userData (no orphan flags)', () => {
    for (const entry of COLLECTIONS) {
      if (entry.cloneable || entry.backup || entry.searchable) {
        expect(entry.userData).toBe(true);
      }
    }
  });

  it('derived lists match the flags exactly', () => {
    expect(ALL_USER_ENTITY_TYPES).toEqual(COLLECTIONS.filter(c => c.userData).map(c => c.name));
    expect(CLONEABLE_TYPES).toEqual(COLLECTIONS.filter(c => c.cloneable).map(c => c.name));
    expect(SEARCHABLE_ENTITY_TYPES).toEqual(COLLECTIONS.filter(c => c.searchable).map(c => c.name));
    expect(BACKUP_ENTITY_TYPES).toEqual(COLLECTIONS.filter(c => c.backup).map(c => c.name));
  });

  it('routerWrites is a boolean when present and ROUTER_WRITE_TYPES matches it (requests, bookings, invoices, diagnoses, stockCounts, floorPlans, waitlistEntries)', () => {
    for (const entry of COLLECTIONS) {
      if ('routerWrites' in entry) expect(typeof entry.routerWrites).toBe('boolean');
    }
    expect(ROUTER_WRITE_TYPES).toEqual(COLLECTIONS.filter(c => c.routerWrites).map(c => c.name));
    expect(ROUTER_WRITE_TYPES).toEqual(['requests', 'bookings', 'invoices', 'diagnoses', 'stockCounts', 'goodsReceipts', 'stockMovements', 'wasteEntries', 'floorPlans', 'waitlistEntries']);
  });

  it('plan 662 (C-REGISTRY-R): the five Restaurant rows carry the flags of the contract table', () => {
    const row = name => COLLECTIONS.find(c => c.name === name);
    const readable = { userData: true, cloneable: false, backup: true, searchable: false, softDelete: false, routerWrites: true };
    const serverOnly = { userData: false, cloneable: false, backup: false, searchable: false, softDelete: false };
    expect(row('floorPlans')).toEqual({ name: 'floorPlans', ...readable });
    expect(row('waitlistEntries')).toEqual({ name: 'waitlistEntries', ...readable });
    for (const name of ['conversations', 'messages', 'tableHolds']) {
      expect(row(name)).toEqual({ name, ...serverOnly });
    }
  });

  it('plan 724: the three dish analysis types are plain userData, not cloneable, backed up, written through the generic API', () => {
    for (const name of ['menuDishes', 'dishSalesMonths', 'dishSalesAliases']) {
      expect(COLLECTIONS.find(c => c.name === name)).toEqual({ name, userData: true, cloneable: false, backup: true, searchable: false, softDelete: false });
      expect(ALL_USER_ENTITY_TYPES).toContain(name);
      expect(ROUTER_WRITE_TYPES).not.toContain(name);
    }
  });

  it('plan 727: monthPlans is server-only money data: no generic API, no clone, no backup', () => {
    expect(COLLECTIONS.find(c => c.name === 'monthPlans')).toEqual({ name: 'monthPlans', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false });
    expect(ALL_USER_ENTITY_TYPES).not.toContain('monthPlans');
    expect(CLONEABLE_TYPES).not.toContain('monthPlans');
    expect(BACKUP_ENTITY_TYPES).not.toContain('monthPlans');
  });

  it('plan 864: dishSalesDays is server-only money data: no generic API, no clone, no backup', () => {
    expect(COLLECTIONS.find(c => c.name === 'dishSalesDays')).toEqual({ name: 'dishSalesDays', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false });
    expect(ALL_USER_ENTITY_TYPES).not.toContain('dishSalesDays');
    expect(CLONEABLE_TYPES).not.toContain('dishSalesDays');
    expect(BACKUP_ENTITY_TYPES).not.toContain('dishSalesDays');
  });

  it('plan 848: prepSheets is server-only: no generic API, no clone, no backup', () => {
    expect(COLLECTIONS.find(c => c.name === 'prepSheets')).toEqual({ name: 'prepSheets', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false });
    expect(ALL_USER_ENTITY_TYPES).not.toContain('prepSheets');
    expect(CLONEABLE_TYPES).not.toContain('prepSheets');
    expect(BACKUP_ENTITY_TYPES).not.toContain('prepSheets');
  });

  it('plan 859: dailyPrepSheets is server-only: no generic API, no clone, no backup', () => {
    expect(COLLECTIONS.find(c => c.name === 'dailyPrepSheets')).toEqual({ name: 'dailyPrepSheets', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false });
    expect(ALL_USER_ENTITY_TYPES).not.toContain('dailyPrepSheets');
    expect(CLONEABLE_TYPES).not.toContain('dailyPrepSheets');
    expect(BACKUP_ENTITY_TYPES).not.toContain('dailyPrepSheets');
  });

  it('plan 760: the platform settings are server-only', () => {
    expect(COLLECTIONS.find(c => c.name === 'platformSettings')).toEqual({
      name: 'platformSettings', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false,
    });
  });

  it('suppliers precedes products in CLONEABLE_TYPES (supplierIdMap ordering)', () => {
    expect(CLONEABLE_TYPES.indexOf('suppliers')).toBeLessThan(CLONEABLE_TYPES.indexOf('products'));
  });
});

describe('plan 850: productionUnits', () => {
  const S = require('../generated/schemas/entities');
  const base = { _id: 'u1', schemaVersion: 2, businessId: 'b1', createdBy: 'u', createdAt: 1, updatedAt: 1, name: 'סוף שבוע', eventIds: ['e1', 'e2'] };
  const ok = changes => S.productionUnitSchema.safeParse({ ...base, ...changes }).success;

  it('is userData, not cloneable, soft delete, and registered with its schema', () => {
    expect(COLLECTIONS.find(c => c.name === 'productionUnits')).toEqual({
      name: 'productionUnits', userData: true, cloneable: false, backup: true, searchable: false, softDelete: true,
    });
    expect(CLONEABLE_TYPES).not.toContain('productionUnits');
    expect(S.SCHEMA_BY_COLLECTION.productionUnits).toBe(S.productionUnitSchema);
  });

  it('parses a unit with and without sent', () => {
    expect(ok({})).toBe(true);
    expect(ok({ dateFrom: '2026-12-01', dateTo: '2026-12-03', sent: { s1: { at: 5, name: 'ספק', lines: [{ key: 'p1', name: 'עגבניה', unit: 'kg', qty: 10 }] } } })).toBe(true);
  });

  it('rejects an empty name, no events, 31 events and an unknown key', () => {
    expect(ok({ name: '' })).toBe(false);
    expect(ok({ eventIds: [] })).toBe(false);
    expect(ok({ eventIds: Array.from({ length: 31 }, (_, i) => `e${i}`) })).toBe(false);
    expect(ok({ price: 5 })).toBe(false);
  });
});
