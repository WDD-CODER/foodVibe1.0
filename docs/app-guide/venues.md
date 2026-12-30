---
id: "venues"
title: "מיקומי אירוע"
area: "events"
routes: ["/venues/list"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P44"]
priority: 3
live: false
---

# Venues

The places where events happen. A person comes here to find a place or add one.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "הוסף" | opens an empty venue | everybody; locked for staff | obvious |
| Search, environment chips | narrow the cards | everybody | obvious |
| Card | a press opens the venue; photo, status, address, hours, capacity, number of equipment rows | everybody | only after data exists |
| Edit, delete on a card | change or remove | locked for staff | only after data exists |
| Select boxes (long press on touch), select all, bulk bar | delete several, or change their environment | bulk edit not for staff | only after data exists |

## Flow

1. Press "הוסף", fill the venue, save.
2. Link the venue to an event with the venue field on the event's menu.

## Good to know

- On a touch screen selection starts with a long press.

## Tour

No tour: a list with an add button; everything else appears only after a venue exists.
