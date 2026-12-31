---
id: "production-units"
title: "ייצור משותף"
area: "events"
routes: ["/production-units", "/production-units/:id"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P42"]
priority: 3
live: true
---

# Shared production

Joins several events into one purchase list and one prep list. A person comes here when the same days hold more than one
event.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Name | name of the unit | everybody | obvious |
| "מתאריך" / "עד תאריך" | narrow the events and tick every dated one in the range | everybody | yes |
| Event tick boxes | choose the events; finished and "לא נסגר" events are not offered | everybody | only after data exists |
| "שמור" | creates the unit and opens it | everybody | obvious |
| Saved units: open, delete | the list of units | everybody (the server limits staff to their own) | only after data exists |
| Purchase tab: a card per supplier | joined amounts, with the names of the events under each product | prices: owner, consultant | only after data exists |
| Card icons "שליחה בוואטסאפ" / "העתקה" (names in a tooltip) | sends or copies the order, and records it as sent | everybody | only after data exists |
| "סמן כנשלח שוב" | records the new amounts after a change | everybody | only after data exists |
| Prep tab | joined preparations by station | everybody | only after data exists |

## Flow

1. Name the unit, choose dates or tick events, press "שמור".
2. In the purchase tab send or copy each supplier's order.
3. In the prep tab read the preparations per station.

## Good to know

- Changing a date ticks all events in the range again, including ones that were unticked by hand.
- Copying an order also records it as sent.
- After an event changes, a sent card is marked and lists what was sent against what is needed now.
- The back arrow of the list leads to the events list.

## Tour

```json
{
  "readyAnchor": "production-dates",
  "steps": [
    {"anchor":null,"on":"src/app/pages/production-units/production-units.page.html:1 page header","title":"ייצור משותף","text":"מאחדים כמה אירועים לרשימת קניות אחת ולרשימת הכנות אחת."},
    {"anchor":"production-dates","on":"src/app/pages/production-units/production-units.page.html:46 name and date fields","title":"בחירה לפי תאריכים","text":"בחירת תאריכים מסמנת את כל האירועים שבטווח, ואפשר להוריד סימון."}
  ]
}
```
