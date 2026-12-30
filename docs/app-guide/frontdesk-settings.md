---
id: "frontdesk-settings"
title: "הגדרות"
area: "frontdesk"
routes: ["/frontdesk/settings"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P55"]
priority: 2
live: false
---
# Front desk settings
The public booking page, opening hours, what each request asks, table rules and the assistant.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| First visit: type, name, link name, יצירה | Creates the profile from a template | owner, consultant | rare |
| העסק והקישור, העתקת הקישור | Details and the public link; changing the link name breaks published links | all see, owner and consultant edit | only after data exists |
| QR, הדפסת קוד QR | Code for the public page | module tables | only after data exists |
| שעות פתיחה, תאריכים סגורים | When the business is open | all see, owner and consultant edit | obvious |
| Request kind cards | Which requests are taken, their questions and rules | all see, owner and consultant edit | only after data exists |
| הגדרות שולחנות | Auto or manual confirm (saved at once), table times, reminders | module tables | only after data exists |
| העוזר: רק טיוטות לצוות / עונה לאורחים לבד | Whether the assistant answers by itself; saved at once | owner, consultant | yes |
| Tone, greeting, hand-off text, active hours | How the assistant writes and when | all see, owner and consultant edit | obvious |
| הדף מקבל בקשות | Turns the public page on or off; saved at once | owner, consultant | yes |
| ייצוא נתונים | Downloads clients, requests and bookings as CSV | owner, consultant | obvious |
| שמירה / ביטול שינויים | Saves or drops the other edits | owner, consultant | yes |

## Flow
1. Create the profile (or fill `frontdesk-onboarding`).
2. Set hours and request kinds, then press שמירה.
3. Turn on הדף מקבל בקשות and share the link.
4. Only then choose whether the assistant answers by itself.

## Good to know
- עונה לאורחים לבד is locked until the page is on (pilot or active), and asks for confirmation.
- The three switches take effect at once; ביטול שינויים does not undo them.
- A suspended page cannot be turned on by the owner.

## Tour

```json
{
  "readyAnchor": "frontdesk-settings-head",
  "steps": [
    {"anchor":null,"on":"src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html:2 whole screen","title":"הגדרות הדלפק","text":"כאן קובעים מה לקוחות יכולים לבקש, מתי, ואיך העוזר עונה."},
    {"anchor":"frontdesk-settings-head","on":"src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html:2 app-page-header","title":"מה נשמר מיד","text":"המתגים של הדף והעוזר פועלים מיד; את השאר שומרים ב״שמירה״.","ownerOnly":true},
    {"anchor":null,"on":"src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html:2 whole screen","title":"הדף הציבורי","text":"כשמדליקים ״הדף מקבל בקשות״, כל מי שיש לו את הקישור יכול לשלוח בקשה.","ownerOnly":true}
  ]
}
```
