---
id: "cook"
title: "מצב בישול"
area: "recipes"
routes: ["/cook","/cook/:id"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P17","P12"]
priority: 1
live: false
---
# Cook view

The screen to cook from: the quantities for the amount being made, a checklist, and the steps with clocks. `/cook` alone opens the last recipe viewed, or offers the recipe book and recent recipes.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Back, title, cost and yield chips, stars | Header; the cost chip is hidden when there is no price (staff are sent none) | everyone | obvious |
| Sun / moon | Dark or light kitchen look, not remembered | everyone | obvious |
| Approval chip "מאושר" / "ממתין לאישור" and stamp | A press changes the approval and saves | everyone signed in | only after data exists |
| "½×", "1×", "2×", "3×", "4×", counter and unit | Recalculates all quantities for the wanted amount | everyone | only after data exists |
| Ingredient row press | Ticks it off; "כל המצרכים מוכנים" when all are ticked | everyone | only after data exists |
| Row arrow (on a phone also long press) | "בחר יחידה" for that row, and "התאם את המתכון למצרך זה": type the amount on hand and press "חשב מחדש" | everyone | only after data exists |
| "חזרה למתכון המלא" | Ends the ingredient-based calculation | while scaled that way | rare |
| Active step: timer and watch icons | Countdown (the step's cooking time, else 5:00; press the time to change it) and stopwatch; several steps can run together | preparations | only after data exists |
| "סיימתי שלב זה", done rows | Ticks a step; a press on a done row reopens it | everyone | obvious |
| "עריכה", "שמור שינויים", "בטל שינויים" | Changes ingredients and steps in place and saves the recipe itself | not staff on others' recipes | only after data exists |
| "ייצוא" (phone: the ⋮ button) | View or download recipe details, shopping list, prep checklist (dish) or cooking steps | everyone | only after data exists |

## Flow

1. Open a recipe from the book (pot button) or the builder.
2. Choose how much to make.
3. Tick the ingredients as they are weighed.
4. Work through the steps, starting clocks where needed.
5. To correct the recipe press "עריכה", then "שמור שינויים".

## Good to know

- Scaling changes only what is shown. The saved recipe stays as it was.
- An amount changed in edit mode while scaled is converted back to the recipe's base yield and saved.
- Ticks, finished steps and clocks are not saved; leaving the page loses them and stops the clocks.
- No sound was found in the timer code: a finished timer shows on screen only.
- Staff on a recipe they did not create still see the approval chip and stamp.

## Tour

```json
{
  "routes": ["/cook/:id"],
  "readyAnchor": "cook-ingredients",
  "steps": [
    {"anchor":null,"title":"מצב בישול","text":"כאן מבשלים לפי המתכון: מסמנים מצרכים, עובדים לפי שלבים ומפעילים שעונים."},
    {"anchor":"cook-scale","on":"src/app/pages/cook-view/cook-view.page.html:338 .cv-scale-bar","title":"כמה מכינים","text":"בוחרים כמות והכול מחושב מחדש. המתכון השמור לא משתנה.","side":"bottom"},
    {"anchor":"cook-ingredients","on":"src/app/pages/cook-view/cook-view.page.html:316 ingredients pane title","title":"לפי מה שיש","text":"בחץ שליד מצרך מזינים כמה יש ממנו, והמתכון מותאם לכמות הזאת.","side":"bottom"}
  ]
}
```
