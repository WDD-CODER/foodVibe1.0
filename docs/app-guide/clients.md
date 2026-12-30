---
id: "clients"
title: "לקוחות"
area: "frontdesk"
routes: ["/clients"]
query: null
modules: ["events", "frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P46", "P47", "P50"]
priority: 3
live: false
---
# Clients
The list of everyone who booked, asked or ordered. People come here to find a client and open their profile.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search | Filters the list by the typed text | all | obvious |
| הוסף לקוח חדש | Opens the new client form | owner, consultant | obvious |
| Row | Opens the client's profile | all | only after data exists |
| Columns: שם לקוח, טלפון לקוח, סוג, תגיות | Basic details | all | obvious |
| Columns: קשר אחרון, אירועים, בקשות | Last contact and counts | owner, consultant | obvious |
| מיון (לפי קשר אחרון / לפי שם) | Order of the list; last contact is the default | all | obvious |
| Filters סוג, תגיות | Narrow the list; תגיות appears once a tag is in use | all | obvious |
| Filter מצב | Narrows by the client's lifecycle | owner, consultant | obvious |
| נקה סינון | Clears the filters | all, when a filter is on | obvious |

## Flow
1. Search for the person before adding them.
2. If they are missing, press הוסף לקוח חדש and fill the form (P46).
3. Press the row to open the profile (`client-profile`).

## Good to know
- A new client with a phone that already exists is not created twice: the server returns the existing client and writes nothing (P46).
- Clients merged into another client do not appear in the list.
- Staff cannot add a client here.

## Tour
No tour: searching, adding and filtering are clear from their labels.
