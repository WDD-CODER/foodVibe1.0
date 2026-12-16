# Security & Go-Live Checklist

Use this checklist before deploying foodVibe 1.0 to production.

## Auth API contract (when backend exists)

- **POST /auth/login** — body: `{ name/email, password }`; response: `{ user, accessToken [, refreshToken ] }`
- **POST /auth/signup** — body: user + password; response: `{ user, accessToken [, refreshToken ] }`
- **POST /auth/refresh** — refresh token; response: `{ accessToken [, refreshToken ] }`
- **DELETE** or **POST /auth/logout** — invalidate session

All over **HTTPS** in production. Frontend: set `useBackendAuth: true` and `authApiUrl` in `environment.prod.ts` (from env vars, not committed).

---

## Pre-launch checklist

| Item | Notes |
|------|--------|
| **HTTPS** | All auth and API traffic over HTTPS in production. |
| **Secrets** | No API keys or secrets in frontend source. Use environment variables; production keys must not be committed. |
| **Error exposure** | In production, do not expose stack traces or internal error details to the client; show generic messages; log full details server-side or via LoggingService to a backend log sink. |
| **Security headers** | When serving the app (e.g. via server or CDN), set: **CSP**, **X-Frame-Options**, **X-Content-Type-Options**, and similar. |
| **Rate limiting** | When backend exists, rate-limit login/signup (and optionally password reset) to mitigate brute force. |
| **Dependencies** | Run `npm audit` and update dependencies for known vulnerabilities before going online. See [techdebt](.claude/skills/techdebt/SKILL.md). |

---

## Development logging

Nothing to start. `LoggingService` sends every `warn` / `error` to **`POST /api/v1/log`** on the app's own Express server, which stores it in the MongoDB collection **`app_logs`** (local DB in dev, Atlas in prod; entries expire after 90 days). The same works in every environment — see [ADR 0016](brain/decisions/0016-logging-sink-mongo.md).

- `info` events are stored only when the server runs with `LOG_PERSIST_INFO=1`; otherwise they go to the browser console and server stdout only.
- Entries carry `userId` only — never email, name, IP or user-agent.
- Until `scripts/log-query.mjs` lands (Plan 384), query with `mongosh`:
  `db.app_logs.find({ level: 'error' }).sort({ createdAt: -1 }).limit(20)`

---

## Front desk: public door and customer data

### Public endpoints
- `/api/v1/public` (plans 543, 555): no member token. Writes go through `publicLimiter` (20 per 15 minutes per IP + slug) and a honeypot field `website`. A guest reads a request back only with its 32-character token. Guest text is stored as plain text and never rendered as HTML.

### Webhook (plan 560, before it goes live)
- `GET` answers the verify token. `POST` is checked with the `X-Hub-Signature-256` HMAC over the raw body with `WHATSAPP_APP_SECRET`, and is idempotent on the provider message id.

### Rate limits
| Surface | Limit |
| --- | --- |
| Data writes | 300 / 15 min |
| AI calls | 20 / 15 min per user |
| Public writes | 20 / 15 min per IP + slug |

### Data retention
| Data | Kept | How |
| --- | --- | --- |
| `requests` (final status: approved, declined, cancelled, expired) | 24 months from the last change | lazy sweep, `server/jobs/retention.js` |
| `bookings` | 24 months after `startAt` | same sweep |
| `messages` | 12 months | same sweep (collection arrives in plan 560) |
| `decisionLog` | kept (no personal fields) | — |
| clients | until erased | `erase-client.js` |
| Trash | purged after 30 days | `server/jobs/purge-deleted.js` |
| Voice recordings (`storedFiles`, kind voice) | 24 months from the recording | same sweep (also run when a file link is asked for) |
| File of an invoice read that was never saved | 30 days | same sweep |
| File of a saved invoice | as long as the invoice | `keepStoredFile` clears its `deleteAfter` |

The sweep runs on a read of `requests` or `bookings` for the caller's own business, at most once per business per 24 hours. An open request is never cleared.

