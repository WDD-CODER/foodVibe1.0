---
id: "daily-prep"
title: "דף ההכנה היומי"
area: "restaurant"
routes: ["/daily-prep"]
query: null
modules: ["dish_analysis"]
roles: ["owner","consultant","staff"]
processes: ["P62","P05"]
priority: 1
live: false
---

# Daily prep

What the kitchen has to prepare today or tomorrow, by station. The team comes here at the start of a shift.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| «היום», «מחר» | Choose the day | everyone | obvious |
| «יצירת דף להיום» | Builds the day's sheet from the par levels; locked with «עדיין לא הוגדרו רמות פאר» | everyone | yes |
| Station chips | Show one station | everyone; after a sheet | only after data exists |
| Tick box | Marks a line as prepared, with name and time | everyone | only after data exists |
| «במלאי» | What is on the shelf; recalculates «להכין»; saves on leaving the box or Enter | everyone | yes (through the create step) |
| «למתכון» | Opens the recipe in cook view | everyone | only after data exists |
| «רענון מהפארים» | Recalculates from the par levels | everyone | only after data exists |
| «מחיקת הדף» | Deletes the sheet and its ticks | who may delete that sheet | rare |

## Flow

1. Set par levels in «כמויות יעד» (`/inventory/par`).
2. Choose the day and press «יצירת דף להיום».
3. Type what is on hand, prepare, tick.
4. After changing pars press «רענון מהפארים».

## Good to know

- The sheet comes from par levels, not from the menu or the sales.
- A refresh keeps ticks and on-hand numbers of lines that did not change.
- A line can carry «נשאר מאתמול» from an earlier sheet.
- The create button reads «יצירת דף להיום» also when «מחר» is chosen.

## Tour

```json
{
  "readyAnchor": "daily-prep-days",
  "steps": [
    {"anchor":null,"on":"src/app/pages/daily-prep/daily-prep.page.html:1 page","title":"מה מכינים היום","text":"כאן רואים מה להכין, מסמנים מה מוכן ומעדכנים מה יש במלאי."},
    {"anchor":"daily-prep-days","on":"src/app/pages/daily-prep/daily-prep.page.html:4 day chips","title":"מאיפה הכמויות","text":"הדף נבנה מ״כמויות יעד״ שבמלאי; בלי כמויות יעד אי אפשר ליצור אותו."},
    {"anchor":"daily-prep-sheet","on":"src/app/pages/daily-prep/daily-prep.page.html:30 empty state","title":"יוצרים ואז סופרים","text":"אחרי יצירת הדף ממלאים ״במלאי״, והכמות להכנה מחושבת מחדש."}
  ]
}
```
