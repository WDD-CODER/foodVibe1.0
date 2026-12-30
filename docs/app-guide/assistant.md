---
id: "assistant"
title: "מה העוזר עשה"
area: "frontdesk"
routes: ["/frontdesk/assistant", "/frontdesk/assistant/runs/:id"]
query: null
modules: ["frontdesk"]
roles: ["owner", "consultant"]
processes: ["P55"]
priority: 3
live: false
---
# Assistant log
What the assistant did with each customer message, step by step, how it works, and which settings change it.

## On the screen
| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| Three tabs: handled messages, how it works, what you can change | Switches the view | owner, consultant, platform admin | minor |
| רענון, filters, שיחות בדיקה | Reload and narrow; test chats are a separate list | same | obvious |
| Run row | Opens the steps, times and reasons | same | only after data exists |
| לשיחה | Opens the conversation | same | only after data exists |
| Settings table, לשנות | Opens the screen where a setting is changed | same | inside a tab |
| Engine numbers, full AI request, code location | Technical details and editing | platform admin | rare |

## Flow
1. Open a message the assistant handled badly.
2. Find the step that stopped or failed.
3. Change the setting, or add knowledge.
4. Try again in `simulator`.

## Good to know
- Records may be deleted after 30 days.
- The link is in the header of שיחות עם לקוחות and of the simulator.

## Tour

No tour: the page explains itself, and it is a log people open once in a while.
