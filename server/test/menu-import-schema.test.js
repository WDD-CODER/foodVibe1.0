'use strict'
/** Plan 882: the stored shape of a kept menu import, read from the compiled shared schemas. */

const S = require('../generated/schemas/entities')
const { COLLECTIONS } = require('../constants/collections')

const base = { _id: 'mi1', schemaVersion: 2, businessId: 'b1', createdBy: 'u1', createdAt: 1, updatedAt: 1 }
const row = (id, changes = {}) => ({ id, name: `מנה ${id}`, description: '', selected: false, state: 'idle', ...changes })
const draft = {
  nameHebrew: 'מנה 2', recipe_type: 'dish', yield_amount: 2, yield_unit: 'unit',
  ingredients: [{ name: 'קמח', amount: 100, unit: 'gram' }], steps: ['לבשל'],
}
const doc = (changes = {}) => ({
  ...base,
  fileName: 'menu.jpg',
  done: false,
  rows: [row(1, { linkedRecipeId: 'r1' }), row(2, { state: 'ready', selected: true, draft }), row(3, { state: 'saved', fixed: true, savedRecipeId: 'r3' })],
  ...changes,
})
const accepts = changes => S.menuImportSchema.safeParse(doc(changes)).success

describe('menuImportSchema', () => {
  it('accepts a 3-row import, with or without a menu picture', () => {
    expect(accepts()).toBe(true)
    expect(accepts({ sourceFileId: 'file1' })).toBe(true)
  })

  it.each(['sent', 'waiting', 'drafting', 'other'])('refuses the row state %s', state => {
    expect(accepts({ rows: [row(1, { state })] })).toBe(false)
  })

  it('refuses an unknown field and more than 40 rows', () => {
    expect(accepts({ extra: 1 })).toBe(false)
    expect(accepts({ rows: [row(1, { exists: true })] })).toBe(false)
    expect(accepts({ rows: Array.from({ length: 41 }, (_, i) => row(i + 1)) })).toBe(false)
  })

  it('is registered for menuImports: not cloneable, not searchable, soft delete', () => {
    expect(S.SCHEMA_BY_COLLECTION.menuImports).toBe(S.menuImportSchema)
    expect(COLLECTIONS.find(c => c.name === 'menuImports')).toEqual({
      name: 'menuImports', userData: true, cloneable: false, backup: true, searchable: false, softDelete: true,
    })
  })
})
