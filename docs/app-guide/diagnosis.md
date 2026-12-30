---
id: "diagnosis"
title: "אבחון"
area: "business"
routes: ["/diagnosis"]
query: null
modules: ["consultant_diag"]
roles: ["owner","consultant"]
processes: ["P66"]
priority: 3
live: false
---

# Diagnoses

The list of diagnoses of the active business and the form that starts a new one. A consultant comes here after switching to a client's business.

## On the screen

| Feature | What it does | Who sees it | In the tour |
| --- | --- | --- | --- |
| «שם האבחון» | Name of the new diagnosis; needed before creating | owner, consultant | obvious |
| «תקופה בימים» | 30 to 365 days (default 60): how far back the report looks for price moves | owner, consultant | minor |
| «יצירת אבחון» | Creates it and opens it | owner, consultant | obvious |
| List with name, date, status | Opens a diagnosis | owner, consultant | only after data exists |

## Flow

1. Type a name, set the period, press «יצירת אבחון».
2. Work in the diagnosis: invoices, menu, report (`/diagnosis/:id`).

## Good to know

- The module is the consultant's own; the client's modules do not matter while acting in a client's business.
- There is no delete on this screen, and the period cannot be changed here after creating.

## Tour

No tour: a consultant opens it to start a check; what surprises is explained inside the check itself.
