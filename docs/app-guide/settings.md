---
id: "settings"
title: "הגדרות"
area: "business"
routes: ["/settings"]
query: null
modules: []
roles: ["owner","staff"]
processes: ["P67","P68","P69","P72","P71"]
priority: 2
live: false
---

# Settings

The business's own set-up: team, consultant access, business numbers, opening details and usage. The owner comes here when setting up and when someone joins or leaves.

The open tab is in the URL: `/settings?tab=team|access|business|baseline|usage`. A plain `/settings` opens the first tab the person may see (owner: «צוות», staff: «הגדרות עסק»). A tour is chosen by URL, so a step whose element belongs to another tab has nothing to point at.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Tabs «צוות», «גישת יועצים», «הגדרות עסק», «פרטי פתיחה», «שימוש» | Switch the tab | owner all; staff only «הגדרות עסק»; a consultant none | yes |
| «הזמן באימייל» | Emails a link; the person picks a user name and password | owner | yes |
| «הוסף בלי אימייל» | Creates a staff login with a first password | owner | obvious |
| Key and trash on a staff row; copy, resend, cancel on an invitation | Reset password, remove, manage the invitation | owner | only after data exists |
| «גישת יועצים» list | Who has consultant access, with «הסרת גישה»; FoodVibe grants it | owner | only after data exists |
| Business name + «שמור» | Renames the business | owner; staff see it locked | obvious |
| «שימוש החודש» | AI calls and invoice scans of this month | owner, staff | obvious |
| Percent fields, «סוג עוסק», «יעדים לחודש חדש», «עמלות פלטפורמות משלוח» | The numbers behind cost, price and profit; saved with «שמור» | owner | yes (through the tabs step) |
| «סוג העסק» | Saves the moment it changes; does not turn tools on | owner | rare |
| «תעריפי תפקידים» + «שמירת תעריפים» | Cost of each role per hour or per event | owner | inside another tab |
| «פרטי פתיחה» | Optional numbers from before FoodVibe; shown beside the measured ones in the report | owner | inside another tab |
| «שימוש» periods and «הורדת הדוח (CSV)» | Activity and AI usage | owner | obvious |

## Flow

1. In «הגדרות עסק» set the name, percent numbers, dealer type and role rates.
2. In «פרטי פתיחה» fill what is known, or «דלג» on the first visit.
3. In «צוות» invite the staff.

## Good to know

- «הגדרות עסק» has two save buttons: «שמור» for the numbers and «שמירת תעריפים» for the role rates.
- The percent numbers and dealer type change price and cost calculations across the app (P67).
- A new month in the monthly plan copies targets, VAT and dealer type at the moment it is opened.
- Removing a staff member keeps what they created.
- Resetting a password signs the person out of all devices.
- A consultant opening this screen sees only that it is for the owner.

## Tour

```json
{
  "readyAnchor": "settings-tabs",
  "steps": [
    {"anchor":null,"on":"src/app/pages/settings/settings.page.html:1 settings shell","title":"הגדרות העסק","text":"כאן מגדירים את העסק ואת מי שעובדים בו."},
    {"anchor":"settings-tabs","on":"src/app/pages/settings/settings.page.html:7 div.settings-tabs","title":"מספרים שמשפיעים","text":"האחוזים וסוג העוסק ב״הגדרות עסק״ משנים את חישובי המחיר והרווח.","ownerOnly":true},
    {"anchor":"settings-invite","on":"src/app/pages/settings/components/team-tab/team-tab.component.html:3 invite button","title":"צירוף לצוות","text":"״הזמן באימייל״ שולח קישור, והמוזמנים בוחרים בעצמם שם משתמש וסיסמה.","ownerOnly":true}
  ]
}
```
