---
id: "requests"
title: "בקשות"
area: "frontdesk"
routes: ["/requests"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P51"]
priority: 1
live: false
---
# Requests
The work queue of customer requests (table, event, tasting, consultation). People come here to approve, ask for more, or decline.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| בקשה חדשה | Records a request taken by phone; needs a front-desk profile | all | obvious |
| Tabs ממתינות / אושרו / נדחו | Waiting is oldest first; the other two show the last 30 days | all | yes |
| Card: name, wishes, answers, fit verdict | What the customer wants and whether it fits the rules | all | only after data exists |
| Card: התקשרות / וואטסאפ | Contact outside the app | all | obvious |
| Card: day load | Diners per hour on the asked date | all | only after data exists |
| Card: עריכה לפני אישור | Changes date, time and party size; applied when approving | all | only after data exists |
| Card: אישור | Creates an event (event request) or a booking (other kinds) | all | yes |
| Card: חסר מידע | Saves a note of what is missing and marks the request; sends nothing | all | yes |
| Card: דחייה | Asks for a reason (and text for "other") | all | only after data exists |
| No-table window | When no table is free: another hour or a chosen table | module tables; picking a table: owner, consultant | inside a window |
| פתיחת האירוע / ביומן | Opens what the approval created | all | obvious |

## Flow
1. Open ממתינות and start from the oldest.
2. Read the verdict; call or write if something is unclear, and press חסר מידע to note it.
3. Press אישור or דחייה.
4. Continue on the event, or in יומן (`bookings`).

## Good to know
- Approve and decline are final (P51).
- אישור and דחייה send no message by themselves: tell the customer.
- A request marked בדיקה is only marked approved: no event and no booking.
- The owner creates the front-desk profile in `frontdesk-settings` before requests can be typed in.

## Tour

```json
{
  "readyAnchor": "requests-tabs",
  "steps": [
    {"anchor":null,"on":"src/app/pages/requests/requests.page.html:11 whole screen","title":"בקשות מלקוחות","text":"כאן מחכות בקשות הלקוחות להחלטה: אישור, חסר מידע או דחייה."},
    {"anchor":"requests-tabs","on":"src/app/pages/requests/requests.page.html:11 .rq-tabs","title":"מה עושה אישור","text":"אישור יוצר אירוע או הזמנה ביומן, ואין דרך לבטל את ההחלטה."},
    {"anchor":null,"on":"src/app/pages/requests/requests.page.html:11 whole screen","title":"להודיע ללקוח","text":"״אישור״, ״דחייה״ ו״חסר מידע״ לא שולחים הודעה. פונים ללקוח בנפרד."}
  ]
}
```
