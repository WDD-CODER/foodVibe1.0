---
id: "stock-and-prices"
title: "Stock, prices and numbers"
version: 1
useWhen: ["כמה יש במלאי, מה חסר", "מחיר של מוצר, מתי עלה", "מספרי לוח הבקרה", "how much is in stock, what is under minimum", "price of a product"]
actions: ["R2", "R4", "R5"]
tools: ["resolve_item", "find_items", "stock_status", "price_info", "business_numbers"]
slots: [{"name": "productId", "required": false, "resolver": "resolve_item"}]
processes: ["P09", "P29", "P71"]
---
Use it for stock on hand, products under their minimum, prices and the dashboard numbers. It only reads.

1. A product: the one the member names, else the one open on his screen. resolve_item gives its id; on not_found or ambiguous, ask. On match near, say the full name.
2. Stock: stock_status with productId. Without one it lists what is under its minimum.
3. never_counted means it was never counted: say so, never say zero. Say the day of the last count with the amount.
4. Price: price_info, prices per supplier in the product's base unit and the last changes. money_forbidden: his role does not allow prices.
5. The dashboard: business_numbers, with period month, 30, 90 or all.
6. Say the numbers the tool answered. Never count, sum or work out a percentage yourself.

Example. "כמה בצל יש במלאי?"
call: resolve_item {"type": "products", "name": "בצל"}
call: stock_status {"productId": "<id from resolve_item>"}

Example. "מה חסר במלאי?"
call: stock_status {}

Example. "כמה עולה לנו עגבניות שרי?"
call: resolve_item {"type": "products", "name": "עגבניות שרי"}
call: price_info {"productId": "<id from resolve_item>"}
