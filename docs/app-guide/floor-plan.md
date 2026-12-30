---
id: "floor-plan"
title: "מפת המקום"
area: "frontdesk"
routes: ["/frontdesk/floor-plan"]
query: null
modules: ["tables"]
roles: ["owner", "consultant", "staff"]
processes: ["P53", "P52"]
priority: 2
live: false
---
# Floor plan
The drawing of the room: areas, tables, seats and joined tables. The booking system offers tables from it.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Tools בחירה / סימון אזור / חיבור שולחנות | Drag tables, draw an area, pick tables to join | owner, consultant | yes |
| הוספת שולחן presets | Adds a table to the map | owner, consultant | obvious |
| חיבור השולחנות | Joins the picked tables (same area) | owner, consultant | yes |
| Area chips, הוספת אזור | Choose or add an area | owner, consultant | obvious |
| Table panel | Number, shape, seats, area, active, online booking, שכפול, הסרת השולחן | owner, consultant | only after data exists |
| Area panel and room size | Name, colour, shape on the map, room width and depth | owner, consultant | inside a panel |
| Join list | Seats of each join and whether guests may book it online | owner, consultant | only after data exists |
| שמור | Saves the whole plan | owner, consultant | yes |
| Read-only note | Staff see the map and cannot change it | staff | rare |

## Flow
1. Set the room size and areas.
2. Add tables and drag them into place; set seats.
3. Join tables that are pushed together for big groups.
4. Press שמור, then take bookings in `bookings`.

## Good to know
- Nothing is stored until שמור.
- A table or join with future bookings cannot be removed; turn off פעיל (מקבל הזמנות) instead (P53).

## Tour

```json
{
  "readyAnchor": "floor-map",
  "steps": [
    {"anchor":null,"on":"src/app/pages/frontdesk/floor-plan/floor-plan.page.html:174 whole screen","title":"מפת המקום","text":"כאן משרטטים את החדר, ולפיו המערכת מציעה שולחנות להזמנות."},
    {"anchor":"floor-tools","on":"src/app/pages/frontdesk/floor-plan/floor-plan.page.html:38 .floor-plan__tools","title":"חיבור שולחנות","text":"בוחרים את הכלי, לוחצים על 2–4 שולחנות באותו אזור ומחברים.","ownerOnly":true},
    {"anchor":"floor-map","on":"src/app/pages/frontdesk/floor-plan/floor-plan.page.html:174 app-floor-map","title":"שומרים בסוף","text":"השינויים נשמרים רק בלחיצה על ״שמור״ שלמעלה.","ownerOnly":true}
  ]
}
```
