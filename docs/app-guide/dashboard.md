---
id: "dashboard"
title: "לוח בקרה"
area: "business"
routes: ["/dashboard"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P71","P68","P09"]
priority: 3
live: true
---
# Dashboard

The opening screen: how the business is doing, what is still to set up, and the way into products and recipes. A person lands here after signing in.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Banner "חסרים פרטי פתיחה של העסק" ("מלא פרטי פתיחה" / "דלג") | Opens the opening numbers in the settings, or skips the question | owner, until answered or skipped | rare |
| Business performance block, no title on screen ("לדוח המלא", period chips, figures, "אירועים לפי שלב", "אירועים קרובים") | Business figures; a stage row opens the events on that stage, an event row opens the event | module events | only after data exists |
| "השבוע בקבלה" ("לכל הבקשות") | One sentence on this week's front desk | module frontdesk, after recent use | only after data exists |
| "מחירים שעלו ב-60 הימים האחרונים" ("לכל החשבוניות") | Products whose price rose | who may edit money | only after data exists |
| "אבחונים" ("יצירת אבחון") | Consultant diagnoses | module consultant_diag | rare |
| "הקמת העסק" ("הסתר") | Setup steps: "5 מוצרים עם מחיר", "ספק ראשון", "מתכון ראשון", "תפריט אירוע ראשון" (module events), "חבר צוות" (optional). A done step is marked by itself; an open one is a link | owner | yes |
| "הכנת לקוחות והזמנות" ("להתחלת ההקמה") | Setup of the front desk | owner, module frontdesk | rare |
| "סה\"כ מוצרים" ("צפייה במלאי", "הוסף מוצר") | Product count and the way in | everyone | yes |
| "סה\"כ מתכונים/מנות" ("צפייה בספר מתכונים") | Count of recipes and dishes | everyone | yes |
| "מלאי נמוך" | Products whose stock on hand is under their minimum, by the last closed counts; "לרשימת החוסרים" opens the stock count screen on "מתחת למינימום" | everyone | only after data exists |
| "מתכונים/מנות לא מאושרים" | Opens the recipe book filtered to not approved | everyone | only after data exists |
| "פעילות אחרונה" | Last 10 changes to products, recipes and dishes; a press on a row shows old and new values | everyone | only after data exists |

## Flow

1. Follow the "הקמת העסק" steps: products with prices, a supplier, a recipe (P01, P18, P11).
2. Later, use the tiles to go to what needs attention: low stock and unapproved recipes.
3. The chips above the screen open "אתרים", "מטא-דאטה", "ספקים", "תכנון חודשי" (module monthly_plan, not staff) and "אשפה".

## Good to know

- "מלאי נמוך" counts only products that a closed count found under their minimum; products with a minimum that were never counted are named in the note, not counted.
- "פעילות אחרונה" is kept in the browser, so another computer shows another list.
- "הסתר" on the setup card hides it on this device for good.
- On a computer "אירועים לפי שלב" and "אירועים קרובים" share a line, "השבוע בקבלה" and "אבחונים" share one column beside the price table, and the two setup lists share a line; on a tablet and a phone the cards stack (on a tablet the two short cards stay side by side). A card that is not shown leaves no hole: the cards left fill the line.

## Tour

```json
{
  "readyAnchor": "dash-products",
  "notWithQuery": "tab",
  "steps": [
    {"anchor":null,"on":"src/app/pages/dashboard/dashboard.page.html:1 whole screen","title":"ברוכים הבאים ל-foodCo","text":"סיור של דקה יראה לכם מאיפה מתחילים. אפשר לדלג בכל רגע."},
    {"anchor":"dash-setup","on":"src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html:17 app-setup-checklist-card","title":"הקמת העסק","text":"כאן הצעדים הראשונים. כל צעד שתשלימו יסומן לבד.","side":"bottom","ownerOnly":true},
    {"anchor":"dash-products","on":"src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html:23 products tile","title":"המוצרים שלכם","text":"המוצרים הם הבסיס לכל מתכון. מכאן מוסיפים מוצר או פותחים את המלאי.","side":"bottom"},
    {"anchor":"fab-main","on":"src/app/core/components/hero-fab/hero-fab.component.html:48 fab-main button","title":"פעולות מהירות","text":"מאחורי הלהבה נמצאות הפעולות של העמוד, והן משתנות מעמוד לעמוד.","side":"top"},
    {"anchor":"header-guide","on":"src/app/core/components/header/header.component.html:73 tour button","title":"הסיור תמיד כאן","text":"לחיצה כאן מפעילה שוב את הסיור של העמוד שבו אתם נמצאים.","side":"bottom"}
  ]
}
```
