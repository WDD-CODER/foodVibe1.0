# Agent rules

Short rules every builder reads before it starts, learned from decisions the Human graded wrong (`docs/agent/decision-review.md`). Capped at 30 lines and 2,400 characters (`node scripts/decision-log.mjs rules --check`): to add a rule when full, merge or drop an older one.

- When the plan does not describe a behaviour (on edit, leave, cancel or error), do the simplest thing and log it as a `behaviour:` decision; never add a dialog, confirmation or automatic action.
- [plan-snapshot-advance] A builder never advances a plan's Snapshot line to clear drift; drift stays reported for the Human. (pending — seen once)
- [layered-css-trap] A rule inside @layer components.* loses to unlayered global rules such as the button/input reset (margin: 0; padding: 0) at src/styles.scss:413-422; put a rule that must beat a global reset outside the layer and prove it with a computed-style test.
- [write-with-tools] Write source with Edit/Write, never shell heredocs or node -e (they drop backslashes); read every regex back after writing and test it with Latin letters, not only Hebrew and digits.
- [dialog-patterns] Before building or changing a dialog or form, read "Dialog patterns" in .interface-design/system.md and follow it.
- [money-format] Show an amount with formatMoney (src/app/core/engine/rounding.ts:44); never invent a currency format. (pending — seen once)
- [card-port] Validation cards use the main folder's port 4200 and ready copy-paste commands with real ids; 4203 is the Human's. (pending — seen once)

## checkers

- [layered-css-trap] A diff that puts a rule in @layer components.* to override an unlayered global (e.g. src/styles.scss:413-422 reset) with no computed-style test is a problem.
- [regex-via-shell] A regex or source written through a shell heredoc or node -e is suspect: report it unless the diff shows it read back correctly and a Latin-letter test.
- [dialog-patterns] A new or changed dialog/form that departs from "Dialog patterns" in .interface-design/system.md is a problem.
- [design-reuse] A diff that adds a page-local class restyling an input, select, dropdown, field or container, or raw px/hex values in component styles, is a problem; name the shared piece or token to use.

## triage

- [observation-not-ask] Triage: a decision that only reports what the code does (seen: with no choice to make) is not an ask, even when it names a security or permission keyword; give it noise or accept.

## builder

- [fix-in-scope-stale-ref] A stale reference you find inside a file in your Read-Write Scope (a path, glob or name the plan just deleted) is fixed in the same plan, not logged as seen:. (pending — seen once)
- [design-reuse] Inputs, selects, dropdowns, fields and their containers use the shared pieces (app-form-field, app-custom-select, app-search-combobox, .c-input, .c-input-wrapper, .c-select, .c-field-error, .c-glass-card, .c-page); never a page-local class that restyles them. Find the family in docs/brain/component-families.md first.
- [design-tokens] Colours, font sizes, radius and spacing use the tokens in src/styles.scss (--color-*, --fs-*, --radius-*, --space-*); no raw px, rem or hex in component styles.
- [design-responsive] Layout changes only at the shared breakpoints, by their names in src/app/core/styles/_breakpoints.scss (today phone up to 767, tablet up to 1023, desktop from 1024; plan 874 moves them to five steps), never a literal width. Reuse the phone/tablet pattern the same family already uses elsewhere in the app. If there is none, choose the simplest pattern (for example row actions collapse into one more-menu on phone) and log it as a design: decision line.
- [design-new] A new component family, a new .c-* class or a new token is allowed only when no existing family fits. Log it as a design: decision line naming the nearest family and why it did not fit, so it shows in the end-of-run list.

## readiness

## ui
