---
id: "reorder"
title: "הזמנה לפי המלאי"
area: "purchasing"
routes: ["/inventory/reorder"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P22","P23","P24"]
priority: 1
live: true
---
# Reorder from stock

A ready order suggestion per supplier: what is missing to reach the target levels, after what is on the shelf and already ordered. A person comes here when it is time to order.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "אספקה הבאה" | The next delivery day, from the supplier's schedule | all | only after data exists |
| Minimum-order warning | The order is below the supplier's minimum | owner, consultant | only after data exists |
| Line figures "רמה", "במלאי", "בהזמנה" | Why this quantity is suggested. "לא נספר" and ⚠ mark a missing or old count | all | only after data exists |
| "להזמין" box | Change the quantity; "שונה" returns to the suggestion | all | only after data exists |
| Supplier picker | Moves a product to another of its suppliers | owner, consultant | only after data exists |
| "שמירה כטיוטה" | Saves the order without sending; the supplier's stock draft is updated, not duplicated | all | only after data exists |
| "שליחה ב-WhatsApp" | Saves and marks the order sent, then opens WhatsApp with the message. Without a usable number: share or copy | all | yes |
| "העתק" then "סימון כנשלחה" | Copy the message, send it yourself, and mark the order sent | all | only after data exists |
| "הזמנות בדרך" ("קבלת סחורה") | The sent orders made here that have not fully arrived; the button opens receiving for that order | all | only after data exists |
| "מוצרים שלא צריך להזמין" | Card at the end: how many products need no order, because there is enough or it is already ordered; a click opens the list | all | only after data exists |
| Empty state | Without targets, a button leads to the par screen | all | obvious |

## Flow

1. Set targets in the par screen and close a stock count.
2. Open this screen and check each supplier's card; change quantities if needed.
3. Press "שליחה ב-WhatsApp" and send the message in WhatsApp.
4. The sent quantities count as "בהזמנה". When the goods arrive, press "קבלת סחורה" on the order under "הזמנות בדרך" (P24).

## Good to know

- The order is marked sent before the message is really sent in WhatsApp.
- Typed quantities are not kept when the page is left, unless the order was saved.
- The message holds product names and quantities, never stock or prices.
- Products with no supplier appear in a card without save or send, only "העתק".

## Tour

```json
{
  "readyAnchor": "reorder-header",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/reorder/reorder.component.html:1 screen","title":"הזמנה לפי המלאי","text":"ההצעה מחושבת מכמויות היעד, מספירת המלאי וממה שכבר בהזמנה."},
    {"anchor":"reorder-header","on":"src/app/pages/inventory/components/reorder/reorder.component.html:2 page header","title":"שליחה לספק","text":"״שליחה ב-WhatsApp״ מסמנת את ההזמנה כנשלחה, עוד לפני ששולחים בוואטסאפ."}
  ]
}
```
