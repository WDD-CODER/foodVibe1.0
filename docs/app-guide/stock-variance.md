---
id: "stock-variance"
title: "מלאי תיאורטי מול בפועל"
area: "inventory"
routes: ["/inventory/variance"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P29"]
priority: 2
live: false
---
# Stock variance

Compares what should be left between two closed counts with what was counted, to find losses. Read only. Reached from the stock count screen.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "ספירת מלאי" button | Back to the count | all | obvious (holds the tour anchor) |
| "ספירה פותחת" / "ספירה סוגרת" | The two counts that bound the period; the newest two are chosen | all | only after data exists |
| Columns "פותח", "התקבל", "פחת", "שימוש", "צפוי", "נספר", "הפרש" | צפוי = פותח + התקבל − פחת − שימוש; losses and surpluses are marked | all | only after data exists |
| "הפרש בש\"ח" and food cost chips | Money difference, actual and theoretical food cost | owner, consultant | only after data exists |
| Warnings | Days without sales, or data that did not load | all | only after data exists |
| "לא נבדקו" | Dishes with no recipe and products counted in only one of the two counts | all | only after data exists |

## Flow

1. Close two stock counts.
2. Open this screen; change the two counts if needed.
3. Check the rows marked "חוסר" (the owner's list is ordered by money, the staff's by percent).

## Good to know

- With fewer than two closed counts the screen is empty.
- "שימוש" comes from recorded dish sales. Without them it is too low and the losses look bigger.
- Only wasted products are subtracted; wasted preparations and dishes are not turned into their products.
- Quantities received appear only if receipts were recorded in the receiving screen.

## Tour

```json
{
  "readyAnchor": "variance-back",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/stock-variance/stock-variance.component.html:1 screen","title":"חוסרים במלאי","text":"כאן משווים בין מה שאמור היה להישאר לבין מה שנספר בפועל."},
    {"anchor":"variance-back","on":"src/app/pages/inventory/components/stock-variance/stock-variance.component.html:11 back to stock count","title":"צריך שתי ספירות","text":"ההשוואה מופיעה אחרי שסוגרים שתי ספירות ב״ספירת מלאי״."}
  ]
}
```
