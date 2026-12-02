# foodCo marketing site — start here (standalone project)

This folder is everything needed to build the marketing site as its own project, in its own folder, with the AI
workflow kit installed there. Nothing in it depends on the FoodVibe app's repository.

## What is in this folder

| Path | What it is |
| --- | --- |
| `KICKOFF-PROMPT.md` | The two prompts to paste into Claude Code in the new folder. |
| `plan-drafts/001` … `005` | The five plans, written for a project whose root is the site itself. Run in order. |
| `design/look-v4.html` | The look, built phone first, with a switcher for phone, tablet, desktop and large-screen widths. The plans follow its look at each width; sizes may be adjusted to fit. |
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

## How to run it

Open `KICKOFF-PROMPT.md`. It has two prompts to paste into Claude Code in an empty folder:

- **Part 1** sets up the folder, creates the GitHub repository, installs the latest release of the AI workflow kit
  (stack-neutral, no stack pack), and pushes.
- **Part 2**, after a restart of Claude Code, saves the five plans through the kit's Planner protocol, runs them with
  `/orchestrate`, switches on GitHub Pages, collects the launch facts and walks you through the checks until the
  site is live.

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
