---
id: "recipe-book"
title: "ספר מתכונים"
area: "recipes"
routes: ["/recipe-book"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P11","P12","P16","P17"]
priority: 2
live: false
---
# Recipe book

The list of all recipes and dishes. A person comes here to find one, open it, cook it or add a new one.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search, sortable headers, pages | Finds and orders the list | everyone | obvious |
| "הוסף" | Opens an empty recipe builder | signed in | obvious |
| "ייבוא מתפריט" | Opens menu import | module ai_create | obvious |
| Floating button "הוסף מתכון עם AI" | Writes a draft with AI | module ai_create | rare |
| Row press | Opens the builder; staff on someone else's recipe get cook view | everyone | only after data exists |
| Clock chip beside a name | A press approves the recipe at once | every unapproved row | only after data exists |
| Labels and allergens counters | A press opens the chips | everyone | only after data exists |
| "עלות" column | Cost; a press tells for how much yield | not staff | only after data exists |
| Stars, heart | Rating and favourite | signed in | obvious |
| Pot button "בישול" | Opens cook view | everyone | only after data exists |
| Trash button | Moves to the trash after a question | who may delete (staff: own only) | obvious |
| Row checkbox or long press on touch | Selection bar: "מחיקה", or "שנה ערך" for labels or type on all selected | everyone | only after data exists |
| Filters: "הצג רק מועדפים", search by ingredients, date, categories, "אל תכלול אלרגנים" | Narrows the list | everyone (favourites: signed in) | obvious |

## Flow

1. Search or filter.
2. Press a row to edit, or the pot to cook (P17).
3. Add with "הוסף", "ייבוא מתפריט" or the floating button.
4. Deleted items wait in "אשפה" (P16).

## Good to know

- The clock chip is a button, not only a mark: it approves with no confirmation.
- "שנה ערך" on type moves all selected items between recipes and dishes (a shared-recipe question may appear).
- The allergen filter hides recipes that contain the chosen allergen.
- Staff see the approval chip on recipes they did not create, although they may not edit them.

## Tour

No tour: search, add and import are clear, and everything that surprises (approval chip, pot, selection) is on rows that a new business does not have.
