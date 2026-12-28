import type { KitchenPack } from '../kitchen-pack.schema'

/** ADR 0041: an invented kitchen as the file brings it (server/test/kitchen-pack.test.js, kitchen-pack-cost.spec.ts). */
export const KITCHEN_PACK: KitchenPack = {
  format: 'foodvibe-kitchen',
  version: 1,
  madeAt: 1798450000000,
  kitchen: { name: 'ביסטרו הדוגמה', kind: 'restaurant' },
  vatPct: 18,
  products: [
    { key: 'salmon', name: 'פילה סלמון', base: 'g', price: 72, yield: 0.95, group: 'fish', guess: true },
    { key: 'olive_oil', name: 'שמן זית', base: 'ml', price: 38.5, yield: 1, group: 'dry', guess: false },
    { key: 'lemon', name: 'לימון', base: 'unit', price: 1.15, yield: 0.5, group: 'fruits', guess: true },
    { key: 'potato', name: 'תפוח אדמה', base: 'g', price: 4.9, yield: 0.83, group: 'vegetables', guess: true },
    { key: 'egg', name: 'ביצה', base: 'g', price: 21, yield: 0.88, group: 'dairy', guess: true },
    { key: 'x_1', name: 'רוטב הבית', base: 'ml', price: 27.35, yield: 1, group: 'other', guess: true },
    { key: 'x_2', name: 'רוטב הבית', base: 'ml', price: 41, yield: 1, group: 'something_new', guess: true },
    { key: 'bun', name: 'לחמנייה', base: 'unit', price: 2.4, yield: 1, group: 'bakery_confectionery', guess: true }
  ],
  dishes: [
    {
      name: 'סלמון צלוי',
      course: 'עיקריות',
      priceWithVat: 92,
      lines: [
        { key: 'salmon', amount: 180, unit: 'g', fixed: true },
        { key: 'potato', amount: 215.5, unit: 'g' },
        { key: 'olive_oil', amount: 17, unit: 'ml' },
        { key: 'lemon', amount: 0.5, unit: 'unit' }
      ],
      cost: { low: 13.2, mid: 16.14, high: 19.8 },
      note: 'עם פירה ולימון'
    },
    {
      name: 'סלט ירוק',
      course: 'סלטים',
      lines: [
        { key: 'egg', amount: 55, unit: 'g' },
        { key: 'olive_oil', amount: 22.5, unit: 'ml' },
        { key: 'x_1', amount: 33, unit: 'ml' }
      ],
      cost: { low: 2.4, mid: 3.08, high: 4 },
      note: ''
    },
    {
      name: 'כריך ביצה',
      course: '',
      priceWithVat: 48.5,
      lines: [
        { key: 'bun', amount: 1, unit: 'unit' },
        { key: 'egg', amount: 110, unit: 'g' },
        { key: 'x_2', amount: 12.4, unit: 'ml' }
      ],
      cost: { low: 4.6, mid: 5.53, high: 6.9 },
      note: ''
    },
    {
      name: 'כריך ביצה',
      course: 'עיקריות',
      priceWithVat: 54,
      lines: [
        { key: 'bun', amount: 2, unit: 'unit' },
        { key: 'egg', amount: 160, unit: 'g' }
      ],
      cost: { low: 7.4, mid: 8.62, high: 10.3 },
      note: ''
    }
  ]
}
