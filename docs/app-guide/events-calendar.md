---
id: "events-calendar"
title: "יומן אירועים"
area: "events"
routes: ["/events-calendar"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P43"]
priority: 3
live: false
---

# Events calendar

The events by month or week. A person comes here to see which dates are taken.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Previous, "היום", next | move in time | everybody, once an event has a date | obvious |
| Month / week | change the view | everybody | obvious |
| Day number, "more" link | opens that week | everybody | only after data exists |
| Event pill or row | opens the event | everybody | only after data exists |
| Clash warning | two events on the day collide | everybody | only after data exists |
| "אירועים ללא תאריך" | count of undated events, links to the events list | everybody | only after data exists |

## Flow

1. Give events a date in the event editor.
2. Find the date here, and press an event to open it.

## Good to know

- With no dated event the screen shows only "אין עדיין אירועים עם תאריך".
- Undated events never appear on the calendar.

## Tour

No tour: a new business sees only the empty message, and the calendar's controls are the usual ones.
