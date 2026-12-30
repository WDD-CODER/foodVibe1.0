---
id: "menu-design-editor"
title: "עיצוב תפריט"
area: "events"
routes: ["/menu-design/new", "/menu-design/:id"]
query: null
modules: ["menu_design"]
roles: ["owner", "consultant", "staff"]
processes: ["P57", "P58"]
priority: 2
live: false
---

# Menu designer

Builds one look for printed menus, with a sample menu as preview. A person comes here from the designs list or from an
event's design switcher.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "שם העיצוב" | name of the look | everybody | obvious |
| Preview | a sample menu wearing the look | everybody | obvious |
| "עיצוב בעזרת AI" | suggests backgrounds from words or from a picture; one is picked | everybody with the module | yes |
| "העלאת רקע מוכן" | uses a finished picture as the background | everybody | obvious |
| Change in words + undo | changes the AI background by a sentence | after a background exists | only after data exists |
| "כוונון" | opens fonts, colours, veil, logo, business name, contact line | everybody | yes |
| "שמירה" / cancel | saves and returns to where the person came from | everybody | obvious |

## Flow

1. Name the look.
2. Ask the AI for suggestions and pick one, or upload a background.
3. Open "כוונון" for fonts, colours, logo and texts.
4. Press "שמירה".

## Good to know

- The veil slider works only when there is a background picture.
- Saving does not make the look the default.
- The AI picture buttons are off when the AI provider cannot make pictures.

## Tour

```json
{
  "readyAnchor": "menu-design-tune",
  "steps": [
    {"anchor":null,"on":"src/app/pages/menu-design/menu-design-edit.page.html:1 page","title":"עיצוב תפריט","text":"בונים מראה לתפריט ורואים אותו מיד על תפריט לדוגמה."},
    {"anchor":"menu-design-ai","on":"src/app/shared/menu-designer/menu-designer.component.html:36 AI panel","title":"עיצוב בעזרת AI","text":"מתארים במילים או מעלים תמונה, ובוחרים אחת מההצעות."},
    {"anchor":"menu-design-tune","on":"src/app/shared/menu-designer/menu-designer.component.html:51 fine tune section","title":"כוונון","text":"כאן מסתתרים הגופנים, הצבעים, הלוגו ופרטי הקשר."}
  ]
}
```
