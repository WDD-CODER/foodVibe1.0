---
id: "stock-count"
title: "ספירת מלאי"
area: "inventory"
routes: ["/inventory/count"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P26","P27"]
priority: 1
live: true
---
# Stock count

Where the kitchen counts what is really on the shelves. A person comes here at the end of a day, week or month, types (or says) the amounts, and closes the count.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "סיום ספירה" | Closes the count: the stock of the counted products is set to the typed amounts. Asks once before closing. Blocked while nothing is counted, a row waits for a unit, the date is invalid or changes were not sent yet | all | yes |
| "מלאי תיאורטי מול בפועל" | Opens the variance screen | all | obvious |
| Date field | The day of the count; a future date is pulled back to today | all | obvious |
| "דף ספירה" tab | The products with an amount, unit and "נספר" mark per row | all | obvious |
| "מתחת למינימום" tab | Products below their minimum level, by the last closed count | all | only after data exists |
| "ספירות קודמות" tab | Old counts. A draft opens back on the sheet; a closed one opens its lines, read only | all (values: owner and consultant) | only after data exists |
| Area chips | Count one storage area, in shelf order. A bell marks an area that is due | all | only after data exists |
| "ניהול אזורים" (gear) | Add, rename, delete storage areas and set how often each is counted | owner, consultant | yes |
| "עריכת המוצרים" (pencil) | Picks the chosen area's products and drags them into shelf order | owner, consultant, with an area chosen | only after data exists |
| "ספירה בקול או בטקסט" | Speak or type the count; the rows are filled and marked "הצעת AI" | all | only after data exists |
| Amount and unit | Typing an amount marks the row as counted. The unit list ends with adding a new unit | all | obvious |
| "העברת המסומנים לראש הרשימה" | Moves rows that need attention, AI rows and counted rows to the top | all | obvious |
| "הוספת מוצר חדש" | When a search or a spoken line matches nothing; saves the count, opens the product form and returns | all | rare |
| Filters "מה שנספר" / "מה שעוד לא נספר" | Filter the sheet | all | obvious |

## Flow

1. Optionally, once: the owner sets storage areas with the gear and picks each area's products.
2. Choose an area (or "הכל") and the date.
3. Type amounts, or use "ספירה בקול או בטקסט" and check the suggested rows. A row the person already counted differently is listed for "replace or keep".
4. The draft saves itself 2 seconds after the last change. Without a connection it stays on the device ("עוד לא נשלח") and is sent later.
5. Press "סיום ספירה". The screen moves to "מתחת למינימום".
6. Continue in par levels, ordering ("הזמנה לפי המלאי") or the variance screen.

## Good to know

- Only rows marked "נספר" change the stock. Unmarked products keep their old quantity.
- A closed count cannot be edited, deleted or undone (P26).
- There is no save button: the draft is automatic.
- An area chip is locked while a counted product is not part of that area; finish or save the count first.
- "מתחת למינימום" uses the product's minimum level, not the daily targets of the par screen.

## Tour

```json
{
  "readyAnchor": "stock-count-finalize",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/stock-count/stock-count.component.html:1 screen","title":"ספירת מלאי","text":"כאן סופרים מה יש באמת על המדפים, והטיוטה נשמרת מעצמה."},
    {"anchor":"stock-count-areas","on":"src/app/pages/inventory/components/stock-count/stock-count.component.html:139 areas manage button","title":"אזורי אחסון","text":"מגדירים אזורים, ואז סופרים כל אזור בנפרד ולפי סדר המדפים.","ownerOnly":true},
    {"anchor":"stock-count-finalize","on":"src/app/pages/inventory/components/stock-count/stock-count.component.html:44 finalize button","title":"סיום ספירה","text":"מעדכנים את המלאי של מה שסומן ״נספר״, ואי אפשר לבטל."}
  ]
}
```
