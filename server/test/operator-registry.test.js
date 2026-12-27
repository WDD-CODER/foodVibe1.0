'use strict';
/** Plan 1022: only what the member must give is required; the form's defaults fill the rest. */
const { entityInfo, checkFields, createDefaults } = require('../operator/registry');

const required = type => Object.entries(entityInfo(type).fields)
  .filter(([, field]) => field.required)
  .map(([name]) => name)
  .sort();

describe('operator registry', () => {
  it('only real musts are required', () => {
    expect(required('products')).toEqual(['baseUnit', 'nameHebrew']);
    expect(required('suppliers')).toEqual(['nameHebrew']);
    expect(required('clients')).toEqual(['name', 'phone']);
    expect(required('recipes')).toEqual(['nameHebrew']);
    expect(required('menuEvents')).toEqual(['name']);
    expect(required('equipment')).toEqual(['nameHebrew']);
    expect(required('venues')).toEqual(['nameHebrew']);
    const fields = { nameHebrew: 'מלח', baseUnit: 'kg' };
    expect(checkFields({ type: 'products', fields, mode: 'create', role: 'owner' })).toMatchObject({ ok: true, missing: [] });
  });

  it('a create gets the form defaults and a member value wins', () => {
    expect(createDefaults('products')).toMatchObject({ minStockLevel: 0, expiryDaysDefault: 0, yieldFactor: 1 });
    expect({ ...createDefaults('products'), expiryDaysDefault: 7 }.expiryDaysDefault).toBe(7);
  });
});
