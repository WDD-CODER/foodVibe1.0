---
id: "event-editor"
title: "תפריט אירוע"
area: "events"
routes: ["/menu-intelligence", "/menu-intelligence/:id"]
query: null
modules: ["events"]
roles: ["owner", "consultant", "staff"]
processes: ["P30","P31","P32","P33","P34","P35","P36","P37","P38","P39","P59"]
priority: 1
live: false
---

# Event editor

One event on one screen: the menu as a printed sheet, and around it the stages, money, orders, logistics and crew. A
person comes here to write a menu and to run the event until it is closed.

Controls marked "saved event" exist only after the event was saved and opened again.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "שמור תפריט" | saves and returns to the events list | everybody | yes |
| "הזמנות לספקים" | orders per supplier, computed from the menu and the guests | everybody; prices not for staff | yes |
| Menu sheet: event type, serving style, name, date, times, venue, courses, dishes | the menu itself | everybody | obvious |
| Guest counter | the amounts, orders and cost follow it | everybody | yes |
| Dish row details (coefficient, portions) | set how many portions the dish needs | everybody; money fields not for staff | only after data exists |
| Unlinked dish: build button | saves the menu and opens the dish builder | everybody | only after data exists |
| Design switcher, subtitle, bottom note | how the sheet looks and prints (module `menu_design`) | everybody | rare |
| "תמחור האירוע" meter | price per guest, extra costs, staff cost, profit target; a coin button on a phone | owner, consultant | yes |
| "צוות באירוע" | crew members with role, phone, call time; WhatsApp and copy of the schedule | everybody; editing needs money rights | rare |
| "העברת הכמויות לעלות הצוות" | writes the crew counts into the staff cost lines | owner, consultant | inside a panel |
| Round action button: "AI תפריט" | builds or changes the menu with AI (module `ai_create`) | everybody | obvious |
| Round action button: "צ׳קליסט והדפסות" | prep sheets (by dish, category, station, supplier), shopping list, print | everybody | inside a window |
| Stage bar (saved event) | moves the event between stages; "לא נסגר" asks why | everybody allowed to change the stage | only after data exists |
| Client link, "היסטוריית שלבים" (saved event) | link or change the client; who moved what and when | client change: owner, consultant | only after data exists |
| "מקדמה" and "תשלומים" (saved event) | deposit, payment rows, balance | not staff | only after data exists |
| "סגירת אירוע" (saved event, from "ביצוע") | actual purchases, costs and revenue; "סיים אירוע" locks, "פתח מחדש" unlocks | money and finish: owner, consultant | only after data exists |
| "הצעת מחיר ללקוח" (saved event) | creates numbered quote versions; copy, WhatsApp, email, download, withdraw | owner, consultant | only after data exists |
| "הערות" (saved event) | dated notes with the writer's name | everybody | only after data exists |
| "לוגיסטיקה" (saved event, module `event_logistics`) | intake and site-visit checklists, summary for the client | everybody; editing needs logistics rights | only after data exists |
| "רשימת העמסה" (inside logistics) | what to load, then "החזרה" for what came back | everybody; costs for owner | inside a panel |
| "לוח זמנים לאירוע" (saved event) | the steps of the event day; "מלא לפי שעת ההגשה" fills them | everybody | only after data exists |
| "צרכים תזונתיים של הסועדים" (saved event) | diets and allergies, with warnings against the menu | everybody; consultant reads only | only after data exists |

## Flow

1. Write the name, date, guests and serving time, then add courses and dishes.
2. Set the price per guest in the meter and press "שמור תפריט".
3. Open the event again from the list. Create the quote, then move the stage as the client answers.
4. At "הזמנות" the app offers to open the supplier orders.
5. Before the day: logistics, crew, timeline, prep sheets and loading list.
6. After the event: "סגירת אירוע", fill the actual numbers, "סיים אירוע".

## Good to know

- "שמור תפריט" leaves the screen.
- A quote cannot be created while there are unsaved changes, or without a guest count and a price.
- Writing a deposit above zero moves a still-open event to "מקדמה שולמה"; the event needs a date for that.
- Entering "פוסט-פרודקשן" opens the closing window.
- A finished event is locked until it is reopened.
- "שמירה כדף הכנה חי" in the prep sheets is what fills the daily prep screen.
- "קניות בעצמי" (inside the supplier orders) is a tick list for a shopping trip.

## Tour

```json
{
  "readyAnchor": "event-save",
  "steps": [
    {"anchor":null,"on":"src/app/pages/menu-intelligence/menu-intelligence.page.html:4 editor shell","title":"תפריט האירוע","text":"כותבים את התפריט, ואחרי שמירה מנהלים מכאן את כל האירוע."},
    {"anchor":"event-guests","on":"src/app/pages/menu-intelligence/menu-intelligence.page.html:128 guest counter","title":"מספר האורחים","text":"הכמויות, ההזמנות והעלות מחושבות לפי המספר הזה."},
    {"anchor":"event-save","on":"src/app/pages/menu-intelligence/menu-intelligence.page.html:9 save pill","title":"שמירה","text":"השמירה חוזרת לרשימה; בפתיחה מחדש מופיעים שלבי האירוע וכלים נוספים."},
    {"anchor":"event-supplier-orders","on":"src/app/pages/menu-intelligence/menu-intelligence.page.html:14 supplier orders pill","title":"הזמנות לספקים","text":"רשימה לכל ספק לפי המנות, שאפשר לשמור כהזמנה ולשלוח לו."},
    {"anchor":"event-pricing","on":"src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.html:5 pricing meter","title":"תמחור האירוע","text":"מזינים מחיר לסועד ורואים רווח ומחיר מינימלי ליעד.","ownerOnly":true}
  ]
}
```
