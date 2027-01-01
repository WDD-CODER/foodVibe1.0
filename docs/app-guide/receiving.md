---
id: "receiving"
title: "קבלת סחורה"
area: "purchasing"
routes: ["/receiving/:id"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P24","P25"]
priority: 1
live: true
---
# Receiving goods

Check a delivery against one purchase order: what arrived, what is missing or damaged, and what the supplier owes back. Opened for a sent order, from an event's supplier orders or from "הזמנות בדרך" on the reorder screen. In the app routes the id is `:orderId`.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "הוזמן", "נותר לקבל" and "התקבל" | The box is prefilled with what is still expected; change only what differs | all | yes (opening box) |
| "בעיה" | Opens "פגום / הוחזר", "הוחלף במוצר אחר" and a note | all | only after data exists |
| "מחיר בחשבונית" | The paid price; shows dearer or cheaper than "מחיר בהזמנה" | owner, consultant | only after data exists |
| "סגור את ההזמנה עם מה שהגיע" | The rest will not come: the order closes and the missing goods count for credit | all | only after data exists |
| "שמור קבלה" | Asks first, then records the receipt, adds the goods to stock and returns to the screen the order came from | all | yes |
| "קבלות קודמות" | Earlier receipts of this order | all | only after data exists |
| "סמן שהזיכוי התקבל" | Marks an open credit as received; one way | owner, consultant | only after data exists |
| "בקשת זיכוי" | Window with a credit request to the supplier | owner, consultant | only after data exists |

## Flow

1. Press "קבלת סחורה" on a sent order: in the event's supplier orders, or under "הזמנות בדרך" in "הזמנה לפי המלאי".
2. Compare each line with the delivery note and fix "התקבל"; use "בעיה" for damaged or replaced goods.
3. Type the invoice price where it differs.
4. Tick "סגור את ההזמנה עם מה שהגיע" if the rest will not arrive.
5. Press "שמור קבלה". If goods are still expected, open the order again when they come.
6. Ask for the credit, and mark it received when it arrives.

## Good to know

- A saved receipt cannot be edited or deleted (P24).
- When someone else receives or changes the same order while it is open here, the amounts still expected update by themselves, what was typed stays, and a message says so.
- A received or cancelled order is read only; a draft or cancelled one shows no form.

## Tour

```json
{
  "readyAnchor": "receiving-header",
  "steps": [
    {"anchor":null,"on":"src/app/pages/receiving/receiving.page.html:1 screen","title":"קבלת סחורה","text":"כל שורה כבר ממולאת במה שמצפים לקבל, ומשנים רק את מה ששונה."},
    {"anchor":"receiving-header","on":"src/app/pages/receiving/receiving.page.html:2 page header","title":"שמירת הקבלה","text":"״שמור קבלה״ מעדכן את המלאי, ואי אפשר לערוך או למחוק אחר כך."}
  ]
}
```
