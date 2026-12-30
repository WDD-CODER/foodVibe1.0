---
id: "waste"
title: "פסולת"
area: "inventory"
routes: ["/inventory/waste"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P28"]
priority: 1
live: false
---
# Waste

Record what was thrown away and why, and see where the waste comes from. Used during the working day.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "מוצר" / "הכנה" / "מנה" | What kind of thing was thrown; the list "מה נזרק" follows | all | obvious |
| "כמות", unit, "סיבה", "עמדה", "תאריך", "הערה" | The entry. A preparation or dish brings its own station. The date goes back up to 30 days | all | obvious |
| "שמור פסולת" | Saves the entry. A product is taken off the stock, and a line shows what is left | all | yes |
| Stock line | "המלאי של … עכשיו"; for a counted product it links to the par screen | all | only after data exists |
| "היום" list | Today's entries; the bin icon cancels one and returns the quantity to stock | cancel: staff only their own | only after data exists |
| "דוח פסולת" periods | Today, 7 or 30 days, by reason, station and item | all | obvious |
| Cost figures | At today's prices | owner, consultant | only after data exists |
| Export (download icon) | Preview, then export or print the report | all | obvious |

## Flow

1. Choose the kind and the item.
2. Set the amount, the reason and, if relevant, station, date and note.
3. Press "שמור פסולת".
4. A mistake made today: cancel it in the "היום" list.
5. Review "דוח פסולת" from time to time.

## Good to know

- Only a product changes the stock; a preparation or a dish is recorded only (P28).
- "ארוחת צוות" and "על חשבון הבית" are counted apart from real spoilage.
- An entry saved with an earlier date does not appear in "היום", so it cannot be cancelled on this screen.

## Tour

```json
{
  "readyAnchor": "waste-save",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inventory/components/waste/waste.component.html:1 screen","title":"רישום פסולת","text":"כאן רושמים מה נזרק ולמה, ורואים מאיפה באה הפסולת."},
    {"anchor":"waste-save","on":"src/app/pages/inventory/components/waste/waste.component.html:121 save button","title":"ירידה מהמלאי","text":"שמירת פסולת של מוצר מורידה את הכמות מהמלאי; הכנה ומנה רק נרשמות."}
  ]
}
```
