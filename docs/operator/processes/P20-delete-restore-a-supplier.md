---
id: "P20"
title: "Delete / restore a supplier"
area: "C Suppliers, ordering, purchase orders, receiving"
actions: ["C3.trash","C3.restore"]
entities: ["suppliers"]
routes: ["/trash","DELETE /data/suppliers/:id"]
risk: "D"
skill: "suppliers"
---
# P20 Delete / restore a supplier
- UI: the delete action of the list/edit page; `/trash` "שחזר מהאשפה". Data: soft `DELETE /data/suppliers/:id` pulls the supplier's price rows out of every product and stores them in `unlinkedFromProducts` (`generic.js:1600-1602`, `delete-links.js`); restore puts them back (`:583-587`). Bulk delete is hard (`:1483-1515`) and forgets. Existing purchase orders keep `supplierName`. Risk `D`. Skill: say how many product prices will detach.
