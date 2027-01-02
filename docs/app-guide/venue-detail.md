---
id: "venue-detail"
title: "פרטי מיקום"
area: "events"
routes: ["/venues/view/:id"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P44"]
priority: 3
live: false
---

# Venue page

One place, read-only, with navigation and tour videos. A person comes here before a site visit or an event.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Back to list, edit | navigation | everybody (saving is locked for staff) | obvious |
| "נווט": Waze, Google Maps | opens navigation | when there is a location or address | obvious |
| Contacts, hours, infrastructure and equipment (one card), notes | what was saved | everybody | obvious |
| "תפריטים משויכים" | the events linked to this place, as a plain list | everybody | only after data exists |
| "העלה סרטון סיור" | uploads a video and saves it on the venue at once | the button shows for everybody | minor |
| Video row: open | plays the video in a new tab | everybody | only after data exists |

## Flow

1. Open the venue from the list.
2. Press Waze or Google Maps on the way there.
3. During the visit upload a tour video.

## Good to know

- An uploaded video is saved immediately, dated today, with no save button.
- The rows under "תפריטים משויכים" cannot be pressed, though they show an arrow.

## Tour

No tour: a read-only page.
