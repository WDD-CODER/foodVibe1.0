---
id: "simulator"
title: "סימולטור שיחות"
area: "frontdesk"
routes: ["/frontdesk/simulator"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant"]
processes: ["P55", "P54"]
priority: 2
live: false
---
# Conversation simulator
A test chat where the owner writes as a customer and sees how the assistant answers. Opened from שיחות עם לקוחות.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| מה העוזר עשה | The log of test conversations | owner, consultant, platform admin | yes |
| Test-mode banner | Nothing is sent outside | same | yes |
| אורחי בדיקה, אורח חדש | Pick or create a test guest | same | obvious |
| Chat box, שליחה | Writes as the guest | same | obvious |
| החזרה לעוזר | Shows when staff hold the chat | same | rare |
| הרצת תזכורת עכשיו / סימון איחור עכשיו | Runs the timed job now; needs a booking | same | only after data exists |
| פתיחה בשיחות | The same chat as staff see it | same | only after data exists |
| ניקוי נתוני בדיקה | Removes the test data | same | rare |

## Flow
1. Press אורח חדש, give a name and phone, and start.
2. Ask what a customer would ask.
3. Check in `assistant` why it answered that way; add what is missing in `knowledge`.

## Good to know
- A phone of a real client is refused.
- At level 0 the simulator answers as if at level 1, while real guests get only drafts for the team.

## Tour

```json
{
  "readyAnchor": "sim-guests",
  "steps": [
    {"anchor":null,"on":"src/app/pages/frontdesk/simulator/simulator.page.html:32 whole screen","title":"שיחת ניסיון","text":"כותבים כמו לקוח ובודקים את העוזר. שום הודעה לא נשלחת החוצה."},
    {"anchor":"sim-guests","on":"src/app/pages/frontdesk/simulator/simulator.page.html:32 aside.sim-side","title":"אורח בדיקה","text":"פותחים אורח חדש עם טלפון שאינו של לקוח אמיתי.","ownerOnly":true}
  ]
}
```
