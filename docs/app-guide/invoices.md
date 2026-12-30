---
id: "invoices"
title: "חשבוניות"
area: "inventory"
routes: ["/inventory/invoices"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P08"]
priority: 2
live: false
---
# Invoices

The invoices read into the app. A person comes here to scan a new one, open a kept file, or export a period for the accountant.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "סרוק חשבונית" | Opens the product import page | owner, consultant | yes |
| "ייצוא לרואה החשבון" | A window: dates, account codes, totals, "הורדת קובץ" | owner, consultant | yes |
| List | Supplier, invoice date, number, saved date, credit note mark | all | only after data exists |
| Lines count, "קובץ" | Number of lines and the kept photo / PDF | owner, consultant | only after data exists |

## Flow

1. Press "סרוק חשבונית" and finish on the import page.
2. The invoice appears in the list.
3. At the period's end, press "ייצוא לרואה החשבון".

## Good to know

- There is no undo for a saved invoice; product prices can be edited afterwards (P08).
- The export is built from the saved invoice lines; account codes are remembered in this browser only.
- Staff see the list headers only, with no buttons, so they get no tour.

## Tour

```json
{
  "readyAnchor": "invc-scan",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/invoices-list/invoices-list.component.html:1 app-list-shell","title":"החשבוניות שלכם","text":"כאן נשמרות החשבוניות שנקראו מתמונה או מ-PDF.","ownerOnly":true},
    {"anchor":"invc-scan","on":"src/app/pages/inventory/components/invoices-list/invoices-list.component.html:17 scan button","title":"סריקת חשבונית","text":"אחרי בדיקה ושמירה המחירים של המוצרים מתעדכנים.","side":"bottom","ownerOnly":true},
    {"anchor":"invc-export","on":"src/app/pages/inventory/components/invoices-list/invoices-list.component.html:13 export button","title":"לרואה החשבון","text":"מורידים קובץ אחד עם החשבוניות של התקופה.","side":"bottom","ownerOnly":true}
  ]
}
```
