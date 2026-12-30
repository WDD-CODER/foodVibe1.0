---
id: "inventory-quality"
title: "בדיקת נתונים"
area: "inventory"
routes: ["/inventory/quality"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P10"]
priority: 2
live: false
---
# Data quality

Lists what keeps recipe and dish costs partial. A person comes here after an import or when a cost looks wrong.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Summary line | How many gaps, by group | all | only after data exists |
| "מוצרים ללא מחיר" | Products used in recipes that have no price; a row opens the product | all | only after data exists |
| "רכיבים ללא מוצר", "מוצרים שנמחקו", "יחידות לא מוכרות", "כמויות חסרות או אפס" | The other gaps, with the recipes that use each | all | only after data exists |
| Group title tooltip | Explains the group | all | obvious |

## Flow

1. Press "בדיקת נתונים" on the product list.
2. Open a row, fix it, and come back.

## Good to know

- Only items used in recipes and dishes are listed; an unused product with no price is not.
- With no gaps the page says "אין חוסרים בנתונים".
- Staff are not sent prices, and the page has no staff check, so for them priced products are likely listed under "מוצרים ללא מחיר".

## Tour

No tour: a new business sees only the empty message, and each group explains itself.
