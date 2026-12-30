---
id: "menu-import"
title: "ייבוא מתפריט"
area: "recipes"
routes: ["/recipe-book/import"]
query: null
modules: ["ai_create"]
roles: ["owner","consultant","staff"]
processes: ["P60","P15","P11"]
priority: 2
live: false
---
# Menu import

Turns a photo or the text of a menu into recipe drafts. A person comes here to fill the recipe book quickly.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "בחרו תמונת תפריט" / "הדביקו טקסט" | Gives the menu as a JPG, PNG or WebP picture, or as text | everyone | obvious |
| "קראו את התפריט" | AI lists the dishes (the first 40); no recipe is saved | everyone | yes |
| "תפריט חדש" | Closes this import and starts another | after reading | obvious |
| Dish name field | Fix a name before drafting | after reading | only after data exists |
| Similar dishes already owned, or "ליצור חדש" | A linked dish gets no draft; an exact name is linked by itself | after reading | only after data exists |
| Tick boxes, "הכינו טיוטות" | Drafts up to 10 ticked dishes, one AI call each; "עצרו" stops the queue | after reading | yes |
| "פתחו" | Shows the draft's ingredients (linked, unknown unit, not linked) and steps | ready rows | only after data exists |
| ✓ "אשרו ושמרו" | Saves the draft as a recipe or dish | ready rows | only after data exists |
| ✕ "דלגו" | Drops the draft | ready rows | only after data exists |
| Square icon "ערכו בבונה" | Opens the draft in the builder and returns to the same row | ready rows | only after data exists |
| "אשרו את כל המוכנות" | Saves all ready drafts | when drafts are ready | only after data exists |
| "בדיקת נתונים" link | Opens the data check for the gaps | after saving | only after data exists |

## Flow

1. Choose a photo or paste text, then "קראו את התפריט".
2. Tick up to 10 dishes and press "הכינו טיוטות".
3. Open each draft, then save, skip or fix it in the builder.
4. Complete the gaps (products not linked, unknown units); saved items are in the recipe book.

## Good to know

- "אשרו ושמרו" saves the recipe as not approved. The approval stamp is still needed.
- The import is kept: leaving the page and coming back continues it. Leaving stops the drafting queue.
- AI calls are limited; when the limit is reached the drafts already made stay.
- Ingredients that match no product are saved unlinked, so their cost is missing.

## Tour

```json
{
  "readyAnchor": "mi-menu",
  "steps": [
    {"anchor":null,"on":"src/app/pages/recipe-book/components/menu-import/menu-import.component.html:1 whole screen","title":"מתפריט למתכונים","text":"כאן הופכים תמונה או טקסט של תפריט לטיוטות מתכונים."},
    {"anchor":"mi-menu","on":"src/app/pages/recipe-book/components/menu-import/menu-import.component.html:5 menu panel","title":"קודם קוראים","text":"״קראו את התפריט״ מציג את רשימת המנות. שום מתכון עוד לא נשמר.","side":"bottom"},
    {"anchor":"mi-queue","on":"src/app/pages/recipe-book/components/menu-import/menu-import.component.html:64 queue panel","title":"טיוטות ואישור","text":"מסמנים עד 10 מנות, מכינים טיוטות, ורק מה שתאשרו נשמר.","side":"top"}
  ]
}
```
