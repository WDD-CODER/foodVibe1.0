# FoodVibe — Agent Workflow Map

> Purpose: precise, hand-off-ready inventory of every workflow, command, skill, hook,
> script, rule source, and state store in this project, plus how they connect.
> Written for a visualization agent — every node is a real file path; every edge is
> labeled `invokes`, `loads`, `reads`, `writes`, `gates`, or `triggers`.
> Snapshot date: 2026-07-21 (Plan 298 update — Cursor parity fixes; original snapshot 2026-07-20).

---

## 1. Roles (three-agent workflow)

| Role | Who | Responsibility |
| --- | --- | --- |
| Human Director | The user | Approves plans, validates jobs (`done` / ship `Y`), answers gates |
| Architect | Claude.ai (default; Claude Code/Cursor on explicit override) | Produces Plan Contracts via `/plan`-style scoping. Read-only against the app |
| Contractor | Cursor (or Claude Code) | Executes **one milestone at a time** from the saved plan, writes `sessions/[date].md`, stops |
| Reviewer | Claude Code via `/review-it` | Checks milestone vs Plan Contract. Report-only, never fixes, never commits |
| Shipping agent | Whichever agent runs `/ship` | Build gate → review → commit approval → merge gate → brain capture |

Rule: **a job is never done until every Done-when item is validated** — `[auto]` by agent evidence, `[human]`/untagged by the Human (`docs/agent/job-validation.md`).

---

## 2. Rule sources (precedence roots)

| File | Scope | Notes |
| --- | --- | --- |
| `AGENTS.md` | Both agents | Single source of truth: hard rules, skill triggers, standards index, job validation, Plan Contracts |
| `CLAUDE.md` | Claude Code only | Imports `AGENTS.md` + addendum: branch guard, session hooks, "Yes chef!" gate |
| `.cursor/rules/*.mdc` (21 files) | Cursor only | Two `alwaysApply: true` rules: `save-plan-must-use-skill.mdc`, `contractor-role.mdc` (role/execution-protocol/handoff — folded in from the now-deleted root `.cursorrules`, see `.claude/reports/cursor-claude-parity-audit.md` §0.2). The rest are glob- or Agent-Requested-triggered skill/convention mirrors. |
| `docs/agent/` (9 files) | Both, load-on-demand | conventions, standards-angular/-security/-domain/-backend/-git, brain-capture, job-validation, pr-check-fix-loop |
| `_shared/tech-stack.md` | Both | Stack detail |
| `docs/brain/` | Both | Second brain: `index.md`, `invariants.md` (architecture invariants the `--arch` gate checks), `gotchas.md` (index) + `gotchas/` (domain files), `patterns/`, `decisions/` (ADRs), `glossary.md`, `projectbrief.md`, `how-it-works.md` |

Cursor rule files (10 original + 1 role rule + 10 skill-enforcement rules added by Plan 298):
`angular-component-structure`,
`auth-and-logging-must-use-skill`, `brain-memory-session-start`,
`breadcrumbs-must-use-skill`, `brief-detection-must-use-skill`, `contractor-role`,
`core-angular`,
`git-commit-must-use-skill`, `github-sync-must-use-skill`,
`lucide-icons-must-register-in-app-config`, `preflight-must-use-skill`, `save-plan-must-use-skill`,
`scss-styling-must-use-cssLayer`, `security`, `techdebt-must-use-skill`, `translation`,
`worktree-setup-must-use-skill` (`.mdc` each).

---

## 3. Commands — Claude Code (`.claude/commands/`)

### Core plan/execute/ship pipeline

