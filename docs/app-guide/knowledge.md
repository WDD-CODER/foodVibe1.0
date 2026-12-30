---
id: "knowledge"
title: "מידע על העסק"
area: "frontdesk"
routes: ["/frontdesk/knowledge"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P56"]
priority: 2
live: false
---
# Business knowledge
The questions and answers the assistant may use with customers.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Search | Filters the items | all | obvious |
| הוספת פריט | Adds an item; a manual item is approved at once | owner, consultant | obvious |
| ייבוא מאתר או טקסט | The AI turns a web page or pasted text into drafts | owner, consultant | yes |
| הכל / טיוטות / מאושרים | Status filter | all | yes |
| אישור כל הטיוטות | Approves the drafts in view | owner, consultant | yes |
| Checkboxes, אישור הנבחרים | Approves chosen drafts | owner, consultant | only after data exists |
| להציג ללקוחות | Off makes the item internal only | owner, consultant | inside a window |
| ניסוחים נוספים לשאלה | Other ways to ask the same question | owner, consultant | inside a window |
| Edit and delete on a row | Changes or removes an item | owner, consultant | only after data exists |

## Flow
1. Import from the website or add items by hand.
2. Read the drafts and fix them.
3. Approve them.
4. Try a question in `simulator`.

## Good to know
- The assistant uses only items that are approved and shown to customers.
- Drafts also arrive from the setup form and from fixing an answer in `inbox`.

## Tour

```json
{
  "readyAnchor": "knowledge-filters",
  "steps": [
    {"anchor":null,"on":"src/app/pages/frontdesk/knowledge/knowledge.page.html:62 whole screen","title":"מה העוזר יודע","text":"כאן נמצאות התשובות שהעוזר משתמש בהן מול לקוחות."},
    {"anchor":"knowledge-filters","on":"src/app/pages/frontdesk/knowledge/knowledge.page.html:62 .filter-row","title":"קודם מאשרים","text":"העוזר משתמש רק בפריטים מאושרים שמסומנים להצגה ללקוחות."},
    {"anchor":"knowledge-filters","on":"src/app/pages/frontdesk/knowledge/knowledge.page.html:62 .filter-row","title":"ייבוא יוצר טיוטות","text":"״ייבוא מאתר או טקסט״ יוצר טיוטות, ואתם בודקים ומאשרים.","ownerOnly":true}
  ]
}
```
