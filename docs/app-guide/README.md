# App guide

One file per screen of the app: what it is for, everything on it, how the work flows through it, and the few steps its
first-visit tour shows. Whoever needs to know "how do I do this in the app" starts here: the tours, support, a new
feature's plan, and later the in-app assistant.

It sits on top of the process book (`docs/operator/processes`, P01–P74). The process book says how one process works
(data, API, rules, undo). A page here says what a person sees and in which order he uses it, and names the processes it
serves. Never copy a rule from the process book: name its id.

## A page file

`docs/app-guide/<id>.md`. It starts with `key: <JSON>` lines between two `---` lines, the same shape as the process book.

| Key | Value |
| --- | --- |
| `id` | the file name, lower-case with dashes; also the tour's id (at most 40 characters) |
| `title` | the screen's name in Hebrew, as the app shows it |
| `area` | `"inventory"`, `"purchasing"`, `"recipes"`, `"events"`, `"frontdesk"`, `"restaurant"`, `"business"` or `"shell"` |
| `routes` | the screen's paths as in `src/app/app.routes.ts`, starting with `/`; an id is `:id` |
| `query` | `null`, or the query the screen lives under, for example `"tab=metadata"` |
| `modules` | the module keys that open it (any one is enough); `[]` when every business has it |
| `roles` | who can open it: `"owner"`, `"consultant"`, `"staff"` |
| `processes` | the process ids it serves |
| `priority` | 1 = daily work that is hard to guess, 2 = weekly work or a set-up screen, 3 = the rest |
| `live` | `true` once the anchors of its tour are in the templates; the app shows only the tours of live pages |

Then, in this order:

- `# <English name>` and one or two sentences: what the screen is for and when a person comes to it.
- `## On the screen`: a table, one row per feature: `Feature | What it does | Who sees it | In the tour`. The last column
  is `yes`, or a few words why not (`obvious`, `rare`, `only after data exists`, `inside a window`).
- `## Flow`: numbered steps, how the work goes from start to end, with where it continues in the app.
- `## Good to know`: what surprises people (what a press changes elsewhere, what cannot be undone, what staff miss).
- `## Tour`: one `json` block, an object `{ "readyAnchor": "…", "steps": […] }`, or the line `No tour: <why>`. A tour that
  belongs to only some of the page's routes adds `"routes": […]`; one that must not show while the URL has a query parameter adds
  `"notWithQuery": "tab"`.

## When something changes

- A new screen: add its page here in the same pull request. A route that needs none gets a line in `excluded.json` with
  the reason.
- A control moved, renamed or removed: correct its row, and its tour step when it has one.
- The tours the app shows are written from these pages. Never edit the written file by hand.

## What gets a tour step

A step is worth a person's time only when he could not have guessed it. Keep:

- what a press changes somewhere else (a finished count updates the stock);
- an order of work that is not visible (first areas, then the count);
- a control whose name or icon does not say what it does, or a gesture that cannot be seen;
- money, a message to a customer, or something that cannot be undone.

Leave out search boxes, sorting, plain filters, add / edit / delete / save buttons with a clear label, tabs with a clear
name, and anything a person sees only in a rare case. A tour has at most 5 steps, the opening box included; 2 or 3 is
better. A screen with nothing to explain has no tour.

## Writing a step

`{ "anchor": "<name>" | null, "on": "<file>:<line> <what>", "title": "…", "text": "…", "side": "top" | "bottom", "ownerOnly": true, "module": "<key>" }`

- The first step has `anchor: null`: a box in the middle that says what the screen is for, in one sentence.
- `anchor` becomes `data-tour="<name>"` on the element that `on` names. It must be there for a new business with no data,
  on a computer and, when possible, on a phone. Never a table row, never something inside a window or a closed panel.
- `readyAnchor` is one of the anchors: an element everybody who can open the screen sees once it is loaded.
- `ownerOnly` when staff do not see the control, or when the text speaks of prices or money: the app hides money from staff.
- `module` when the control needs a module that the screen itself does not need.
- Hebrew, plain words, plural address (`מוסיפים`, `כאן רואים`), never the imperative for one gender. Title: at most 4 words.
  Text: one sentence, at most 90 characters. Use the exact words the screen uses for its buttons.
- `ownerOnly`, `module` and `side` only when needed.