### Private files: invoices and voice notes (plan 619)
- `storedFiles` holds ids and sizes only; the file itself lives in the file store (Cloudinary, uploaded as an authenticated, non-public asset), never in MongoDB.
- Three server variables: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. The browser never gets them. Without all three every feature works and the file is simply not kept.
- Gate G3, in order: (1) create the three values in the provider's console; (2) set them on Render by hand; (3) allow "PDF and ZIP files delivery" under the provider's Security settings; (4) check `/platform` shows the store on (`GET /api/v1/admin/learning/status` → `{ fileStore: true }`).
- A link to a file lives 300 seconds (`GET /api/v1/files/:id`).
- Who may open what: any member of the business a voice note; the owner an invoice file (it shows prices).
- What is logged: the kind and the size only — never the content, a file name or a provider id.

#### Deleting a business and an erasure request
- A delete always removes the business's files, price history, own name memory and access grants, together with the user-data collections.
- For a business that is not private, its part in the shared supplier memory, its promoted recipe examples and its draft rows (reduced to numbers, no content) stay.
- A full erasure is two steps: 1. turn private mode on for the business on `/platform`; 2. delete the business. Nothing learned from it remains.

### Erase a customer by phone
Dry run first (counts only, nothing written):

    node server/scripts/erase-client.js --target=local --business=<businessId> --phone=<number>

Apply locally (`--db=<scratch>` for a copy), then on Atlas after a backup:

    node server/scripts/erase-client.js --target=local --business=<businessId> --phone=<number> --write
    node server/scripts/db-backup.js --target=atlas
    node server/scripts/erase-client.js --target=atlas --confirm-host=<host> --business=<businessId> --phone=<number>
    node server/scripts/erase-client.js --target=atlas --confirm-host=<host> --business=<businessId> --phone=<number> --write

It deletes the person's clients (live, in Trash and merged), requests, bookings, conversations and messages, and removes `clientId`, `clientName` and `clientPhone` from their events (the event, its money and history stay). The phone `052-123 4567`, `+972 52 123 4567` and `972521234567` are the same person. Free-text event notes may still name the person: check them by hand.

### Export and erase a whole business (pilot exit)

Terms 12.2: on request, give the business a copy of its data within 30 days of the end. Terms 12.3: erase its identified personal data within 90 days of its request, and only on its request. Both are operator scripts (no screen). Run `pnpm run build:schemas` once first. The `CLOUDINARY_*` values must be in `server/.env` (local) or `server/.env.live` (Atlas); without them the uploaded files are not downloaded and the export is marked incomplete.

Try everything on a scratch copy first (`--target=local --db=<scratch>`), then on Atlas, in this order (one command per line):

    node server/scripts/db-backup.js --target=atlas
    node server/scripts/export-business.js --target=atlas --confirm-host=<host> --business=<businessId>
    node server/scripts/erase-business.js --target=atlas --confirm-host=<host> --business=<businessId>
    node server/scripts/erase-business.js --target=atlas --confirm-host=<host> --business=<businessId> --write

Hand the export folder to the owner by a private channel and wait for confirmation of receipt before the real erase. The export folder (`../foodvibe-business-exports/<businessId>-<time>/`) holds real customer and staff data and no secrets: one JSON file per collection, `csv/clients.csv`, `csv/requests.csv`, `csv/bookings.csv`, the uploaded files and `manifest.json`. `INCOMPLETE: n files missing` (exit 1) means some files were not downloaded; fix the cause and export again.

The erase dry run prints counts only. The real run (`--write`) refuses when: the id is `__master__` or unknown; a user of the business is a platform admin (take the flag away first with `set-platform-admin.js --off`); there is no complete export made in the last 30 days (`--no-export` skips this on purpose and is written in the deletion record); the business name typed at `Type the business name to erase it:` does not match (`--confirm-name=<name>` supplies it without a terminal). `--erase-learned` also removes what the platform learned from the business (promoted examples, drafts, its share of the shared name memory); without it the drafts are reduced to numbers.

