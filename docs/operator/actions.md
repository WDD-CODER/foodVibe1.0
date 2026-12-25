# The assistant's actions — the switch list (draft for Dandan to validate)

Each line is one thing the assistant may do. Plan 1011 turns this table into one settings file
(`server/operator/actions.json`); changing what the assistant may do is changing one value there.

**Modes**
- `auto` — the assistant does it at once (only reading).
- `confirm` — the assistant prepares it and shows a card; nothing happens until the member presses אישור.
- `off` — the assistant may not do it; it says so in one sentence and points to the page where the member can do it.

**Rules that hold for every line** (not switchable)
- The assistant acts as the signed-in member, through the app's own API: it can never do more than that member may do (staff never see or change money, owner-only types stay owner-only, switched-off modules stay off).
- Deleting means moving to the Trash (restorable for 30 days). Emptying the Trash, permanent delete and bulk delete are never available.
- Nothing leaves the app: no e-mail, WhatsApp or message is sent by the assistant. It may prepare a draft; the member presses send on the page.
- Every action is written to the assistant's action log (who, what, before/after, when, which request) and the last action can be undone from the chat.
- Stored text is written exactly as the member said it; units, categories, allergens, weekdays are resolved to the app's own keys, never guessed — when a key is missing the assistant asks.
- At most 20 steps in one card; the steps run in order and stop at the first failure.

## Reading (everyone, mode `auto`)
| # | Action | Default |
|---|---|---|
| R1 | Find, open and count any item the member can see (products, recipes, dishes, suppliers, clients, events, venues, equipment, menus, purchase orders, stock areas, templates…) | auto |
| R2 | Stock on hand, low stock, movements and variance | auto |
| R3 | Calendar: events by date, today's/this week's schedule | auto |
| R4 | Price history and price rises | auto (owner/consultant only — money) |
| R5 | Dashboard numbers, AI usage, notifications | auto |
| R6 | What is in the Trash | auto |

## Inventory and products
| # | Action | Default |
|---|---|---|
| A1 | Add a product (name, unit, categories, allergens, minimum stock, par levels) | confirm |
| A2 | Edit a product | confirm |
| A3 | Set or change a supplier's price on a product | confirm (owner/consultant only) |
| A4 | Apply a pasted price list to many products (preview table first) | confirm (owner/consultant only) |
| A5 | Move a product to the Trash / restore it | confirm |

## Recipes and dishes
| # | Action | Default |
|---|---|---|
| B1 | Create a recipe or dish from words (ingredients resolved to real products) | confirm |
| B2 | Edit a recipe or dish (ingredients, steps, yield, approve, favourite) | confirm |
| B3 | Convert a preparation into a dish or back | confirm |
| B4 | Move a recipe or dish to the Trash / restore it | confirm |

## Suppliers and ordering
| # | Action | Default |
|---|---|---|
| C1 | Add a supplier with all its details (contact, phones, e-mail, delivery days, lead time, minimum order, order cutoff time) | confirm |
| C2 | Edit a supplier, including delivery days | confirm |
| C3 | Move a supplier to the Trash / restore it | confirm |
| C4 | Prepare a purchase order (for an event or for low stock) — saved as a draft | confirm |
| C5 | Send a purchase order to the supplier | off (the member sends it from the page) |
| C6 | Receive goods against an order (changes stock, cannot be undone) | off |
| C7 | Mark a supplier credit as received | off |

## Stock
| # | Action | Default |
|---|---|---|
| D1 | Log waste (item, quantity, reason) | confirm |
| D2 | Start a stock count draft from what the member says | confirm |
| D3 | Finalize a stock count (changes stock, cannot be undone) | off |
| D4 | Add or rename a storage area | confirm |

## Events (module events)
| # | Action | Default |
|---|---|---|
| E1 | Create an event (inquiry) with client, date, guests, event type | confirm |
| E2 | Edit an event: date, guests, menu dishes, notes | confirm |
| E3 | Move an event to the next stage | confirm |
| E4 | Deposit, payments, crew and labour (money) | confirm (owner/consultant only) |
| E5 | Prepare a client price quote (draft, not sent) | confirm (owner only) |
| E6 | Send the quote / close or finish the event | off |
| E7 | Dietary needs, site logistics checklist, event timeline | confirm |
| E8 | Move an event to the Trash / restore it | confirm |
| E9 | Add or edit a venue / equipment item | confirm |

## Clients, requests, tables
| # | Action | Default |
|---|---|---|
| F1 | Add a client (all fields, tags) | confirm |
| F2 | Edit a client | confirm |
| F3 | Move a client to the Trash / restore it | confirm |
| F4 | Merge two clients / mark do-not-contact | off |
| F5 | Answer or close a customer request in the inbox | off (it may draft the answer) |
| F6 | Table booking, walk-in, waitlist entry | confirm |
| F7 | Reply to a guest conversation (WhatsApp) | off |

## Menus and kitchen
| # | Action | Default |
|---|---|---|
| G1 | Create or edit a menu (dishes, sections, prices) | confirm |
| G2 | AI menu design and menu pictures (image cost) | off |
| G3 | Prep sheet: tick an item done, set on-hand | confirm |
| G4 | Month plan and dish sales numbers (money) | off |

## Settings and lists
| # | Action | Default |
|---|---|---|
| J1 | Add a missing unit, category, allergen or label when the member names one that does not exist | confirm (owner only) |
| J2 | Business settings, team, consultant access | off |

## The assistant itself
| # | Action | Default |
|---|---|---|
| L1 | Undo its own last action (put the item back as it was) | confirm |
| L2 | Show what it did today (its action log) | auto |
