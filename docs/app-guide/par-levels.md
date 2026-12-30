---
id: "par-levels"
title: "כמויות יעד ליום"
area: "inventory"
routes: ["/inventory/par"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P05"]
priority: 2
live: false
---
# Par levels

How much of each product and preparation the kitchen wants to have on each weekday. Set once and adjusted when the week changes. The ordering suggestion is built from the product targets.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "כל הימים" and weekday chips | Choose for which days the typed target counts. Several days can be chosen | all | yes |
| "מוצרים" / "הכנות" tabs | Switch list; the tab shows how many are short ("חסרים") | all | yes (preparations) |
| Search | By name; a long list shows only part of the rows | all | obvious |
| "יעד" box | Saved on Enter or on leaving the box; there is no save button | edit: owner, consultant; staff read only | only after data exists |
| "חזרה ליעד של כל הימים" | Removes the chosen day's own number | owner, consultant | only after data exists |
| "במלאי" (products) | Quantity and date from the last closed count, or "לא נספר" | all | only after data exists |
| "במלאי" (preparations) | Typed for the calculation only; never saved | all | yes |
| "חסר", "להכין" | Target minus stock; for preparations also the number of batches | all | only after data exists |
| "ימי חיים" | How many days a batch keeps; shows "לשימוש עד" | edit: owner, consultant | only after data exists |

## Flow

1. Leave "כל הימים" chosen and type a target per product or preparation.
2. For a day that differs, pick its chip and type the number for that day.
3. Count the stock in the stock count screen; "חסר" fills in.
4. Order the missing products in "הזמנה לפי המלאי".

## Good to know

- A number typed under "כל הימים" also erases the numbers set for single days on that row.
- The "במלאי" typed for preparations disappears when the page is left.
- The ordering screen calls the same target "רמה".
- Staff see the boxes but cannot type ("רק הבעלים קובע כמויות יעד").

## Tour

```json
{
  "readyAnchor": "par-preps",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/par-levels/par-levels.component.html:1 screen","title":"כמויות יעד","text":"כאן קובעים כמה רוצים שיהיה במטבח, ומזה נבנית ההזמנה."},
    {"anchor":"par-days","on":"src/app/pages/inventory/components/par-levels/par-levels.component.html:4 weekday chips","title":"יעד לפי יום","text":"מספר שמקלידים ב״כל הימים״ מחליף גם מספרים שנקבעו ליום מסוים.","ownerOnly":true},
    {"anchor":"par-preps","on":"src/app/pages/inventory/components/par-levels/par-levels.component.html:44 preparations tab","title":"מלאי של הכנות","text":"מה שמקלידים ב״במלאי״ בהכנות משמש לחישוב בלבד ולא נשמר."}
  ]
}
```
