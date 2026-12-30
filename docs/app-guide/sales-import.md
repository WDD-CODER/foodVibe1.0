---
id: "sales-import"
title: "ייבוא מכירות מקובץ קופה"
area: "restaurant"
routes: ["/restaurant-menu/sales/import"]
query: null
modules: ["dish_analysis"]
roles: ["owner","consultant"]
processes: ["P64"]
priority: 2
live: false
---

# Sales import

Reads a CSV or Excel file from the till and saves the sales per day. The owner comes here when the till can export its sales.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| «בחירת קובץ» | Reads CSV, TXT, TSV or XLSX (up to 2 MB and 5,000 rows) | owner, consultant | yes |
| «2 · עמודות» | Which column is date, item name, quantity, amount | owner, consultant; after a file | only after data exists |
| «הסכומים כוללים מע״מ» | Takes VAT off the amounts before saving | owner, consultant; with an amount column, not an exempt dealer | only after data exists |
| «3 · קישור לפריטים» | Links each till name to a menu dish with «מקדם מנה», or «דלג על פריט זה» | owner, consultant; after a file | only after data exists |
| «4 · בדיקה לפני שמירה» | Days marked «חדש», «שונה», «ללא שינוי», «חודש סגור — לא יישמר» | owner, consultant | yes |
| «שמירת המכירות» | Saves the days | owner, consultant | yes (with the preview step) |

## Flow

1. Add the dishes in «תפריט המסעדה».
2. Choose the file and check the columns.
3. Link each name with «אישור», or skip it.
4. Press «שמירת המכירות».
5. Go back to «מכירות החודש», press «מילוי מהמכירות היומיות», then «שמירה».

## Good to know

- The import saves days only; the month's numbers change in step 5.
- Links and skips are remembered for the next file.
- A half portion is factor 0.5, a double one 2.
- A day already imported is replaced by the new file's numbers.
- Days of a closed month are not saved.

## Tour

```json
{
  "readyAnchor": "sales-import-choose",
  "steps": [
    {"anchor":null,"on":"src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.html:1 page","title":"מכירות מהקופה","text":"כאן טוענים קובץ מהקופה ושומרים את המכירות לפי ימים.","ownerOnly":true},
    {"anchor":"sales-import-choose","on":"src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.html:28 choose button","title":"קודם המנות","text":"כל שם בקובץ מקשרים למנה בתפריט, והקישור נזכר לקובץ הבא.","ownerOnly":true},
    {"anchor":"sales-import-preview","on":"src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.html:187 preview section","title":"אחרי השמירה","text":"ב״מכירות החודש״ לוחצים ״מילוי מהמכירות היומיות״ ואז ״שמירה״.","ownerOnly":true}
  ]
}
```
