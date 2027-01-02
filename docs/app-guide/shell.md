---
id: "shell"
title: "סרגל האפליקציה"
area: "shell"
routes: []
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P74","P71","P72"]
priority: 2
live: false
---
# Shell

What surrounds every screen: the header, the chips under it, the floating button and the windows they open. On a phone a bottom bar replaces the header, with the extras under "פרופיל".

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Header links | "לוח בקרה", "מלאי", "ספר מתכונים", "תפריטי אירוע", "לקוחות והזמנות", "אבחון", "תפריט המסעדה", "הגדרות" | by module; settings when signed in | obvious |
| "יתרות פתוחות" | Opens events with money still open | only when there is a balance | only after data exists |
| Your name | A press signs you out, with no question | signed in, computer and tablet | rare |
| Small exit icon beside it | "יציאה מכל המכשירים", asks first | signed in | rare |
| Business switcher "החלפת עסק" | Works inside another business you have access to | who has more than one | rare |
| "סיור בעמוד" (?) | Runs this page's tour again | screens with a tour | minor |
| "דיווח על בעיה" | "בעיה" or "רעיון", sent with the screen address, your name, role, business and recent errors | signed in | minor |
| Bell "התראות" | Unusual price changes; a press on one opens it, switching business if needed | signed in | obvious |
| Chips under the header | Sub-screens of the current section | by module; money chips not for staff | obvious |
| Floating flame button "פעולות מהירות" | This page's actions (add, AI, export, cook view) and "בונה מתכונים" | everyone | proposed |
| "העוזר" (top bar, beside the brand; on a tablet the sparkle alone) | Opens and closes the assistant's side panel: suggested jobs for the page, answers and proposed changes ("שום דבר לא נשמר עד שתאשרו"), a photo, a spoken note, and under the clock the recent actions with "בטלו פעולה" on the newest | a signed-in member, computer and tablet; not in the production build | rare |
| "העוזר" (on a phone: the first line of the flame button) | The same panel, nearly full height | a signed-in member, on a phone; not in the production build | rare |

## Flow

1. Move between sections with the header (phone: bottom bar), and between sub-screens with the chips.
2. Press the flame button for the current screen's quick actions.
3. Report a problem with the message button.
4. Ask the assistant: press "העוזר" (phone: the flame, then "העוזר"), pick a job, type, or press the microphone, speak and press stop.
5. Check the card, change a grey field when a value is wrong, and press "אישור".

## Good to know

- The flame button's content differs from screen to screen. It hides while the page scrolls, and on phones on the add and edit forms of products, equipment, suppliers and venues.
- "העוזר" is left out of the production build, and never shows to a visitor, on the welcome page or on the public pages.
- The panel stays open between pages on a computer and tablet; on a phone a link to another page closes it. A reload closes it, and the conversation starts again.
- From a large screen the page moves aside for the panel; below that the panel lies over the side of the page. The flame is hidden while it is open.
- While the assistant works it shows what it is looking up ("מחפש את האירוע", "מכין כרטיס"). Without the live channel only the three dots show.
- On a card of a new item, a change or a waste entry, a number, a date, a unit and a value from a list can be changed before "אישור"; names, long texts, lists and messages cannot. A changed price shows the old one and the difference in percent.
- The microphone writes the words into the box; nothing is sent by itself and the recording is not kept.
- When the assistant asks which item is meant, each one found is a button; typing the answer works too.
- Pressing your own name signs you out.

## Tour

No tour: no screen of its own; its one step, the flame button, is part of the dashboard tour.
