# Easy Life Tools — React migration and commercial launch plan

## Objective

Move the existing consumer PWA to a maintainable React + TypeScript + Vite application with Tailwind CSS v4, Radix/shadcn-style UI primitives and Framer Motion. Deliver one responsive glassmorphic Light/Dark design system without losing existing user data, routes, workflows, or account behavior.

## Non-negotiable preservation rules

1. The existing root PWA stays live and remains the production fallback until the React app passes feature parity and release verification.
2. EASY LIFE TOOLS must remain a fully installable, offline-capable PWA after migration; do not turn the product into a browser-only website or remove its manifest, service worker, push, background sync, or install experience.
3. Keep existing Firebase Authentication, Firestore user documents, localStorage keys, reminder/habit shapes, service-worker behavior and subscription entitlements compatible.
4. Never reset, rewrite, bulk-migrate or delete production user data as part of a UI migration.
5. Keep the NestJS API and Owner Console as the only backend runtime. Do not add a second backend.
6. Preserve recurring reminders, alarms, notification actions, recycle-bin recovery, habit streaks, rewards, family sharing, privacy consent, payments and owner/admin boundaries.
7. Every feature must have a working React route and tested data/action path before its legacy implementation is retired.
8. No production deployment or traffic cutover until explicit release approval.

## Existing application inventory

### Primary consumer navigation

- Home: task KPIs, task filters/lists, habits, daily widgets and progress.
- Add: task creation/editing, date/time, priority, repeat rules, notes, tags, subtasks, assignee, project, attachments and templates.
- More: feature discovery and entry points for the wider productivity/lifestyle suite.
- Settings: profile, theme, auto-dark schedule, notifications, security, integrations, data backup and advanced preferences.

### Existing secondary pages and feature domains

- Finance and recurring finance records.
- Student mode and journal.
- Calendar, Pomodoro and scheduling.
- Reminders, recurring rules, alarms, templates, subtasks, filters and recycle bin.
- Habits, streaks, history, goals, rewards and gamification.
- Wellbeing, mood, sleep and health dashboard.
- Projects, shifts, family profile, family wallet and khata.
- Life administration, warranties, vehicle logs, birthdays and household management.
- Emergency contacts, fitness log, cycle tracker, recipes, meal planning and shopping list.
- Widgets, webhooks, automation, reports, analytics and referrals.
- Authentication, email verification, Google sign-in, PIN/2FA, terms gate and account deletion.
- Push notifications, offline mode, background sync, install prompt and service-worker update handling.
- Paid subscription / Razorpay flow and free-tier limits.

The feature inventory is derived from the current root index.html, numbered js/ modules, existing regression tests, Firebase sync implementation and service worker. It is not safe to replace this with only four visually complete tabs.

## Migration stages

### Stage 0 — Safe foundation (current branch)

- Create an isolated React/Vite application and a shared glass theme.
- Add responsive Home/Add/More/Settings route shell and reusable accessible controls.
- Preserve existing reminder/habit localStorage keys and object field shapes in the initial adapter.
- Add React typecheck/build to CI.
- Keep current production PWA, backend, Firestore rules, Cloud Functions and Owner Console untouched.

### Stage 1 — Identity, persistence and compatibility bridge

- Reuse the current Firebase project and authentication flows; do not create a second identity system.
- Port the full Firestore user-document sync contract, conflict handling, local-first behavior and account lifecycle.
- Add explicit adapter tests for old and new reminder/habit records.
- Validate multiple-device sync and offline recovery before enabling writes from React in production.

### Stage 2 — Core daily workflow parity

- Home dashboard, task search/filter/sort, task create/edit/delete/complete, templates, attachments, subtasks, repeat scheduling and priority.
- Habits, check-ins, streaks, history, analytics and rewards.
- Preserve existing notification, alarm, repeat-generation and recycle-bin side effects.

### Stage 3 — Full feature and route migration

- Port each More destination and settings sub-route from the existing feature modules.
- Maintain deep links and back navigation.
- Port finance, student, journal, family, khata, wellbeing, health, planning and lifestyle modules.
- Keep all existing API contracts and Firestore field names stable.

### Stage 4 — PWA, security and commercial readiness

