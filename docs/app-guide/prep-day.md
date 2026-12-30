---
id: "prep-day"
title: "דפי הכנה להיום"
area: "events"
routes: ["/prep-sheets"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P38", "P61"]
priority: 1
live: false
---

# Live prep sheets

The prep lists of today, tomorrow or the coming week, ticked by the whole team. A cook comes here while preparing.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "היום" / "מחר" / "7 הימים הקרובים" | which events' sheets to show | everybody | yes |
| Station chips | show one station's lines | everybody | only after data exists |
| Tick box on a line | marks it done, with name and time | everybody | only after data exists |
| Recipe link on a line | opens cook mode | everybody | only after data exists |
| "event changed" warning + open event | the event changed after the sheet was saved | everybody | only after data exists |
| Delete sheet | removes the live sheet | whoever may delete it | only after data exists |
| Waiting ticks + "שליחה עכשיו" | ticks kept on the device with no signal | everybody | rare |

## Flow

1. In an event open the prep sheets and press "שמירה כדף הכנה חי".
2. Here pick the day and the station, and tick lines as they are done.
3. After the event changes, press "עדכון הדף החי" in the event.

## Good to know

- An event appears here only after its sheet was saved as live.
- Without signal the ticks are kept and sent later; deleting needs signal.

## Tour

```json
{
  "readyAnchor": "prep-periods",
  "steps": [
    {"anchor":null,"on":"src/app/pages/prep-day/prep-day.page.html:2 page header","title":"דפי הכנה","text":"כל הצוות מסמן כאן מה כבר הוכן, ורואים מי סימן ומתי."},
    {"anchor":"prep-periods","on":"src/app/pages/prep-day/prep-day.page.html:4 period chips","title":"מה מופיע כאן","text":"רק אירועים שלחצו בהם בדפי ההכנה על ״שמירה כדף הכנה חי״."}
  ]
}
```
