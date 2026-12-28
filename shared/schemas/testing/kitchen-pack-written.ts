/**
 * ADR 0041: what the server stores for `KITCHEN_PACK`, by name (ids and times left out). server/test/kitchen-pack.test.js
 * checks the server writes exactly this; kitchen-pack-cost.spec.ts puts it through the app's own cost code.
 */
export const KITCHEN_PACK_WRITTEN = {
  products: [
    {
      nameHebrew: 'שמן  זית',
      baseUnit: 'liter',
      price: 38.5,
      yieldFactor: 1,
      purchaseOptions: [
        {
          unitSymbol: 'בקבוק',
          conversionRate: 750,
          uom: 'ml'
        }
      ]
    },
    {
      nameHebrew: 'פילה סלמון',
      baseUnit: 'kg',
      price: 72,
      yieldFactor: 0.95,
      purchaseOptions: []
    },
    {
      nameHebrew: 'לימון',
      baseUnit: 'unit',
      price: 1.15,
      yieldFactor: 0.5,
      purchaseOptions: []
    },
    {
      nameHebrew: 'תפוח אדמה',
      baseUnit: 'kg',
      price: 4.9,
      yieldFactor: 0.83,
      purchaseOptions: []
    },
    {
      nameHebrew: 'ביצה (2)',
      baseUnit: 'kg',
      price: 21,
      yieldFactor: 0.88,
      purchaseOptions: []
    },
    {
      nameHebrew: 'רוטב הבית',
      baseUnit: 'liter',
      price: 27.35,
      yieldFactor: 1,
      purchaseOptions: []
    },
    {
      nameHebrew: 'רוטב הבית (2)',
      baseUnit: 'liter',
      price: 41,
      yieldFactor: 1,
      purchaseOptions: []
    },
    {
      nameHebrew: 'לחמנייה',
      baseUnit: 'unit',
      price: 2.4,
      yieldFactor: 1,
      purchaseOptions: []
    }
  ],
  dishes: [
    {
      nameHebrew: 'סלמון צלוי',
      yieldAmount: 1,
      yieldUnit: 'מנה',
      lines: [
        {
          product: 'פילה סלמון',
          amount: 180,
          unit: 'gram'
        },
        {
          product: 'תפוח אדמה',
          amount: 215.5,
          unit: 'gram'
        },
        {
          product: 'שמן  זית',
          amount: 17,
          unit: 'ml'
        },
        {
          product: 'לימון',
          amount: 0.5,
          unit: 'unit'
        }
      ]
    },
    {
      nameHebrew: 'סלט ירוק (2)',
      yieldAmount: 1,
      yieldUnit: 'מנה',
      lines: [
        {
          product: 'ביצה (2)',
          amount: 55,
          unit: 'gram'
        },
        {
          product: 'שמן  זית',
          amount: 22.5,
          unit: 'ml'
        },
        {
          product: 'רוטב הבית',
          amount: 33,
          unit: 'ml'
        }
      ]
    },
    {
      nameHebrew: 'כריך ביצה',
      yieldAmount: 1,
      yieldUnit: 'מנה',
      lines: [
        {
          product: 'לחמנייה',
          amount: 1,
          unit: 'unit'
        },
        {
          product: 'ביצה (2)',
          amount: 110,
          unit: 'gram'
        },
        {
          product: 'רוטב הבית (2)',
          amount: 12.4,
          unit: 'ml'
        }
      ]
    },
    {
      nameHebrew: 'כריך ביצה (2)',
      yieldAmount: 1,
      yieldUnit: 'מנה',
      lines: [
        {
          product: 'לחמנייה',
          amount: 2,
          unit: 'unit'
        },
        {
          product: 'ביצה (2)',
          amount: 160,
          unit: 'gram'
        }
      ]
    }
  ],
  menuDishes: [
    {
      name: 'כריך ביצה',
      recipe: 'כריך ביצה',
      amount: 1,
      unit: 'מנה',
      priceWithVat: 48.5
    },
    {
      name: 'כריך ביצה (2)',
      recipe: 'כריך ביצה (2)',
      amount: 1,
      unit: 'מנה',
      priceWithVat: 54
    },
    {
      name: 'סלט ירוק',
      recipe: 'סלט ירוק (2)',
      amount: 1,
      unit: 'מנה'
    },
    {
      name: 'סלמון צלוי',
      recipe: 'סלמון צלוי',
      amount: 1,
      unit: 'מנה',
      priceWithVat: 92
    }
  ]
}
