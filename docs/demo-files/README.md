# Demo files for the import page

Made by `node docs/demo-files/make.mjs` (the output is committed). Try them on the import page of the demo business
(`pnpm run seed:pilot-demo` first, so the names below exist). Re-run the seed on a new day to keep the events dated today.

- `price-list-hebrew.csv` — the template headers, 12 rows: 4 match demo products (בצל יבש and קמח לבן at the same price, עגבנייה up, חזה עוף down), 2 rows have no unit (a warning, not an error).
- `price-list-other-columns.xlsx` — English-ish headers in another order (Vendor, Item, Pack, Pack Qty, Price, Unit); the price is per pack, so tick "price per pack" and the unit price is divided by the pack quantity.
- `price-list-windows1255.csv` — `;` separator, windows-1255 encoding, comma decimals: the Hebrew must read right with no mapping by hand.
- `suppliers-a.csv` — 3 new suppliers, all created.
- `suppliers-b.csv` — 2 new suppliers and «ירקות השדה», which the demo data already has: shown as skipped.
- `clients-a.csv` — 3 new clients, all created.
- `clients-b.csv` — 2 new clients, 1 repeated phone (a blocking duplicate row) and 1 with no phone (an error row): 2 are sent.
