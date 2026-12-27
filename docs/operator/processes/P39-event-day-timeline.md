---
id: "P39"
title: "Event day timeline"
area: "E Events, quotes, logistics, tables"
actions: ["E7"]
entities: ["menuEvents"]
routes: ["/day-schedule"]
risk: "S"
skill: null
---
# P39 Event day timeline
- `timeline[≤20]` of `{_id, key ∈ prep|loading|departure|arrival|setup|serving|teardown|return|custom, label (custom needs it), time HH:MM, note≤120}` saved with the event (generic PUT). `/day-schedule` shows all events of a day with overlaps (`day_schedule_overlap`). Risk `S`.
