---
id: "suppliers"
title: "ספקים"
area: "purchasing"
routes: ["/suppliers/list"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P18","P19","P20"]
priority: 3
live: false
---
# Suppliers list

All suppliers with their ordering terms and contacts. A person comes to find a phone number, or to add, change or delete a supplier.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search | By supplier or contact name | all | obvious |
| "הוסף" | Opens the supplier form | all; locked for staff | obvious |
| Columns | Minimum order, contact, phone, delivery days, lead time, linked products | all | obvious |
| Row press / pencil | Opens the supplier; staff can open it by pressing the row, read only | all (pencil locked for staff) | obvious |
| Bin | Deletes; with linked products a warning says their prices are removed | locked for staff | inside a window |
| Selection boxes (long press on a phone) | Bulk delete; bulk change of delivery days and lead time | bulk edit: owner, consultant | only after data exists |
| Filters "ימי משלוח", "מוצרים מקושרים" | Filter the list | all | obvious |

## Flow

1. Press "הוסף" and fill the form.
2. Link products to the supplier, with prices, in the product form.
3. Order from the supplier in "הזמנה לפי המלאי" or an event's supplier orders.

## Good to know

- Deleting a supplier removes its prices from the products, and recipe costs go down. Restoring from the trash brings both back (P20). The warning says so.
- Bulk change of delivery days adds the chosen day; it does not replace the days a supplier already has.
- This screen has no file import button.

## Tour

No tour: the buttons and columns are clearly named, and the delete warning explains itself.
