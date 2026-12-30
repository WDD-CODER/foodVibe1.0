---
id: "dish-sales"
title: "מכירות החודש"
area: "restaurant"
routes: ["/restaurant-menu/sales"]
query: null
modules: ["dish_analysis"]
roles: ["owner","consultant"]
processes: ["P64"]
priority: 2
live: false
---

# Dish sales

How many of each dish were sold and returned in a month. The owner comes here at month end, or after importing a file from the till.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Month arrows | Move between months (`?month=`); no future months | owner, consultant | obvious |
| «ייבוא מקובץ קופה» | Opens the import screen | owner, consultant | yes |
| «מילוי מהמכירות היומיות» | Puts the imported day totals into «נמכרו» as unsaved values | owner, consultant; only after an import | only after data exists |
| «סמן ריקים כ־0» | Marks every empty «נמכרו» box as 0, after a question | owner, consultant | yes |
| «שמירה» | Saves the month | owner, consultant | yes (with the import step) |
| «נמכרו», «הוחזרו» boxes | Typed numbers; empty means not entered | owner, consultant | only after data exists |
| «סיבות» | Reasons for returns, once «הוחזרו» is above 0 | owner, consultant | only after data exists |
| «שמות שלא נספרו» | Till names that were skipped | owner, consultant | only after data exists |
| «לתפריט המסעדה» | Shown when the menu is empty | owner, consultant | obvious |

## Flow

1. Add the dishes in «תפריט המסעדה».
2. Type the numbers, or import a till file and press «מילוי מהמכירות היומיות».
3. Press «שמירה».
4. Closing the month in «תכנון חודשי» freezes it.

## Good to know

- An empty box is not the same as 0.
- Filling from the daily sales does not save; «שמירה» does.
- Setting returns back to 0 erases the reasons.
- Save is blocked while the reasons add up to more than the returns.
- A closed month is read-only.
- Staff see only «המסך זמין לבעל העסק בלבד».

## Tour

```json
{
  "readyAnchor": "dish-sales-import",
  "steps": [
    {"anchor":null,"on":"src/app/pages/restaurant-menu/dish-sales/dish-sales.page.html:6 app-list-shell","title":"כמה נמכר","text":"כאן נרשם לכל מנה כמה נמכרו וכמה הוחזרו בחודש.","ownerOnly":true},
    {"anchor":"dish-sales-import","on":"src/app/pages/restaurant-menu/dish-sales/dish-sales.page.html:19 import link","title":"מקובץ הקופה","text":"אחרי ייבוא לוחצים כאן ״מילוי מהמכירות היומיות״ ואז ״שמירה״.","ownerOnly":true},
    {"anchor":"dish-sales-zero","on":"src/app/pages/restaurant-menu/dish-sales/dish-sales.page.html:27 zero fill button","title":"ריק אינו אפס","text":"תיבה ריקה פירושה ״לא הוזן״; הכפתור מסמן 0 בכל התיבות הריקות.","ownerOnly":true}
  ]
}
```
