---
id: "venue-form"
title: "הוסף מיקום"
area: "events"
routes: ["/venues/add", "/venues/edit/:id"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P44"]
priority: 3
live: false
---

# Venue form

Everything known about one place. A person comes here when adding a venue or after visiting it.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Photo, "פעיל", name, environment, notes, capacity | the basics | everybody; locked for staff | obvious |
| Address + pin "השתמש במיקום הנוכחי" | type the address, or save where the person stands | everybody; locked for staff | minor |
| Contacts | name, phone, role | everybody; locked for staff | obvious |
| Operating hours | days and hours; plain text lines for staff | everybody | obvious |
| Tour video links with date and note | links to videos of the place | everybody; locked for staff | rare |
| "תשתיות המקום" / "ציוד נוסף" | equipment the place has, with amounts; chosen from the equipment list | everybody; locked for staff | obvious |
| Save / cancel | keep or drop the changes | save locked for staff | obvious |

## Flow

1. Name the place and choose its environment.
2. Add the address, contacts, hours and equipment.
3. Save.

## Good to know

- The saved location drives the Waze and Google Maps links on the venue's page; without it the typed address is used.
- The equipment rows come from the equipment list, which starts empty.

## Tour

No tour: a plain form.
