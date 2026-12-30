---
id: "frontdesk-onboarding"
title: "טופס הקמה — לקוחות והזמנות"
area: "frontdesk"
routes: ["/frontdesk/onboarding"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant"]
processes: ["P55", "P56"]
priority: 2
live: false
---
# Front desk setup form
One long form that sets up the front desk: business facts, hours, common questions, policies and tone. The owner fills it once, from the setup card on the dashboard.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| סוג העסק | Opens the rest of the form, with a section for that type | owner, consultant | yes |
| Sections: details, hours, who answers, FAQ, policies, tone, approvals | The answers | owner, consultant | appear after a type is chosen |
| Baseline numbers | Optional collapsed section | owner, consultant | rare |
| הוספת מקום עבודה | Leaves to add a venue and comes back with the typed answers | catering | rare |
| שמירת הטופס | Writes the profile, and knowledge items as drafts | owner, consultant | yes |
| הדפסה | Prints the form | owner, consultant | obvious |
| שליחת בקשת בדיקה | Creates a test request; needs a saved profile with an enabled request kind | owner, consultant | yes |

## Flow
1. Choose the business type and fill the answers.
2. Press שמירת הטופס.
3. Approve the drafts in `knowledge`.
4. Press שליחת בקשת בדיקה and look at it in `requests`.
5. Turn the public page on in `frontdesk-settings`.

## Good to know
- The assistant does not use the answers until the drafts are approved.
- Saving again updates drafts and skips items already approved; a message says how many were skipped.
- The app links here only from the dashboard setup card, which hides when setup is complete and shows only to the owner.

## Tour

```json
{
  "readyAnchor": "onboarding-type",
  "steps": [
    {"anchor":null,"on":"src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.html:50 whole screen","title":"טופס ההקמה","text":"כאן מספרים פעם אחת על העסק, כדי שהעוזר ידע לענות ללקוחות."},
    {"anchor":"onboarding-type","on":"src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.html:50 section .ob-card (type)","title":"מתחילים בסוג העסק","text":"אחרי שבוחרים את סוג העסק נפתח שאר הטופס.","ownerOnly":true},
    {"anchor":null,"on":"src/app/pages/frontdesk/frontdesk-onboarding/frontdesk-onboarding.page.html:319 .ob-actions","title":"טיוטות לאישור","text":"אחרי ״שמירת הטופס״ מאשרים את הטיוטות ב״מידע על העסק״.","ownerOnly":true}
  ]
}
```
