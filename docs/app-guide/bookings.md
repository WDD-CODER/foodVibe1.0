---
id: "bookings"
title: "יומן"
area: "frontdesk"
routes: ["/bookings"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P52"]
priority: 1
live: true
---
# Bookings
The day and week of bookings, and with table service the live room. People come here during service and to check a date.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Date arrows, היום | Moves by a day or a week | all | obvious |
| Views חדר / יום / שבוע | חדר is the default with table service | חדר: module tables | yes |
| Row: עריכה | Date, time and party size of a confirmed table booking | all | only after data exists |
| Row: הגיעו / סיימו | Marks seated, then finished | all | only after data exists |
| Row: לא הגיעו | Appears once the booking time passed | all | only after data exists |
| Row: ביטול | Asks first, then cancels | all | only after data exists |
| ציור החדר | Goes to the floor plan when no room is drawn | owner, consultant; module tables | rare |
| אישור אוטומטי / אישור ידני | Switches whether a free table is confirmed at once | switch: owner, consultant; module tables | only after data exists |
| הזמנה חדשה | Books by phone, with offered times and tables | module tables, room drawn | only after data exists |
| מזדמנים | Seats guests without a booking; only for "now" | module tables, room drawn | only after data exists |
| רשימת המתנה | Waiting list for today; השולחן מוכן, הושבה, עזבו | module tables, today | only after data exists |
| Table press | Opens the table: seat, finish, no-show, cancel, move | module tables, room drawn | only after data exists |
| מגיעים בקרוב / ללא שולחן | Who is due; שיבוץ gives a table | module tables, room drawn | only after data exists |

## Flow
1. Draw the room once (`floor-plan`).
2. Take bookings with הזמנה חדשה, or approve them in `requests`.
3. During service press עכשיו, mark arrivals, seat walk-ins, and use the waiting list.

## Good to know
- Without module tables this screen has no button for a new booking: bookings come from approved requests.
- Looking at another time than now disables the actions on tables.
- השולחן מוכן marks the guest as told, and sends a message only if the guest has an open conversation.

## Tour

```json
{
  "readyAnchor": "bookings-views",
  "steps": [
    {"anchor":null,"on":"src/app/pages/bookings/bookings.page.html:35 whole screen","title":"יומן ההזמנות","text":"כאן רואים את ההזמנות ומסמנים מי הגיע, סיים או לא הגיע."},
    {"anchor":"bookings-views","on":"src/app/pages/bookings/bookings.page.html:35 .bk-views","title":"תאריכים ותצוגות","text":"בחצים עוברים בין תאריכים, ובלשוניות בוחרים איך לראות אותם."},
    {"anchor":"bookings-views","on":"src/app/pages/bookings/bookings.page.html:35 .bk-views","title":"פעולות על שולחן","text":"בתצוגת ״חדר״ לוחצים על שולחן כדי להושיב, לבטל או להעביר.","module":"tables"},
    {"anchor":"bookings-views","on":"src/app/pages/bookings/bookings.page.html:35 .bk-views","title":"השולחן מוכן","text":"ברשימת ההמתנה ״השולחן מוכן״ שולח הודעה אם יש לאורח שיחה פתוחה.","module":"tables"}
  ]
}
```
