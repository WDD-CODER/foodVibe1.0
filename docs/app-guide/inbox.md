---
id: "inbox"
title: "שיחות עם לקוחות"
area: "frontdesk"
routes: ["/inbox", "/inbox/:id"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant", "staff"]
processes: ["P54", "P51"]
priority: 1
live: true
---
# Inbox
The WhatsApp conversations with customers. People come here to see what the assistant answered and to take over.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| סימולטור | Opens the test chat (`simulator`) | owner, consultant, platform admin | yes |
| מה העוזר עשה | Opens the assistant's log (`assistant`) | owner, consultant, platform admin | obvious |
| List filters (הכל, mine, assistant, test) | Which conversations show; unread ones are first | all | obvious |
| אני עונה | Takes the conversation from the assistant | all | yes |
| החזרה לעוזר | The assistant answers again | all, when a person holds it | yes |
| סגירת השיחה | Closes it | all, when a person holds it | only after data exists |
| Linked request or booking, פתיחה | Jumps to it | all | only after data exists |
| Reply box, שליחה | Sends a WhatsApp message to the customer | all | yes |
| Template message | The only option 24 hours after the customer's last message | all | only after data exists |
| הצעת העוזר: הצע תשובה / שליחה / עריכה | A drafted answer; שליחה sends it as is | all | only after data exists |
| Fix on an assistant message (תיקון התשובה) | Saves the right answer to the business knowledge; the assistant uses it at once | all | only after data exists |

## Flow
1. Open an unread conversation.
2. To answer yourself press אני עונה, write, and press שליחה.
3. When done press החזרה לעוזר or סגירת השיחה.
4. If the assistant was wrong, press תיקון התשובה and write the right answer; the assistant uses it from the next message.

## Good to know
- Enter sends on a computer; Shift+Enter starts a new line.
- A client marked לא ליצור קשר cannot be written to.

## Tour

```json
{
  "readyAnchor": "inbox-body",
  "steps": [
    {"anchor":null,"on":"src/app/pages/inbox/inbox.page.html:19 whole screen","title":"שיחות עם לקוחות","text":"כאן רואים את שיחות הוואטסאפ ואת התשובות של העוזר."},
    {"anchor":"inbox-body","on":"src/app/pages/inbox/inbox.page.html:18 .ibx-body","title":"מי עונה","text":"פותחים שיחה: ״אני עונה״ עוצר בה את העוזר, ו״החזרה לעוזר״ מחזיר אותו."},
    {"anchor":"inbox-body","on":"src/app/pages/inbox/inbox.page.html:18 .ibx-body","title":"הודעה אמיתית","text":"״שליחה״ שולחת וואטסאפ ללקוח. אחרי 24 שעות אפשר רק הודעת תבנית."}
  ]
}
```
