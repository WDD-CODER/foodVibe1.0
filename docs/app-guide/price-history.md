---
id: "price-history"
title: "היסטוריית מחירים"
area: "inventory"
routes: ["/inventory/price-history/:id"]
query: null
modules: []
roles: ["owner","consultant"]
processes: ["P09"]
priority: 3
live: false
---
# Price history

Every price change of one product, grouped by supplier. In the app it opens as a window from the product form ("היסטוריית מחירים").

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Product name, back arrow | The arrow goes to the product form (page address only) | owner, consultant | obvious |
| Table per supplier | Date, old price, new price, change (rises marked), source | owner, consultant | only after data exists |
| "חשבונית" source link | Opens the invoices list | owner, consultant | only after data exists |

## Flow

1. Open a saved product.
2. Press "היסטוריית מחירים".

## Good to know

- A gram product reads per kg and an ml product per liter here, unlike the product list.
- No link in the app leads to the page address itself.
- Staff get a "no access" message.

## Tour

No tour: a read-only table that is empty for a new business.