It removes: every row of the business in every collection (including Trash, history, notifications, usage and AI ledgers), its stored files (Cloudinary and the rows), its users (also removed staff), the consultant grants into the business and those its users hold elsewhere (the other business and the consultant's own account stay), the log rows of its users and the business row.

`STOPPED: n files could not be deleted; nothing else was removed` means the file store refused: nothing else was deleted. Fix the cause and run it again; it can be re-run safely.

The deletion record is one line per run in `../foodvibe-business-exports/deletions.jsonl`: time, business id, database, status, counts, export folder name. It holds no name, e-mail, phone or content.

NOT erased (also printed at the end of every real run): earlier backups and snapshots (the `foodvibe-db-backups` folders and the export folder are plain files: delete them by hand after the owner confirms receipt; the Atlas free tier keeps no backups of its own); log lines already in the host's log (Render, they age out on its schedule) and `app_logs` rows (user id only, 90 days; those of the business's users are deleted); what the platform learned unless `--erase-learned` (terms 12.3, 7.3); text customers sent that left the system (WhatsApp, e-mail); data the law requires to be kept.

Deleting the owner on `/platform` also removes a business, but leaves rows behind (`aiUsage`, `decisionLog`, `notifications`, `usageDays`, the business's own `GEMINI_SHOTS`, log rows of its users, per-user dictionary overrides, grants its users hold elsewhere) and has no dry run, export or record. The script is the way to leave nothing behind.

### הפיכת משתמש למנהל מערכת באפליקציה החיה
Make one existing user the platform admin on the live app (plan 737). Nothing else grants it: no route, sign-up rule or environment setting sets `isPlatformAdmin`. Agents never run this against Atlas; it is the Human's, from the main folder (the only folder with `server/.env.live`).

1. Open https://foodvibe1-0-1-frankfurt.onrender.com/ (the first load can take about 50 seconds) and sign up with your own email and a password. If sign-up says the email is taken and you never signed up, do not run the script for that email: sign up with another address you own and use that one.
2. In PowerShell in the main folder, one command at a time. First:

       node server/scripts/set-platform-admin.js --target=atlas --email=<your email>

   It stops with `Atlas host confirm required: re-run with --confirm-host=<host>`. Re-run with that host (a dry run, nothing written):

       node server/scripts/set-platform-admin.js --target=atlas --confirm-host=<host> --email=<your email>

   Check the line `PLATFORM_ADMIN: <your user id> false → true (dry run — add --write to apply)`, then apply:

       node server/scripts/set-platform-admin.js --target=atlas --confirm-host=<host> --email=<your email> --write

   It prints `PLATFORM_ADMIN: <your user id> false → true written`.
3. On the live app, sign out and sign in again: the profile menu shows «דאשבורד מערכת».

To take it away, run the same commands with `--off` (dry run, then `--off --write`). Every write adds a row to the user's `platformAdminHistory` (`at`, `on`, `by: 'script'`). The output names the user id only, never the email or the name. A refusal (no user, more than one user, a removed user, a user changed meanwhile) writes nothing and exits 1.

### Old password hashes still in the database
Since plan 788, a user whose stored password is the old unsalted SHA-256 is upgraded to the salted format at their next successful login. The read-only count script shows how many users still hold the old format (it prints `LEGACY_PASSWORD_HASHES: <count>` and nothing else; it writes nothing):

    node server/scripts/count-legacy-password-hashes.js --target=local
    node server/scripts/count-legacy-password-hashes.js --target=atlas --confirm-host=<host>

### Backup and restore drill
The database is on the Atlas free tier, which has no built-in backups. Plan 793 adds a nightly encrypted copy and a way to bring back one business.

**Where backups live.** The workflow `db-backup` (every night at 01:23 UTC; a second run on the same day skips itself) writes one encrypted `.fvbak` file and stores it as a release (`daily-<date>`, plus `weekly-<date>` on Sundays) in a separate PRIVATE backups repository. The job keeps 14 daily and 8 weekly releases and deletes older ones. This repository is public, so its Actions artifacts and run logs are readable by anyone: backups are never artifacts, and the log shows only collection names with counts and sizes — nothing from the dump may ever appear in it. On 2026-12-02/03 GitHub did not start the new `uptime` and `db-backup` schedules until their `cron:` lines were changed on `main`; the hourly `backup-age` job of `uptime` now opens the issue "Server alert: backup missing" when the newest backup is older than 26 hours, so a missed night is reported.

**No third-party code next to the secrets.** The backup job uses only GitHub's own actions (`actions/*`); pnpm comes from Corepack at the version in `package.json`, so no third-party code runs next to the backup secrets.

#### A. One-time setup
1. Create a PRIVATE GitHub repository that holds only backups (no code).
2. Create a fine-grained personal access token limited to that one repository, with Contents: read and write, and nothing else.
3. Atlas: create a new database user with the built-in `read` role on the live database only. Its connection string is `BACKUP_MONGO_URI`.
4. Invent a passphrase of 20+ characters. Save it in the password manager AND one offline place. If it is lost, every backup is unreadable.
5. In this repository: Settings → Secrets and variables → Actions. Secrets: `BACKUP_REPO_TOKEN`, `BACKUP_MONGO_URI`, `BACKUP_PASSPHRASE`. Variable: `BACKUP_REPO` as `owner/name`.
6. Settings → Notifications → Actions → "Send notifications for failed workflows only", with a verified email.
7. Run the workflow by hand (Actions → db-backup → Run workflow): once normally (green; one release `daily-<date>` with one `.fvbak` that is not readable as text), once with one secret removed (it fails at the first step naming the secret; put it back), once with "Simulate a failure" ticked (the failure email arrives within minutes).
8. To check on the day, and write the numbers here: (a) the size limit for one release asset (GitHub documents 2 GiB per file) against the first run's file size; (b) GitHub switches off scheduled workflows after 60 days without repository activity in a public repository — ordinary pushes and the other scheduled workflows count; check the Actions tab shows the schedule is still on; (c) failure emails go to the account that last edited the workflow's schedule line.

#### B. The drill (PowerShell 5, one command per line)
1. Download one release asset: `gh release download daily-<date> --repo <owner/name> --dir C:\restore-drill` (or from the releases page).
2. Set the passphrase for this window only: `$env:BACKUP_PASSPHRASE = '<the passphrase>'`
3. Dry run, and read it: `node server/scripts/db-restore-business.js --target=local --file=C:\restore-drill\fv-backup.fvbak --business=<businessId> --db=drill_<date>`
4. Write into the scratch database: `node server/scripts/db-restore-business.js --target=local --file=C:\restore-drill\fv-backup.fvbak --business=<businessId> --db=drill_<date> --write`. Every collection must say `OK`.
5. Start the app against the scratch database: set `MONGO_LOCAL_URI` to the scratch database and run `ng serve -c local`.
6. Sign in as the business's owner and check the recipes and events are there.
7. Drop the scratch database, delete `C:\restore-drill`, and clear the passphrase: `Remove-Item Env:BACKUP_PASSPHRASE`

#### C. Restoring for real
The same command with `--target=atlas --confirm-host=<cluster host>`. Restore into a scratch database first. Use `--allow-live-db` only after you have read the dry run and taken a fresh manual backup with `node server/scripts/db-backup.js --target=atlas`. A restore replaces a row by `_id`; it never deletes a row and never touches another business. Old unencrypted snapshots work with `--dir=<folder>` instead of `--file`.

#### D. What the restore does NOT bring back
Rows of other businesses; the shared `__master__` catalog (rebuilt by a master sync); `migrations` and `MASTER_META` (global); uploaded files (the file store keeps those, only their ids are in the database); platform-admin users or consultants from another business.

#### E. What the restore does with each collection
| Collection | What is restored |
| --- | --- |
| `businesses` | the row whose `_id` is the business id |
| `users` | rows whose `businessId` is the business id |
| `notifications`, `DICTIONARY_OVERRIDES` | rows of those users (`userId`); the `__global__` override row is not restored |
| `migrations`, `MASTER_META` | skipped: global, not per business |
| every other collection with a `businessId` (products, recipes, dishes, suppliers, events, clients, requests, `businessAccess` grants, trash, …) | rows whose `businessId` is the business id; `__master__` rows never |
| a collection with rows but no `businessId` | skipped: "not business-scoped (unknown collection)" |

### Logging
- Phones, names and tokens are never written to logs or to the script's output.

### Keeping the server awake (D6)
The free Render tier sleeps after about 15 minutes without a request, and a sleeping server misses webhooks and makes the public page slow. The keep-awake ping is an outside cron service (cron-job.org, job "FoodVibe keep awake") that calls the health address every 10 minutes (no token, no secret). It pauses on purpose from 23:00 to 08:00 Israel time, so the server sleeps at night and the first morning request is a cold start. The GitHub workflow `uptime` (plan 794, plan 822) runs once an hour and opens an issue (assigned to you) when the server is down, logs many errors, or the newest backup is older than 26 hours. It closes the issue itself when things recover.
1. In GitHub, Settings, Secrets and variables, Actions, Variables: set `LIVE_HEALTH_URL` to the live health address, for example `https://<live-service>.onrender.com/api/v1/health`. Optional variables: `SLOW_SECONDS` (default 20) and `ERROR_THRESHOLD` (default 10 errors in an hour).
2. In the Render dashboard, check that only the live service receives the ping and that no older second free service is pinged (two awake free services use more than the 750 free hours a month).
3. Create a random token of at least 32 characters. Set it as `MONITOR_TOKEN` in Render (live service, Environment) and as a GitHub repository secret of the same name.
4. In GitHub Settings, Notifications, System, Actions: email on, "Send notifications for failed workflows only". Install the GitHub mobile app for a phone push if you want one.
5. After the merge to main, run the `uptime` workflow by hand (Actions, uptime, Run workflow). All three jobs (`health`, `errors`, `backup-age`) finish green; the log shows only lines like `health 200 in 1.4s (attempt 1)`, `errors in last 60 min: 3` and `newest backup daily-2026-12-04, 5 hours old`.
6. To test the alerts: remove or break `LIVE_HEALTH_URL` and run by hand (the run fails and the issue "Server alert: health check failing" opens); run with the input `error_threshold` set to `0` (the issue "Server alert: error spike" opens). Restore and run again: the issue closes.

Honest notes:
- Scheduled runs start late (often 3 to 15 minutes at busy times) and are sometimes skipped. The hourly run is only the alert, not the keep-awake; the outside cron service keeps the server awake.
- The repository is public, so runner minutes are free. One run an hour is also small enough for a private repository's free minutes.
- GitHub switches off scheduled workflows in a public repository after 60 days with no repository activity; if work stops for two months the keep-awake silently stops.
- Scheduled workflows run only from `main`, so nothing happens before the merge.
- Render's free tier gives 750 instance hours a month per workspace; one service awake all month uses about 744. Ping only the live service.
- Quiet hours: from 23:00 to 08:00 Israel time (`TZ=Asia/Jerusalem`, follows daylight saving) the `health` job allows a cold start: the slow limit is 90 seconds instead of `SLOW_SECONDS`. The `errors` job runs after `health`, so the server is already awake when the error count is read; no answer in 60 seconds is reported as "server did not answer", not as an error count.
- Missed backup: when `backup-age` finds the newest backup older than 26 hours it also starts `db-backup` by hand (`gh workflow run`, needs `actions: write`). `db-backup` skips itself when today is already backed up, so a second start is harmless.
- cron-job.org switches a job off by itself after many failed attempts in a row (it did on 2026-12-11 after 26 failures). If health issues return in daytime, check first that the job is still enabled.
- After a deploy or restart one health run is slow or fails (a cold start takes 30 to 60 seconds) and opens an issue that closes itself on the next green run. Expected.
- The issue is public too, so it holds only the run link, the check name and a status code or count.

The scheduler (plan 676) sends the booking reminders, marks automatic no-shows, clears the old waiting list and frees orphan table holds once a minute. It runs only while the server is awake, so a restaurant needs this ping (or a paid instance) before it relies on reminders. A missed tick is caught by the next one: a reminder is late, never double.

---

## References

- Auth, logging and security rules for agents: [.claude/skills/auth-and-logging/SKILL.md](../.claude/skills/auth-and-logging/SKILL.md)
- Project rules: [.claude/copilot-instructions.md](../.claude/copilot-instructions.md)
