---
id: "product-import"
title: "ייבוא מוצרים"
area: "inventory"
routes: ["/inventory/import"]
query: null
modules: []
roles: ["owner","consultant"]
processes: ["P06","P08","P09"]
priority: 1
live: false
---
# Product import

Reads a pasted price list or invoice photos / PDFs with AI, and after a review creates products and updates prices. A person comes here when a price list or an invoice arrives.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "יחידות רכש שממתינות להשלמה" | Purchase units still missing their amount | owner, consultant | only after data exists |
| Paste box, "ספק (רשות)" | The text of a price list and its supplier | owner, consultant | obvious |
| "נתח" | AI reads the pasted list into a preview | owner, consultant | yes |
| "צלם קבלה", "העלה תמונה או PDF", drag and drop | Reads an invoice; several files open a batch | owner, consultant | yes |
| Invoice header strip | Supplier, date, number, credit note | owner, consultant | only after data exists |
| Preview table | Each row: new, price update or no change; editable | owner, consultant | only after data exists |
| "שמור הכל" | Saves the rows; a large price change asks first | owner, consultant | only after data exists |
| Price impact panel, "בקשת זיכוי" | What the new prices change; a credit message when an invoice charged above the saved price | owner, consultant | only after data exists |

## Flow

1. Paste a list and press "נתח", or take / upload an invoice.
2. Check the supplier and every row.
3. Press "שמור הכל".
4. A read invoice is then listed under "חשבוניות" (`/inventory/invoices`).

## Good to know

- Nothing is saved before "שמור הכל".
- The invoice file is sent to AI and kept with the invoice. A scan counts against the monthly allowance (P08).
- A pasted list is not recorded as an invoice. A credit note writes no price or product (P08).

## Tour

```json
{
  "readyAnchor": "imp-file",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/product-import/product-import.component.html:1 page","title":"מחירים בלי הקלדה","text":"מדביקים מחירון או מצלמים חשבונית, בודקים, ורק אז שומרים.","ownerOnly":true},
    {"anchor":"imp-file","on":"src/app/pages/inventory/components/product-import/product-import.component.html:134 upload button","title":"קריאת חשבוניות","text":"אפשר להעלות כמה חשבוניות יחד, ושום דבר לא נשמר לפני הבדיקה.","side":"top","ownerOnly":true},
    {"anchor":"imp-parse","on":"src/app/pages/inventory/components/product-import/product-import.component.html:144 parse button","title":"נתח","text":"הטקסט שהודבק הופך לטבלה לבדיקה, ועדיין לא נשמר דבר.","side":"top","ownerOnly":true}
  ]
}
```