| Command | Invokes / loads | Reads | Writes |
| --- | --- | --- | --- |
| `/plan` | loads `.claude/references/prd-template.md`, `hld-template.md`, `_shared/*`, `docs/agent/*` (path-scoped) | codebase (read-only) | Plan Contract under `plans/` |
| `/feat` | invokes `/plan` then `/review-it`; loads `standards-angular.md`, `standards-domain.md`, `_shared/tech-stack.md` | — | product code (via Contractor milestones) |
| `/fix` | bug-fix path (analog of `/feat` for fixes) | — | product code |
| `/refactor` | refactor path | — | product code |
| `/brief` | see §6 flow F2; syncs parent plan via save-plan Phase 4 | `git diff/log`, `.claude/todo.md` (retroactive mode) | `.claude/sessions/{session-id}/brief.md` |
| `/review-it` | Reviewer protocol; runs `scripts/ship-prep.mjs --gate` (the project checks), the `orch-check-*` finders and `orch-verify` (`docs/agent/agent-roles.md`), each with its checker `LESSONS` and `RULES` from the main folder's `orch-state.mjs context`; also `/ship` Phase 2 on a plan branch | the branch diff against `origin/main`, its plan in `plans/` | verdict in chat only (never `[x]`, never commits) |
| `/ship` | Phase 0 classifies FAST/ULTRA-TRIVIAL/REGULAR first (`/ship fast`\|`regular` overrides); Phase 1 is `ship-prep.mjs --gate` (build, lint, tests on REGULAR, ledger, override check — in code); REGULAR on a plan branch reviews by `review.ship`: `checkers` (the default) runs the `/review-it` checker pipeline, `reviewer` runs `scripts/lib/plan-review.mjs`, `light` runs `/review` (`fast` keeps `/review` unless the diff is sensitive); unless `review.learn` is `off`, shows the decisions as one numbered list and grades by exception (`decision-log.mjs exception-list --plan` / `grade --list --mark`, never waiting; no reply → `--no-reply`) and proposes brain entries; runs `scripts/session-manifest-ship.py` (multi-worktree), `scripts/brain-review-check.mjs --scope=full` (feature-complete path) | brief Done-when | commit; marks `.claude/todo.md` + plan `[x]`; `docs/brain/**` (`review.learn` not `off`: auto-writes on `Y`, unless `no brain`; skipped by default on FAST/ULTRA-TRIVIAL) |
| `/orchestrate` | opt-in: `scripts/run-plans.mjs` (dry run first, then the line for the Human, `start` in the background), which runs `orch-state.mjs` / `orch-preflight.mjs`, `orch-builder` and `plan-reviewer` (`docs/agent/orchestrator.md`); one final gate on the run branch, the decisions numbered `D1…Dn` | the named plans, `plan-order.mjs --json`, the run branch's merge subjects, `docs/brain/agent-rules.md` (builders) | merges into `orch/<run>` only; `.claude/orchestrator-runs/<run>/status.json`; the run report |
| `/kit-feedback` | `scripts/kit-feedback.mjs` (`--dry-run` first) | `.kit/install.json` `source`, the project's `kit.config.json` | a pull request on the kit repository with one file under `feedback/inbox/`; nothing else |
| `/scout` | `scripts/scout/render.mjs`, `scripts/scout/pr.mjs` (`--dry-run` first); a weekly cloud scheduled run after the Human's go | `docs/scout/sources.json`, the cursors in `docs/scout/`, the project's setup files (never `.env*`); public Claude Code and community sources | `docs/scout/<date>.html` + cursors on `chore/scout-<date>`, one pull request; applies nothing |
| `/done` | job-validation Path B close-out | `.claude/todo.md`, parent plan | marks `[x]` on Human confirm (or Tier 1 evidence for all-`[auto]`) |
| `/review` | standalone review pass (used by `/ship` Phase 2) | session diff | report only |
| `/end-session` | alias territory of `/ship` ("wrap up") | — | — |

### Support / maintenance commands

| Command | Purpose |
| --- | --- |
| `/security` | security review path |
| `/fix-pr-checks` | runs `docs/agent/pr-check-fix-loop.md` (bounded: 2 rounds; security findings always surfaced) |
| `/cleanup` | session & worktree pruning (`scripts/prune-merged-worktrees.sh`, `scripts/prune-old-sessions.sh`) |
| `/sweep-stale-todos` | prune stale `.claude/todo.md` entries |
| `/docs-refresh` | on-demand documentation refresh |
| `/skills`, `/commands` | listings |

### Commands — Cursor (`.cursor/commands/`)

| Command | Purpose |
| --- | --- |
| `commit-github`, `git` | git flows (rules force skill usage via `git-commit-must-use-skill.mdc`) |
| `fix-pr-checks` | same loop as Claude Code version |
| `done` | job-validation close-out (Cursor side) |
| `ship` | redirect stub → `.claude/commands/ship.md` (same pipeline, incl. Phase 0 lanes below); exists purely so `/ship` autocompletes in Cursor's palette — Cursor's agent already followed the Claude Code file directly even before this stub existed |

