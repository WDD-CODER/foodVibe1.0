# AGENTS.md — FoodVibe 1.0 (tool-agnostic)

Single source of truth for hard rules and skill triggers. Both agents defer here.

## Hard rules

- Never write on `main` — except the Planner committing `plans/*.plan.md` + `.claude/todo.md`. All code goes through a `feature/`/`fix/`/`chore/` branch (Worker slots use `feat/NNN-<slug>`).
- `ng build` must pass before any commit. Match each file's existing style; never reformat untouched lines.
- Signals only: `signal()`, `computed()`, trailing underscore for private state. No `BehaviorSubject`.
- `inject()` for DI — never constructor injection.
- `input()` / `output()` / `model()` — never `@Input` / `@Output`.
- `.c-*` engine classes live in `src/styles.scss` only.
- Logical CSS properties only.
- No `any`. Single quotes and no semicolons in `.ts`. Double quotes in `.html`.
- Every AI call, to any provider, goes through the server (`server/routes/ai.js` and `server/routes/ai/`) — the browser never holds an AI key. Provider words live in `server/services/ai/` only (`scripts/ai-provider-boundary.mjs`).
- Servers: in a `wt-N` slot the agent starts and stops them (`node scripts/slot-serve.mjs`); in the main folder they are the Human's - the agent asks, never starts them. Slots and builder folders are local-only: the live URI lives only in the main folder's `server/.env.live`.
- Secrets live in `.env` only. Never read, print, hardcode, or commit them.
- Hebrew UI strings always through `translatePipe` + `dictionary.json`.
- Browser work goes through gstack `/browse`, never raw Playwright MCP. Default: hand the Human a numbered click/check list for multi-step UI checks; do single-step cheap checks yourself (DB query, log read, one screenshot).
- Compaction: on a context-full warning, state open signals/todos in chat, then prefer `/compact focus on <current job + open signals>`; between unrelated tasks prefer `/clear` and read the plan's Execution Notes.
- **Job validation (all agents):** A job is not done until every Done-when item is validated — `[auto]` by agent evidence, `[human]`/untagged by the Human (in an unattended run also by its tester, with the evidence in the run report); never self-mark `[human]` items or skip marking with "Contractor does not mark." When the work is finished and a `[human]` item remains: servers up (every page URL answers), HOW TO VALIDATE cards (plain terminal text, grouped by page, every value to type alone on its own line — English; the app's own language only as literal app data, with one line that opens every page), then wait for the Human's reply (it may come page by page: `ok: <numbers>`, `failed: <numbers>`; a failed card is fixed at once) — before `/ship`, a PR or a merge. Full procedure: `docs/agent/job-validation.md`.
- **Plan Contracts (all agents):** A pasted/approved big plan must be persisted under `plans/` via `.claude/skills/save-plan/SKILL.md` before milestone execution. Mid-brief new tasks append to that plan's Atomic Sub-tasks (and `.claude/todo.md` — Planner only).
- **Planner-Worker workflow:** Planner (main, on `main`) writes/pushes `plans/*.plan.md` + `.claude/todo.md` directly; Workers use slots `wt-1`=4201/3001, `wt-2`=4202/3002, `wt-3`=4203/3003 (`main`=4200/3000), writing only inside their plan's `## Read-Write Scope`. Hotspots (`styles.scss`, `dictionary.json`, `app.routes.ts`) are append-only; Workers never write `.claude/todo.md`; `--no-verify` push to `main` is human-only. Rest: `docs/brain/decisions/0009-planner-worker-worktrees.md`.
- **Architecture invariants (`docs/brain/invariants.md`):** every plan fills `## Architecture Impact`. Any question to the Human whose answer could break an invariant is asked as: INV-n · current rule · proposed change · who loses what. A yes becomes an ADR (supersede) plus an `Arch-approved:` line, never only a chat or commit note. Agents never write `Arch-approved:` without the Human's explicit `approve arch change INV-n` in chat. Blocking is bypassed only by that explicit Human approval.
- **Architect + PM review (Planner):** the Planner is the Architect and the Product Manager. Every plan the Planner saves — written here or received from Claude.ai, Cursor or another agent — gets `/plan`'s `## Architect + PM review (always)` before it is saved, plus this project's own checks in `docs/agent/plan-checks.md` when that file exists. A received plan is reviewed, not silently rewritten.
- **Unasked choices are logged as decisions:** a behaviour the plan does not describe gets the simplest option and a `behaviour:` line with how to reverse it, a removal the plan does not name a `removes:` line, a defect outside the job a `seen:` line (`docs/agent/decision-review.md`).
- **Worker blocked outside scope (including an unmet plan Prerequisite):** offer `approved: <path>` first — per the plan's Escalation Protocol — never conclude unprompted that "this needs its own plan." That costs a full Planner round trip; a one-line `approved:` reply does not.
- **Open design plans** (Track `design`/`split`) live in `plans/design/`; other open plans in `plans/`; closed plans always go to `plans/<range>/`. Plan tools find them through `scripts/lib/plan-paths.mjs`: `docs/brain/decisions/0020-plans-design-folder.md`.
- **Kit-owned files** (`docs/workflow-kit/kit-owned.json`): change them in `../ai-workflow-kit` (kit branch + PR), release a kit version, then run `kit-sync -Ref vX.Y.Z -Apply` on FoodVibe and `/ship` the result. A FoodVibe-only change is an `overrides` entry in `kit.config.json`. Steps: `docs/brain/decisions/0021-kit-changes-reach-foodvibe-by-release-and-kit-sync.md`.
- The `mongodb-local` MCP server is read-only and local-only (`scripts/mcp-mongo-local.mjs`, ADR 0028); never point it, or any MCP server, at Atlas or a production URI.

## Compact instructions

Preserve across `/compact`: current plan number + branch, open todos, and any failing checks.

## Job validation (all agents)

`[auto]` items self-verify by agent evidence (exact output/exit code/build pass — only the plan author tags `[auto]`); `[human]`/untagged need the Human. Counts: `done`/`verified`/`approved`, `/done`. Doesn't: `/ship` **Y**/`--yes` alone (commit consent), `thanks`/`ok`/silence/CI green alone. Full procedure: `docs/agent/job-validation.md`.

## Skill triggers

| Trigger | File |
| --- | --- |
| How is something done in the app; a new screen; a control that moves or changes its name | `docs/app-guide/README.md` (`node scripts/app-guide.mjs --check`) |
| Before any Angular component class | `.claude/skills/angularComponentStructure/SKILL.md` |
| Auth guards, interceptors, user services, HTTP CRUD, hashing/tokens in `auth-crypto.ts` | `.claude/skills/auth-and-logging/SKILL.md` |
| New `pages/<x>/` or top-level subtree; files moved/deleted; before a PR that reshaped folders | `.claude/skills/breadcrumbs/SKILL.md` (+ `scripts/breadcrumbs-check.mjs`) |
| Before any `.scss` / `.css` edit in `src/` | `.claude/skills/cssLayer/SKILL.md` |
| Before creating any new component, util, pipe, service or `.c-*` class → find its family, climb the decision ladder | `docs/agent/standards-reuse.md` + `docs/brain/component-families.md` (`scripts/reuse-lint.mjs`) |
| New app with a screen, "new look", "redesign", or the first page while no design is set | `.claude/skills/design-direction/SKILL.md` (`node scripts/design-direction.mjs status`) |
| Building or changing UI or a shared util | `docs/brain/inventory.md`, then `docs/agent/standards-reuse.md` |
| Adding a page, a route, or a panel / popup / section on a page | `docs/agent/house-style.md` (its page recipe) + `.interface-design/system.md` (the look; "Depth" wins) + `docs/agent/plan-checks.md` → Page recipe |
| New dropdown / search picker, or changing one → follow the add-option rule (incl. keyboard) | `docs/agent/standards-domain.md` → Add-option rule |
| Session start or after time away (once/day) | `.claude/skills/github-sync/SKILL.md` (gate: `scripts/github-sync-gate.mjs`) |
| Before dev server / browser / database workflows | `.claude/skills/preflight/SKILL.md` (`node scripts/preflight.mjs`) |
| "save the plan" or pastes a Plan Contract to execute | `.claude/skills/save-plan/SKILL.md` (+ `scripts/plan-name-similarity.mjs`) |
| Brief adds a new stage / review fallout task | Append `[ ]` to parent plan's Atomic Sub-tasks + `.claude/todo.md` first |
| Before PR, or "audit tech debt" | `.claude/skills/techdebt/SKILL.md` (+ `scripts/techdebt-report.mjs`) |
| "execute plan NNN" inside a `wt-N` slot | `.claude/commands/take-plan.md` |
| "setup worktree" (one-time slot init, not per-plan) | `.claude/skills/worktree-setup/SKILL.md` |
| Human wants to validate away from the PC ("open remote" / "close remote") | `.claude/commands/remote.md` (`scripts/remote-port.mjs`) |
| Finishing a feature | `/ship` — auto-classifies lane, commits/pushes, PRs only when feature-complete. Mandatory Post-push Merge Gate + brain capture: `docs/agent/standards-git.md`. |
| Job validation — finishing a job, marking todos `[x]`, or done/verified/approved | `docs/agent/job-validation.md` + `/done` |
| A bug to fix | `.claude/skills/brief-detection/SKILL.md` §4 (root cause first, failing test first, 3 tries, own checkout) |
| PR checks failing | `docs/agent/pr-check-fix-loop.md` (via `/fix-pr-checks`), 2 rounds max |
| Bug report / "something broke" / Hebrew note about a failure | Run `node scripts/log-query.mjs --since=2h --level=warn --summary` before reading code (`docs/brain/patterns/log-query-usage.md`) |
| Session start on unfamiliar work | `docs/brain/index.md`, then the relevant sub-file |
| Architectural choice | `docs/brain/invariants.md` first, then `docs/brain/decisions/`; supersede, never edit in place |
| Surprising behavior / a trap cost time | `docs/brain/gotchas.md` first |
| "make this a default", `default yes/no/on/off <id>`, `/default`, or the Human corrects a look/behaviour meant to hold everywhere | `.claude/skills/product-defaults/SKILL.md` |

## Standards index

| File | Load when |
| --- | --- |
| `docs/agent/conventions.md` | Editing components, templates, SCSS/CSS, or translation keys |
| `docs/agent/standards-angular.md` | Components, pipes, directives, SCSS, folder structure |
| `docs/agent/standards-security.md` | Auth, guards, interceptors, storage, crypto, security reviews |
| `docs/agent/standards-reuse.md` | Before any new component, util, pipe, service or `.c-*` class; writing a plan's `## Reuse Check` |
| `docs/agent/standards-domain.md` | Translation keys, Hebrew values, Lucide icons, ingredient ledger |
| `docs/agent/standards-backend.md` | New entity types, persisted fields, CRUD, backend API contract |
| `docs/agent/standards-git.md` | Any git write; mandatory Post-push Merge Gate + brain capture |
| `docs/agent/brain-capture.md` | Writing a `docs/brain/` entry — shapes, usefulness gate |
| `docs/agent/job-validation.md` | When a job is done; marking todos `[x]` |
| `docs/agent/skill-authoring-standard.md` | Creating or rewriting any `SKILL.md` |

Stack: `/_shared/tech-stack.md`.
