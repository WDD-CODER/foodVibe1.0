# Gotchas

Index into the domain-split gotcha files under `docs/brain/gotchas/`. Each entry: what hurt / why the obvious fix is wrong / what to do instead. Append new entries at the bottom of the matching domain file below; never delete a still-true entry. If a domain file exceeds ~150 lines / ~10 entries, propose splitting it further into a narrower domain file under `docs/brain/gotchas/` as a brain proposal at the next Merge Gate.

This file split on 2026-08-01 once the single flat file crossed ~280 lines / 21 entries. Old inbound links to `docs/brain/gotchas.md` still resolve here — this index says where the entry actually lives now.

## Domain files

| File | Scope | Entries |
| --- | --- | --- |
| [agent-workflow](./gotchas/agent-workflow.md) (`docs/brain/gotchas/agent-workflow.md`) | Session/context management, plan persistence and numbering, `.claude/todo.md` archiving, brain-capture gating | 12 |
| [backend](./gotchas/backend.md) (`docs/brain/gotchas/backend.md`) | `server/` routes, data access, the Gemini AI proxy, logging transport | 19 (well over ~150-line split threshold — propose a further split next Merge Gate) |
| [angular](./gotchas/angular.md) (`docs/brain/gotchas/angular.md`) | `src/app/` components, signals-based state, routing, change-detection behavior | 18 |
| [ci](./gotchas/ci.md) (`docs/brain/gotchas/ci.md`) | `.github/workflows/*`, `ng build`/`angular.json`, `npm audit` | 3 |
| [git-workflow](./gotchas/git-workflow.md) (`docs/brain/gotchas/git-workflow.md`) | Worktrees, `gh` auth/PR mechanics, repo-tracked files that interact with commit/push/merge | 7 |

## Where to append a new entry

When `/ship` or the Post-push Merge Gate proposes a new gotcha, write it (verbatim, per `docs/agent/brain-capture.md`) to the domain file whose scope matches the trap:

- Touches `.claude/`, `plans/`, `.claude/todo.md`, plan Execution Notes, or Claude Code/Cursor tooling itself → `docs/brain/gotchas/agent-workflow.md`
- Touches `server/` → `docs/brain/gotchas/backend.md`
- Touches `src/app/` → `docs/brain/gotchas/angular.md`
- Touches CI workflows or the build pipeline → `docs/brain/gotchas/ci.md`
- Touches git/worktree/`gh` mechanics → `docs/brain/gotchas/git-workflow.md`
- Doesn't fit any of the above → add a new `docs/brain/gotchas/<domain>.md` file, then add a row to the table above in the same change.

## Gotcha shape (for drafting)

```
## <short title naming the trap>

**What hurt:** <symptom, concretely — file/line where relevant>

**Why the obvious fix is wrong:** <why the tempting fix doesn't actually solve it>

**What to do instead:** <the rule a future agent should follow>
```

See also `docs/brain/how-it-works.md` for the visual tour and `docs/brain/index.md` for the full second-brain reading order.

## A spec that types into `app-date-field` fails on a PC with a touch input

**What hurt:** `new-inquiry-dialog`, `deposit-paid-dialog` and `event-stage-bar` specs failed locally (`Expected '' to be '25/12/2026'`) while GitHub CI passed. `date-field.component.ts` switches to the phone picker when `matchMedia('(pointer: coarse)')` matches; on a PC with an active touch input the text field is read-only and typed digits are ignored.

**Why the obvious fix is wrong:** The component is correct; changing it or the expected values hides a machine difference, and it passes again on a PC without touch.

**What to do instead:** Call `stubFinePointer()` (`src/testing/fine-pointer.ts`) in the spec's `beforeEach`, before the component is created.

## A `price > 0` check skips every supplier for staff

**What hurt:** Staff found no supplier for any product and could not send an order (plan 1028): the server removes `sources[].price` from a staff read (ADR 0038), so code that skips a source without `price > 0` skips them all.

**Why the obvious fix is wrong:** Sending staff a price of 0 or a made-up one breaks either the no-money rule or the owner's rule that an unpriced source is skipped.

**What to do instead:** An absent `price` key means hidden: accept the source with `isPriceHidden(source)` (`src/app/core/engine/supplier-choice.ts`) and treat its cost as null. The server sends the sources cheapest first.

A form that leaves out a money field for this reason does not just lose it: a line's `supplierId` is money on write (plan 536), so the server reads the missing value as a money change and refuses the whole save with 403 (plan 1030). The form keeps it, and `restoreHiddenMoney` puts it back on a line that still holds the same product.

## An unreachable server is not an expired session

**What hurt:** Reloading while the server was down signed the user out (`user.service.ts` restore, `auth.interceptor.ts` refresh error): any failed `/auth/refresh` cleared the session, including status 0, 5xx and the 10 s timeout.

**Why the obvious fix is wrong:** Treating every refresh error as "session over" looks safe, but a server restart or a network drop then costs the user their sign-in.

**What to do instead:** Only a 401 on `/auth/refresh` signs out; any other failure keeps the session and lets the page show its own load error.

## A list route that blocks on a resolver shows a white screen with a lone loader on reload

**What hurt:** On a full reload, list routes in `app.routes.ts` with `kitchenDataEnsureLoadedResolver` (and the other `ensureLoaded` resolvers) held the navigation for seconds, so `.app-content` was empty and only the shell overlay showed. Moving between routes looked different because the data was already loaded.

**Why the obvious fix is wrong:** Dropping a resolver from an edit route lets a component read `products_()` or `recipes_()` before the load and permanently unlink ingredient rows (plan 300 finding 3).

**What to do instead:** List routes do not block: the page calls `ensureLoaded()` itself, shows its own `app-loader` in the list area until every service it reads has loaded, and its route carries `data: { ownLoader: true }` so the shell does not draw the overlay for the global loading flag. Routes that edit or cost from the catalog on first paint (recipe builder, cook, event editor, `edit/:id`) keep their resolvers.
