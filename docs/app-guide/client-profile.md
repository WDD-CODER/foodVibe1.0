---
id: "client-profile"
title: "כרטיס לקוח"
area: "frontdesk"
routes: ["/clients/:id"]
query: null
modules: ["events", "frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P47", "P49"]
priority: 2
live: true
---
# Client profile
One client: contact details, tags and everything that happened with them. People come here before calling, or to fix a duplicate.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| פנייה חדשה | Opens a new inquiry dialog with this client filled in (creates an event) | whoever may create events | inside a window |
| Name, phone, kind and tag chips | Summary | all | obvious |
| התקשרות / וואטסאפ | Opens the phone or a WhatsApp chat outside the app | all | obvious |
| לא ליצור קשר | Asks for a reason and marks the client; the app then refuses to send them messages | all can set | yes |
| בטל (beside the mark) | Removes the mark | owner, consultant | rare |
| מיזוג לקוח כפול | Moves this client's events, requests and bookings to the chosen client; this client is deleted for good, after a question that says so | owner, consultant | yes |
| פרטי לקוח | Collapsed panel: type, company, e-mail, source, notes, first seen, tags, עריכה | owner, consultant | obvious |
| היסטוריה | Requests, bookings, events and event notes; event lines link to the event | all | only after data exists |
| Source file button | Opens the file the client was imported from | only for imported clients | rare |

## Flow
1. Arrive from the client list, a booking or a table sheet.
2. Check היסטוריה, then call or write.
3. Change tags or details under פרטי לקוח.
4. For a duplicate: open the copy that should disappear, press מיזוג לקוח כפול and pick the one that stays.

## Good to know
- The merge direction matters: the profile you are on is the one that goes away. It cannot be undone (P49).
- The reason for לא ליצור קשר and its date show only to owner and consultant.
- A merged client's page shows only a link to the client it went into.
- These screens have no delete-client button.
- פנייה חדשה checks the permission only, not the events module.

## Tour

```json
{
  "readyAnchor": "client-actions",
  "steps": [
    {"anchor":null,"on":"src/app/pages/clients/components/client-profile/client-profile.component.html:57 whole screen","title":"כרטיס לקוח","text":"כאן רואים את כל ההיסטוריה של הלקוח ופונים אליו."},
    {"anchor":"client-actions","on":"src/app/pages/clients/components/client-profile/client-profile.component.html:57 .profile-actions","title":"לא ליצור קשר","text":"אחרי הסימון ״לא ליצור קשר״ המערכת לא תשלח ללקוח הודעות."},
    {"anchor":"client-merge","on":"src/app/pages/clients/components/client-profile/client-profile.component.html:90 button client-merge","title":"מיזוג לקוח כפול","text":"הלקוח הזה עובר ללקוח שתבחרו ונמחק, ואין דרך לבטל.","ownerOnly":true}
  ]
}
```
