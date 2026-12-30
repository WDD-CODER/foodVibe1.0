---
id: "diagnosis-workspace"
title: "אבחון"
area: "business"
routes: ["/diagnosis/:id"]
query: null
modules: ["consultant_diag"]
roles: ["owner","consultant"]
processes: ["P66","P08"]
priority: 2
live: false
---

# Diagnosis workspace

One diagnosis in three tabs: invoices, menu with prices, and a printable report. The tab is in the URL (`?tab=invoices|menu|report`); without it «חשבוניות» opens.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Back, name, status «פתוח» / «הושלם» | Header | owner, consultant | obvious |
| «סימון כהושלם», «פתיחה מחדש» | Locks or unlocks the diagnosis | owner, consultant | yes |
| Tabs «חשבוניות», «תפריט ומחירים», «דוח» | The order of the work | owner, consultant | yes |
| «בחירת קובצי חשבוניות» | Several images or PDFs, read one at a time; each is approved separately; up to 100 | owner, consultant; open diagnosis | yes |
| «דילוג על הקובץ» | Skips the current file | owner, consultant | inside the reading flow |
| «מחירי התפריט כוללים מע״מ», «אחוז מע״מ» | How menu prices are read | owner, consultant; menu tab | another tab |
| Paste box, «קריאת התפריט» | AI reads dishes and prices from pasted text | owner, consultant; menu tab | another tab |
| Menu rows, «קישור למנה», «שמירת התפריט» | Link each row to an app dish to get its cost; save | owner, consultant; menu tab | another tab |
| Report table, «ממצאים», price moves, «הדפסה» | Cost, gross margin, suggested price | owner, consultant; after a saved menu | only after data exists |

## Flow

1. «חשבוניות»: choose files and approve each one.
2. «תפריט ומחירים»: paste the menu, «קריאת התפריט», fill missing prices, link dishes, «שמירת התפריט».
3. «דוח»: read and «הדפסה».
4. «סימון כהושלם».

## Good to know

- Approving an invoice saves its prices to the business's products, not only to the diagnosis.
- A row without a linked dish that has a cost shows «אין עלות».
- A finished diagnosis is locked until «פתיחה מחדש».
- A row with «חסר מחיר» blocks saving the menu.

## Tour

```json
{
  "readyAnchor": "diagnosis-tabs",
  "steps": [
    {"anchor":null,"on":"src/app/pages/diagnosis/components/diagnosis-workspace/diagnosis-workspace.component.html:1 page","title":"שלושה שלבים","text":"מעלים חשבוניות, שומרים תפריט עם מחירים ומקבלים דוח."},
    {"anchor":"diagnosis-tabs","on":"src/app/pages/diagnosis/components/diagnosis-workspace/diagnosis-workspace.component.html:29 tabs","title":"העלות מהקישור","text":"ב״תפריט ומחירים״ מקשרים כל שורה למנה, אחרת אין לה עלות בדוח."},
    {"anchor":"diagnosis-invoices","on":"src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.html:15 choose files button","title":"מחירים מתעדכנים","text":"אישור חשבונית כאן מעדכן את מחירי המוצרים של העסק."},
    {"anchor":"diagnosis-done","on":"src/app/pages/diagnosis/components/diagnosis-workspace/diagnosis-workspace.component.html:17 done toggle","title":"נעילת האבחון","text":"״סימון כהושלם״ נועל את האבחון עד ״פתיחה מחדש״."}
  ]
}
```
