---
id: "restaurant-menu"
title: "תפריט המסעדה"
area: "restaurant"
routes: ["/restaurant-menu"]
query: null
modules: ["dish_analysis"]
roles: ["owner","consultant","staff"]
processes: ["P63"]
priority: 2
live: false
---

# Restaurant menu

The restaurant's standing menu with each dish's price, cost per portion and profit. The owner comes here to add a dish or check which dishes earn too little. Staff see a list of dish names and types only.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search, «סוג מנה» filter, «הצג מנות שהוסרו» | Narrow the list | owner (search, filters) | obvious |
| «הוספת מנה» | Dish with price incl. VAT and a cost source: «לפי מתכון», «לפי מוצר», «עלות שהוקלדה», «כמות בלבד» | owner, consultant | yes |
| Columns price, net price, cost, profit, profit % | Calculated from today's prices; «מעל היעד» marks a high food cost | owner, consultant | only after data exists |
| «נמכר דרך» | Profit after a delivery platform's commission | owner; only when a commission is set in settings | rare |
| Press on a row | Opens the dish for editing | owner, consultant | only after data exists |
| Press on a linked dish name | Opens its recipe | owner, consultant | only after data exists |
| ✓ «אישור המחיר» on a marked row | Accepts the new cost after it changed | owner, consultant | only after data exists |
| «הסר מהתפריט», «החזר לתפריט» | Takes a dish off the menu or puts it back | owner, consultant | obvious |

## Flow

1. Press «הוספת מנה», type name and price, choose the cost source.
2. Watch cost, profit and «מעל היעד».
3. When a row is marked as changed, fix the price or confirm it with «אישור המחיר».
4. Enter what was sold in «מכירות החודש» (`/restaurant-menu/sales`).

## Good to know

- Costs follow product and recipe prices; a change marks the row and sends a notification.
- «הסר מהתפריט» does not delete the dish; «הצג מנות שהוסרו» shows it.
- A «כמות בלבד» dish is counted in sales with no cost.
- The daily prep sheet is built from par levels, not from this menu.

## Tour

```json
{
  "readyAnchor": "restaurant-menu-add",
  "steps": [
    {"anchor":null,"on":"src/app/pages/restaurant-menu/restaurant-menu.page.html:50 app-list-shell","title":"מה כל מנה מרוויחה","text":"כאן רואים לכל מנה מחיר, עלות ורווח לפי המחירים של היום.","ownerOnly":true},
    {"anchor":"restaurant-menu-add","on":"src/app/pages/restaurant-menu/restaurant-menu.page.html:90 add button","title":"מקור העלות","text":"מנה שמקושרת למתכון או למוצר מתעדכנת לבד כשהמחירים משתנים.","ownerOnly":true}
  ]
}
```