**Added by Plan 298** (same one-line redirect-stub pattern as `done`/`fix-pr-checks`/`ship` —
palette discoverability only, no new logic): `feat`, `fix`, `plan`, `refactor`, `security`,
`review`, `review-it`, `brief`, `docs-refresh`, `cleanup`, `sweep-stale-todos`.

**Removed by Plan 298:** `quick-chat` — was a dead stub ("Retired — three-agent cutover").

**Deliberately not stubbed** (subagent/Playwright-MCP dependent — Cursor's equivalent, if any,
needs its own design pass, not a copy-paste redirect): `auto-solve`. See
`.claude/reports/cursor-claude-parity-audit.md` §1.

---

## 4. Skills (`.claude/skills/*/SKILL.md`) — shared by both agents

| Skill | Trigger | Key connections | Cursor `.mdc` |
| --- | --- | --- | --- |
| `save-plan` | Plan Contract pasted / "save the plan" / plan not yet under `plans/` | runs `scripts/plan-name-similarity.mjs`; writes `plans/NNN-slug.plan.md` + `.claude/todo.md`; `.claude/.plan-write-ack` handshake with `plan-write-guard.sh`; Phase 4 = mid-flight brief↔plan sync | `save-plan-must-use-skill` (pre-existing) |
| `brief-detection` | 3+ structured H2 markers in first message | gates execution → routes to `/feat` (option b) or discussion | `brief-detection-must-use-skill` (Plan 298) — closes the "no Cursor enforcement" half of known inconsistency #5 below; the routing race itself is unchanged |
| `angularComponentStructure` | any component class work | class structure + CRDUL ordering | `angular-component-structure` (pre-existing) |
| `auth-and-logging` | guards, interceptors, HTTP CRUD | pairs with `standards-security.md` | `auth-and-logging-must-use-skill` (Plan 298) |
| `breadcrumbs` | new subtree / files moved / before PR / `/docs-refresh` | `scripts/breadcrumbs-check.mjs` + maintains `breadcrumbs.md` files | `breadcrumbs-must-use-skill` |
| `cssLayer` | any `.scss`/`.css` edit | `.c-*` engine placement, token tiers | `scss-styling-must-use-cssLayer` (pre-existing) |
| `github-sync` | session start, once per day | writes `notes/github-sync/YYYY-MM-DD.md` | `github-sync-must-use-skill` (Plan 298) — best-effort, no `SessionStart`-hook equivalent in Cursor |
| `preflight` | before dev server / browser / DB workflows | env check | `preflight-must-use-skill` (Plan 298) |
| `techdebt` | end of session / before PR / audit | — | `techdebt-must-use-skill` (Plan 298) |
| `worktree-setup` | "setup worktree" (explicit only) | — | `worktree-setup-must-use-skill` (Plan 298) |

Before Plan 298, only 3 of these 14 skills had any Cursor-side `.mdc` enforcement (`save-plan`,
`angularComponentStructure`, `cssLayer`) — `brief-detection` had none despite being
implicated in known inconsistency #5 below. The other 10 existed only as files nothing in Cursor
proactively pointed at. See `.claude/reports/cursor-claude-parity-audit.md` §2 for the severity
ranking behind the fix order.

---

## 5. Automation: hooks + scripts

### Claude Code hooks (`.claude/settings.json`)

| Event | Script | Effect |
| --- | --- | --- |
| PreToolUse (Edit\|Write\|MultiEdit) | `scripts/branch-guard.sh` | **blocks writes on `main`**, except the Planner's `plans/*.plan.md` / `.claude/todo.md` admin-bypass |
| PreToolUse (Edit\|Write\|MultiEdit) | `scripts/plan-write-guard.sh` | gates **new** `plans/*.plan.md` writes: runs similarity check; denies when similar plans exist unless `.claude/.plan-write-ack` names the target; existing-plan edits always allowed |
| PreToolUse (Edit\|Write\|MultiEdit) | `scripts/scope-guard.sh` | inside a `wt-N` slot with an active plan, denies a write outside that plan's `## Read-Write Scope` (`SCOPE_GUARD:` message); silent allow outside a slot, in an idle slot, or on an internal check failure — the `/ship` scope gate is the backstop |
| SessionStart (startup) | `scripts/session-startup.sh` | injects `PLANNER:` / `WORKER: plan=…` / `IDLE SLOT:` via `scripts/lib/slot.mjs --describe` (see slot model below) |
| PostToolUse (Edit\|Write) | `scripts/session-manifest-hook.py` | records this-session file touches (multi-worktree staging safety); refreshes this slot's liveness heartbeat |
| PreCompact | `scripts/pre-compact-reminder.sh` | reminds the agent to save state before compaction |
| Stop | `scripts/handoff-check.sh` | handoff completeness check at turn end; releases this slot's liveness lock |

