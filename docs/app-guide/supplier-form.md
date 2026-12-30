---
id: "supplier-form"
title: "הוסף ספק"
area: "purchasing"
routes: ["/suppliers/add","/suppliers/edit/:id"]
query: null
modules: []
roles: ["owner","consultant","staff"]
processes: ["P18","P19"]
priority: 2
live: false
---
# Supplier form

Add a supplier or change one: contact details and the ordering terms that the order screens use.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| "שם", "איש קשר", "טלפון", "אימייל" | Contact details; the name must be unique. The phone is used for WhatsApp orders | all | obvious |
| "שעה אחרונה להזמנה" | After it the supplier takes no orders for the next day | all | yes |
| "מינימום הזמנה" | Orders below it get a warning | all | yes |
| "זמן אספקה", "ימי משלוח" | Set the next delivery date of an order | all | yes |
| Source file button | The file this supplier was imported from | owner, consultant | rare |
| "שמור" | Saves; after adding, the list opens searched to the new name | locked for staff | obvious |

## Flow

1. Type the name and phone.
2. Fill delivery days, lead time, cut-off hour and minimum order.
3. Press "שמור". If the form was opened from another screen, it returns there.

## Good to know

- Staff can open the form but every field is read only.
- Without delivery days the ordering screen shows no next delivery date.
- There is no delete button here; deleting is in the list.

## Tour

```json
{
  "readyAnchor": "supplier-days",
  "steps": [
    {"anchor":null,"on":"src/app/pages/suppliers/components/supplier-form/supplier-form.component.html:1 screen","title":"פרטי ספק","text":"כאן שומרים איך להשיג את הספק ומתי ובכמה אפשר להזמין ממנו."},
    {"anchor":"supplier-days","on":"src/app/pages/suppliers/components/supplier-form/supplier-form.component.html:63 delivery days section","title":"מועד האספקה","text":"ימי המשלוח, זמן האספקה והשעה האחרונה קובעים את ״אספקה הבאה״ בהזמנה.","ownerOnly":true},
    {"anchor":"supplier-minimum","on":"src/app/pages/suppliers/components/supplier-form/supplier-form.component.html:55 minimum order field","title":"מינימום הזמנה","text":"הזמנה לפי המלאי שנמוכה מהסכום הזה תקבל אזהרה.","ownerOnly":true}
  ]
}
```
