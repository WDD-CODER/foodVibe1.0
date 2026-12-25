---
id: "P33"
title: "Notes, deposit and payments, crew and labour"
area: "E Events, quotes, logistics, tables"
actions: ["E4"]
entities: ["menuEvents"]
routes: ["POST|PUT|DELETE /events/:id/notes"]
risk: "S"
skill: null
---
# P33 Notes, deposit and payments, crew and labour (event money and people)
- Notes: `POST|PUT|DELETE /events/:id/notes` (any member adds; author edits/deletes; ≤2000 chars; delete is hard). Payments (money): generic PUT of `payments[]` `{_id, amount>0, dueDate?, paidDate?, method ∈ cash|transfer|card|bit|paybox|cheque|other (Hebrew מזומן, העברה בנקאית, כרטיס אשראי, ביט, פייבוקס, שיק, אחר), note}` and `deposit {amount?, date?}`; `paidDate` set = received. Crew (`crew[]`: `{id, name, roleKey?, roleName?, phone?, callTime HH:MM, note}` — roster, never pay) and labour (`labour[]` `{roleKey, roleName, count 1..500, hours?, rate (money), unit hour|event}`; roles come from `settings.labourRates`, P67). Risk `S`-money for payments/labour/deposit; crew `S`.
