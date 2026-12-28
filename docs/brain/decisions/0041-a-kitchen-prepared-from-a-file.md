---
status: accepted
date: 2026-12-28
review-by: 2027-06-28
---

# 0041. A kitchen prepared from a file: estimates in a private account, and a one-time link that makes its owner

## Context

A platform admin wants to walk into a restaurant with its menu already costed. A separate page reads the menu and makes
a file (`foodvibe-kitchen`, version 1): products with an estimated price, dishes with their lines, and the cost it got.
The app has to turn that file into an account that shows the same cost, says that everything in it is an estimate, and
becomes the restaurant's own only when its owner takes it.

Three things pull apart. A new business gets a full copy of the shared catalogue with other prices (INV-2). Every
business has an owner today, and here there is none yet. And an estimated product says nothing about allergens, while an
empty allergen list reads as "none".

## Decision

- **The file is checked by one schema** (`shared/schemas/kitchen-pack.schema.ts`), in the browser and again on the
  server. A dish whose cost is more than an agora from the sum of its own lines is refused, so is an unknown product, a
  product twice, or an amount in another unit.
- **The catalogue is copied as always, and a file product takes over the copy of the same name.** When the business's own
  copy has the same name and is measured in the same way, it keeps its identity and gets the file's price and trimming
  share as its only ones, marked as changed by the business, so a master sync leaves it alone. Every other file product
  is new; a name that is taken gets " (2)". So a kitchen never holds two "salmon" with two prices. Rejected: an empty
  business (breaks INV-2, and the chef would miss every product that is not on today's menu), and always adding a second
  product (the search then offers two of each).
- **One supplier holds every price from the file**, «הערכה לפני הביקור». Each dish says it is an estimate (its
  note, and a «משוער» tag on the menu row until the note is cleared), is not approved, and each line says whether its
  amount was confirmed. A line's note stays until its product, amount or unit is corrected.
- **"Not checked" is a state of its own.** A file product has no allergens and `allergensUnchecked: true`, also when the
  catalogue had some: the file does not say which brand the kitchen buys. The product list, recipe book, recipe page and
  event warnings then say "not checked" instead of nothing, and filtering by "without gluten" leaves such dishes out. A
  person marks a product checked.
- **`prepared` on the business** records who loaded the file, when, and the SHA-256 of its content (without `madeAt`). A
  unique index refuses the same file twice; a name that is still waiting is refused too. Until the handover `ownerId`
  is the admin who loaded it, nobody has a membership there, and the admin works in it through ADR 0032.
- **All or nothing:** the business document is written last, and a failure removes everything written before it.
- **The owner link is a team invite with `role: 'owner'`** and no email. It is made only for a kitchen that still waits,
  one at a time, lives 7 days, works once, and only its hash is stored. The team functions never list, resend, cancel or
  create one, so a team invite cannot make an owner. The app shows the link once and never sends it. Its reader picks the
  email, name and password on `/join` and becomes the owner; that moves `ownerId` and sets `handedOverAt`.
- **Nothing from a prepared kitchen reaches the shared catalogue**, not even when the admin asks (`push-to-master`
  answers 409), also after the handover.
- **A menu import keeps the printed price.** With `dish_analysis` on, a saved dish with a price also goes on the
  restaurant menu, one serving. A dish already there is left as it is, and a preparation is not added: it has no serving
  size, so its cost per plate would be a guess.

## Consequences

- The costs equal the file's to the agora: `kitchen-pack-cost.spec.ts` runs the app's cost code on what the server wrote.
- ADR 0036 averages the suppliers that have a price. After a real invoice the estimate still pulls the average until its
  price is removed or a supplier is chosen on the line. Deleting the estimate supplier removes all of them at once.
- The request log and the browser log mask the token of `/join/<token>` and `/auth/invite/<token>`; before this change
  the address of a team invite was logged whole.
- A server that stops in the middle of a load can leave documents of a business that does not exist. No one can see them.
- `/platform` counts a kitchen as a customer only after the handover.

## Review

Did a chef take an account by the link without help? Did an estimate stay in a cost after real invoices came in? If so,
let a real price end the estimate by itself.