**Cursor runs none of these hooks.** Its equivalent enforcement is advisory `.mdc` rules + the shared pre-commit/pre-push
hooks below — the `/ship` scope gate and `.husky/pre-push` are what make scope enforcement hold for Cursor too, since it
has no PreToolUse hook of its own.

### Git hooks (`.husky/`, shared by both agents)

| Hook | Effect |
| --- | --- |
| `pre-commit` | `lint-staged`, no-semi/secret-scan/security-grep, `plan-ledger-check.mjs` |
| `pre-push` | On a push whose remote ref is `refs/heads/main`: diffs the pushed range and exits 1 unless every file matches `plans/<name>.plan.md` or `.claude/todo.md` — the Planner's admin-bypass shape. Other branches pass untouched. Human-only override: `git push --no-verify`. |

### Planner-Worker slot model (plan 326 — replaces the retired two-slot system)

3 permanent worktrees, fixed ports, no auto-claim:

| Slot | Frontend | Backend |
| --- | --- | --- |
| `main` (Planner) | 4200 | 3000 |
| `wt-1` | 4201 | 3001 |
| `wt-2` | 4202 | 3002 |
| `wt-3` | 4203 | 3003 |

- **Planner** (main folder, on `main`): plans only. Writes and pushes `plans/*.plan.md` +
  `.claude/todo.md` directly — the admin-bypass restricted by `branch-guard.sh` +
  `.husky/pre-push`.
- **Worker** (a `wt-N` slot): says "execute plan NNN" → `scripts/take-plan.mjs` (see
  `.claude/commands/take-plan.md`) claims the slot — safety checks (dirty tree, busy slot,
  plan must exist on `origin/main`), branch `feat/NNN-<slug>`, conditional `npm install`,
  generated `src/environments/environment.slot.ts`, optional isolated per-slot Mongo database
  (`foodvibe_wtN`), then reports `scope-check.mjs --drift` so the Worker knows whether to run the
  plan's Step 0 reality check before starting milestones. It starts **no** servers.
