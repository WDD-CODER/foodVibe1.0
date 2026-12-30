---
id: "day-schedule"
title: "לוח יום"
area: "events"
routes: ["/day-schedule"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P39", "P43"]
priority: 2
live: false
---

# Day schedule

The hours of one day across all events. A person comes here on the day, or the day before.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Previous, "היום", next | move between days | everybody | obvious |
| Rows by time | the steps of every event on the day, with notes | everybody | yes |
| Event name in a row | opens the event | everybody | only after data exists |
| Overlap chip | the event's hours collide with another's | everybody | only after data exists |
| Event chip + "all events" button | shown when arriving from one event's "לוח יום" | everybody | rare |

## Flow

1. In the event, set the start and serving times and fill "לוח זמנים לאירוע".
2. Open the day here, or press "לוח יום" inside the event to see only that event.

## Good to know

- Nothing is edited here; the rows come from the events.
- Printing from the browser leaves the buttons out.

## Tour

```json
{
  "readyAnchor": "day-schedule-panel",
  "steps": [
    {"anchor":null,"on":"src/app/pages/day-schedule/day-schedule.page.html:2 page header","title":"לוח יום","text":"כאן רואים לפי שעה את כל מה שקורה באירועים של יום אחד."},
    {"anchor":"day-schedule-panel","on":"src/app/pages/day-schedule/day-schedule.page.html:9 day panel","title":"מאיפה השעות","text":"השורות מגיעות מ״לוח זמנים לאירוע״ שממלאים בתוך כל אירוע."}
  ]
}
```
