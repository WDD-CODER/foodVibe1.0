# Kickoff prompt for the foodco-site project

How to use it:

1. Create an empty folder (for example `C:\dev\foodco-site`).
2. Open a terminal in that folder, start `claude`, and paste **Part 1** below.
3. When Part 1 ends, it tells you to restart. Close Claude Code, start `claude` again in the same folder, and paste
   **Part 2**.

The restart is needed because the workflow kit's commands, skills and hooks are loaded only when Claude Code starts.

---

## Part 1 — set up the project and install the kit

```text
You are setting up a new project in the current folder: the public marketing website of foodCo, a Hebrew
right-to-left kitchen and food-business management app. The site is a static site built from content files. Its five
plans, its approved design and a copy of the app's terms already exist; your job in this part is only to set up the
folder, install the latest AI workflow kit and push everything. Do not build any of the site yourself.

Work through these steps in order. Stop and ask me only where a step says so or something fails that you cannot fix.
Run commands yourself; never hand me commands to type unless a step needs my GitHub account or browser.

1. Check the tools. Node 22 or newer (`node -v`), git, and pnpm (if `pnpm -v` fails, run `corepack enable`, then
   `corepack prepare pnpm@latest --activate`, and check again). Check whether the GitHub CLI is installed and signed
   in (`gh auth status`); note the answer, it decides step 4.

2. Check the folder. It must be empty apart from hidden files of your own session. If it has anything else, stop and
   ask me. Then run `git init -b main`.

3. Get the plan pack. It lives on a branch of the app's public repository. Clone only that folder into a temporary
   folder outside this project, copy its contents into this folder, then delete the temporary folder:
     git clone --depth 1 --branch ccr-8b742732-9sj21f --filter=blob:none --sparse https://github.com/WDD-CODER/foodVibe1.0 <temp folder>
     git -C <temp folder> sparse-checkout set .interface-design/handoffs/marketing-site/standalone
   Copy everything inside `<temp folder>/.interface-design/handoffs/marketing-site/standalone/` to this folder, keeping
   the paths. You should then have `START-HERE.md`, `KICKOFF-PROMPT.md`, `plan-drafts/001…005-*.plan.md`,
   `design/look-v4.html` and `content/legal/terms.he.json` here. If the branch is gone, ask me for the zip file
   `foodco-site-standalone.zip` and unzip it here instead (its top folder is `foodco-site/`; move its contents up).

4. Create the GitHub repository. Ask me one question first: public or private. Recommend public: the site's content
   is public anyway, and GitHub Pages on a private repository needs a paid GitHub plan.
   - With the GitHub CLI signed in: `gh repo create foodco-site --<public|private> --source . --remote origin`.
   - Without it: ask me to create an empty repository named `foodco-site` on github.com (no README, no .gitignore,
     no licence) and paste its address; then `git remote add origin <address>`.
   If a repository named `foodco-site` already exists in my account and is empty, use it.

5. Find the latest kit release. Run
     git ls-remote --tags https://github.com/WDD-CODER/ai-workflow-kit
   and take the highest `vX.Y.Z` tag by version order (ignore lines ending `^{}`). Call it TAG. The kit repository is
   private; if the command asks for credentials or fails with 403/404, stop and tell me my git credentials cannot
   read it.

6. Get the kit's installer. If a folder `ai-workflow-kit` exists next to this project folder and is a clone of
   `WDD-CODER/ai-workflow-kit`, run `git -C ../ai-workflow-kit fetch --tags origin` and use it. Otherwise clone it
   there: `git clone https://github.com/WDD-CODER/ai-workflow-kit ../ai-workflow-kit`. Do not change anything in it.

7. Write `kit.config.json` in this folder BEFORE installing, so the installer uses it. Start from
   `../ai-workflow-kit/kit.config.json` (keep its `$comment` and every key) and set only these values:
     project.name "foodco-site", project.repoName "foodco-site", project.uiLocale "Hebrew RTL",
     project.uiDirection "rtl", project.packageManager "pnpm",
     stack.packs [], stack.layers [], stack.name "Static site (Node build script, HTML, CSS)",
     stack.backend "none", stack.stylesheetExt "css",
     commands.build "build", commands.test "test", commands.lint "lint",
     ci.install "pnpm install", ci.testMode "if-present",
     hooks.shellPath: on Windows the full path of Git's bash with forward slashes, normally
       "C:/Program Files/Git/bin/bash.exe" (check that the file exists; if not, find bash.exe under the Git install
       folder and use that); on macOS or Linux "/bin/bash",
     deploy.host "GitHub Pages", plans.openDirs ["plans"].
   Leave commands.dev, devLocal, devRemote, e2e and the slot ports empty: the project has no dev server, no backend
   and no database.

8. Install the kit (stack-neutral core only):
     node ../ai-workflow-kit/tools/install.mjs --target . --source github:WDD-CODER/ai-workflow-kit --ref TAG --packs "" --yes
   It must end without `STOP`. If it stops on a required key, fix that key in `kit.config.json` and run it again. If
   it stops for any other reason, show me its output and ask.

