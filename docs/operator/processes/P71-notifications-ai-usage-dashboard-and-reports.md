---
id: "P71"
title: "Notifications, AI usage, dashboard and reports"
area: "J Settings, business, team, taxonomy"
actions: ["R5"]
entities: ["notifications"]
routes: ["/dashboard","GET /stats/business","/stats/report","GET /notifications","POST /notifications/read-all|:id/read","/report","GET /ai/usage","GET /business/usage-report"]
risk: "R"
skill: "stock-and-prices"
---
# P71 Notifications, AI usage, dashboard and reports (read)
- `/dashboard` (`GET /stats/business`, `/stats/report`), bell (`GET /notifications`, `POST /notifications/read-all|:id/read`), `/report`, `GET /ai/usage`, `GET /business/usage-report`. Risk `R`.
- Assistant (plan 1056): tool `business_numbers` (row R5) gives what `GET /stats/business` gives this member.
