---
status: accepted
date: 2026-12-04
review-by: 2027-06-04
supersedes: none
---

# 0037. A business's changes reach its people at once over Server-Sent Events, with ids only

## Context

Each person's app loaded a business's data once and refreshed it only on a reload or an action of that person. A price
changed by the owner, a product added by a cook, a request that arrived, or a person removed from the business stayed
unseen by the others (plan 871 cut a removed person off within 30 seconds with a timer). The Human asked on 2026-12-04
for all of a business's changes to go instantly to all its users (plan 872).

## Decision

- **Server-Sent Events, not WebSockets.** The traffic goes one way (server → app; the app keeps writing through the
  normal API); SSE is plain HTTP, passes Render and the Cloudflare tunnel, reconnects by itself in the browser, and needs
  no package. The stream route is never compressed.
- **Ids only.** A notice is `{ type: 'changed', entity, ids, kind, by }` or `{ type: 'session-ended', reason }`; it never
  holds a name, a price or any field value. The app re-reads through the normal routes, so the permission checks (a cook
  never gets a price) still decide what each person sees (INV-1).
- **A one-use ticket.** `POST /api/v1/live/ticket` (behind the token) returns a 30-second ticket; `GET /api/v1/live?ticket=`
  opens the stream. The access token is never in a URL or a log. The business and user come from the ticket.
- **The business of a notice is the business of the write's token** (INV-2). The tab that made a change is marked `self`
  (by an `X-Tab-Id` header) and does not reload on its own notice.
- **An in-process bus.** `server/services/live-bus.js` keeps the open streams in memory (5 per user, 200 per business,
  one hour each, a heartbeat comment every 25 seconds). `revokeAllSessions` also sends `session-ended` and closes the
  person's streams; plan 871's 30-second check stays as the fallback while the channel is down.

## Consequences

- One server process only. A second process needs a shared channel (Redis or MongoDB change streams); that is a new
  decision, not part of this one.
- Render's free plan sleeps when idle: no stream until it wakes; the app reconnects with backoff (1, 2, 5, 10, 30 s) and
  reloads every open list once after a reconnect.
- Reload happens once per 300 ms burst of notices; a list the person cannot read ignores the notice.
- Reverse: remove `LiveService.start` in `UserService` and the `publishAfterWrite` lines; the 30-second check and the
  normal reloads keep working.
