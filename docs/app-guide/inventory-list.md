---
id: "inventory-list"
title: "רשימת מוצרים"
area: "inventory"
routes: ["/inventory/list"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P01","P02","P03","P04","P06","P07","P10"]
priority: 1
live: false
---
# Product list

All the products (raw materials) of the business with their supplier, unit and price. A person comes here to find, add, fix or delete a product and to bring in price lists.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search "חיפוש" | Filters by product name | all | obvious |
| "הוסף" | Opens the new product form | all | obvious |
| "בדיקת נתונים" | Opens the list of gaps that make recipe costs partial | all | yes |
| Floating flame button | "הוסף מוצר", "צור עם AI" (module `ai_create`), "ייבוא מוצרים", "ייבוא מקובץ" | the two imports: owner, consultant | yes |
| Column headers | Sort; "אלרגנים" opens all allergen chips | all | obvious |
| "מחיר" column | Price per base unit; hovering shows each supplier's price when there are two or more | owner, consultant | yes |
| Warning triangle | Names the missing fields of the product | all | only after data exists |
| "מלאי נמוך" badge and filter | Marks every product that has a minimum stock level above 0 | all | only after data exists |
| Pencil on a row | Quick edit (under the row on a computer, a window on a phone); a product with two or more suppliers opens the full form from the price | staff: own products only | only after data exists |
| Trash on a row | Asks, then deletes; says how many recipes use the product | staff: own products only | obvious |
| Checkboxes / long press | Bulk edit of category, supplier, allergens or unit, and bulk delete | all | only after data exists |
| Filter panel | "לא תקינים", "חסרי פרטים", "לא סגור סופית" (no price), nutrition, category, allergens, supplier | "לא סגור סופית": owner, consultant | obvious |
| Pages | 50 products a page | all | only after data exists |

## Flow

1. Add products by hand ("הוסף"), with AI, or by import from the floating button.
2. Complete what the warning triangles name.
3. Open "בדיקת נתונים" to fix what keeps recipe costs partial.

## Good to know

- Deleting a product that recipes use leaves those lines without a price (P03). It can be restored from the trash.
- The "מלאי נמוך" badge does not compare the stock on hand with the minimum.
- Staff are not sent prices.

## Tour

```json
{
  "readyAnchor": "inv-quality",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html:1 app-list-shell","title":"המוצרים שלכם","text":"כאן נמצאים המוצרים שמהם בנויים המתכונים."},
    {"anchor":"inv-quality","on":"src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html:45 data-quality button","title":"בדיקת נתונים","text":"כאן רואים מה חסר כדי שעלות המתכונים תהיה מלאה.","side":"bottom"},
    {"anchor":"fab-main","on":"src/app/core/components/hero-fab/hero-fab.component.html:48 fab-main button","title":"ייבוא מוצרים","text":"בכפתור הלהבה נמצאים ״ייבוא מוצרים״ ו״ייבוא מקובץ״.","side":"top","ownerOnly":true},
    {"anchor":"inv-price","on":"src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.html:133 price header","title":"מחיר ליחידת בסיס","text":"המחיר הוא ליחידת הבסיס, וממנו מחושבת עלות המתכונים.","side":"bottom","ownerOnly":true}
  ]
}
```
