---
id: "recipe-builder"
title: "בונה מתכונים"
area: "recipes"
routes: ["/recipe-builder","/recipe-builder/:id"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P11","P12","P13","P14","P16"]
priority: 1
live: false
---
# Recipe builder

Where a recipe ("הכנה") or a dish ("מנה") is written and changed: name, yield, ingredients, steps and tools.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Type chip "הכנה" / "מנה" | A press switches between preparation and dish | everyone | yes |
| Name, photo, rating, "תוויות", course and station | Details; a taken name offers "פתח את הקיים" | everyone | obvious |
| Yield chip (amount and unit), "+" for more units | A dish counts portions. A preparation's amount is calculated from the ingredients until someone types it; a sync button brings the calculation back | everyone | yes |
| "עלות" | Cost from the ingredients | everyone (staff are sent no prices) | obvious |
| "משקל" / "נפח" | A press switches between weight and volume; a warning icon lists what was left out | everyone | only after data exists |
| "אינדקס מרכיבים" | Rows of products or preparations, with unit and quantity; drag or arrows to reorder | everyone | yes |
| Pencil on a row | A product opens a quick edit; a preparation opens its own builder, keeping this work, with a way back | everyone | only after data exists |
| Supplier pick on a product row ("בחרו ספק") | Chooses whose price and unit size count | changing needs money rights | only after data exists |
| "הוסף שורה", "הדבק מצרכים" | Adds a row; pasting takes one ingredient per line | everyone | obvious |
| "תהליך הכנה" (preparation) | Steps, each with labor time (clock) and cooking time (timer) | everyone | obvious |
| "רשימת הכנות (מיזאנפלאס)" (dish) | Prep items with category, quantity and unit | everyone | obvious |
| "לוגיסטיקת מנה" | Tools and how many | everyone, hidden in an old version | obvious |
| "שמור מתכון" / "שמור מנה" | Saves and goes back | who may create or edit it | obvious |
| Approval stamp | Marks approved or removes it | everyone, hidden in an old version | yes |
| Floating button: "עריכת מתכון עם AI" (module ai_create), "ייצוא", "מצב בישול" (saved recipes) | Page actions, including print and shopping lists | everyone | rare |

## Flow

1. Choose "הכנה" or "מנה" and give a name.
2. Add ingredients: existing products or preparations. A missing product can be added from the search.
3. Check the yield.
4. Write the steps (or the prep list) and the tools.
5. Save, or approve with the stamp. Continue in "מצב בישול" (P17).

## Good to know

- Changing the yield here does not multiply the ingredient quantities. Scaling is done in cook view.
- On a saved recipe the stamp saves at once; with unsaved changes it asks first. On a new one it only marks, and save writes it.
- Switching the type of a saved item moves it between recipes and dishes; the save asks first.
- A recipe made from a shared one may ask whether the change is for everyone or only your copy.
- Unlinked ingredients can be saved after a confirmation; they are not counted in the cost.
- Staff who open a recipe they did not create are sent to cook view.
- A closed section stays closed on this device.

## Tour

```json
{
  "readyAnchor": "rb-header",
  "steps": [
    {"anchor":null,"on":"src/app/pages/recipe-builder/recipe-builder.page.html:1 whole screen","title":"כך בונים מתכון","text":"כאן כותבים מתכון או מנה: תפוקה, מרכיבים ושלבים."},
    {"anchor":"rb-header","on":"src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html:20 top row with type chip","title":"הכנה או מנה","text":"לחיצה על התווית שליד השם מחליפה בין הכנה למנה.","side":"bottom"},
    {"anchor":"rb-yield","on":"src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html:79 scaling-dock-grid","title":"תפוקה","text":"כאן כמה יוצא מהמתכון. שינוי כאן לא משנה את כמויות המרכיבים.","side":"bottom"},
    {"anchor":"rb-ingredients","on":"src/app/pages/recipe-builder/recipe-builder.page.html:69 ingredients section head","title":"מתכון בתוך מתכון","text":"בחיפוש מרכיב אפשר לבחור מוצר, וגם הכנה שכבר כתבתם.","side":"bottom"},
    {"anchor":"rb-stamp","on":"src/app/shared/approve-stamp/approve-stamp.component.html:1 stamp button (fixed, so not the host)","title":"חותמת אישור","text":"החותמת מסמנת מאושר. במתכון שמור היא גם שומרת מיד.","side":"top"}
  ]
}
```
