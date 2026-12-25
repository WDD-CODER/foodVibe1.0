---
id: "P67"
title: "Business settings"
area: "J Settings, business, team, taxonomy"
actions: ["J2"]
entities: ["businesses"]
routes: ["/settings","PUT /api/v1/business/settings"]
risk: "S"
skill: null
---
# P67 Business settings (owner only; consultant denied)
- UI: `/settings` (settings tab). Data: `PUT /api/v1/business/settings` (`business.js:69`). Fields (`business.schema.ts:41-60`; defaults `BUSINESS_SETTINGS_DEFAULTS`): `profitTargetPct` 0..<100 (25), `safetyMarginPct` 0..<100 (10), `overrunThresholdPct` >0..100 (10), `priceRiseAlertPct` (5), `vatRatePct` 0..100 (18), `dealerType` `murshe|patur|company` (`murshe`; `patur` counts costs gross, `:21-22`), `monthTargets` (five %), `deliveryCommission {woltPct, tenBisPct}`, `labourRates[≤20]` `{key, name, rate, unit hour|event}` unique keys and names. Whole-object PUT (the older keys that a form omits keep the stored value, `business.js:46`). Risk `S`-strong (changes every price/cost calculation). Money type `businesses` (`settings`, `baseline`).
