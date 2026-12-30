---
id: "monthly-plan"
title: "תכנון חודשי"
area: "business"
routes: ["/monthly-plan"]
query: null
modules: ["monthly_plan"]
roles: ["owner","consultant"]
processes: ["P65"]
priority: 2
live: false
---

# Monthly plan

One month of money: forecast and actual revenue, purchases, fixed costs and labour against targets. The owner comes here to open a month, update it and close it.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| «חודש חדש», «פתח חודש» | Opens a month; with no months it is the button in the empty screen | owner, consultant | yes |
| «חודש» picker | Switches month; asks first when changes are unsaved | owner, consultant | only after data exists |
| «הכנסות» forecast and actual chips | A press opens the box; «הסכום כולל מע״מ» takes VAT off on leaving the box (not for an exempt dealer) | owner, consultant | only after data exists |
| «קניות חומרי גלם», «מלא מחשבוניות» | Sums the approved invoices dated in the month; lists open lines with «סגירת שורה» | owner, consultant | only after data exists |
| «הוצאות קבועות» | «עלויות מפורטות» by line or «עלויות משוערות» as one sum | owner, consultant | only after data exists |
| «עלות צוות» | Gross pay times an employer factor | owner, consultant | only after data exists |
| «יעדים לחודש» | Target percentages, marked when outside the usual range | owner, consultant | only after data exists |
| «מחיר מנה מומלץ» | Price from a dish cost and the food target; nothing is saved | owner, consultant | only after data exists |
| Month picture | Plan against actual, break-even, room for the team | owner, consultant | only after data exists |
| «שמירה» | Saves the typed changes | owner, consultant | obvious |
| «סגירת חודש», «פתיחה מחדש» | Locks the month; reopening needs a written reason | owner, consultant | yes (through the header step) |

## Flow

1. Press «חודש חדש», choose the month, press «פתח חודש».
2. Type the forecast, then «שמירה».
3. During the month type the actuals; fill purchases with «מלא מחשבוניות».
4. At month end press «סגירת חודש».

## Good to know

- A new month copies targets, VAT rate and dealer type from the business settings.
- Closing locks the sums, freezes the dish costs and the month's dish sales.
- A closed month changes only after «פתיחה מחדש» with a reason of at least 3 characters.
- Invoices without a date are not counted by «מלא מחשבוניות».
- Staff are sent to the dashboard.

## Tour

```json
{
  "readyAnchor": "monthly-plan-header",
  "steps": [
    {"anchor":null,"on":"src/app/pages/monthly-plan/monthly-plan.page.html:1 page","title":"החודש בכסף","text":"כאן משווים את התחזית לביצוע: הכנסות, קניות, הוצאות וצוות.","ownerOnly":true},
    {"anchor":"monthly-plan-header","on":"src/app/pages/monthly-plan/monthly-plan.page.html:2 app-page-header","title":"סדר העבודה","text":"פותחים חודש, מזינים תחזית ואז ביצוע; ״סגירת חודש״ נועלת את הסכומים.","ownerOnly":true},
    {"anchor":"monthly-plan-first","on":"src/app/pages/monthly-plan/monthly-plan.page.html:37 empty state","title":"חודש ראשון","text":"היעדים והמע״מ מועתקים מהגדרות העסק ברגע שפותחים את החודש.","ownerOnly":true}
  ]
}
```
