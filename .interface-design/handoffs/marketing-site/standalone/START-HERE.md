# foodCo marketing site — start here (standalone project)

This folder is everything needed to build the marketing site as its own project, in its own folder, with the AI
workflow kit installed there. Nothing in it depends on the FoodVibe app's repository.

## What is in this folder

| Path | What it is |
| --- | --- |
| `plan-drafts/001` … `005` | The five plans, written for a project whose root is the site itself. Run in order. |
| `design/look-v3.html` | The look the Human approved on 2026-12-02 (Noto Sans Hebrew black + Assistant). The plans copy exact values from it. |
| `content/legal/terms.he.json` | A copy of the app's pilot terms (version 2026-11-v2). Plan 004 builds the terms page from it. |

## The five plans

| Plan | Builds | Sub-tasks |
| --- | --- | --- |
| 001 | The project setup, the builder that turns content files into the site, and the page frame | 12 |
| 002 | The live costing card, the pointer light, the moving ticker, the before/after slider | 7 |
| 003 | The feature carousel, the three rooms, the facts grid, the questions | 8 |
| 004 | Terms, privacy, accessibility statement, 404, search and sharing tags, the accessibility check, the launch checklist | 11 |
| 005 | Automatic publishing to GitHub Pages and waking the app for visitors | 5 |

Each depends on the one before it (`Depends-on:` in each file), so the run order is 001 → 002 → 003 → 004 → 005.

## Setting up the folder (once)

1. Create an empty folder for the site and make it a git repository with a GitHub remote (plan 005 publishes
   through GitHub Pages and reads the remote's address). A private repository needs a paid GitHub plan for Pages;
   a public one does not.
2. Install the AI workflow kit into that folder from the kit's own folder, the same release FoodVibe runs
   (`v3.11.1` from `github:WDD-CODER/ai-workflow-kit`). Use the kit README's install command for a new project.
   Choose **no stack pack**: the site is plain Node, HTML and CSS, not Angular.
3. In the new project's `kit.config.json`, set the package manager to `pnpm` and the commands to the scripts plan
   001 creates: build `build`, test `test`. There is no dev server, no database and no lint script.
4. Copy into the new folder, keeping the paths: `design/look-v3.html`, `content/legal/terms.he.json`, and the
   `plan-drafts/` folder.
5. Commit and push that to `main`.

## Running the plans

1. Open the new folder in Claude Code and say: `save the plans in plan-drafts/, in order, as plans 001 to 005`.
   The Planner there reviews each draft against that project's own rules, fills each plan's `Snapshot:` and
   `## Defaults`, saves them under `plans/` and pushes them to `main`. In an empty project the numbers come out as
   001-005; if they do not, the Planner renumbers the `Depends-on:` lines and tells you.
2. Start the run: `/orchestrate 001,002,003,004,005 site`.
3. Answer the cards as they come. Every plan ends with a few `[human]` checks: you run `node serve.mjs`, open
   `http://localhost:4310/` and look.

## What you will be asked for

- **Before publishing (plan 004's launch check):** a contact email or WhatsApp number, the accessibility contact's
  name and phone or email, and the date of the accessibility statement. They go in `content/site.json`.
- **Plan 005:** in the repository's settings on GitHub, under Pages, set the source to "GitHub Actions".
- **Your approval of wording:** the privacy page and the accessibility statement are drafts.

## Things to know

- The workflow kit's planning checks in the new project may ask the Planner to adjust a draft (for example a
  section its template requires). That is expected: the drafts were checked against FoodVibe's copy of the kit,
  not against a fresh install.
- When the app's terms change, copy the app's `public/assets/legal/terms.he.json` over
  `content/legal/terms.he.json` and rebuild. The terms page shows the version, so an old copy is visible.
- The colours and fonts are a copy of the approved look. If the app's brand changes, `src/styles/tokens.css` in
  the site is updated by hand.
- Plans 810-814 in the FoodVibe repository are the same work written for a `site/` folder inside the app's
  repository. Use one set, not both.
