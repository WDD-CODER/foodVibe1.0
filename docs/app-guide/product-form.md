---
id: "product-form"
title: "הוספת מוצר חדש למלאי"
area: "inventory"
routes: ["/inventory/add","/inventory/edit/:id"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P01","P02","P04","P05","P09"]
priority: 1
live: true
---
# Product form

One product's name, units, price, suppliers and waste. A person comes here to add a product or to correct one.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "שם הפריט" | Name; similar existing products are offered as chips that open them | all | obvious |
| "קטגוריה" | Pick or add categories | all | obvious |
| "מחיר קנייה (₪)" | Price without a supplier; once a supplier is chosen it becomes "מחיר לפי ספק" | owner, consultant | no, the base unit step covers it |
| "היסטוריית מחירים" | Opens the price history over the form | owner, consultant; saved product with a price section | only after data exists |
| "יחידת בסיס" | The unit the price and quantities are measured in | all | yes |
| "מע״מ 0%" | Keeps the price as printed, with no VAT taken off on import | owner, consultant | rare, has a tooltip |
| "הוסף יחידת רכש" | A pack or crate and how much base unit it holds; optional "מחיר מיוחד" and "ספקים וברקוד" | all ("מחיר מיוחד": owner, consultant) | yes |
| "ספק", "אלרגנים" | Closed headings that open to pickers | all | obvious |
| "לוגיקת פחת וניצולת" | "אחוז פחת" or "מקדם ניצולת", one sets the other | all | yes |
| "רמת מלאי מינימלית", "ימי תוקף ברירת מחדל" | Closed headings with one number each | all | obvious |
| Floating flame button | AI help with the product's details (module `ai_create`) | all | obvious |
| "שמור פריט" / "עדכן מוצר", "חזור לרשימה" | Save or leave; leaving with changes asks first | all | obvious |

## Flow

1. Type the name; open a similar product instead if it already exists.
2. Choose "יחידת בסיס", then the price and supplier.
3. Add purchase units and waste if needed.
4. Save; the app returns to the page that opened the form (else the product list).

## Good to know

- Changing the base unit after prices or purchase units exist changes every conversion (P02).
- In recipes, a weight or volume is the quantity after cleaning; a whole unit is as bought (the form says so).
- Staff see a product another person created as view only, and prices are locked for them.

## Tour

```json
{
  "readyAnchor": "pf-units",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/product-form/product-form.component.html:1 page","title":"כרטיס מוצר","text":"מה שנרשם כאן קובע איך המוצר מחושב בכל מתכון."},
    {"anchor":"pf-base-unit","on":"src/app/pages/inventory/components/product-form/product-form.component.html:108 base_unit field","title":"יחידת בסיס","text":"המחיר הוא ליחידה הזאת, לכן כדאי לבדוק אותה לפני ששומרים.","side":"bottom","ownerOnly":true},
    {"anchor":"pf-units","on":"src/app/pages/inventory/components/product-form/product-form.component.html:139 add purchase unit button","title":"יחידת רכש","text":"קונים בארגז או בשק? מוסיפים אותו ורושמים כמה יש בו.","side":"bottom"},
    {"anchor":"pf-waste","on":"src/app/pages/inventory/components/product-form/product-form.component.html:431 waste heading","title":"פחת וניצולת","text":"כאן רושמים כמה נזרק בניקוי, וזה משפיע על עלות המתכונים.","side":"top","ownerOnly":true}
  ]
}
```
