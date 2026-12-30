---
id: "metadata"
title: "מטא-דאטה"
area: "business"
routes: ["/dashboard"]
query: "tab=metadata"
modules: []
roles: ["owner","consultant","staff"]
processes: ["P70","P68"]
priority: 2
live: false
---

# Metadata

The word lists the rest of the app picks from: units, categories, allergens, labels, stations, menu types, coefficients and logistics questions. A person comes here when setting up the business or when a list is missing an entry.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Section chips at the top (phone and tablet only) | Jump to a card | everyone | obvious |
| «יחידות והמרות» | Add, rename or delete units; a rename or a conversion change asks first and updates products and recipes | everyone; staff locked | only after data exists |
| «קטגוריות מוצרים», «מאגר אלרגנים גלובלי», «תוויות מתכונים», «סוגי מנות» | Add an entry; a press on a chip opens edit and delete | everyone; staff locked; shared entries locked for all but a platform admin | yes |
| «סוגי תפריט (Menu Types)» | Field chips per menu type (price, food cost, portions); each press saves at once | everyone; staff locked | rare |
| «מקדמים» | How much is eaten per event type and serving style (1 = normal); kept until «שמור» | everyone; staff locked | yes |
| «שלבי אירוע שהצוות רואה» | Which event stages staff see; saves at once | owner | yes |
| «שיתוף דוגמאות AI» | Shows whether AI examples are shared or private; cannot be changed here | owner | obvious |
| «קטגוריות הכנה», «קטגוריות מקטעי תפריט», «תחנות עבודה» | The lists for preparations, menu sections and prep-sheet stations | everyone; staff locked | obvious |
| «שאלות לוגיסטיקה» | The questions the chef goes through with a client; own questions can be added, a shared one can be hidden and restored with «החזר» | everyone; staff locked | rare |
| «ניהול משתמשים», «מודלי AI» | Platform administration | platform admin only | rare |

## Flow

1. Add the missing units, categories, labels and stations here, or from the pickers while working on a product or recipe.
2. Set the coefficients and press «שמור».
3. The owner ticks which event stages staff may see.

## Good to know

- Renaming an entry renames it in every document that used it (P70).
- Deleting a used unit, category, allergen or station is refused. Deleting a used label or course asks, then clears it from the recipes.
- A menu type used by an event cannot be deleted.
- Staff can open the screen but cannot change the lists.
- Leaving with unsaved coefficients asks first.
- The AI sharing card is read-only: its tooltip says private mode is arranged with FoodVibe.

## Tour

```json
{
  "readyAnchor": "metadata-categories",
  "steps": [
    {"anchor":null,"on":"src/app/pages/metadata-manager/metadata-manager.page.component.html:19 admin grid","title":"הרשימות של העסק","text":"כאן נקבעות הרשימות שמהן בוחרים בכל האפליקציה."},
    {"anchor":"metadata-categories","on":"src/app/pages/metadata-manager/metadata-manager.page.component.html:34 product categories card","title":"לחיצה על תגית","text":"לחיצה על תגית פותחת עריכה ומחיקה; שינוי שם מתעדכן בכל מקום שמשתמש בה."},
    {"anchor":"metadata-coefficients","on":"src/app/pages/metadata-manager/metadata-manager.page.component.html:160 app-coefficient-manager","title":"מקדמי כמויות","text":"המקדם קובע כמה אוכלים בכל סוג אירוע והגשה; שינוי נכנס רק אחרי ״שמור״."},
    {"anchor":"metadata-staff-stages","on":"src/app/pages/metadata-manager/metadata-manager.page.component.html:162 app-staff-stages-manager","title":"מה הצוות רואה","text":"הצוות רואה רק אירועים בשלבים המסומנים; כל סימון נשמר מיד.","ownerOnly":true,"module":"events"}
  ]
}
```
