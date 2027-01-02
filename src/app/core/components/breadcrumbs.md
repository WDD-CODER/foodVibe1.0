# core/components — Breadcrumbs

## Purpose

Global shell UI: header (primary nav), floating hero FAB, auth modal, and global user-message host. Mounted from the root app layout.

## Navigation

| File/Directory | Purpose | Key Exports |
|---------------|---------|-------------|
| `header/` | Top bar, route links | HeaderComponent |
| `hero-fab/` | Contextual primary FAB; on a phone its first line, with its name, opens the assistant's panel (plans 1009, 1058) | HeroFabComponent |
| `operator-widget/` | The operator assistant's side panel (plans 1009, 1058): jobs that fit the page, the thread, the box with the camera and send, the error line, the confirm card of a plan of steps in words, a result line per step with the undo, the recent actions, and the button to the page of an action that is off; mounted by the app frame, open state in `AssistantPanelService`, the conversation in `OperatorChatService`. Plan 1055: a finished job is one line that opens its messages; an expired card has no confirm button | OperatorWidgetComponent |
| `auth-modal/` | Sign-in / registration UI, forgot-password form (plan 790) | AuthModalComponent |
| `terms-modal/` | Terms popup: scroll to the end to enable confirm (plan 584) | TermsModalComponent |
| `terms-gate/` | Shows the terms popup to users who have not accepted the current version | TermsGateComponent |
| `must-change-password-gate/` | After the terms: a person whose password the owner typed chooses their own; closing it signs out (plan 886) | MustChangePasswordGateComponent |
| `user-msg/` | Toast / user message strip | UserMsg |
| `tab-chips/` | Tab-style chip navigation; a chip hides by module or, with its money flag, from staff (plan 727: the monthly plan chip) | TabChipsComponent |
| `acting-banner/` | Bar under the header, on every non-bare screen, shown while the user acts in another business: names it and goes back home with one tap (plan 632) | ActingBannerComponent |
| `notification-bell/` | Header bell with the unread count and the list of the user's alerts; click opens the product (plan 646) | NotificationBellComponent |
| `support-modal/` | "Report a problem" dialog opened from the header: send a problem or an idea, WhatsApp link; the platform admin's "reports received" tab (plan 840) | SupportModalComponent |
| `update-banner/` | App-update available banner | UpdateBannerComponent |
| `server-waking-banner/` | Plan 795: persistent "server is waking up" notice, shown while `ServerWakingService.isWaking_()` | ServerWakingBannerComponent |

## Architecture Context

Used by `appRoot` (or equivalent shell). `UserMsg` is driven by `UserMsgService`; `HeroFabComponent` by `HeroFabService`; `AuthModalComponent` by `AuthModalService`.

## Patterns & Conventions

- Standalone components; `inject()` for services and router.
- Header owns main IA links; keep new top-level routes in sync with `app.routes.ts`.

## Dependencies

- **Imports from**: `../services`, `@angular/router`, `@angular/core`.
- **Used by**: Root app component / layout only.

## Development Notes

- Adding a primary nav destination: update `header/` and routes together.


---
*Last updated: 2026-09-27*
*Updated by: breadcrumbs*
