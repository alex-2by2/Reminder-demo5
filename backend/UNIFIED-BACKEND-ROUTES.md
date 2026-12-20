# Unified NestJS API: user and owner route contract

This document records the route contract for the single NestJS service serving authenticated users and the Owner Console. It does not authorize production data migration or consumer persistence cutover.

## Service boundary

- `backend/` is the sole product API and Owner Console runtime.
- User routes require a valid Firebase ID token and scope every user-owned MongoDB record to the verified Firebase UID.
- Owner routes require the Owner ID session cookie; Firebase bearer tokens and client-supplied role/profile fields are never authority.
- MongoDB is the datastore for records explicitly owned by NestJS API routes.
- Existing PWA Firestore reads/writes remain authoritative until a separately reviewed migration, parity test, backup, and cutover are approved.
- Firebase Cloud Functions remain a separate runtime for scheduled push delivery and callable functions until each responsibility has a reviewed replacement.
- The owner dashboard is a static client under `backend/public/owner/`, served by the NestJS process at `/owner/`. It is not part of the end-user PWA and is not hosted in a separate static service.
- The former Express backend is retired; do not recreate it or add another Render backend service.

## User routes

All routes require `Authorization: Bearer <Firebase ID token>`. Ownership is taken only from the verified token UID.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/v1/me` | Create or return signed-in user's MongoDB profile |
| POST | `/api/v1/reminders` | Create a reminder |
| GET | `/api/v1/reminders` | List owned active reminders |
| GET | `/api/v1/reminders/:id` | Read one owned reminder |
| PATCH | `/api/v1/reminders/:id` | Update one owned reminder |
| DELETE | `/api/v1/reminders/:id` | Soft-delete one owned reminder |
| PATCH | `/api/v1/reminders/:id/restore` | Restore one owned reminder |

## Owner routes

All routes use the global `/api/v1` prefix and require a valid Owner ID session cookie.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/v1/admin/access` | Confirm owner access |
| GET | `/api/v1/admin/overview` | User, plan, crash, referral and payment summary |
| GET | `/api/v1/admin/users` | Paginated Firebase Auth users with limited profile fields |
| PATCH | `/api/v1/admin/users/:uid` | Enable or disable a Firebase Auth account |
| GET | `/api/v1/admin/crash-reports` | Paginated crash reports |
| GET | `/api/v1/admin/referrals` | Referral ranking |

Owner-console identity is established only by the configured `OWNER_LOGIN_ID` and its server-side session. `OWNER_UIDS` and `OWNER_EMAILS` are protection allowlists for Firebase product-owner accounts that must not be disabled through the dashboard; they do not grant console access. At least one protection allowlist must be configured before disable actions are enabled.

## Dashboard integration

The owner dashboard is served from the same NestJS origin at `/owner/`. Its static files are in `backend/public/owner/`; it calls `/health` and `/api/v1/admin/*` on that same origin and does not call Firestore directly. Do not configure it to use a retired Express API URL.

The NestJS `FRONTEND_ORIGINS` allowlist is for cross-origin clients such as the existing PWA; same-origin dashboard requests do not require CORS. The dashboard does not use Firebase browser sign-in and does not require its hostname to be added to Firebase Authentication authorized domains for owner-console login.

## Rate limiting and client IP handling

The API applies in-memory rate limits before NestJS route handlers. The current implementation uses a syntactically valid `CF-Connecting-IP` header as the client IP and falls back to Express's request IP or socket address. It deliberately does not trust `X-Forwarded-For`, because Render appends to that header and client-supplied prefixes must not determine rate-limit identity.

Both limiters use process-local memory. If the service is scaled to multiple instances, a shared rate-limit store is required for consistent service-wide limits. Keep the implementation and this document synchronized when the hosting proxy behavior changes.

## Release gates

1. CI passes backend typecheck/build/tests and existing application checks.
2. HTTP guard tests prove missing/invalid Owner ID sessions cannot access owner handlers; state-changing requests also require exact same-origin CSRF checks.
3. Owner list/detail responses remain allowlisted and pagination is tested.
4. On an approved staging service, verify Owner ID login/session restore/logout, same-origin dashboard behavior, CSRF rejection, and error handling.
5. Verify the client-IP and rate-limit behavior against the actual hosting request path.
6. Exercise the NestJS API and dashboard in staging with staging Firebase/MongoDB credentials.
7. Review MongoDB data parity/migration separately.
8. Obtain explicit approval before production API URL changes, Firestore write cutover, or any production data migration.

## Safety boundary

Do not modify PWA Firestore persistence, Firebase Security Rules, or production data as part of dashboard integration. Do not recreate a retired backend service. Keep Firebase Cloud Functions independently deployed and preserve the current PWA data path until a separately reviewed cutover is approved.
