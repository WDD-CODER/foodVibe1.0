---
id: "receiving"
title: "קבלת סחורה"
area: "purchasing"
routes: ["/receiving/:id"]
query: null
modules: ["events"]
roles: ["owner","consultant","staff"]
processes: ["P24","P25"]
priority: 1
live: false
---
# Receiving goods

Check a delivery against one purchase order: what arrived, what is missing or damaged, and what the supplier owes back. Opened from an event's supplier orders, for an order that was sent. In the app routes the id is `:orderId`.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "הוזמן", "נותר לקבל" and "התקבל" | The box is prefilled with what is still expected; change only what differs | all | yes (opening box) |
| "בעיה" | Opens "פגום / הוחזר", "הוחלף במוצר אחר" and a note | all | only after data exists |
| "מחיר בחשבונית" | The paid price; shows dearer or cheaper than "מחיר בהזמנה" | owner, consultant | only after data exists |
| "סגור את ההזמנה עם מה שהגיע" | The rest will not come: the order closes and the missing goods count for credit | all | only after data exists |
| "שמור קבלה" | Records the receipt, adds the goods to stock and returns to the event | all | yes |
| "קבלות קודמות" | Earlier receipts of this order | all | only after data exists |
| "סמן שהזיכוי התקבל" | Marks an open credit as received; one way | owner, consultant | only after data exists |
| "בקשת זיכוי" | Window with a credit request to the supplier | owner, consultant | only after data exists |

## Flow

1. From the event's supplier orders, open receiving on a sent order.
2. Compare each line with the delivery note and fix "התקבל"; use "בעיה" for damaged or replaced goods.
3. Type the invoice price where it differs.
4. Tick "סגור את ההזמנה עם מה שהגיע" if the rest will not arrive.
5. Press "שמור קבלה". If goods are still expected, open the order again when they come.
6. Ask for the credit, and mark it received when it arrives.

## Good to know

- A saved receipt cannot be edited or deleted (P24).
- A received or cancelled order is read only; a draft or cancelled one shows no form.
- An order made in "הזמנה לפי המלאי" belongs to no event, so no button in the app leads here for it.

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
