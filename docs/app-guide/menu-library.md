---
id: "menu-library"
title: "תפריטי אירוע"
area: "events"
routes: ["/menu-library"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P30", "P31", "P40", "P41"]
priority: 1
live: false
---

# Event menus (menu library)

The list of all events and their menus. A person comes here to find an event, open it, or start a new one.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "תפריט חדש" | opens an empty event menu | everybody | obvious |
| "פנייה חדשה" | a short form that creates an event at stage "פנייה"; a client is required | everybody | yes |
| "מתבנית" | starts an event from a saved template; templates are deleted from the same window | owner | yes |
| "יתרות פתוחות" + sum | shows only events that still owe money | owner, consultant | yes |
| "ייצור משותף" | opens the shared production screen | everybody | yes |
| "עיצובי תפריט" | opens the menu designs (module `menu_design`) | everybody | rare |
| "צור עם AI" (round action button) | creates a menu from text with AI (module `ai_create`) | everybody | obvious |
| Search, filters (stage, event type, serving style, date from), sort | narrow the list | everybody | obvious |
| Row: name, date, "יתרה" chip, stage, food cost %, sale price, guests | a press opens the event | money chips follow the money rules | only after data exists |
| Row: duplicate "שכפל אירוע" | copies the event; asks which client | everybody | only after data exists |
| Row: "שמור כתבנית" | saves the event's menu as a template | owner | only after data exists |
| Row: delete | deletes the event after a confirmation | everybody (the server limits staff to their own) | obvious |
| Warning triangle beside the food cost | the stored price is out of date | when it applies | only after data exists |

## Flow

1. A call comes in: press "פנייה חדשה", pick or add the client, save. The event appears as "פנייה".
2. Open the event to write its menu and move it through the stages.
3. An event worth repeating: save it as a template from its row, then start the next one with "מתבנית".

## Good to know

- A red "יתרה" chip means a payment is overdue or the event is finished and still owes money.
- A finished event stays in the list with a "בוצע" chip.

## Tour

```json
{
  "readyAnchor": "menu-library-inquiry",
  "steps": [
    {"anchor":null,"on":"src/app/pages/menu-library/menu-library.page.html:1 page","title":"תפריטי אירוע","text":"כאן נמצאים כל האירועים, מהפנייה הראשונה ועד הסיום."},
    {"anchor":"menu-library-inquiry","on":"src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html:58 new inquiry button","title":"פנייה חדשה","text":"רושמים לקוח שהתקשר עוד לפני שיש תפריט, והאירוע נפתח בשלב ״פנייה״."},
    {"anchor":"menu-library-template","on":"src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html:63 from template button","title":"מתבנית","text":"פותחים אירוע מתפריט שנשמר בעבר כתבנית משורת האירוע.","ownerOnly":true},
    {"anchor":"menu-library-production","on":"src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html:54 production units link","title":"ייצור משותף","text":"מאחדים כמה אירועים לרשימת קניות והכנות אחת."}
  ]
}
```
