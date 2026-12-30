---
id: "file-import"
title: "ייבוא מקובץ"
area: "inventory"
routes: ["/inventory/import-file"]
query: null
modules: []
roles: ["owner","consultant"]
processes: ["P07","P21","P50"]
priority: 3
live: false
---
# Import from a file

Brings products and prices, suppliers or clients from a CSV, text or Excel file. A person comes here when setting up, or to update many prices at once.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "מוצרים ומחירים" / "ספקים" / "לקוחות" | What the file holds; switching clears the chosen file after asking | owner, consultant | obvious |
| "בחירת קובץ" | Reads .csv, .txt, .tsv, .xlsx | owner, consultant | obvious |
| "הורדת תבנית" | An example file with the right columns | owner, consultant | obvious |
| "הורדת רשימת מחירים" | The current products and prices as a file | owner, consultant; products only | yes |
| "2 · עמודות" | Match columns; one supplier for the file, price per pack, prices include VAT | owner, consultant | only after data exists |
| "3 · בדיקה לפני שמירה" | Rows marked new, price change, same or needs a check | owner, consultant | only after data exists |
| "ייבוא לרשימה" | Saves the rows shown | owner, consultant | obvious |

## Flow

1. Choose the kind.
2. Choose a file (or download the template first).
3. Check the columns and the preview.
4. Press "ייבוא לרשימה"; for products, "מה עוד חסר? בדיקת נתונים" leads on.

## Good to know

- Suppliers named in the file that do not exist are created, by name only.
- Rows that cannot be saved are skipped and named after the save.
- A save that stops midway keeps the rows already saved.

## Tour

```json
{
  "readyAnchor": "fimp-export",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/file-import/file-import.component.html:1 page","title":"ייבוא מקובץ","text":"מביאים מוצרים, ספקים או לקוחות מקובץ, ובודקים לפני השמירה.","ownerOnly":true},
    {"anchor":"fimp-export","on":"src/app/pages/inventory/components/file-import/file-import.component.html:64 export prices button","title":"עדכון מחירים בקובץ","text":"מורידים את רשימת המחירים, מתקנים בה, ומעלים אותה בחזרה.","side":"bottom","ownerOnly":true}
  ]
}
```