- Keep the product a first-class PWA: manifest, installability, offline cache, background sync, push notifications, scoped service worker and safe update/rollback recovery.
- Preserve the current root PWA service worker and production install experience until the React PWA has passed real-device install, offline, push, background-sync and update tests.
- Privacy consent, terms, account deletion, security controls and accessibility.
- Verify Firestore rules with emulator tests: owner-only private user data, strict public-profile field allowlists, verified-email sharing, membership checks, server-owned subscription entitlements and deny-by-default behavior.
- Keep privileged credentials and payment/entitlement decisions server-side; never trust client-side Pro flags, role claims or rate limits.
- Validate inputs and authorization at API/Cloud Function boundaries; rate-limit abuse-prone operations; review CORS, CSP, security headers, webhook signatures and dependency advisories.
- Subscription entitlement, payment verification and free-tier limits.
- Performance budgets, error monitoring, dependency/security review and operational runbooks.

### Stage 5 — Release gate

- Automated tests for critical workflows and data compatibility, including Firebase Auth lifecycle and Firestore rules emulator tests.
- Typecheck, production build, regression suite, backend tests, dependency audit and security checks all green.
- Manual mobile/tablet/desktop verification, dark/light contrast, keyboard/screen-reader checks and real-device PWA install/offline/push/update checks.
- Confirm private user records and payment entitlements cannot be read or modified by another account or by client-side privilege escalation.
- Staging acceptance, backup/rollback rehearsal and explicit production release approval.

## Current implementation status

The React foundation provides the glass theme, hash-based routes, persistent bottom chrome, theme persistence, Home/Add/More/Settings routes, a compatibility-oriented local data adapter, task views for upcoming/today/overdue/high-priority/completed work, and a searchable category-organized More catalogue that preserves existing feature actions and pins. The Owner Console includes overview metrics, account directory and access controls, read-only user profile details, crash reports, referrals, and owner-session/security status with direct workspace shortcuts. The React shell is not yet a complete PWA: its manifest/service-worker/offline/push integration remains a release requirement, and its install banner is transitional. The existing root PWA remains the live production app and has not been modified by this migration PR. Firebase auth/sync and full feature parity are intentionally not cut over in this foundation milestone.

The current review branch additionally hardens local-data ownership before React cloud sync, rejects malformed persisted records, protects pending legacy-PWA cloud writes during logout, isolates Firestore listeners across account switches, validates shared workspace and family-wallet payloads at the Firestore boundary, bounds crash reports, removes invalid FCM tokens, validates persisted Kanban task IDs and columns, normalizes malformed student-mode records and exam dates, limits Gemini upstream request duration and normalizes provider failures, prevents webhook credential leakage or redirect-following, improves active light-theme muted text contrast to 4.79:1 with regression coverage, adds a persisted, cursor-paginated Owner activity page for successful sign-in/sign-out events and user-access change attempts with server-only Firestore records and account-deletion cleanup, removes inline styling that conflicted with the Owner Console CSP, and prevents caching private API responses. Privacy disclosures now cover webhook payload sharing, Firebase push delivery, account-deletion cleanup, owner audit records and the current Razorpay checkout. Targeted regression tests were added for these paths. The React install prompt now respects the user's actual choice, the saved quick-pin reader rejects malformed entries, and existing React accounts must explicitly accept changed policy versions before app routes are rendered.

These changes remain un-deployed until the emulator suite and full CI pass and the production rules are reviewed against the live Firebase project. Environment-dependent checks (Firebase secrets and project selection, Razorpay test-mode verification, VAPID matching, Render settings, owner login, live push delivery, backup/restore rehearsal and real-device PWA checks) still require the deployment operator. The Terms and Privacy Policy also still contain unresolved legal-review placeholders; they are not publication-ready.

The React migration is still a foundation milestone, not a production replacement: the root PWA remains the production entry point, while the React shell still lacks full feature parity and its own manifest/service-worker/offline/push integration. The React auth gate now blocks existing accounts on outdated or missing Terms versions, links directly to both policies, and saves explicit re-consent before exposing app routes; a tested policy-version helper and Firestore regression coverage protect this flow. Do not cut over or retire the root PWA until every route, feature, data contract and release gate in this plan has passed.