9. Finish the kit setup as the kit's README says: `git config core.hooksPath .husky`, then `npm install` inside the
   `scripts/` folder. If the installer created `docs/project/` files that ask for project facts, fill only what this
   prompt tells you (name, Hebrew RTL, static site, no backend, GitHub Pages) and leave the rest as the kit wrote it.

10. Commit and push. Add everything except what `.gitignore` excludes (`node_modules/` folders must not be committed;
    add them to `.gitignore` if the kit did not). Commit message:
      chore: start foodco-site with ai-workflow-kit TAG and the marketing site plan pack
    Then `git push -u origin main`. If a kit hook blocks the commit because the branch is `main`, this is the one
    setup commit on an empty repository: tell me the hook's message and ask whether to commit with `--no-verify`
    (only on my yes).

11. End with exactly this, filled in:
      Setup done. Kit TAG installed, repository <address>, <n> files pushed to main.
      Restart now: close Claude Code, run `claude` again in this folder, and paste Part 2 of KICKOFF-PROMPT.md.
```

---

## Part 2 — save the plans, build the site, publish it

```text
This is the foodco-site project. Part 1 of KICKOFF-PROMPT.md already set it up: the AI workflow kit is installed and
`plan-drafts/` holds five plans (001-005) for the public marketing site of foodCo. Read `START-HERE.md` first. Your
job is to take the project from here to a published website, using the kit's own workflow: you are the Planner in the
main folder. I am the Human. Follow the kit's rules in AGENTS.md and CLAUDE.md; where this prompt and the kit
disagree, the kit wins and you tell me.

1. Check the kit is the latest release. Read `.kit/install.json` (its `ref`) and compare it with the highest
   `vX.Y.Z` tag of `git ls-remote --tags https://github.com/WDD-CODER/ai-workflow-kit`. If a newer one exists, sync
   to it: `node ../ai-workflow-kit/tools/sync.mjs --target . --ref <new tag>` (dry run), then the same with `--apply`,
   commit `.kit/install.json` with the result and push. Run the kit's session-start sync if the kit asks for it.

2. Save the five plans, in order 001 → 005, with the kit's `/plan` Planner protocol and its save-plan skill. For each
   draft in `plan-drafts/`:
   - run the Architect + PM review on it as a received plan (fix only mechanical gaps, list the rest);
   - fill `Snapshot:` with the current `origin/main` commit and fill `## Defaults` from this project's product
     defaults file (an exception line with a one-line reason wherever a default does not fit a static site);
   - keep the plan's number when the kit's next-number script gives the same; if it gives another, use the script's
     number and update the later plans' `Depends-on:` lines to match;
   - save it under `plans/`, commit and push it to `main` as the Planner protocol says.
   Collect every `open:` line of the five reviews and ask me all of them in ONE message, each with your recommended
   answer first. Do not ask about anything the plans already decide (the look, the fonts, the texts, the section
   order: they were approved). After my answers, apply them and finish the saves. Then delete `plan-drafts/` in one
   commit (the saved plans replace it).

3. Run the build. Start with the kit's dry run for all five plans and show me its result. If it says `WOULD START:
   no`, fix the cause (plan lint, environment) and run it again; ask me only for things you cannot fix. When it says
   `WOULD START: yes`, start the run with `/orchestrate <the five numbers> site`. Plan 005 has a [human] card that
   needs GitHub Pages switched on; do step 4 before the run reaches it if you can.

4. Switch on GitHub Pages for this repository with the source "GitHub Actions". With the GitHub CLI signed in:
     gh api -X POST repos/<owner>/foodco-site/pages -f build_type=workflow
   (an answer saying Pages already exists is fine; then
     gh api -X PUT repos/<owner>/foodco-site/pages -f build_type=workflow).
   Without the CLI, or if GitHub refuses, tell me the exact clicks: repository Settings → Pages → Source → GitHub
   Actions.

5. While the run is going, follow the kit's /orchestrate rules: show me each ASK card as it appears, and when the run
   ends, show me the result. The merge is my decision: end that message with `merge it` and wait for my reply.

6. After the merge, the launch facts. Plan 004's `node build.mjs --check-launch` lists what is missing. Ask me for
   all of it in one message: a contact email or WhatsApp number, the accessibility contact's name and phone or email,
   and the statement date (offer today). Put my answers in `content/site.json` on a `chore/` branch, run
   `pnpm run test` and `pnpm run build`, and ship it with `/ship`; the merge is again my reply.

7. The human cards. Each plan has [human] Done-when items. For each, give me the kit's card (page, one action, what
   I should see). For the local ones, start the preview yourself (`node serve.mjs`) and give me the address. Mark a
   card done only on my `done`, `verified` or `approved`.

8. When the publish workflow on `main` is green, open the published address yourself once to check it answers, then
   end with:
     The site is live at <address>.
     Still waiting on you: <the cards not yet approved, or "nothing">.
```
