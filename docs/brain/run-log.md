# Run log

One row per orchestrator run, written by `node scripts/orch-state.mjs finish` from the run's `status.json` — never by hand. `orch-readiness` reads the last three rows (a reason that parked a plan in two of them is asked about before the run starts), and the run report ends with a trend line from them (`node scripts/orch-state.mjs trend`). The `✗` columns of a run are filled by the next `finish`, from `decision-log.md` (a log row belongs to the run whose plan list holds its plan number); the newest run's stay `-` until then. The table keeps the 20 newest rows; older ones are rolled into one `Earlier (N runs): …` line above it.

Earlier (121 runs): plans 304 · merged 276 · parked 24 · fix rounds 127 · escalations 66 · gate fails 50 · ✗ 14 · checker misses 0 — per run: plans 2.51 · parked 0.2 · fix rounds 1.05 · ✗ per plan 0.05

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-26 | biz-fixes | 748,749,750 | 3 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-25 | house-style-ui | 743,744,745,746 | 4 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-26 | house-style-finish | 758 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | biz-house | 759 | 1 | 0 | - | 1 | 1 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | biz-house2 | 762 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-26 | repo-polish | 738 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
Earlier (116 runs): plans 271 · merged 247 · parked 21 · fix rounds 130 · escalations 58 · gate fails 50 · ✗ 14 · checker misses 0 — per run: plans 2.34 · parked 0.18 · fix rounds 1.12 · ✗ per plan 0.05
Earlier (117 runs): plans 272 · merged 248 · parked 21 · fix rounds 130 · escalations 58 · gate fails 50 · ✗ 14 · checker misses 0 — per run: plans 2.32 · parked 0.18 · fix rounds 1.11 · ✗ per plan 0.05

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-25 | live-ready | 736,737,738 | 2 | 1 | fix-rounds | 6 | 3 | 2 | ok | 0 | 0 | 0 |
| 2026-11-27 | live-fix | 761 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | biz-final | 763 | 1 | 0 | - | 0 | 1 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | md-1 | 765,767 | 2 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-28 | md-2a | 766,772 | 1 | 1 | other | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-28 | md-img | 773 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-28 | md-lean | 774,775 | 2 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-29 | md-editor | 769 | 1 | 0 | - | 1 | 1 | 0 | ok | 0 | 0 | 0 |
| 2026-11-29 | md-sheet | 777 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-02 | pilot-w1 | 788,793,794,795,796,800 | 6 | 0 | - | 1 | 4 | 3 | ok | 0 | 0 | 0 |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | 0 | 0 | 0 |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-03 | pilot-w2 | 789,790,791,792,797,798,799,801,802,803,818 | 11 | 0 | - | 2 | 4 | 3 | ok | - | - | - |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | 0 | 0 | 0 |
| 2026-12-02 | cleanup-w2 | 784 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-02 | pilot-w1 | 788,793,794,795,796,800 | 6 | 0 | - | 1 | 4 | 3 | ok | 0 | 0 | 0 |
| 2026-12-03 | rs-polish | 786,812,816,819,820 | 5 | 0 | - | 4 | 2 | 0 | ok | 0 | 0 | 0 |
| 2026-12-03 | pin-fix | 814 | 1 | 0 | - | 0 | 0 | 0 | failed | 0 | 0 | 0 |
| 2026-12-02 | img-off | 808,813 | 2 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-11-27 | rs-console | 751,752,753,754,755,756,757 | 7 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-03 | style-qa | 817 | 1 | 0 | - | 2 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-03 | sched-gh | 822 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 |
| 2026-12-03 | qa-seed | 823 | 1 | 0 | - | 0 | 0 | 0 | ok | - | - | - |