- **Servers by folder.** In a slot the agent starts and stops them; in the main folder they are the Human's. `npm run dev:local` in a slot never reads `.env.live` (the live URI lives only in the main folder's git-ignored `.env.live`).
- **Slot dev servers are on demand.** `scripts/slot-serve.mjs` starts them when a step needs the app
  (browser check, validation cards, `/remote`, preflight, or the Human's "start servers"): frontend
  `ng serve -c slot --port 420N`, backend `npm run dev:local` with `PORT=300N`/`ALLOWED_ORIGIN`. It never
  spawns while a port is held. `scripts/slot-stop.mjs` stops them — every chain from its root, orphaned
  `node --watch` watchers included — and runs at the slot merge, in `free-merged-slots.mjs` and as the
  `SessionEnd` hook. `scripts/orphan-sweep.mjs` (session start, slot and main folder) kills only idle
  watchers that hold no port.
- Idle slots are always detached at `origin/main`, never on `main`. Releasing a slot
  (taking a new plan into it) only happens once its current branch is merged.
- Liveness lock (`.claude/.session-lock`, `scripts/session-lock.sh`) is claimed by
  `take-plan.mjs` and released by `handoff-check.sh` on `Stop` — same file format as
  before, no separate two-slot pairing logic left to maintain.

### Workflow scripts (shared, `scripts/`)

| Script | Called by |
| --- | --- |
| `plan-name-similarity.mjs` | save-plan Phase 0 (both agents), `plan-write-guard.sh` |
| `next-plan-number.mjs` | save-plan Phase 1 numbering (Planner) |
| `session-manifest-ship.py` | `/ship` Phase 3, outside a slot, only when another slot is on a live (non-detached) branch — otherwise skipped in favor of `scope-check.mjs` |
| `brain-review-check.mjs` | `/ship` feature-complete path (advisory) |
| `brain-capture-comment.mjs` | PR sticky brain-capture comment |
| `pre-commit-no-semi.mjs`, `pre-commit-secret-scan.mjs`, `pre-commit-security-grep.mjs` | pre-commit hooks (source of truth for enforcement per `AGENTS.md`) |
| `prune-merged-worktrees.sh`, `prune-old-sessions.sh` | `/cleanup` |
| `lib/slot.mjs` | `session-startup.sh` (`--describe`), `scope-check.mjs`, `ship-prep.mjs`, `take-plan.mjs`; `--list` for the Planner protocol |
| `scope-check.mjs` | `scope-guard.sh` (`--file`), `ship-prep.mjs` (`--diff`, `--arch --diff` warn), the Planner protocol (`--overlap`), save-plan Shape lint (`--arch --plan` block), `/review-it` step 3 (`--arch --diff`), `take-plan.mjs` + `take-plan.md` (`--drift`) |
| `lib/invariants.mjs` | `scope-check.mjs --arch` and `take-plan.mjs` (pre-claim architecture gate, judged against the main branch): parses `docs/brain/invariants.md` and a plan's `## Architecture Impact` |
| `plan-order.mjs` | the Planner protocol (`/plan` step 3) and the orchestrator (`--json`): run order of a set of plans — waves, lanes, lock groups from scope overlap (hotspots left out), the reason of every edge; `--branch <b> --merged-from git` counts a plan merged only on the exact subject `Merge <src> into <b> (plan NNN)` |
| `orch-state.mjs` | `scripts/run-plans.mjs` — run branch, merge folder, builder folders, `status.json`, hand-off files, the run report; merged plans read only from the anchored merge subjects |
| `orch-preflight.mjs` | `scripts/run-plans.mjs` (start, and `--env-only` before a retry after an environment failure); starts a missing main-folder frontend, and the backend for a plan with an open `[auto:main]` item (`--db remote` when the request said `remote`), through `slot-serve.mjs --main` |
| `lib/orch-run.mjs` | `orch-state.mjs`, `orch-preflight.mjs` — run names, plan branches, the start tier, `[human]` items, the report text |
| `decision-log.mjs` | the learning step of `/ship` (On approval, step 2) and `/orchestrate` (step 5), `docs/agent/decision-review.md` — `pending` (`/ship`: a plan's ungraded `- decision:` lines as a grade list), `grade` (every graded item, `ok` too, -> `decision-grades.jsonl` and `follow-ups.md`; `--mark` tags the plan lines), `learn` (the gate: no `✗` / `failed:` = no model call), `add` (graded reply -> `docs/brain/decision-log.md`), `repeats` (promotes a rule marked `(pending — seen once)`), `rules --check` / `--add [--section] [--pending --kind]` / `--enforce` (`docs/brain/agent-rules.md`, one section per role, 30 lines / 2,400 characters each; `enforce:` lines in `## enforce candidates`), `lessons --check` / `--add` (`docs/brain/agent-lessons/<role>.md`, 40 lines / 3,000 characters), `case --from D<n>` (an eval-case scaffold for a checker miss, no model call) |
| `orch-state.mjs lessons` / `context` / `trend` | `finish` and `/orchestrate`  — `lessons` writes no lesson line from one run and strips legacy single-event lines, `context` reads `LESSONS` / `RULES` / `RECENT_RUNS` for the role tasks, `trend` prints the run-log trend (`docs/agent/decision-review.md` §0) |
| `kit-feedback.mjs` | the learning step and `/kit-feedback` — one general lesson as a pull request on the kit repository (`feedback/inbox/`); with `KIT_BRAIN_URI` set it goes to the kit brain instead (`docs/agent/kit-brain.md`); refuses project names, project paths and code fences either way |
| `brain.mjs` | `orch-state.mjs finish`, `decision-log.mjs grade`, `kit-feedback.mjs` and `/orchestrate` step 5 — sends a run's facts (runs, plans, events, grades, the Planner's toil lines, lessons) to the kit's private document store with no model call; a local queue holds what could not go out; redacted, never fails a run (`docs/agent/kit-brain.md`) |
| `scout/render.mjs`, `scout/pr.mjs` | `/scout` — the scout's JSON report into the fixed `scripts/scout/page-template.html` page plus the cursors in `docs/scout/`; then the weekly pull request through `gh api` (top items, page link, a useful-checkbox list); both refuse secrets, machine paths and transcript text |
| `lib/plan-deps.mjs` | `plan-order.mjs`, `scope-check.mjs --deps`, `take-plan.mjs` — the one parser of a plan's `Depends-on:` line and legacy prose prerequisites |
| `lib/plan-graph.mjs` | `plan-order.mjs` — waves, lanes, lock groups and edges as data |
| `take-plan.mjs` | "execute plan NNN" / "take plan NNN" (`.claude/commands/take-plan.md`) |
| `slot-serve.mjs` | a Worker step that needs the running app; preflight in a slot; validation cards; the Human's "start servers" |
| `slot-stop.mjs` | "Merging from a slot" (`standards-git.md`), the `SessionEnd` hook (`--if-slot`), by hand |
| `orphan-sweep.mjs` | `session-startup.sh` (every folder; orphans only) |
| `lib/slot-procs.mjs` | `take-plan.mjs`, `slot-serve.mjs`, `slot-stop.mjs`, `orphan-sweep.mjs`, `free-merged-slots.mjs` — process chains, port state, start/stop |
| `todo-query.mjs sync --plan NNN` / `sync --merged` | the todo-sync Action (`.github/workflows/todo-sync.yml`) on every push to main touching `plans/**`; the Planner protocol (`.claude/commands/plan.md`) re-runs it as a no-op |
| `free-merged-slots.mjs` | the Planner protocol (`.claude/commands/plan.md`), step 2 — detaches a `wt-N` back to idle once its branch merges into `origin/main`, stopping its servers |

Data-repair scripts (not workflow): `check-lucide-icons.mjs`, `check-no-native-select.mjs`, `log-server.js`.

---

## 6. State stores (the "ledger" layer)

| Store | Written by | Read by |
| --- | --- | --- |
| `plans/NNN-slug.plan.md` (+ `plans/1-100/` archive) | save-plan; mid-flight Phase 4 appends | `/review-it`, `/brief`, `/ship` todo sync, Contractor |
| `.claude/todo.md` | save-plan Phase 1; mid-flight sync; `/ship`/`/done` mark `[x]` | `/brief` retroactive, `/ship`, `/done`, session startup |
| `.claude/todo-archive.md` | `/ship` (archives fully-complete plan sections) | — |
| `.claude/sessions/{session-id}/brief.md` | `/brief` | `/ship` Done-when check |
| `sessions/YYYY-MM-DD.md` | Contractor after each milestone | `/review-it` step 1 (handoff) |
| `docs/brain/**` | `/ship` brain capture (auto-write on gate reply, opt out with `no brain`) | session start on unfamiliar work; architectural choices |
| `docs/brain/decision-log.md`, `docs/brain/agent-rules.md` | the learning step (`scripts/decision-log.mjs`), after a graded `✗` / `failed:` reply | builders read `agent-rules.md` `## builder` (`orch-builder`, `/take-plan`); the other sections go to the checkers and the browser agent as `RULES`; the log is for the Human and the repeat check |
| `docs/brain/agent-lessons/<role>.md` (10 roles), `docs/brain/run-log.md` | `decision-log.mjs lessons --add` (a lesson proposed from counts, never one event); `orch-state.mjs finish` writes the run-log row from `status.json` and strips legacy lesson lines once | each orchestrator role as `LESSONS`; `/plan`'s review reads `planner.md`; the report's trend line |
| `docs/agent/kit-lessons/<role>.md` (10 roles, kit-owned, managed) and `triage-calibration.md` | the kit's `tools/kit-lessons.mjs` and `tools/kit-learn.mjs triage-prior` (kit repository only; `kit-sync` brings the files to a project) | each orchestrator role as `LESSONS`, before the project's own lines; `/plan`'s review reads `planner.md` from both folders (`docs/agent/kit-brain.md` "Kit side") |
| `decision-grades.jsonl` (in `docs/brain/`, created on the first grade), `docs/brain/follow-ups.md` | `decision-log.mjs grade`: the orchestrator after the decisions reply, and `/ship` after a grade reply (run `ship-<NNN>`, `--mark` tags the graded `- decision:` lines of the plan) | `decision-log.mjs stats` (agreement per kind, printed; `triageVerdict: none` rows not counted), `/plan`'s follow-ups check (`follow-ups --open`), `/ship`'s `pending` (via the plan's tags), the kit brain |
| `docs/agent-evals/cases/<checker>/<date>-<kind>/` | `decision-log.mjs case` (a graded `checker-miss: yes`), committed on the run branch by `brain-commit` | the agent-eval harness (`tools/agent-eval.mjs`) |
| `.claude/.plan-write-ack` | save-plan (save-as-new after Human confirm) | consumed once by `plan-write-guard.sh` |
| `notes/github-sync/YYYY-MM-DD.md` | github-sync skill | — |
| `.qa-reports/` | QA/audit runs | audits |

---

## 7. Flows (edges for the diagram)

### F1 — Plan lifecycle (persist gate)

```
Human describes feature
  → Architect (claude.ai) drafts Plan Contract
  → Human pastes contract into Cursor or Claude Code
  → [gate] save-plan skill (MANDATORY before any milestone work)
      → Phase 0: node scripts/plan-name-similarity.mjs --name="…"
          → no hits  → save as next NNN, no questions
          → hits     → STOP → Human: rewrite existing | save as new | cancel
      → Phase 1: append Atomic Sub-tasks to .claude/todo.md; allocate NNN (collision guard)
      → Phase 3: write plans/NNN-slug.plan.md
          (Claude Code: plan-write-guard.sh hook re-checks; .plan-write-ack unlocks save-as-new)
  → only now: brief/milestone execution may begin
```

### F2 — Milestone / brief execution loop

```
/brief (proactive) → brief.md names Parent plan path
  → Contractor executes ONE milestone → writes sessions/[date].md → STOPS
  → /review-it: reads newest session file → reads parent plan → checks milestone
      → APPROVE | RETURN TO CURSOR | ESCALATE TO ARCHITECT
  → mid-flight scope change (review fallout / Human adds stage):
      [gate] append [ ] to parent plan Atomic Sub-tasks + .claude/todo.md BEFORE doing the work
      (save-plan Phase 4 + job-validation "Plan file sync")
  → validation (Human done / ship Y / Tier 1 evidence) → next milestone or /ship
```

### F3 — Ship pipeline (`/ship`)

```
Phase 0  lane classification — FAST / ULTRA-TRIVIAL / REGULAR by diff size + sensitive-path check; /ship fast|regular overrides
Phase 1  ng build            — unconditional hard stop on fail, all lanes
Phase 2  /review             — REGULAR: one fix-and-recheck cycle max (or --skip-review "reason"); FAST/ULTRA-TRIVIAL: eslint --fix + single diff read instead, brain-mining skipped too
Phase 3  manifest check      — >1 worktree: session-manifest-ship.py; ≤1 worktree: branch/HEAD-drift check (baseline captured at ship start)
Phase 4  approval gate       — REGULAR: visual tree, Human Y = job validation, separate Phase 4.5 wait
                                FAST: same tree, single Y also answers Phase 4.5 (merge/later/open-pr-only)
                                ULTRA-TRIVIAL: no wait — auto-commit+push, tree printed as receipt after
         on Y (hard order): mark todos/plan [x] → (review.learn not off: brain drafts, grade, learn)
                            → git add listed paths → one commit → rename branch → push if asked
         commit-vs-PR judgment: brief Done-when met → PR; else checkpoint (no PR); ad-hoc → ask
Phase 4.5 Merge Gate         — mandatory after any successful push (standards-git.md); folded into Phase 4's single Y for FAST lane
         replies: merge | later | open-pr-only (brain draft auto-writes; add "no brain" to opt out, "brain edit …" to revise)
Phase 5  (no state file — open work: plan checkboxes + Execution Notes)
Phase 6  (todo sync already done in Phase 4)
```

### F4 — Job validation without ship (Path B)

```
Agent finishes job → MUST print HOW TO VALIDATE cards (first ask only; /ship later shows VALIDATED BY HUMAN), then "JOB DONE" block
  → Human: done/verified/approved → mark matching todo + plan [x] on disk
  → verify → agent walks checklist, then re-show JOB DONE
  → not yet → keep [ ]   |   edit list → revise, re-show
(thanks/ok/silence/CI-green never count)
```

### F5 — Session lifecycle (Claude Code)

```
SessionStart → session-startup.sh → injects PLANNER / WORKER / IDLE SLOT
  → github-sync skill (once per calendar day)
  → work … (branch-guard + plan-write-guard on every write; session-manifest on every edit)
  → context full → PreCompact reminder fires → /compact focus … (or /clear + state reload)
  → Stop → handoff-check.sh
```

### F6 — PR checks fix loop

```
PR checks fail → /fix-pr-checks → docs/agent/pr-check-fix-loop.md
  → max 2 rounds; security-scan findings ALWAYS surfaced to Human; then stop
```

### F7 — Brain capture (knowledge loop)

```
Durable learning in session (decision/gotcha/pattern)
  → /ship Phase 4/4.5 proposes: path + title + FULL draft body (fenced)
  → usefulness gate; one-liner proposals forbidden
  → auto-writes verbatim to docs/brain/** on the gate reply (Y / merge / later / open-pr-only); "no brain" opts out
  → next sessions: read docs/brain/index.md → relevant sub-file only
```

---

## 8. Connection matrix (quick edge list)

```
/feat        --invokes-->  /plan, /review-it
/ship        --invokes-->  /review; --runs--> session-manifest-ship.py, brain-review-check.mjs
/ship        --writes-->   .claude/todo.md, plans/*.plan.md ([x]), docs/brain/**
/review-it   --reads-->    sessions/*.md, plans/*
/brief       --writes-->   .claude/sessions/{id}/brief.md; --reads--> plans/* (parent)
save-plan    --runs-->     plan-name-similarity.mjs; --writes--> plans/*, .claude/todo.md, .plan-write-ack
plan-write-guard.sh --gates--> Write/Edit on plans/*.plan.md; --runs--> plan-name-similarity.mjs
branch-guard.sh     --gates--> all Write/Edit (blocks main)
brief-detection     --gates--> structured pasted briefs; --routes--> /feat | discussion
job-validation      --gates--> marking any [x]; --requires--> Human done / ship Y / Tier 1 evidence
brain-capture.md    --gates--> any docs/brain write (shown, then auto-writes; "no brain" opts out)
standards-git.md    --gates--> post-push (Merge Gate, mandatory)
pre-commit hooks    --gate--> every commit (no-semi, secret-scan, security-grep, plan-ledger-check) [shared with Cursor]
```

---

## 9. Known inconsistencies (as of 2026-07-20 — flag these in the visual)

1. **Ghost plan 285 (closed by Plan 291 M7)** — `plans/285-ai-menu-phase1.plan.md` reconstructed from todo-archive history; ledger check should no longer hard-fail on this path.
2. **Convention fork (closed by Plan 291 M3)** — `/plan`, `/feat`, `/review-it` previously described a dead `plans/[feature]_vN.md`-style name; tooling only recognized `NNN-slug.plan.md`. Commands now align to `plans/NNN-slug.plan.md` only.
3. **Duplicate NNN** — pairs exist for 234, 239, 241, 247, 248, 250, 259, 268 (parallel sessions/worktrees defeat the 60-second collision guard).
4. **Unnumbered strays** — `plans/nightly-audit-implementation.plan.md`, `plans/tofix.md_verification_report_b26bdf9a.plan.md`, `plans/unused-*.plan.md`.
5. **brief-detection vs save-plan race (closed by Plan 291 M4)** — Plan Contract shape (`## Milestones` / `## Atomic Sub-tasks` / `# Plan`) now routes to save-plan before the brief a/b/c gate. Genuine briefs (3+ markers, no Plan Contract shape) keep the a/b/c gate.
6. **Ledger integrity check (added by Plan 291 M1–M2)** — `scripts/plan-ledger-check.mjs` verifies plan paths referenced in `.claude/todo.md` / briefs exist; wired into `.husky/pre-commit` and `/ship` Phase 1.
7. **Cursor enforcement is advisory** — `plan-write-guard.sh` is a Claude Code hook; Cursor only has the `.mdc` rule text. Shared pre-commit hooks are the only hard gate Cursor passes through. Plan 298 grew `.mdc` coverage from 10 to 21 files (10 skills gained enforcement that had none), which narrows this gap in breadth but doesn't change its kind — `.mdc` rules are still advisory (the agent has to notice and follow them), not a hard gate the way a Claude Code hook is. `github-sync` in particular has no real Cursor equivalent to the `SessionStart` hook it relies on in Claude Code — its new rule is explicitly best-effort.
8. **Legacy `.cursorrules` removed** — the root `.cursorrules` file (duplicated content already in `.cursor/rules/*.mdc`) was folded into `.cursor/rules/contractor-role.mdc` and deleted by Plan 298. If you're reading an old session/plan file that references `.cursorrules`, that's historical — the live pointer is `.cursor/rules/contractor-role.mdc`.
