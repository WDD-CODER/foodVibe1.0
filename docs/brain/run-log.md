# Run log

One row per orchestrator run, written by `node scripts/orch-state.mjs finish` from the run's `status.json` — never by hand. `orch-readiness` reads the last three rows (a reason that parked a plan in two of them is asked about before the run starts), and the run report ends with a trend line from them (`node scripts/orch-state.mjs trend`). The `✗` columns of a run are filled by the next `finish`, from `decision-log.md` (a log row belongs to the run whose plan list holds its plan number); the newest run's stay `-` until then. The table keeps the 20 newest rows; older ones are rolled into one `Earlier (N runs): …` line above it.

Earlier (110 runs): plans 260 · merged 237 · parked 20 · fix rounds 128 · escalations 54 · gate fails 46 · ✗ 14 · checker misses 0 — per run: plans 2.36 · parked 0.18 · fix rounds 1.16 · ✗ per plan 0.05

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-27 | lineage | 771 | 1 | 0 | - | 0 | 0 | 0 | failed | 0 | 0 | 0 |
| 2026-11-25 | biz-numbers | 722,723,724,725,726,727,728,729 | 7 | 1 | other | 2 | 4 | 4 | ok | 0 | 0 | 0 |
Earlier (156 runs): plans 382 · merged 350 · parked 27 · fix rounds 152 · escalations 84 · gate fails 66 · ✗ 14 · checker misses 0 — per run: plans 2.45 · parked 0.17 · fix rounds 0.97 · ✗ per plan 0.04
Earlier (121 runs): plans 304 · merged 276 · parked 24 · fix rounds 127 · escalations 66 · gate fails 50 · ✗ 14 · checker misses 0 — per run: plans 2.51 · parked 0.2 · fix rounds 1.05 · ✗ per plan 0.05
Earlier (126 runs): plans 312 · merged 285 · parked 23 · fix rounds 129 · escalations 66 · gate fails 49 · ✗ 14 · checker misses 0 — per run: plans 2.48 · parked 0.18 · fix rounds 1.02 · ✗ per plan 0.04

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
Earlier (91 runs): plans 234 · merged 211 · parked 20 · fix rounds 104 · escalations 48 · gate fails 33 · ✗ 14 · checker misses 0 — per run: plans 2.57 · parked 0.22 · fix rounds 1.14 · ✗ per plan 0.06

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-26 | biz-fixes | 748,749,750 | 3 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-25 | house-style-ui | 743,744,745,746 | 4 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-26 | house-style-finish | 758 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | biz-house | 759 | 1 | 0 | - | 1 | 1 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | biz-house2 | 762 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-26 | repo-polish | 738 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-25 | biz-722 | 722 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-25 | live-ready | 736,737,738 | 2 | 1 | fix-rounds | 6 | 3 | 2 | ok | 0 | 0 | 0 |
| 2026-11-27 | live-fix | 761 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | biz-final | 763 | 1 | 0 | - | 0 | 1 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | md-1 | 765,767 | 2 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-28 | md-2a | 766,772 | 1 | 1 | other | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-28 | md-img | 773 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-28 | md-lean | 774,775 | 2 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-29 | md-editor | 769 | 1 | 0 | - | 1 | 1 | 0 | ok | 0 | 0 | 0 |
| 2026-11-29 | md-sheet | 777 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | 0 | 0 | 0 |
| 2026-12-02 | cleanup-w2 | 784 | 1 | 0 | - | 0 | 0 | 0 | ok | - | - | - |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-02 | pilot-w1 | 788,793,794,795,796,800 | 6 | 0 | - | 1 | 4 | 3 | ok | 0 | 0 | 0 |
| 2026-12-03 | rs-polish | 786,812,816,819,820 | 5 | 0 | - | 4 | 2 | 0 | ok | - | - | - |
| 2026-12-02 | pilot-w1 | 788,793,794,795,796,800 | 6 | 0 | - | 1 | 4 | 3 | ok | 0 | 0 | 0 |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | 0 | 0 | 0 |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-03 | pin-fix | 814 | 1 | 0 | - | 0 | 0 | 0 | failed | - | - | - |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | 0 | 0 | 0 |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-02 | img-off | 808,813 | 2 | 0 | - | 0 | 0 | 0 | ok | - | - | - |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804,805,807,809,810,811 | 13 | 0 | - | 4 | 2 | 0 | ok | - | - | - |
| 2026-12-02 | pilot-w1 | 788,793,794,795,796,800 | 6 | 0 | - | 1 | 4 | 3 | ok | - | - | - |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | - | - | - |
| 2026-11-27 | rs-console | 751,752,753,754,755,756,757 | 7 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | - | - | - |
