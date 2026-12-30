---
id: "equipment"
title: "ציוד"
area: "inventory"
routes: ["/inventory/equipment","/inventory/equipment/add","/inventory/equipment/edit/:id"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P45"]
priority: 3
live: false
---
# Equipment

The kitchen's and events' equipment and how many of each the business owns. A person comes here when setting up or when the equipment changes.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search, sorting, filters | Find by name, category, consumable | all | obvious |
| "הוסף" | Opens the equipment form | all | obvious |
| "כלל סקלה" | One item per so many guests, between a minimum and a maximum; builds an event's loading list | all | yes |
| Press on a row | Opens editing under the row (a window on a narrow screen) | all | only after data exists |
| Trash, checkboxes | Delete one, or bulk edit / delete | all | obvious |
| Form: "שם", "קטגוריה", "כמות בבעלות", "פריט מתכלה", "הפעל סקלה", notes | The item's details; "תשתית" shows a hint | all | obvious |

## Flow

1. Press "הוסף", fill the form, press "שמור".
2. Turn on "הפעל סקלה" for items an event needs by guest count.

## Good to know

- A new business's empty list says "אין ציוד התואם את הסינון", as if a filter hid everything.
- A deleted item can be restored from the trash (P45).

## Tour

```json
{
  "readyAnchor": "eqp-scaling",
  "steps": [
    {"anchor":null,"on":"src/app/pages/equipment/components/equipment-list/equipment-list.component.html:1 app-list-shell","title":"הציוד שלכם","text":"כאן רושמים איזה ציוד יש לעסק וכמה מכל פריט.","module":"event_logistics"},
    {"anchor":"eqp-scaling","on":"src/app/pages/equipment/components/equipment-list/equipment-list.component.html:89 scaling header","title":"כלל סקלה","text":"קובעים פריט לכל כמה אורחים, ולפי זה נבנית רשימת ההעמסה.","side":"bottom","module":"event_logistics"}
  ]
}
```
