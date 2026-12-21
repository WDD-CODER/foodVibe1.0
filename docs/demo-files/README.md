# Demo files for the import page

Made by `node docs/demo-files/make.mjs` (the output is committed). Try them on the import page of the demo business
(`pnpm run seed:pilot-demo` first, so the names below exist). Re-run the seed on a new day to keep the events dated today,
and re-run `make.mjs` in a new month to keep the sales file in last month.

The counts below are for that seeded demo business. On a fresh business they differ: it has none of these products or suppliers, so every usable price row is new and no price changes or rises.

- `price-list-hebrew.csv` — the template headers, 12 rows: 4 match demo products (בצל יבש and קמח לבן at the same price, עגבנייה up, חזה עוף down), 2 rows have no unit: they show «דורש בדיקה» and are left out of the save until they get a unit, picked on the row or written in the file.
- `price-list-other-columns.xlsx` — English-ish headers in another order (Vendor, Item, Pack, Pack Qty, Price, Unit); the price is per pack, so tick "price per pack" and the unit price is divided by the pack quantity.
- `price-list-windows1255.csv` — `;` separator, windows-1255 encoding, comma decimals: the Hebrew must read right with no mapping by hand.
- `price-list-above-agreed.csv` — «ירקות השדה» above its own prices (מלפפון +10%, פלפל אדום +25%) and קישוא at its price. The file has a supplier column, so each row takes its supplier from the file and the page shows no «ספק לכל הקובץ» box. After saving, the rises feed the dashboard card «מחירים שעלו ב-60 הימים האחרונים»; a file import shows no «price above the agreed price» strip (that strip is for invoice prices).
- `sales-pos-demo.csv` — a till export of last month, days 3 to 10: the seven menu dishes plus קולה זירו and תוספת צ׳יפס (no dish has those names, so they wait for a link).
- `sales-pos-rdrs.csv` — written by hand (not by `make.mjs`) for the restaurant test business of `rdrs_owner`, not the demo business: November 2026, days 3 to 9, its five dish names, columns תאריך, שם הפריט, כמות, סכום נטו. The other test data for that business comes from `server/scripts/seed-readiness-run4.js` (plan 965).
- `suppliers-a.csv` — 3 new suppliers, all created.
- `suppliers-b.csv` — 2 new suppliers and «ירקות השדה», which the demo data already has: shown as skipped.
- `clients-a.csv` — 3 new clients, all created.
- `clients-b.csv` — 2 new clients, 1 repeated phone (a blocking duplicate row) and 1 with no phone (an error row): 2 are sent.

## Which card uses what (plan 887)

| File or seeded item | What it is | Card |
| --- | --- | --- |
| users `demo-owner` / `demo-staff` | the pilot demo business «מטבח דמו — פיילוט» (passwords from `DEMO_PILOT_OWNER_PASSWORD` / `DEMO_PILOT_STAFF_PASSWORD`) | every pilot card |
| `/book/pilot-catering` | the public request page, status pilot, table / event / tasting / consultation (the QA business: `/book/qa-catering`) | B2 |
| stock counts 9 and 3 days ago | opening and closing count; between them 2 deliveries, 2 waste entries and 6 sales days | F3 (variance) |
| אורז בסמטי | par 20, counted only 9 days ago | ㊽ (reorder old-count marker) |
| חזה עוף | par 15, never counted | reorder «not counted» line |
| roles מלצר / טבח / מנהל משמרת | business labour rates | G3 |
| «חתונה בגן האירועים» | 8 waiters planned, 5 assigned; 3 cooks, all assigned | G3 (crew shortage) |
| «ארוחת צוות עסקית» | labour lines, no crew yet | G3 |
| «דמו — יחידת ייצור» | production unit over 3 events; «בשר ועוף הגליל» marked sent | G5 |
| `price-list-above-agreed.csv` | price rises against the same supplier | D6 / ㉕ |
| `sales-pos-demo.csv` | till sales of last month | H4 / (63) |
| `sales-pos-rdrs.csv` | till sales of the restaurant test business, November 2026 | run-4 card 55 |
