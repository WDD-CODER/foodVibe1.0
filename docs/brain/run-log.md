# Run log

One row per orchestrator run, written by `node scripts/orch-state.mjs finish` from the run's `status.json` — never by hand. `orch-readiness` reads the last three rows (a reason that parked a plan in two of them is asked about before the run starts), and the run report ends with a trend line from them (`node scripts/orch-state.mjs trend`). The `✗` columns of a run are filled by the next `finish`, from `decision-log.md` (a log row belongs to the run whose plan list holds its plan number); the newest run's stay `-` until then. The table keeps the 20 newest rows; older ones are rolled into one `Earlier (N runs): …` line above it.

Earlier (168 runs): plans 420 · merged 374 · parked 29 · fix rounds 165 · escalations 99 · gate fails 66 · ✗ 21 · checker misses 7 — per run: plans 2.5 · parked 0.17 · fix rounds 0.98 · ✗ per plan 0.05

| Date | Run | Plans | Merged | Parked | Parked reasons | Fix rounds | Escalations | Gate fails | Final gate | ✗ | Checker misses | ✗ per plan | Merged plans | Caused by |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-28 | md-2a | 766,772 | 1 | 1 | other | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-11-28 | md-img | 773 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-11-28 | md-lean | 774,775 | 2 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-11-29 | md-editor | 769 | 1 | 0 | - | 1 | 1 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-11-29 | md-sheet | 777 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | - | - |
| 2026-12-03 | style-w2 | 821,824 | 1 | 1 | other | 2 | 0 | 0 | - | 0 | 0 | 0 | - | - |
| 2026-12-12 | pilot-w3 | 857,858,859,860,861,862,863,864,865,866,867,868,869,874,875,881,882,884,886,888,889,890,891,892,893,894,895,896,897 | 26 | 2 | fix-rounds | 21 | 13 | 8 | ok | 0 | 0 | 0 | 857,858,859,860,861,862,863,864,865,866,867,868,869,875,881,882,884,886,889,890,891,892,893,894,895,896 | 791,872,797,881,536,805,863,626,882,885,883,884,363,364,851,852,847 |
| 2026-12-15 | style-w3 | 898,899,900,901 | 2 | 1 | fix-rounds | 7 | 3 | 4 | ok | 0 | 0 | 0 | 898,900 | - |
| 2026-12-17 | readiness-fixes | 913,914,916,925,926,927,928,929,930 | 9 | 0 | - | 4 | 1 | 3 | ok | 1 | 1 | 0.11 | 913,914,916,925,926,927,928,929,930 | - |
| 2026-12-21 | readiness-fixes-4 | 915,918,919,921,922,923,931,932,934,936,937,938,942,943,944,945,946,948,949,950,952,953,954,957,959,960,961,962,963,964,965,966,967,968,969,970,971,972,973,980,981,982,983 | 39 | 2 | environment,fix-rounds | 18 | 13 | 0 | ok | 1 | 1 | 0.02 | 915,918,919,921,922,923,931,932,934,936,937,938,942,943,944,945,946,948,949,950,952,953,954,957,959,960,961,962,963,964,965,966,967,968,969,971,981,982,983 | 917,915,914,933,931 |
| 2026-12-24 | style-fixes-1 | 1000,1001,1002,1003,984,985,986,987,988,989,990,991,992,993,994,995,996,997,998,999 | 20 | 0 | - | 3 | 1 | 1 | failed | 1 | 1 | 0.05 | 1000,1001,1002,1003,984,985,986,987,988,989,990,991,992,993,994,995,996,997,998,999 | 932,989 |
| 2026-12-24 | run-1004 | 1004,1005 | 2 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | 1004,1005 | 999 |
| 2026-12-25 | run-1006 | 1006,1007,1008,1009 | 3 | 1 | fix-rounds | 2 | 1 | 1 | - | 0 | 0 | 0 | 1006,1007,1008 | - |
| 2026-12-26 | run-1010 | 1010,1011,1012,1013,1014,1015,1016,1017,1018 | 9 | 0 | - | 7 | 2 | 0 | ok | 0 | 0 | 0 | 1010,1011,1012,1013,1014,1015,1016,1017,1018 | - |
| 2026-12-27 | op-1023 | 1023,1024,1025 | 2 | 1 | fix-rounds | 3 | 1 | 0 | ok | 0 | 0 | 0 | 1023,1024 | - |
| 2026-12-27 | run-1028 | 1028 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | 1028 | 917 |
| 2026-12-28 | run-1030 | 1030 | 1 | 0 | - | 0 | 0 | 0 | ok | 0 | 0 | 0 | 1030 | 917 |
| 2026-12-29 | run-1020 | 1020 | 1 | 0 | - | 2 | 1 | 2 | ok | 0 | 0 | 0 | 1020 | - |
| 2026-12-29 | onboarding-tour | 1031,1032 | 2 | 0 | - | 4 | 0 | 1 | ok | 0 | 0 | 0 | 1031,1032 | - |
| 2027-01-02 | assistant | 1054,1055,1056,1057,1058,1059 | 4 | 1 | other | 2 | 0 | 0 | - | - | - | - | 1054,1055,1056,1057 | - |
