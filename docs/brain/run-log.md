# Run log

One row per orchestrator run, written by `node scripts/orch-state.mjs finish` from the run's `status.json` — never by hand. `orch-readiness` reads the last three rows (a reason that parked a plan in two of them is asked about before the run starts), and the run report ends with a trend line from them (`node scripts/orch-state.mjs trend`). The `✗` columns of a run are filled by the next `finish`, from `decision-log.md` (a log row belongs to the run whose plan list holds its plan number); the newest run's stay `-` until then. The table keeps the 20 newest rows; older ones are rolled into one `Earlier (N runs): …` line above it.

Earlier (140 runs): plans 332 · merged 302 · parked 26 · fix rounds 138 · escalations 73 · gate fails 52 · ✗ 14 · checker misses 0 — per run: plans 2.37 · parked 0.19 · fix rounds 0.99 · ✗ per plan 0.04

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan | Merged plans | Caused by |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-29 | md-sheet | 777 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
Earlier (141 runs): plans 333 · merged 303 · parked 26 · fix rounds 138 · escalations 73 · gate fails 52 · ✗ 14 · checker misses 0 — per run: plans 2.36 · parked 0.18 · fix rounds 0.98 · ✗ per plan 0.04

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan | Merged plans | Caused by |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02 | pilot-w1 | 788,793,794,795,796,800 | 6 | 0 | - | 1 | 4 | 3 | ok | 0 | 0 | 0 | - | - |
| 2026-12-02 | cleanup-w1 | 779,780,781,782,783,785,787,804 | 7 | 1 | other | 1 | 1 | 0 | - | 0 | 0 | 0 | - | - |
| 2026-11-27 | rs-fix | 760 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | pilot-w2 | 789,790,791,792,797,798,799,801,802,803,818 | 11 | 0 | - | 2 | 4 | 3 | ok | 0 | 0 | 0 | - | - |
| 2026-12-02 | cleanup-w2 | 784 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | rs-polish | 786,812,816,819,820 | 5 | 0 | - | 4 | 2 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | pin-fix | 814 | 1 | 0 | - | 0 | 0 | 0 | failed | 0 | 0 | 0 | - | - |
| 2026-12-02 | img-off | 808,813 | 2 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-11-27 | rs-console | 751,752,753,754,755,756,757 | 7 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | style-qa | 817 | 1 | 0 | - | 2 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | sched-gh | 822 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | qa-seed | 823 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-04 | pilot-1c | 836,837,838,839,840,842 | 6 | 0 | - | 3 | 3 | 1 | ok | 0 | 0 | 0 | - | - |
| 2026-12-04 | pilot-1b | 827,828,829,830,831,832,833,834 | 8 | 0 | - | 4 | 3 | 4 | ok | 0 | 0 | 0 | - | - |
| 2026-12-04 | pilot-auth | 870,871,872,873 | 4 | 0 | - | 1 | 3 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-05 | pilot-w2cat | 843,844,845,846,847,848,849,850,851,852,853,854,855,856 | 0 | 1 | other | 0 | 1 | 1 | - | 0 | 0 | 0 | - | - |
| 2026-12-06 | pilot-demo | 876 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | 876 | - |
| 2026-12-07 | pilot-fix1 | 877 | 1 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 | 877 | - |
| 2026-12-07 | pilot-w3 | 857,858,859,860,861,862,863,864,865,866,867,868,869,875 | 12 | 2 | other,fix-rounds | 10 | 5 | 4 | ok | - | - | - | 857,858,859,861,862,864,865,866,867,868,869,875 | - |
| 2026-12-06 | pilot-w3 | 858,865,866,868,875 | 5 | 0 | - | 2 | 1 | 1 | ok | 0 | 0 | 0 | - | - |
| 2026-12-06 | pilot-demo | 876 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | 876 | - |
| 2026-12-07 | pilot-fix1 | 877 | 1 | 0 | - | 1 | 0 | 0 | ok | 0 | 0 | 0 | 877 | - |
| 2026-12-07 | pilot-fix2b | 885 | 1 | 0 | - | 0 | 1 | 0 | ok | - | - | - | 885 | - |
